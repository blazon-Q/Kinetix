import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, X } from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  authPersistenceReady,
  db,
  ensureUserDocuments,
  handleFirestoreError,
  OperationType,
  signOut,
} from './firebase';
import type {
  ActivityRecord,
  DifficultyType,
  GameMode,
  LatLng,
  SportType,
  ThemeMode,
} from './types';
import { calculateActivityXp, computeTrainerProgress } from './utils/gameProgress';
import { playBadgeUnlock, playTap, playVictory } from './utils/sound';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { LandingHome } from './components/LandingHome';
import { KinetixMark } from './components/BadgeGlyph';
import { VictoryBanner, type RouteClearedSummary } from './components/VictoryBanner';
import { SoloTrackerPanel } from './components/SoloTrackerPanel';
import { ConnectArenaPanel } from './components/ConnectArenaPanel';
import { FriendsRoomPanel } from './components/FriendsRoomPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { SettingsPanel } from './components/SettingsPanel';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';
const DEFAULT_CENTER: LatLng = { lat: 37.7749, lng: -122.4194 };

const NAV_ITEMS: ReadonlyArray<{ id: GameMode; label: string }> = [
  { id: 'solo', label: 'Solo Route' },
  { id: 'connect', label: 'Link Arena' },
  { id: 'room', label: 'Squad Room' },
  { id: 'history', label: 'Trainer Log' },
  { id: 'settings', label: 'Settings' },
];

function getInitialTheme(): ThemeMode {
  try {
    const saved =
      localStorage.getItem('kinetix-theme') || localStorage.getItem('pacegrid-theme');
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

const VALID_MODES: ReadonlyArray<GameMode> = ['solo', 'connect', 'room', 'history', 'settings'];

function getInitialMode(): GameMode {
  try {
    const saved = localStorage.getItem('kinetix-mode') as GameMode | null;
    return saved && VALID_MODES.includes(saved) ? saved : 'solo';
  } catch {
    return 'solo';
  }
}

export default function App() {
  const [mode, setMode] = useState<GameMode>(getInitialMode);
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'signup'>('login');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [, setUserRefreshTick] = useState(0);
  const [userCenter, setUserCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [mapsAuthError, setMapsAuthError] = useState<string | null>(null);

  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [victorySummary, setVictorySummary] = useState<RouteClearedSummary | null>(null);

  const trainerProgress = useMemo(() => computeTrainerProgress(activities), [activities]);

  // Sync theme to document.documentElement and localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('kinetix-theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Remember the player's last active view for seamless return visits
  useEffect(() => {
    try {
      localStorage.setItem('kinetix-mode', mode);
    } catch {
      // Ignore storage errors
    }
  }, [mode]);

  // Close mobile menu on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  // Listen for Google Maps Platform quota and authorization events
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    const onAuthError = (ev: Event) => {
      const detail = (ev as CustomEvent<{ code?: string }>).detail;
      const code = detail?.code;
      if (code === 'REFERER_NOT_ALLOWED') {
        setMapsAuthError('REFERER_NOT_ALLOWED');
      } else if (code === 'ROUTES_PERMISSION_DENIED') {
        setMapsAuthError((prev) => prev ?? 'ROUTES_PERMISSION_DENIED');
      } else {
        setMapsAuthError((prev) => prev ?? 'AUTH_FAILURE');
      }
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    window.addEventListener('gmp-auth-error', onAuthError);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuota);
      window.removeEventListener('gmp-auth-error', onAuthError);
    };
  }, []);

  // Wait for persisted auth session before deciding whether to show LandingHome
  useEffect(() => {
    let active = true;
    let hydrated = false;

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      if (nextUser) {
        setAuthModalOpen(false);
        setAuthReady(true);
        if (nextUser.emailVerified) {
          void ensureUserDocuments(nextUser).catch((err) => {
            console.warn('Initial profile sync failed:', err);
          });
        }
      } else {
        setActivities([]);
        if (hydrated) {
          setAuthReady(true);
        }
      }
    });

    void authPersistenceReady
      .then(() => auth.authStateReady())
      .catch(() => undefined)
      .finally(() => {
        if (!active) return;
        hydrated = true;
        setUser(auth.currentUser);
        setAuthReady(true);
      });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const locateUser = useCallback(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCenter({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        // Keep current fallback center quietly if geolocation is denied
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    locateUser();
  }, [locateUser]);

  const loadActivities = useCallback(async (uid: string): Promise<ActivityRecord[]> => {
    setActivitiesLoading(true);
    try {
      const q = query(
        collection(db, 'activities'),
        where('userId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityRecord, 'id'>),
      }));
      setActivities(list);
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'activities');
    } finally {
      setActivitiesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && user && user.emailVerified) {
      void loadActivities(user.uid);
    }
  }, [authReady, user, loadActivities]);

  const openAuthModal = useCallback((initialTab: 'login' | 'signup' = 'login') => {
    playTap();
    setAuthInitialTab(initialTab);
    setAuthModalOpen(true);
  }, []);

  const handleSaveActivity = useCallback(
    async (payload: {
      mode: 'solo' | 'connect' | 'room';
      sport: SportType;
      difficulty: DifficultyType;
      title: string;
      distanceMeters: number;
      durationSeconds: number;
      finishLineLabel?: string;
      rank?: number;
      playerCount?: number;
      points?: number;
      outcome?: 'won' | 'lost';
    }) => {
      if (!user) {
        setAuthModalOpen(true);
        return;
      }
      if (!user.emailVerified) {
        setMode('settings');
        return;
      }
      const prevProgress = computeTrainerProgress(activities);
      const prevUnlockedIds = new Set(
        prevProgress.badges.filter((b) => b.unlocked).map((b) => b.id)
      );

      const dist = Math.max(0, Math.min(1000000, Number(payload.distanceMeters.toFixed(1))));
      const secs = Math.max(1, Math.min(864000, Math.round(payload.durationSeconds)));
      const avgPaceSecPerKm = dist >= 10 ? Number((secs / (dist / 1000)).toFixed(1)) : 0;

      try {
        await addDoc(collection(db, 'activities'), {
          userId: user.uid,
          mode: payload.mode,
          sport: payload.sport,
          difficulty: payload.difficulty,
          title: payload.title.slice(0, 120),
          distanceMeters: dist,
          durationSeconds: secs,
          avgPaceSecPerKm,
          ...(payload.finishLineLabel
            ? { finishLineLabel: payload.finishLineLabel.slice(0, 160) }
            : {}),
          ...(payload.rank ? { rank: payload.rank } : {}),
          ...(payload.playerCount ? { playerCount: payload.playerCount } : {}),
          createdAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'athletes', user.uid), {
          totalDistanceMeters: increment(dist),
          totalRaces: increment(1),
          preferredSport: payload.sport,
          updatedAt: serverTimestamp(),
        });

        const updatedList = await loadActivities(user.uid);
        const nextProgress = computeTrainerProgress(updatedList);
        const newBadges = nextProgress.badges.filter(
          (b) => b.unlocked && !prevUnlockedIds.has(b.id)
        );
        const xpEarned = calculateActivityXp({
          mode: payload.mode,
          sport: payload.sport,
          difficulty: payload.difficulty,
          distanceMeters: dist,
          rank: payload.rank,
        });

        if (newBadges.length > 0) {
          playBadgeUnlock();
        } else {
          playVictory();
        }

        setVictorySummary({
          title: payload.title,
          distanceMeters: dist,
          durationSeconds: secs,
          xpEarned,
          points: payload.points,
          outcome: payload.outcome,
          rank: payload.rank,
          playerCount: payload.playerCount,
          newBadges,
          leveledUpTo:
            nextProgress.level > prevProgress.level ? nextProgress.level : undefined,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'activities');
      }
    },
    [user, activities, loadActivities]
  );

  const handleDeleteActivity = useCallback(async (activityId: string) => {
    try {
      await deleteDoc(doc(db, 'activities', activityId));
      setActivities((prev) => prev.filter((a) => a.id !== activityId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `activities/${activityId}`);
    }
  }, []);

  if (!authReady) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen flex items-center justify-center gap-3 bg-[#f3f2ed] dark:bg-[#14171a] text-[#232629] dark:text-[#ecebe4]">
          <KinetixMark size={30} />
          <div className="text-xl font-bold font-display">KINETIX</div>
        </div>
      </ErrorBoundary>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary>
        <LandingHome
          theme={theme}
          onThemeChange={setTheme}
          onLogin={() => openAuthModal('login')}
          onSignUp={() => openAuthModal('signup')}
        />
        <AuthModal
          open={authModalOpen}
          initialTab={authInitialTab}
          onClose={() => setAuthModalOpen(false)}
        />
      </ErrorBoundary>
    );
  }

  const trainerName = user.displayName || user.email?.split('@')[0] || 'Kinetix Trainer';

  return (
    <ErrorBoundary>
      <APIProvider apiKey={MAPS_API_KEY} libraries={['routes', 'places', 'marker']}>
        <div className="min-h-screen flex flex-col bg-[#f3f2ed] dark:bg-[#14171a] text-[#232629] dark:text-[#ecebe4] transition-colors">
          {quotaExceeded && (
            <div className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
              <span>
                Google Maps Platform quota reached. If you are the app owner, visit{' '}
                <a
                  href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-amber-950 dark:text-amber-100 hover:text-amber-800"
                >
                  maps developer site
                </a>{' '}
                for instructions to update your account.
              </span>
            </div>
          )}

          {mapsAuthError && !quotaExceeded && (
            <div className="bg-amber-50 dark:bg-amber-950/90 border-b border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 px-4 py-2 text-xs flex flex-wrap items-center justify-center gap-x-3 gap-y-1 sticky top-0 z-50 shadow-sm">
              <span>
                {mapsAuthError === 'REFERER_NOT_ALLOWED'
                  ? `Google Maps key does not yet authorize ${window.location.origin}/* — add it under HTTP referrers in Google Cloud Console.`
                  : mapsAuthError === 'ROUTES_PERMISSION_DENIED'
                    ? 'Routes API permission denied on your Google Maps key — showing direct path previews until Routes API is enabled.'
                    : 'Google Maps authorization issue — check your API key HTTP referrer restrictions and enabled APIs (Maps JavaScript, Routes, Places).'}
              </span>
              <button
                type="button"
                onClick={() => setMapsAuthError(null)}
                className="font-bold underline text-amber-950 dark:text-amber-100 hover:text-amber-800 whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* 3-Zone Top Bar */}
          <header className="bg-[#faf9f5] dark:bg-[#1c2024] border-b-2 border-[#232629] dark:border-[#4b535c] sticky top-0 z-40 transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 md:gap-8">
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setMobileMenuOpen(true);
                  }}
                  aria-label="Open navigation menu"
                  aria-expanded={mobileMenuOpen}
                  aria-controls="mobile-nav-drawer"
                  className="md:hidden inline-flex items-center justify-center w-9 h-9 bg-[#e9e7e0] dark:bg-[#252a2f] hover:bg-[#dedbd2] dark:hover:bg-[#31383f] border-2 border-[#232629]/30 dark:border-[#4b535c] rounded-[2px] text-[#232629] dark:text-[#ecebe4] transition-colors shrink-0"
                >
                  <Menu className="w-5 h-5" />
                </button>

                <a
                  href="#solo"
                  onClick={(e) => {
                    e.preventDefault();
                    playTap();
                    setMode('solo');
                  }}
                  className="inline-flex items-center gap-2.5 text-lg font-bold text-[#232629] dark:text-[#ecebe4] font-display whitespace-nowrap shrink-0"
                >
                  <KinetixMark size={25} />
                  KINETIX
                </a>
              </div>

              <nav className="hidden md:flex items-center gap-5 lg:gap-6">
                {NAV_ITEMS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      playTap();
                      setMode(item.id);
                    }}
                    className={`py-1 text-xs font-display font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      mode === item.id
                        ? 'border-[#4f6f61] dark:border-[#8eb3a2] text-[#232629] dark:text-[#ecebe4]'
                        : 'border-transparent text-[#6a7178] dark:text-[#98a0a8] hover:text-[#232629] dark:hover:text-[#ecebe4]'
                    }`}
                  >
                    {mode === item.id ? '▸ ' : ''}
                    {item.label}
                  </button>
                ))}
              </nav>

              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setMobileMenuOpen(false);
                    setMode('solo');
                    void signOut();
                  }}
                  className="px-3.5 py-2 text-[11px] font-display font-bold text-[#232629] dark:text-[#ecebe4] bg-[#e9e7e0] dark:bg-[#252a2f] hover:bg-[#dedbd2] dark:hover:bg-[#31383f] border-2 border-[#232629]/30 dark:border-[#4b535c] rounded-[2px] transition-colors whitespace-nowrap shrink-0"
                >
                  {trainerName.split(' ')[0]} · Out
                </button>
              </div>
            </div>
          </header>

          {/* Mobile Left Slide-Out Drawer */}
          {mobileMenuOpen && (
            <div
              className="fixed inset-0 z-50 md:hidden flex"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
            >
              <div
                className="fixed inset-0 bg-[#14171a]/65 backdrop-blur-[1px]"
                onClick={() => setMobileMenuOpen(false)}
              />
              <aside
                id="mobile-nav-drawer"
                className="relative z-10 w-64 max-w-[82vw] h-full bg-[#faf9f5] dark:bg-[#1c2024] border-r-2 border-[#232629] dark:border-[#7ea392] flex flex-col shadow-[6px_0_0_rgba(20,23,26,0.25)]"
              >
                <div className="px-4 h-16 border-b-2 border-[#232629] dark:border-[#4b535c] flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-base font-bold font-display text-[#232629] dark:text-[#ecebe4]">
                    <KinetixMark size={22} />
                    KINETIX
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Close navigation menu"
                    className="inline-flex items-center justify-center w-8 h-8 border-2 border-[#232629]/30 dark:border-[#4b535c] rounded-[2px] text-[#232629] dark:text-[#ecebe4] hover:bg-[#e9e7e0] dark:hover:bg-[#252a2f]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-4 py-3 border-b border-[#232629]/15 dark:border-[#4b535c]/60 bg-[#f3f2ed] dark:bg-[#14171a]/60">
                  <div className="text-xs font-display font-bold text-[#232629] dark:text-[#ecebe4] truncate">
                    {trainerName}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-[#4f6f61] dark:text-[#8eb3a2] mt-0.5">
                    Lv.{trainerProgress.level} · {trainerProgress.rankTitle}
                  </div>
                </div>

                <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
                  {NAV_ITEMS.map((item) => {
                    const active = mode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          playTap();
                          setMode(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full text-left px-3.5 py-3 text-xs font-display font-bold rounded-[2px] border-2 transition-colors ${
                          active
                            ? 'bg-[#4f6f61] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5]'
                            : 'bg-transparent border-transparent text-[#232629] dark:text-[#ecebe4] hover:bg-[#e9e7e0] dark:hover:bg-[#252a2f]'
                        }`}
                      >
                        {active ? '▸ ' : ''}
                        {item.label}
                      </button>
                    );
                  })}
                </nav>

                <div className="p-3 border-t-2 border-[#232629]/20 dark:border-[#4b535c]">
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setMobileMenuOpen(false);
                      setMode('solo');
                      void signOut();
                    }}
                    className="kx-btn w-full py-2.5 px-3 text-xs font-display font-bold bg-[#e9e7e0] dark:bg-[#252a2f] hover:bg-[#dedbd2] dark:hover:bg-[#31383f] border-[#232629] dark:border-[#4b535c] text-[#232629] dark:text-[#ecebe4]"
                  >
                    Sign Out
                  </button>
                </div>
              </aside>
            </div>
          )}

          {/* Main Workspace */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4">
            {user && !user.emailVerified && mode !== 'settings' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#ebeae2] dark:bg-[#252a2f] border-2 border-[#232629] dark:border-[#4b535c] text-[#232629] dark:text-[#ecebe4] rounded-[2px] px-4 py-2.5 text-xs">
                <span>
                  Please verify your email ({user.email}) to save routes and join multiplayer rooms.
                </span>
                <button
                  type="button"
                  onClick={() => setMode('settings')}
                  className="font-bold underline whitespace-nowrap self-start sm:self-auto"
                >
                  Verify in Settings
                </button>
              </div>
            )}

            {/* Compact Pixel Trainer HUD Strip */}
            {mode !== 'history' && mode !== 'settings' && (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setMode('history');
                }}
                className="w-full text-left kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 hover:border-[#4f6f61] dark:hover:border-[#8eb3a2] transition-colors"
              >
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-display font-bold text-[#4f6f61] dark:text-[#8eb3a2]">
                    Lv.{trainerProgress.level}
                  </span>
                  <span aria-hidden="true" className="text-[#9fa7ae] dark:text-[#555c63]">
                    ·
                  </span>
                  <span className="font-bold text-[#232629] dark:text-[#ecebe4]">
                    {trainerProgress.rankTitle}
                  </span>
                  <span aria-hidden="true" className="text-[#9fa7ae] dark:text-[#555c63] hidden sm:inline">
                    ·
                  </span>
                  <span className="text-[#5c636a] dark:text-[#98a0a8] hidden sm:inline font-mono-tabular">
                    Badges {trainerProgress.unlockedCount}/8
                  </span>
                </div>

                <div className="flex items-center gap-3 flex-1 min-w-[160px] max-w-xs">
                  <div className="h-3 flex-1 bg-[#e4e2da] dark:bg-[#252a2f] border-2 border-[#232629] dark:border-[#4b535c] overflow-hidden">
                    <div
                      className="h-full bg-[#4f6f61] dark:bg-[#7ea392] kx-gauge-fill transition-all duration-300"
                      style={{ width: `${trainerProgress.levelPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono-tabular font-bold text-[#4e555b] dark:text-[#b2b9c0] whitespace-nowrap">
                    {trainerProgress.xpIntoLevel}/{trainerProgress.xpForNextLevel} XP
                  </span>
                </div>
              </button>
            )}

            {mode === 'solo' && (
              <SoloTrackerPanel
                userCenter={userCenter}
                isSignedIn={Boolean(user)}
                theme={theme}
                onLocateUser={locateUser}
                onSaveActivity={handleSaveActivity}
                onRequireSignIn={() => openAuthModal('login')}
              />
            )}

            {mode === 'connect' && (
              <ConnectArenaPanel
                user={user}
                userCenter={userCenter}
                theme={theme}
                onRequireSignIn={() => openAuthModal('login')}
                onSaveActivity={handleSaveActivity}
              />
            )}

            {mode === 'room' && (
              <FriendsRoomPanel
                user={user}
                userCenter={userCenter}
                theme={theme}
                onRequireSignIn={() => openAuthModal('login')}
                onSaveActivity={handleSaveActivity}
              />
            )}

            {mode === 'history' && (
              <HistoryPanel
                trainerName={trainerName}
                activities={activities}
                loading={activitiesLoading}
                onDelete={(id) => void handleDeleteActivity(id)}
              />
            )}

            {mode === 'settings' && (
              <SettingsPanel
                theme={theme}
                onThemeChange={setTheme}
                user={user}
                onOpenAuth={() => openAuthModal('login')}
                onUserRefreshed={() => setUserRefreshTick((t) => t + 1)}
              />
            )}
          </main>

          <AuthModal
            open={authModalOpen}
            initialTab={authInitialTab}
            onClose={() => setAuthModalOpen(false)}
          />

          <VictoryBanner
            summary={victorySummary}
            onDismiss={() => setVictorySummary(null)}
          />
        </div>
      </APIProvider>
    </ErrorBoundary>
  );
}
