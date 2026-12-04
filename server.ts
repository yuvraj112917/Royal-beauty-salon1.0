import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours
const ALLOWED_ADMIN_EMAIL = 'yuvrajmaurya1129@gmail.com';
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET && process.env.ADMIN_SESSION_SECRET.trim().length >= 16
    ? process.env.ADMIN_SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface StoredCredential {
  salt: string;
  hash: string;
}

// In-memory claimed passcode hash when ADMIN_PASSCODE env var is not yet configured
let claimedCredential: StoredCredential | null = null;
const revokedTokens = new Set<string>();

function getEnvPasscode(): string {
  const val =
    typeof process.env.ADMIN_PASSCODE === 'string' ? process.env.ADMIN_PASSCODE.trim() : '';
  if (!val || val === 'MY_ADMIN_PASSCODE') {
    return '';
  }
  return val;
}

function hashPasscodeWithSalt(passcode: string, saltHex: string): string {
  return crypto.scryptSync(passcode, saltHex, 64).toString('hex');
}

function timingSafeEqualString(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function verifyPasscode(candidate: string): boolean {
  const envPasscode = getEnvPasscode();
  if (envPasscode.length > 0) {
    return timingSafeEqualString(candidate, envPasscode);
  }
  if (!claimedCredential) {
    return false;
  }
  const derivedHex = hashPasscodeWithSalt(candidate, claimedCredential.salt);
  return crypto.timingSafeEqual(
    Buffer.from(derivedHex, 'hex'),
    Buffer.from(claimedCredential.hash, 'hex')
  );
}

function isAuthorizedAdminEmail(email: string): boolean {
  return timingSafeEqualString(email.trim().toLowerCase(), ALLOWED_ADMIN_EMAIL);
}

function issueAdminToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', email: ALLOWED_ADMIN_EMAIL, exp: expiresAt, jti: nonce })
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return {
    token: `${payload}.${signature}`,
    expiresAt,
  };
}

function verifyAdminToken(token: string): boolean {
  if (!token || revokedTokens.has(token)) {
    return false;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return false;
  }
  const [payload, signature] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      email?: string;
      exp?: number;
    };
    return (
      parsed.role === 'admin' &&
      typeof parsed.email === 'string' &&
      isAuthorizedAdminEmail(parsed.email) &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice('Bearer '.length).trim() || null;
}

function requireAdminSession(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token || !verifyAdminToken(token)) {
    res.status(401).json({ error: 'Admin session expired or unauthorized.' });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envSet = getEnvPasscode().length > 0;
    const mode = envSet ? 'env' : claimedCredential ? 'claimed' : 'unclaimed';
    res.json({ configured: mode !== 'unclaimed', mode });
  });

  app.post('/api/admin/setup', (req: Request, res: Response) => {
    if (getEnvPasscode().length > 0 || claimedCredential !== null) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email || !isAuthorizedAdminEmail(email)) {
      res.status(403).json({ error: 'Access is restricted to the authorized studio admin email.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'Passcode must be between 4 and 64 characters.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasscodeWithSalt(passcode, salt);
    claimedCredential = { salt, hash };

    const session = issueAdminToken();
    res.status(201).json(session);
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const envSet = getEnvPasscode().length > 0;
    if (!envSet && !claimedCredential) {
      res.status(409).json({ error: 'Admin passcode has not been configured yet.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email || !isAuthorizedAdminEmail(email)) {
      res.status(403).json({ error: 'Access is restricted to the authorized studio admin email.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || passcode.length > 64) {
      res.status(400).json({ error: 'Please enter a valid admin passcode.' });
      return;
    }

    if (!verifyPasscode(passcode)) {
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }

    const session = issueAdminToken();
    res.json(session);
  });

  app.get('/api/admin/verify', requireAdminSession, (_req: Request, res: Response) => {
    res.json({ valid: true });
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      revokedTokens.add(token);
    }
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });

    // Prevent Vite's dev client from attempting unreachable WebSocket connections (port 24678)
    // when HMR is disabled in preview environments.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const parsed = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (parsed.search ? '&' + parsed.search.slice(1) : '') + (parsed.hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Royal Beauty Salon server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
