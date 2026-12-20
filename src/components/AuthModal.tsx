import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, Mail, User as UserIcon, X } from 'lucide-react';
import {
  sendResetPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../firebase';

interface AuthModalProps {
  open: boolean;
  initialTab?: 'login' | 'signup';
  onClose: () => void;
}

type AuthTab = 'login' | 'signup' | 'reset';

function mapFirebaseAuthError(err: unknown, provider: 'google' | 'email' = 'email'): string {
  const code = (err as { code?: string })?.code || '';
  const message = err instanceof Error ? err.message : String(err);

  if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `This domain (${host}) is not authorized for Google Sign-In yet. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed' || message.includes('operation-not-allowed')) {
    if (provider === 'google') {
      return 'Google Sign-In is disabled in Firebase Console. Enable it under Authentication → Sign-in method → Google.';
    }
    return 'Email/Password sign-in needs to be enabled in your Firebase Console (Authentication → Sign-in method → Email/Password). You can still sign in with Google right now.';
  }
  if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Allow popups for this site and tap Continue with Google again.';
  }
  if (code === 'auth/cancelled-popup-request' || message.includes('cancelled-popup-request')) {
    return 'Sign-in popup was interrupted. Please tap Continue with Google once and wait.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method. Please log in with Email & Password.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error during sign-in. Check your connection or disable any blocker interfering with Google Auth.';
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Browser storage or third-party cookies are blocked. Open this app in a standard browser tab and try again.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Log In instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password must be at least 6 characters long.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  return code
    ? `Authentication failed (${code}). Please try again.`
    : 'Authentication failed. Please try again.';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialTab = 'login',
  onClose,
}) => {
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setErrorMsg(null);
      setInfoMsg(null);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleGoogle = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      console.error('Google sign-in error:', err);
      setErrorMsg(mapFirebaseAuthError(err, 'google'));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (tab === 'signup') {
      if (name.trim().length < 2) {
        setErrorMsg('Please enter your athlete name (at least 2 characters).');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      if (tab === 'login') {
        await signInWithEmail(email, password);
        onClose();
      } else if (tab === 'signup') {
        await signUpWithEmail(name, email, password);
        onClose();
      } else {
        await sendResetPassword(email);
        setInfoMsg('Password reset link sent. Check your inbox.');
      }
    } catch (err) {
      console.error('Email auth error:', err);
      setErrorMsg(mapFirebaseAuthError(err, 'email'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] overflow-hidden">
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b-2 border-[#232629]/15 dark:border-[#4b535c]">
          <div>
            <h2
              id="auth-modal-title"
              className="text-base font-bold text-[#232629] dark:text-[#ecebe4] font-display"
            >
              {tab === 'login'
                ? 'Welcome back'
                : tab === 'signup'
                  ? 'Start Kinetix'
                  : 'Reset password'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Earn XP, collect route badges, and race online or with friends.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {tab !== 'reset' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="w-full py-2.5 px-4 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-semibold flex items-center justify-center gap-3 transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                Continue with Google
              </button>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-[11px] font-medium text-slate-400">
                  or with email
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    tab === 'login'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('signup')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    tab === 'signup'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
            {tab === 'signup' && (
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                  Full Name
                </label>
                <div className="relative flex items-center">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="athlete@example.com"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                />
              </div>
            </div>

            {tab !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Password
                  </label>
                  {tab === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchTab('reset')}
                      className="text-xs font-medium text-[#4f6f61] dark:text-[#8eb3a2] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-9 pr-10 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {tab === 'signup' && (
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                  Confirm Password
                </label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  />
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 leading-relaxed">
                {errorMsg}
              </p>
            )}

            {infoMsg && (
              <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3 py-2 leading-relaxed">
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="kx-btn w-full py-2.5 px-4 bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold disabled:opacity-60"
            >
              {busy
                ? 'Please wait...'
                : tab === 'login'
                  ? '▸ Log In'
                  : tab === 'signup'
                    ? '▸ Create Account'
                    : 'Send Reset Link'}
            </button>

            {tab === 'reset' && (
              <button
                type="button"
                onClick={() => switchTab('login')}
                className="w-full py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Back to Log In
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
