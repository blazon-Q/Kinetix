import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { CheckCircle2, MailCheck, Moon, Sun } from 'lucide-react';
import { ensureUserDocuments, resendVerificationEmail, signOut } from '../firebase';
import type { ThemeMode } from '../types';

interface SettingsPanelProps {
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  user: User | null;
  onOpenAuth: () => void;
  onUserRefreshed: () => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  theme,
  onThemeChange,
  user,
  onOpenAuth,
  onUserRefreshed,
}) => {
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleResend = async () => {
    if (!user) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await resendVerificationEmail(user);
      setStatusMsg('Verification email sent. Check your inbox and click the link.');
    } catch {
      setStatusMsg('Unable to send verification email right now. Try again shortly.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!user) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      await user.reload();
      if (user.emailVerified) {
        await user.getIdToken(true);
        await ensureUserDocuments(user);
        setStatusMsg('Email verified. Your account is now fully active.');
      } else {
        setStatusMsg('Email is not verified yet. Please click the link sent to your inbox.');
      }
      onUserRefreshed();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
          Settings
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Configure appearance and manage your PaceGrid athlete account.
        </p>
      </div>

      {/* Appearance / Theme */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Appearance Theme
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Switch between Light mode for outdoor daylight visibility and Dark mode for night sessions.
            </p>
          </div>

          <div
            className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0"
            role="group"
            aria-label="Theme mode"
          >
            <button
              type="button"
              onClick={() => onThemeChange('light')}
              className={`flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                theme === 'light'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onThemeChange('dark')}
              className={`flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                theme === 'dark'
                  ? 'bg-slate-950 text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
        </div>
      </section>

      {/* Account & Authentication */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Athlete Account
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sign in with Google or Email &amp; Password to sync workouts and join multiplayer races.
          </p>
        </div>

        {!user ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="text-sm text-slate-600 dark:text-slate-300">
              You are currently browsing as a guest.
            </span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              Log In or Sign Up
            </button>
          </div>
        ) : (
          <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5 min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || 'PaceGrid Athlete'}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">{user.email}</span>
                  <span aria-hidden="true">·</span>
                  {user.emailVerified ? (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                      <MailCheck className="w-3.5 h-3.5" />
                      Email Verification Needed
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void signOut()}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Sign Out
              </button>
            </div>

            {!user.emailVerified && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-3.5 space-y-2.5">
                <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  Verify your email address to unlock saving workouts, global Connect lobbies, and private friend rooms.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleResend()}
                    className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors disabled:opacity-60"
                  >
                    Resend Verification Email
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRefresh()}
                    className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-60"
                  >
                    I&apos;ve Verified — Refresh
                  </button>
                </div>
              </div>
            )}

            {statusMsg && (
              <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2">
                {statusMsg}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
