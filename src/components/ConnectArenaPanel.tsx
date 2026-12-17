import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { Bike, Footprints, Globe, Pause, Play, Square, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DIFFICULTIES,
  getTargetDistanceMeters,
  type ConnectParticipantRecord,
  type ConnectSessionRecord,
  type DifficultyType,
  type LatLng,
  type RouteSummary,
  type SportType,
  type ThemeMode,
} from '../types';
import { useActivityTracker } from '../hooks/useActivityTracker';
import { useRaceWebSocket } from '../hooks/useRaceWebSocket';
import {
  formatDistance,
  formatDuration,
  formatPaceOrSpeed,
  offsetCoordinate,
} from '../utils/geo';
import { MapViewport, type MapRunnerMarker } from './MapViewport';

interface ConnectArenaPanelProps {
  user: User | null;
  userCenter: LatLng;
  onRequireSignIn: () => void;
  onSaveActivity: (payload: {
    mode: 'connect';
    sport: SportType;
    difficulty: DifficultyType;
    title: string;
    distanceMeters: number;
    durationSeconds: number;
    rank?: number;
    playerCount?: number;
  }) => Promise<void>;
  theme?: ThemeMode;
}

export const ConnectArenaPanel: React.FC<ConnectArenaPanelProps> = ({
  user,
  userCenter,
  onRequireSignIn,
  onSaveActivity,
  theme = 'light',
}) => {
  const [sport, setSport] = useState<SportType>('run');
  const [difficulty, setDifficulty] = useState<DifficultyType>('tempo');
  const [cityLabel, setCityLabel] = useState('Local Grid');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionDoc, setSessionDoc] = useState<ConnectSessionRecord | null>(null);
  const [fsParticipants, setFsParticipants] = useState<ConnectParticipantRecord[]>([]);
  const [openLobbies, setOpenLobbies] = useState<ConnectSessionRecord[]>([]);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);

  const targetDistanceMeters =
    sessionDoc?.targetDistanceMeters ?? getTargetDistanceMeters(sport, difficulty);

  const localDestination = useMemo(
    () => offsetCoordinate(userCenter, targetDistanceMeters * 0.85, 65),
    [userCenter, targetDistanceMeters]
  );

  const tracker = useActivityTracker({
    origin: userCenter,
    sport: sessionDoc?.sport ?? sport,
    targetDistanceMeters,
    routePath: routeSummary?.path ?? [],
  });

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Athlete';
  const wsChannel = activeSessionId ? `connect:${activeSessionId}` : 'global:presence';
  const ws = useRaceWebSocket(wsChannel, user?.uid ?? null, displayName);

  // Listen to open Connect lobbies when not in an active race
  useEffect(() => {
    if (!user || !user.emailVerified || activeSessionId) return;
    const q = query(
      collection(db, 'connectSessions'),
      where('status', 'in', ['waiting', 'active']),
      limit(15)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConnectSessionRecord, 'id'>),
        }));
        setOpenLobbies(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'connectSessions')
    );
    return unsub;
  }, [user, activeSessionId]);

  // Listen to active session + participants
  useEffect(() => {
    if (!user || !user.emailVerified || !activeSessionId) return;
    const unsubSession = onSnapshot(
      doc(db, 'connectSessions', activeSessionId),
      (snap) => {
        if (snap.exists()) {
          setSessionDoc({
            id: snap.id,
            ...(snap.data() as Omit<ConnectSessionRecord, 'id'>),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `connectSessions/${activeSessionId}`)
    );

    const unsubParts = onSnapshot(
      query(collection(db, 'connectSessions', activeSessionId, 'participants'), limit(12)),
      (snap) => {
        setFsParticipants(snap.docs.map((d) => d.data() as ConnectParticipantRecord));
      },
      (err) =>
        handleFirestoreError(
          err,
          OperationType.LIST,
          `connectSessions/${activeSessionId}/participants`
        )
    );

    return () => {
      unsubSession();
      unsubParts();
    };
  }, [user, activeSessionId]);

  // Broadcast live WebSocket telemetry while racing
  useEffect(() => {
    if (!activeSessionId || !user || tracker.status !== 'running') return;
    const speedKmh =
      tracker.elapsedSeconds > 0
        ? (tracker.distanceMeters / 1000) / (tracker.elapsedSeconds / 3600)
        : 0;
    const paceSecPerKm =
      tracker.distanceMeters > 20
        ? tracker.elapsedSeconds / (tracker.distanceMeters / 1000)
        : 0;
    ws.sendTelemetry({
      uid: user.uid,
      displayName,
      cityLabel,
      lat: tracker.currentPosition.lat,
      lng: tracker.currentPosition.lng,
      distanceMeters: tracker.distanceMeters,
      progressPct: tracker.progressPct,
      paceSecPerKm,
      speedKmh,
      finished: tracker.progressPct >= 100,
    });
  }, [
    activeSessionId,
    user,
    displayName,
    cityLabel,
    tracker.status,
    tracker.distanceMeters,
    tracker.elapsedSeconds,
    tracker.progressPct,
    tracker.currentPosition.lat,
    tracker.currentPosition.lng,
    ws.sendTelemetry,
  ]);

  const joinOrMatchSession = async (targetSession?: ConnectSessionRecord) => {
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Please verify your email address in Settings before joining a global race.');
      return;
    }
    setJoining(true);
    setErrorMsg(null);
    try {
      let chosen = targetSession;
      if (!chosen) {
        // Look for an open matching session for the same sport + difficulty
        const q = query(
          collection(db, 'connectSessions'),
          where('status', 'in', ['waiting', 'active']),
          limit(20)
        );
        const snap = await getDocs(q);
        const matches = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ConnectSessionRecord, 'id'>) }))
          .filter(
            (s) =>
              s.sport === sport &&
              s.difficulty === difficulty &&
              s.participantIds.length < s.maxPlayers
          );
        chosen = matches[0];
      }

      const targetMeters = getTargetDistanceMeters(sport, difficulty);
      let sessionId: string;

      if (chosen) {
        sessionId = chosen.id;
        if (!chosen.participantIds.includes(user.uid)) {
          await updateDoc(doc(db, 'connectSessions', sessionId), {
            participantIds: arrayUnion(user.uid),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        let briefing = '';
        try {
          const res = await fetch('/api/ai/race-briefing', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'connect',
              sport,
              difficulty,
              distanceKm: targetMeters / 1000,
              playerCount: 1,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as { briefing?: string };
            briefing = data.briefing || '';
          }
        } catch {
          briefing = '';
        }

        const created = await addDoc(collection(db, 'connectSessions'), {
          hostId: user.uid,
          sport,
          difficulty,
          targetDistanceMeters: targetMeters,
          status: 'waiting',
          maxPlayers: 12,
          participantIds: [user.uid],
          ...(briefing ? { briefing } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        sessionId = created.id;
      }

      await setDoc(doc(db, 'connectSessions', sessionId, 'participants', user.uid), {
        uid: user.uid,
        displayName: displayName.slice(0, 80),
        cityLabel: cityLabel.trim().slice(0, 80) || 'Global Runner',
        lat: userCenter.lat,
        lng: userCenter.lng,
        distanceMeters: 0,
        progressPct: 0,
        finished: false,
        updatedAt: serverTimestamp(),
      });

      setActiveSessionId(sessionId);
    } catch (err) {
      setErrorMsg('Could not join global Connect session.');
      handleFirestoreError(err, OperationType.WRITE, 'connectSessions');
    } finally {
      setJoining(false);
    }
  };

  const handleStartRace = async () => {
    if (sessionDoc && user && sessionDoc.hostId === user.uid && sessionDoc.status === 'waiting') {
      try {
        await updateDoc(doc(db, 'connectSessions', sessionDoc.id), {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `connectSessions/${sessionDoc.id}`);
      }
    }
    tracker.start();
  };

  const handleFinishRace = async () => {
    tracker.finish();
    if (!user || !activeSessionId) return;

    const finalProgress = Math.min(100, tracker.progressPct);
    try {
      await updateDoc(doc(db, 'connectSessions', activeSessionId, 'participants', user.uid), {
        lat: tracker.currentPosition.lat,
        lng: tracker.currentPosition.lng,
        distanceMeters: tracker.distanceMeters,
        progressPct: finalProgress,
        finished: true,
        updatedAt: serverTimestamp(),
      });

      ws.sendTelemetry(
        {
          uid: user.uid,
          displayName,
          cityLabel,
          lat: tracker.currentPosition.lat,
          lng: tracker.currentPosition.lng,
          distanceMeters: tracker.distanceMeters,
          progressPct: finalProgress,
          paceSecPerKm: 0,
          speedKmh: 0,
          finished: true,
        },
        true
      );

      const rank =
        mergedLeaderboard.findIndex((p) => p.uid === user.uid) + 1 || 1;
      await onSaveActivity({
        mode: 'connect',
        sport: sessionDoc?.sport ?? sport,
        difficulty: sessionDoc?.difficulty ?? difficulty,
        title: `Global Connect ${DIFFICULTIES[sessionDoc?.difficulty ?? difficulty].label} ${(sessionDoc?.sport ?? sport) === 'cycle' ? 'Ride' : 'Run'}`,
        distanceMeters: tracker.distanceMeters,
        durationSeconds: tracker.elapsedSeconds,
        rank,
        playerCount: Math.max(1, mergedLeaderboard.length),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `connectSessions/${activeSessionId}/participants/${user.uid}`
      );
    }
  };

  // Merge Firestore participants with low-latency WebSocket live telemetry
  const mergedLeaderboard = useMemo(() => {
    const byId: Record<
      string,
      {
        uid: string;
        displayName: string;
        cityLabel: string;
        distanceMeters: number;
        progressPct: number;
        finished: boolean;
      }
    > = {};

    for (const p of fsParticipants) {
      byId[p.uid] = {
        uid: p.uid,
        displayName: p.displayName,
        cityLabel: p.cityLabel,
        distanceMeters: p.distanceMeters,
        progressPct: p.progressPct,
        finished: p.finished,
      };
    }

    for (const live of Object.values(ws.participants)) {
      byId[live.uid] = {
        uid: live.uid,
        displayName: live.displayName,
        cityLabel: live.cityLabel,
        distanceMeters: live.distanceMeters,
        progressPct: live.progressPct,
        finished: live.finished,
      };
    }

    if (user && activeSessionId && tracker.status !== 'idle') {
      byId[user.uid] = {
        uid: user.uid,
        displayName,
        cityLabel,
        distanceMeters: tracker.distanceMeters,
        progressPct: tracker.progressPct,
        finished: tracker.status === 'finished',
      };
    }

    return Object.values(byId).sort((a, b) => b.distanceMeters - a.distanceMeters);
  }, [
    fsParticipants,
    ws.participants,
    user,
    activeSessionId,
    displayName,
    cityLabel,
    tracker.status,
    tracker.distanceMeters,
    tracker.progressPct,
  ]);

  const markers: MapRunnerMarker[] = [
    {
      id: 'self',
      label: displayName,
      position: tracker.currentPosition,
      color: '#EA580C',
      isCurrentUser: true,
      progressPct: tracker.status === 'idle' ? undefined : tracker.progressPct,
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-5 flex flex-col gap-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Global Connect</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Run or cycle simultaneously with real online athletes around the world matched by difficulty.
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Online Now</div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono-tabular">
              {Math.max(1, ws.onlineCount)}
            </div>
          </div>
        </div>

        {!activeSessionId ? (
          <>
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">Your City / Region Label</label>
              <input
                type="text"
                maxLength={80}
                value={cityLabel}
                onChange={(e) => setCityLabel(e.target.value)}
                placeholder="e.g. Tokyo, London, Austin"
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">Sport</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSport('run')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    sport === 'run'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  Run
                </button>
                <button
                  type="button"
                  onClick={() => setSport('cycle')}
                  className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    sport === 'cycle'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <Bike className="w-3.5 h-3.5" />
                  Cycle
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Difficulty Tier
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['casual', 'tempo', 'endurance'] as DifficultyType[]).map((tier) => {
                  const spec = DIFFICULTIES[tier];
                  const km = sport === 'cycle' ? spec.cycleKm : spec.runKm;
                  return (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setDifficulty(tier)}
                      className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        difficulty === tier
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      {spec.label} ({km} km)
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={joining}
              onClick={() => void joinOrMatchSession()}
              className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <Globe className="w-4 h-4" />
              {joining ? 'Matching Athletes...' : 'Match & Enter Global Race'}
            </button>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Live Open Lobbies</span>
                <span className="text-xs text-slate-400 dark:text-slate-500">{openLobbies.length} active</span>
              </div>
              {!user ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sign in with Google or Email to view and join live global lobbies.
                </p>
              ) : !user.emailVerified ? (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  Verify your email address in Settings to view and join live global lobbies.
                </p>
              ) : openLobbies.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No open lobbies yet. Click Match above to open a new global race room!
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {openLobbies.slice(0, 5).map((lobby) => (
                    <div
                      key={lobby.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 capitalize">
                          {lobby.difficulty} {lobby.sport} · {(lobby.targetDistanceMeters / 1000).toFixed(1)} km
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lobby.participantIds.length}/{lobby.maxPlayers} athletes · {lobby.status}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void joinOrMatchSession(lobby)}
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-900 dark:bg-orange-600 text-white rounded-lg hover:bg-slate-800 dark:hover:bg-orange-700 whitespace-nowrap shrink-0"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 capitalize">
                  {sessionDoc?.difficulty ?? difficulty} {sessionDoc?.sport ?? sport} Race
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Target: {formatDistance(targetDistanceMeters)} · {mergedLeaderboard.length} Athlete(s)
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  tracker.reset();
                  setActiveSessionId(null);
                  setSessionDoc(null);
                }}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline whitespace-nowrap"
              >
                Leave Race
              </button>
            </div>

            {sessionDoc?.briefing && (
              <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 leading-relaxed">
                {sessionDoc.briefing}
              </p>
            )}

            {/* Live Global Leaderboard Track */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Live World Leaderboard
                </span>
                <span className="text-slate-400 dark:text-slate-500 font-normal">Normalized %</span>
              </div>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {mergedLeaderboard.map((p, idx) => (
                  <div
                    key={p.uid}
                    className={`p-2.5 rounded-xl border ${
                      p.uid === user?.uid
                        ? 'border-orange-300 dark:border-orange-800 bg-orange-50/50 dark:bg-orange-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        #{idx + 1} {p.displayName} ·{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">{p.cityLabel}</span>
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200 ml-2 shrink-0">
                        {formatDistance(p.distanceMeters)} ({Math.round(p.progressPct)}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-2">
                      <div
                        className={`h-full transition-all duration-300 ${
                          p.uid === user?.uid ? 'bg-orange-600' : 'bg-slate-700 dark:bg-slate-400'
                        }`}
                        style={{ width: `${Math.min(100, p.progressPct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Telemetry & Controls */}
            <div className="bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 text-white rounded-xl p-4 grid grid-cols-3 gap-3">
              <div>
                <div className="text-[11px] text-slate-400">Distance</div>
                <div className="text-base font-bold font-mono-tabular">
                  {formatDistance(tracker.distanceMeters)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Time</div>
                <div className="text-base font-bold font-mono-tabular">
                  {formatDuration(tracker.elapsedSeconds)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {(sessionDoc?.sport ?? sport) === 'cycle' ? 'Speed' : 'Pace'}
                </div>
                <div className="text-base font-bold font-mono-tabular">
                  {formatPaceOrSpeed(
                    sessionDoc?.sport ?? sport,
                    tracker.distanceMeters,
                    tracker.elapsedSeconds
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tracker.demoPacerEnabled}
                  onChange={(e) => tracker.setDemoPacerEnabled(e.target.checked)}
                  className="rounded border-slate-300 dark:border-slate-600 text-orange-600 focus:ring-orange-500"
                />
                <span>Indoor Demo Pacer</span>
              </label>
              {tracker.demoPacerEnabled && (
                <div className="flex items-center gap-1">
                  {([1, 4, 10] as const).map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      onClick={() => tracker.setDemoSpeedBoost(mult)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono-tabular ${
                        tracker.demoSpeedBoost === mult
                          ? 'bg-slate-900 dark:bg-orange-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {mult}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            {tracker.status === 'idle' && (
              <button
                type="button"
                onClick={() => void handleStartRace()}
                className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4" />
                Start My Race Leg
              </button>
            )}

            {(tracker.status === 'running' || tracker.status === 'paused') && (
              <div className="grid grid-cols-2 gap-2">
                {tracker.status === 'running' ? (
                  <button
                    type="button"
                    onClick={tracker.pause}
                    className="py-2.5 px-4 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2"
                  >
                    <Pause className="w-4 h-4" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={tracker.resume}
                    className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    Resume
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleFinishRace()}
                  className="py-2.5 px-4 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2"
                >
                  <Square className="w-4 h-4" />
                  Finish Race
                </button>
              </div>
            )}
          </>
        )}

        {errorMsg && (
          <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}
      </div>

      <div className="lg:col-span-7 min-h-[520px]">
        <MapViewport
          center={userCenter}
          sport={sessionDoc?.sport ?? sport}
          markers={markers}
          finishLine={{ position: localDestination, label: 'Your Distance Target' }}
          soloRoute={{ origin: userCenter, destination: localDestination }}
          breadcrumbPath={tracker.breadcrumbPath}
          onSoloRouteComputed={setRouteSummary}
          theme={theme}
        />
      </div>
    </div>
  );
};
