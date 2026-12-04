import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';

interface FirebaseAuthContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<User | null>;
  loginWithEmail: (email: string, password: string) => Promise<User | null>;
  sendVerificationEmail: () => Promise<boolean>;
  sendResetEmail: (email: string) => Promise<boolean>;
  refreshUser: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseAuthContext = createContext<FirebaseAuthContextValue | null>(null);

function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please log in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. If you do not have an account yet, switch to Create Account.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method). You can enable it there or use Continue with Google.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in window was closed before completing.';
    default:
      return error instanceof Error ? error.message : 'Authentication failed.';
  }
}

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [, setAuthRevision] = useState(0);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthRevision((rev) => rev + 1);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const credential = await signInWithPopup(auth, googleProvider);
      await credential.user.getIdToken(true);
      setUser(credential.user);
      setAuthRevision((rev) => rev + 1);
      return credential.user;
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const signUpWithEmail = async (
    name: string,
    email: string,
    password: string
  ): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(credential.user, { displayName: name.trim() });
      }
      try {
        await sendEmailVerification(credential.user);
      } catch {
        // Ignore verification dispatch failure; user can resend from UI
      }
      setUser(auth.currentUser ?? credential.user);
      setAuthRevision((rev) => rev + 1);
      return auth.currentUser ?? credential.user;
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const loginWithEmail = async (email: string, password: string): Promise<User | null> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
      await credential.user.reload();
      await credential.user.getIdToken(true);
      setUser(auth.currentUser ?? credential.user);
      setAuthRevision((rev) => rev + 1);
      return auth.currentUser ?? credential.user;
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const sendVerificationEmail = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      return true;
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
      return false;
    } finally {
      setAuthBusy(false);
    }
  };

  const sendResetEmail = async (email: string): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return true;
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
      return false;
    } finally {
      setAuthBusy(false);
    }
  };

  const refreshUser = async (): Promise<User | null> => {
    if (!auth.currentUser) return null;
    setAuthBusy(true);
    try {
      await auth.currentUser.reload();
      // Force-refresh ID token so Firestore rules see updated email_verified claim immediately
      await auth.currentUser.getIdToken(true);
      setUser(auth.currentUser);
      setAuthRevision((rev) => rev + 1);
      return auth.currentUser;
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
      return null;
    } finally {
      setAuthBusy(false);
    }
  };

  const signOutUser = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOut(auth);
      setUser(null);
      setAuthRevision((rev) => rev + 1);
    } catch (error) {
      setAuthError(formatFirebaseAuthError(error));
    } finally {
      setAuthBusy(false);
    }
  };

  const clearAuthError = () => setAuthError(null);

  return (
    <FirebaseAuthContext.Provider
      value={{
        user,
        authReady,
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
      }}
    >
      {children}
    </FirebaseAuthContext.Provider>
  );
}

export function useFirebaseAuth() {
  const ctx = useContext(FirebaseAuthContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
