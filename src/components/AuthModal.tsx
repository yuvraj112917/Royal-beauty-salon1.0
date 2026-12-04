import { FormEvent, useEffect, useState } from 'react';
import { CheckCircle2, LogOut, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useFirebaseAuth } from './FirebaseProvider';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAdmin?: () => void;
}

const ADMIN_EMAIL = 'yuvrajmaurya1129@gmail.com';

export function AuthModal({ isOpen, onClose, onOpenAdmin }: AuthModalProps) {
  const {
    user,
    authBusy,
    authError,
    signInWithGoogle,
    signUpWithEmail,
    loginWithEmail,
    sendVerificationEmail,
    sendResetEmail,
    refreshUser,
    signOutUser,
    clearAuthError,
  } = useFirebaseAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLocalError(null);
    setInfoNotice(null);
    clearAuthError();
  }, [isOpen, clearAuthError]);

  if (!isOpen) return null;

  const switchMode = (nextMode: 'login' | 'signup' | 'reset') => {
    setMode(nextMode);
    setLocalError(null);
    setInfoNotice(null);
    clearAuthError();
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoNotice(null);
    clearAuthError();

    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      const ok = await sendResetEmail(trimmedEmail);
      if (ok) {
        setInfoNotice(`Password reset link sent to ${trimmedEmail}.`);
      }
      return;
    }

    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup') {
      if (name.trim().length < 2) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match.');
        return;
      }
      const created = await signUpWithEmail(name, trimmedEmail, password);
      if (created) {
        setPassword('');
        setConfirmPassword('');
        setInfoNotice(
          `Account created for ${trimmedEmail}. Please click the verification link sent to your inbox before booking.`
        );
      }
      return;
    }

    const loggedIn = await loginWithEmail(trimmedEmail, password);
    if (loggedIn) {
      setPassword('');
      if (loggedIn.emailVerified) {
        onClose();
      }
    }
  };

  const handleGoogleSignIn = async () => {
    setLocalError(null);
    setInfoNotice(null);
    const signedIn = await signInWithGoogle();
    if (signedIn) {
      onClose();
    }
  };

  const handleResendVerification = async () => {
    setLocalError(null);
    const sent = await sendVerificationEmail();
    if (sent) {
      setInfoNotice('Verification email sent. Check your inbox and click Refresh Status.');
    }
  };

  const handleRefreshVerification = async () => {
    setLocalError(null);
    const refreshed = await refreshUser();
    if (refreshed?.emailVerified) {
      setInfoNotice('Email verified! You can now book appointments and post photo reviews.');
    } else {
      setInfoNotice('Still waiting on email verification. Please click the link in your inbox.');
    }
  };

  const isAdminEmail = Boolean(user?.email?.toLowerCase() === ADMIN_EMAIL);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Client Account Authentication"
      className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-zinc-200 max-w-md w-full p-6 md:p-8 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium tracking-widest uppercase text-[#8C6D46] mb-1.5">
              Royal Beauty Salon
            </p>
            <h2 className="font-display text-3xl text-zinc-900">
              {user
                ? 'Your Account'
                : mode === 'signup'
                  ? 'Create Account'
                  : mode === 'reset'
                    ? 'Reset Password'
                    : 'Client Sign In'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="w-9 h-9 inline-flex items-center justify-center text-zinc-500 hover:text-zinc-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {user ? (
          <div className="space-y-5">
            <div className="p-4 bg-[#FAFAFA] border border-zinc-200">
              <p className="text-sm font-medium text-zinc-900">
                {user.displayName || 'Salon Guest'}
              </p>
              <p className="text-xs text-zinc-600 mt-0.5">{user.email}</p>

              <div className="mt-3 pt-3 border-t border-zinc-200 flex items-center gap-2 text-xs">
                {user.emailVerified ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    <span className="text-emerald-700 font-medium">Verified Account</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                    <span className="text-amber-700 font-medium">Email Verification Pending</span>
                  </>
                )}
              </div>
            </div>

            {!user.emailVerified && (
              <div className="p-4 bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-3">
                <p>
                  Please verify your email address from your inbox before submitting bookings or reviews.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleResendVerification()}
                    className="px-3 py-1.5 bg-white border border-amber-300 text-amber-900 font-medium hover:border-amber-500 cursor-pointer"
                  >
                    Resend Email
                  </button>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleRefreshVerification()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-zinc-900 text-white font-medium hover:bg-zinc-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Refresh Status</span>
                  </button>
                </div>
              </div>
            )}

            {infoNotice && (
              <div role="status" className="p-3 text-xs text-zinc-800 bg-[#FAFAFA] border border-zinc-300">
                {infoNotice}
              </div>
            )}

            {(localError || authError) && (
              <div role="alert" className="p-3 text-xs text-red-900 bg-red-50 border border-red-200">
                Error: {localError || authError}
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-2">
              {isAdminEmail && onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Open Admin Console</span>
                </button>
              )}

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void signOutUser()}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-medium text-zinc-800 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div>
            {/* Segmented Switch: Log In vs Create Account */}
            {mode !== 'reset' && (
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 mb-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => switchMode('login')}
                  className={`py-2 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'login'
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            <form onSubmit={handleFormSubmit} noValidate className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs text-zinc-600 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Clara Beaumont"
                    className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs text-zinc-600 mb-1.5">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                />
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="auth-password" className="block text-xs text-zinc-600">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              )}

              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-confirm-password" className="block text-xs text-zinc-600 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm-password"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 text-sm text-zinc-900 bg-[#FAFAFA] border border-zinc-300 focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              )}

              {infoNotice && (
                <div role="status" className="p-3 text-xs text-zinc-800 bg-[#FAFAFA] border border-zinc-300">
                  {infoNotice}
                </div>
              )}

              {(localError || authError) && (
                <div role="alert" className="p-3 text-xs text-red-900 bg-red-50 border border-red-200">
                  Error: {localError || authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3 px-4 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-60"
              >
                {authBusy
                  ? 'Please wait...'
                  : mode === 'signup'
                    ? 'Create Account'
                    : mode === 'reset'
                      ? 'Send Reset Link'
                      : 'Log In'}
              </button>

              {mode === 'reset' && (
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="w-full py-2 text-xs text-zinc-600 hover:text-zinc-900 cursor-pointer"
                >
                  Back to Log In
                </button>
              )}
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center" aria-hidden="true">
                <div className="w-full border-t border-zinc-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-zinc-500">or</span>
              </div>
            </div>

            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-3 px-4 text-xs font-medium text-zinc-900 border border-zinc-300 bg-white hover:border-zinc-900 transition-colors cursor-pointer disabled:opacity-60"
            >
              Continue with Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
