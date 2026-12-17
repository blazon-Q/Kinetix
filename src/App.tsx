import { useCallback, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, type User } from 'firebase/auth';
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
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { LandingHome } from './components/LandingHome';
import { SoloTrackerPanel } from './components/SoloTrackerPanel';
import { ConnectArenaPanel } from './components/ConnectArenaPanel';
import { FriendsRoomPanel } from './components/FriendsRoomPanel';
import { HistoryPanel } from './components/HistoryPanel';
import { SettingsPanel } from './components/SettingsPanel';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) || '';
const DEFAULT_CENTER: LatLng = { lat: 37.7749, lng: -122.4194 };

function getInitialTheme(): ThemeMode {
  try {
    return localStorage.getItem('pacegrid-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export default function App() {
  const [mode, setMode] = useState<GameMode>('solo');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'login' | 'signup'>('login');
  const [, setUserRefreshTick] = useState(0);
  const [userCenter, setUserCenter] = useState<LatLng>(DEFAULT_CENTER);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);

  // Sync theme to document.documentElement and localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('pacegrid-theme', theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Listen for Google Maps Platform quota events
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        void ensureUserDocuments(nextUser);
      } else if (!nextUser) {
        setActivities([]);
      }
    });
    return unsub;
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

  const loadActivities = useCallback(async (uid: string) => {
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
    }) => {
      if (!user) {
        setAuthModalOpen(true);
        return;
      }
      if (!user.emailVerified) {
        setMode('settings');
        return;
      }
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

        await loadActivities(user.uid);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'activities');
      }
    },
    [user, loadActivities]
  );

  const handleDeleteActivity = useCallback(async (activityId: string) => {
    try {
      await deleteDoc(doc(db, 'activities', activityId));
      setActivities((prev) => prev.filter((a) => a.id !== activityId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `activities/${activityId}`);
    }
  }, []);

  const modeSummary =
    mode === 'solo'
      ? 'Track your run or ride with Google Maps routes allocated by difficulty.'
      : mode === 'connect'
        ? 'Join live athletes online from around the world in real-time matched races.'
        : mode === 'room'
          ? 'Create an invite-only locality room where AI picks a common finish line from every friend’s home.'
          : '';

  if (!authReady) {
    return (
      <ErrorBoundary>
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="text-xl font-extrabold tracking-tight font-display">PaceGrid</div>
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

  return (
    <ErrorBoundary>
      <APIProvider apiKey={MAPS_API_KEY} libraries={['routes', 'places', 'marker']}>
        <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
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

          {/* 3-Zone Top Bar Contract */}
          <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40 transition-colors">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
              <a
                href="#solo"
                onClick={(e) => {
                  e.preventDefault();
                  setMode('solo');
                }}
                className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap shrink-0"
              >
                PaceGrid
              </a>

              <nav className="flex items-center gap-6 overflow-x-auto">
                {(
                  [
                    { id: 'solo', label: 'Solo' },
                    { id: 'connect', label: 'Connect' },
                    { id: 'room', label: 'Friends Room' },
                    { id: 'history', label: 'History' },
                    { id: 'settings', label: 'Settings' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`py-1 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      mode === item.id
                        ? 'border-orange-600 text-slate-900 dark:text-slate-100'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </nav>

              <div className="shrink-0">
                {user ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('solo');
                      void signOut();
                    }}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {user.displayName?.split(' ')[0] || 'Account'} · Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Main Workspace */}
          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
            {user && !user.emailVerified && mode !== 'settings' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200 rounded-xl px-4 py-2.5 text-xs">
                <span>
                  Please verify your email ({user.email}) to save activities and join multiplayer rooms.
                </span>
                <button
                  type="button"
                  onClick={() => setMode('settings')}
                  className="font-semibold underline whitespace-nowrap self-start sm:self-auto"
                >
                  Verify in Settings
                </button>
              </div>
            )}

            {mode !== 'history' && mode !== 'settings' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-sm text-slate-600 dark:text-slate-400">{modeSummary}</p>
                {!user && authReady && (
                  <button
                    type="button"
                    onClick={() => openAuthModal('login')}
                    className="text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 underline self-start sm:self-auto whitespace-nowrap shrink-0"
                  >
                    Sign in with Google or Email to save workouts &amp; join multiplayer
                  </button>
                )}
              </div>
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
        </div>
      </APIProvider>
    </ErrorBoundary>
  );
}
