import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  arrayUnion,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Bike,
  Check,
  Clock,
  Copy,
  Flag,
  Footprints,
  Lock,
  Pause,
  Play,
  Sparkles,
  Square,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DIFFICULTIES,
  type DifficultyType,
  type LatLng,
  type PrivateRoomRecord,
  type RoomMemberRecord,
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
  generateProofToken,
  generateRoomCode,
  sha256Hex,
} from '../utils/geo';
import { MapViewport, type MapRunnerMarker, type RoomRouteLeg } from './MapViewport';
import { PlaceSearchInput } from './PlaceSearchInput';
import { playRouteStart, playTap } from '../utils/sound';

interface FriendsRoomPanelProps {
  user: User | null;
  userCenter: LatLng;
  onRequireSignIn: () => void;
  onSaveActivity: (payload: {
    mode: 'room';
    sport: SportType;
    difficulty: DifficultyType;
    title: string;
    distanceMeters: number;
    durationSeconds: number;
    finishLineLabel?: string;
    rank?: number;
    playerCount?: number;
  }) => Promise<void>;
  theme?: ThemeMode;
}

const FRIEND_COLORS = ['#4F6F61', '#3B4854', '#6B665B', '#5F7380', '#475560', '#596B63'];

function defaultScheduledTimeValue(): string {
  const d = new Date(Date.now() + 15 * 60000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const FriendsRoomPanel: React.FC<FriendsRoomPanelProps> = ({
  user,
  userCenter,
  onRequireSignIn,
  onSaveActivity,
  theme = 'light',
}) => {
  const placesLib = useMapsLibrary('places');

  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [roomName, setRoomName] = useState('Sunday Locality Run');
  const [sport, setSport] = useState<SportType>('run');
  const [difficulty, setDifficulty] = useState<DifficultyType>('tempo');
  const [scheduledTime, setScheduledTime] = useState(defaultScheduledTimeValue);
  const [passkey, setPasskey] = useState('');

  const [joinCode, setJoinCode] = useState('');
  const [joinPasskey, setJoinPasskey] = useState('');
  const [myRooms, setMyRooms] = useState<PrivateRoomRecord[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [roomDoc, setRoomDoc] = useState<PrivateRoomRecord | null>(null);
  const [members, setMembers] = useState<RoomMemberRecord[]>([]);
  const [routeSummaries, setRouteSummaries] = useState<Record<string, RouteSummary>>({});

  const [pickHomeMode, setPickHomeMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [countdownText, setCountdownText] = useState('');

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Friend';
  const myMember = useMemo(
    () => members.find((m) => m.uid === user?.uid) ?? null,
    [members, user?.uid]
  );

  const myOrigin: LatLng = myMember
    ? { lat: myMember.homeLat, lng: myMember.homeLng }
    : userCenter;
  const myRouteSummary = user ? routeSummaries[user.uid] : undefined;

  const tracker = useActivityTracker({
    origin: myOrigin,
    sport: roomDoc?.sport ?? sport,
    targetDistanceMeters: myRouteSummary?.distanceMeters ?? 3000,
    routePath: myRouteSummary?.path ?? [],
  });

  const ws = useRaceWebSocket(
    activeRoomId ? `room:${activeRoomId}` : null,
    user?.uid ?? null,
    displayName
  );

  // Load only rooms this user belongs to (strangers' rooms are never listed or visible)
  useEffect(() => {
    if (!user || !user.emailVerified || activeRoomId) return;
    const q = query(
      collection(db, 'rooms'),
      where('memberIds', 'array-contains', user.uid),
      limit(12)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMyRooms(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PrivateRoomRecord, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'rooms')
    );
    return unsub;
  }, [user, activeRoomId]);

  // Subscribe to active private room + members
  useEffect(() => {
    if (!user || !user.emailVerified || !activeRoomId) return;
    const unsubRoom = onSnapshot(
      doc(db, 'rooms', activeRoomId),
      (snap) => {
        if (snap.exists()) {
          setRoomDoc({
            id: snap.id,
            ...(snap.data() as Omit<PrivateRoomRecord, 'id'>),
          });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `rooms/${activeRoomId}`)
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'members'), limit(12)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as RoomMemberRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${activeRoomId}/members`)
    );

    return () => {
      unsubRoom();
      unsubMembers();
    };
  }, [user, activeRoomId]);

  // Countdown to scheduled start time
  useEffect(() => {
    if (!roomDoc?.scheduledTime) {
      setCountdownText('');
      return;
    }
    const updateCountdown = () => {
      const targetMs = new Date(roomDoc.scheduledTime).getTime();
      if (Number.isNaN(targetMs)) {
        setCountdownText(roomDoc.scheduledTime);
        return;
      }
      const diffSec = Math.floor((targetMs - Date.now()) / 1000);
      if (diffSec <= 0) {
        setCountdownText('Scheduled time reached — Ready to start');
      } else {
        const hrs = Math.floor(diffSec / 3600);
        const mins = Math.floor((diffSec % 3600) / 60);
        const secs = diffSec % 60;
        setCountdownText(
          `Starts in ${hrs > 0 ? `${hrs}h ` : ''}${mins}m ${secs}s`
        );
      }
    };
    updateCountdown();
    const t = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(t);
  }, [roomDoc?.scheduledTime]);

  // Broadcast live telemetry to friends in this private room via WebSocket
  useEffect(() => {
    if (!activeRoomId || !user || tracker.status !== 'running') return;
    ws.sendTelemetry({
      uid: user.uid,
      displayName,
      cityLabel: myMember?.homeLabel || 'Home',
      lat: tracker.currentPosition.lat,
      lng: tracker.currentPosition.lng,
      distanceMeters: tracker.distanceMeters,
      progressPct: tracker.progressPct,
      paceSecPerKm: 0,
      speedKmh: 0,
      finished: tracker.progressPct >= 100,
    });
  }, [
    activeRoomId,
    user,
    displayName,
    myMember?.homeLabel,
    tracker.status,
    tracker.currentPosition.lat,
    tracker.currentPosition.lng,
    tracker.distanceMeters,
    tracker.progressPct,
    ws.sendTelemetry,
  ]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Please verify your email address in Settings before creating a private room.');
      return;
    }
    const trimmedPasskey = passkey.trim();
    if (trimmedPasskey.length < 4) {
      setErrorMsg('Enter a secret passkey (at least 4 characters) so strangers cannot join.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);

    try {
      const code = generateRoomCode(6);
      const joinProof = generateProofToken();
      const inviteKey = await sha256Hex(`${code}:${trimmedPasskey}`);

      const roomRef = await addDoc(collection(db, 'rooms'), {
        roomCode: code,
        joinProof,
        lastJoinProof: '',
        hostId: user.uid,
        name: roomName.trim().slice(0, 100) || 'Friends Locality Run',
        sport,
        difficulty,
        scheduledTime,
        status: 'lobby',
        memberIds: [user.uid],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'roomInvites', inviteKey), {
        roomId: roomRef.id,
        joinProof,
        hostId: user.uid,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'rooms', roomRef.id, 'members', user.uid), {
        uid: user.uid,
        displayName: displayName.slice(0, 80),
        homeLat: userCenter.lat,
        homeLng: userCenter.lng,
        homeLabel: 'My Home Start',
        currentLat: userCenter.lat,
        currentLng: userCenter.lng,
        distanceMeters: 0,
        progressPct: 0,
        ready: true,
        finished: false,
        updatedAt: serverTimestamp(),
      });

      setPasskey('');
      setActiveRoomId(roomRef.id);
    } catch (err) {
      setErrorMsg('Failed to create private room.');
      handleFirestoreError(err, OperationType.CREATE, 'rooms');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (!user.emailVerified) {
      setErrorMsg('Please verify your email address in Settings before joining a private room.');
      return;
    }
    const cleanCode = joinCode.trim().toUpperCase();
    const cleanPass = joinPasskey.trim();
    if (!cleanCode || !cleanPass) {
      setErrorMsg('Both Room Code and Friend Passkey are required.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);

    try {
      const inviteKey = await sha256Hex(`${cleanCode}:${cleanPass}`);
      const inviteSnap = await getDoc(doc(db, 'roomInvites', inviteKey));
      if (!inviteSnap.exists()) {
        setErrorMsg('Invalid room code or passkey. Only invited friends can enter.');
        setBusy(false);
        return;
      }

      const invite = inviteSnap.data() as { roomId: string; joinProof: string };
      await updateDoc(doc(db, 'rooms', invite.roomId), {
        memberIds: arrayUnion(user.uid),
        lastJoinProof: invite.joinProof,
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'rooms', invite.roomId, 'members', user.uid), {
        uid: user.uid,
        displayName: displayName.slice(0, 80),
        homeLat: userCenter.lat,
        homeLng: userCenter.lng,
        homeLabel: 'My Home Start',
        currentLat: userCenter.lat,
        currentLng: userCenter.lng,
        distanceMeters: 0,
        progressPct: 0,
        ready: true,
        finished: false,
        updatedAt: serverTimestamp(),
      });

      setJoinCode('');
      setJoinPasskey('');
      setActiveRoomId(invite.roomId);
    } catch (err) {
      setErrorMsg('Unable to join room. Check the code and passkey.');
      handleFirestoreError(err, OperationType.WRITE, 'rooms');
    } finally {
      setBusy(false);
    }
  };

  const updateMyHome = useCallback(
    async (coords: LatLng, label: string) => {
      if (!user || !activeRoomId) return;
      try {
        await updateDoc(doc(db, 'rooms', activeRoomId, 'members', user.uid), {
          homeLat: coords.lat,
          homeLng: coords.lng,
          homeLabel: label.slice(0, 160),
          currentLat: coords.lat,
          currentLng: coords.lng,
          updatedAt: serverTimestamp(),
        });
        setPickHomeMode(false);
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `rooms/${activeRoomId}/members/${user.uid}`
        );
      }
    },
    [user, activeRoomId]
  );

  const handleGenerateCommonFinish = async () => {
    if (!roomDoc || !user || roomDoc.hostId !== user.uid || members.length === 0) return;
    setAiLoading(true);
    setErrorMsg(null);
    try {
      const centroidLat =
        members.reduce((sum, m) => sum + m.homeLat, 0) / members.length;
      const centroidLng =
        members.reduce((sum, m) => sum + m.homeLng, 0) / members.length;

      // Ground finish line options using real Google Maps Places (New) near the friends' centroid
      let candidates: Array<{ name: string; address: string; lat: number; lng: number }> = [];
      if (placesLib) {
        try {
          const res = await placesLib.Place.searchNearby({
            fields: ['displayName', 'formattedAddress', 'location'],
            locationRestriction: {
              center: { lat: centroidLat, lng: centroidLng },
              radius: roomDoc.sport === 'cycle' ? 4000 : 2000,
            },
            includedPrimaryTypes: ['park', 'plaza', 'sports_complex', 'cafe'],
            maxResultCount: 8,
          });
          candidates = (res.places ?? [])
            .filter((p) => p.location)
            .map((p) => ({
              name: p.displayName || 'Local Landmark',
              address: p.formattedAddress || '',
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            }));
        } catch (placesErr) {
          console.warn('Places nearby lookup skipped:', placesErr);
        }
      }

      const aiRes = await fetch('/api/ai/common-finish-line', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          members: members.map((m) => ({
            displayName: m.displayName,
            homeLat: m.homeLat,
            homeLng: m.homeLng,
            homeLabel: m.homeLabel,
          })),
          sport: roomDoc.sport,
          difficulty: roomDoc.difficulty,
          candidates,
        }),
      });

      if (!aiRes.ok) {
        throw new Error('Failed to generate AI finish line.');
      }

      const data = (await aiRes.json()) as {
        finishLineName: string;
        lat: number;
        lng: number;
        rationale: string;
      };

      await updateDoc(doc(db, 'rooms', roomDoc.id), {
        finishLineLat: data.lat,
        finishLineLng: data.lng,
        finishLineName: data.finishLineName.slice(0, 160),
        finishLineRationale: data.rationale.slice(0, 400),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate AI finish line.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleStartRoomRace = async () => {
    if (!roomDoc || !user) return;
    if (roomDoc.hostId === user.uid && roomDoc.status === 'lobby') {
      try {
        await updateDoc(doc(db, 'rooms', roomDoc.id), {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomDoc.id}`);
      }
    }
    playRouteStart();
    tracker.start();
  };

  const handleFinishRoomRace = async () => {
    tracker.finish();
    if (!user || !roomDoc) return;
    try {
      await updateDoc(doc(db, 'rooms', roomDoc.id, 'members', user.uid), {
        currentLat: tracker.currentPosition.lat,
        currentLng: tracker.currentPosition.lng,
        distanceMeters: tracker.distanceMeters,
        routeDistanceMeters: myRouteSummary?.distanceMeters ?? tracker.distanceMeters,
        progressPct: Math.min(100, tracker.progressPct),
        finished: true,
        updatedAt: serverTimestamp(),
      });
      await onSaveActivity({
        mode: 'room',
        sport: roomDoc.sport,
        difficulty: roomDoc.difficulty,
        title: `${roomDoc.name} · Convergence`,
        distanceMeters: tracker.distanceMeters,
        durationSeconds: tracker.elapsedSeconds,
        finishLineLabel: roomDoc.finishLineName || 'Common Finish Line',
        playerCount: members.length,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `rooms/${roomDoc.id}/members/${user.uid}`
      );
    }
  };

  const roomRoutes: RoomRouteLeg[] = useMemo(() => {
    if (
      !roomDoc ||
      roomDoc.finishLineLat === undefined ||
      roomDoc.finishLineLng === undefined
    ) {
      return [];
    }
    const dest = { lat: roomDoc.finishLineLat, lng: roomDoc.finishLineLng };
    return members.map((m, idx) => ({
      memberId: m.uid,
      color: FRIEND_COLORS[idx % FRIEND_COLORS.length],
      origin: { lat: m.homeLat, lng: m.homeLng },
      destination: dest,
    }));
  }, [roomDoc, members]);

  const markers: MapRunnerMarker[] = useMemo(() => {
    if (!activeRoomId) return [];
    const list: MapRunnerMarker[] = [];
    members.forEach((m, idx) => {
      const color = FRIEND_COLORS[idx % FRIEND_COLORS.length];
      list.push({
        id: `home-${m.uid}`,
        label: m.displayName,
        position: { lat: m.homeLat, lng: m.homeLng },
        color,
        isHome: true,
      });

      const liveWs = ws.participants[m.uid];
      const isSelf = m.uid === user?.uid;
      if (isSelf && tracker.status !== 'idle') {
        list.push({
          id: `live-${m.uid}`,
          label: m.displayName,
          position: tracker.currentPosition,
          color: '#4F6F61',
          isCurrentUser: true,
          progressPct: tracker.progressPct,
        });
      } else if (liveWs) {
        list.push({
          id: `live-${m.uid}`,
          label: m.displayName,
          position: { lat: liveWs.lat, lng: liveWs.lng },
          color,
          progressPct: liveWs.progressPct,
        });
      }
    });
    return list;
  }, [activeRoomId, members, ws.participants, user?.uid, tracker.status, tracker.currentPosition, tracker.progressPct]);

  const mapCenter = useMemo(() => {
    if (roomDoc?.finishLineLat !== undefined && roomDoc?.finishLineLng !== undefined) {
      return { lat: roomDoc.finishLineLat, lng: roomDoc.finishLineLng };
    }
    if (myMember) {
      return { lat: myMember.homeLat, lng: myMember.homeLng };
    }
    return userCenter;
  }, [roomDoc?.finishLineLat, roomDoc?.finishLineLng, myMember, userCenter]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-5 flex flex-col gap-5 kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] p-5">
        {!activeRoomId ? (
          <>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#232629] dark:text-[#ecebe4] font-display">
                  Squad Room
                </h2>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Lock className="w-3.5 h-3.5" />
                  Passkey Locked
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trusted friends leave from their own homes at the set time and converge on one AI finish beacon.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setTab('create')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  tab === 'create'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Create Room
              </button>
              <button
                type="button"
                onClick={() => setTab('join')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  tab === 'join'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Join with Code
              </button>
            </div>

            {tab === 'create' ? (
              <form onSubmit={(e) => void handleCreateRoom(e)} className="space-y-3.5">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    Room Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      Sport
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setSport('run')}
                        className={`py-1.5 text-xs font-semibold rounded flex items-center justify-center gap-1 ${
                          sport === 'run'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Footprints className="w-3 h-3" />
                        Run
                      </button>
                      <button
                        type="button"
                        onClick={() => setSport('cycle')}
                        className={`py-1.5 text-xs font-semibold rounded flex items-center justify-center gap-1 ${
                          sport === 'cycle'
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        <Bike className="w-3 h-3" />
                        Cycle
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      Difficulty
                    </label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as DifficultyType)}
                      className="w-full px-2.5 py-2 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                    >
                      <option value="casual">Casual</option>
                      <option value="tempo">Tempo</option>
                      <option value="endurance">Endurance</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      Set Start Time
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                      Private Passkey
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      maxLength={32}
                      value={passkey}
                      onChange={(e) => setPasskey(e.target.value)}
                      placeholder="Secret for friends"
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  onClick={() => playTap()}
                  className="kx-btn w-full py-2.5 px-4 bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold disabled:opacity-60"
                >
                  {busy ? 'Creating Room...' : 'Create Squad Room'}
                </button>
              </form>
            ) : (
              <form onSubmit={(e) => void handleJoinRoom(e)} className="space-y-3.5">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    Room Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={12}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. X7K9P2"
                    className="w-full px-3 py-2 text-sm font-mono-tabular uppercase bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1">
                    Friend Passkey
                  </label>
                  <input
                    type="password"
                    required
                    value={joinPasskey}
                    onChange={(e) => setJoinPasskey(e.target.value)}
                    placeholder="Passkey shared by your friend"
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="kx-btn w-full py-2.5 px-4 bg-[#232629] hover:bg-[#383d42] dark:bg-[#4f6f61] dark:hover:bg-[#5e8272] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold disabled:opacity-60"
                >
                  {busy ? 'Verifying...' : 'Enter Private Room'}
                </button>
              </form>
            )}

            {myRooms.length > 0 && (
              <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Your Private Rooms</div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {myRooms.map((rm) => (
                    <div
                      key={rm.id}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {rm.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Code {rm.roomCode} · {rm.memberIds.length} friend(s) · {rm.sport}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveRoomId(rm.id)}
                        className="px-3 py-1.5 text-[11px] font-display font-bold bg-[#4f6f61] text-[#faf9f5] rounded-[2px] hover:bg-[#3f5a4e] whitespace-nowrap shrink-0"
                      >
                        Open
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Active Room MVP View */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {roomDoc?.name || 'Private Room'}
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="font-mono-tabular font-semibold text-slate-800 dark:text-slate-200">
                    Code: {roomDoc?.roomCode}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (roomDoc?.roomCode) {
                        void navigator.clipboard.writeText(roomDoc.roomCode);
                        setCopiedCode(true);
                        window.setTimeout(() => setCopiedCode(false), 1800);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 font-medium"
                  >
                    {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">
                    {roomDoc?.sport} · {roomDoc?.difficulty}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  tracker.reset();
                  setActiveRoomId(null);
                  setRoomDoc(null);
                }}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline whitespace-nowrap shrink-0"
              >
                Exit Room
              </button>
            </div>

            {countdownText && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2">
                <Clock className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                <span className="font-mono-tabular">{countdownText}</span>
              </div>
            )}

            {/* Step 1: Set Your Home Start Location */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Your Home Start Point
                </label>
                <button
                  type="button"
                  onClick={() => setPickHomeMode((p) => !p)}
                  className="text-xs font-medium text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 underline"
                >
                  {pickHomeMode ? 'Cancel Map Pick' : 'Pick Home on Map'}
                </button>
              </div>
              <PlaceSearchInput
                placeholder="Search your home street or landmark..."
                locationBias={myOrigin}
                onPlaceSelected={(coords, label) => void updateMyHome(coords, label)}
              />
              {myMember && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Current start: {myMember.homeLabel} ({myMember.homeLat.toFixed(4)},{' '}
                  {myMember.homeLng.toFixed(4)})
                </div>
              )}
            </div>

            {/* Step 2: Friends + AI Paths to Common Finish Line */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Friends ({members.length}/12)
                </span>
                {roomDoc?.hostId === user?.uid && (
                  <button
                    type="button"
                    disabled={aiLoading || members.length === 0}
                    onClick={() => void handleGenerateCommonFinish()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                    {aiLoading ? 'Computing AI Finish...' : 'AI Common Finish Line'}
                  </button>
                )}
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-40 overflow-y-auto">
                {members.map((m, idx) => {
                  const routeInfo = routeSummaries[m.uid];
                  const live = ws.participants[m.uid];
                  const dist =
                    m.uid === user?.uid
                      ? tracker.distanceMeters
                      : live?.distanceMeters ?? m.distanceMeters;
                  const pct =
                    m.uid === user?.uid
                      ? tracker.progressPct
                      : live?.progressPct ?? m.progressPct;
                  return (
                    <div key={m.uid} className="px-3 py-2 flex items-center justify-between gap-2 text-xs bg-white dark:bg-slate-900">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: FRIEND_COLORS[idx % FRIEND_COLORS.length],
                          }}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {m.displayName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {m.homeLabel}
                            {routeInfo
                              ? ` · Path ${formatDistance(routeInfo.distanceMeters)}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-tabular font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        {tracker.status === 'idle' && !live
                          ? m.ready
                            ? 'Ready'
                            : 'Waiting'
                          : `${formatDistance(dist)} (${Math.round(pct)}%)`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {roomDoc?.finishLineName && (
              <div className="bg-[#e9eeea] dark:bg-[#222d29] border-2 border-[#4f6f61] dark:border-[#7ea392] rounded-[2px] p-3 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-display font-bold text-[#232629] dark:text-[#ecebe4]">
                  <Flag className="w-3.5 h-3.5 text-[#4f6f61] dark:text-[#9dbab0]" />
                  Finish: {roomDoc.finishLineName}
                </div>
                {roomDoc.finishLineRationale && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-snug">
                    {roomDoc.finishLineRationale}
                  </p>
                )}
              </div>
            )}

            {/* Step 3: Live Run / Cycle Controls */}
            <div className="bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 text-white rounded-xl p-3.5 grid grid-cols-3 gap-2">
              <div>
                <div className="text-[11px] text-slate-400">Covered</div>
                <div className="text-sm font-bold font-mono-tabular">
                  {formatDistance(tracker.distanceMeters)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Elapsed</div>
                <div className="text-sm font-bold font-mono-tabular">
                  {formatDuration(tracker.elapsedSeconds)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {(roomDoc?.sport ?? sport) === 'cycle' ? 'Speed' : 'Pace'}
                </div>
                <div className="text-sm font-bold font-mono-tabular">
                  {formatPaceOrSpeed(
                    roomDoc?.sport ?? sport,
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
                          ? 'bg-[#232629] dark:bg-[#4f6f61] text-[#faf9f5]'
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
                disabled={!roomDoc?.finishLineLat}
                onClick={() => void handleStartRoomRace()}
                className="kx-btn w-full py-2.5 px-4 bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Play className="w-4 h-4" />
                {roomDoc?.finishLineLat
                  ? 'Start Convergence'
                  : 'Place AI Finish First'}
              </button>
            )}

            {(tracker.status === 'running' || tracker.status === 'paused') && (
              <div className="grid grid-cols-2 gap-2">
                {tracker.status === 'running' ? (
                  <button
                    type="button"
                    onClick={tracker.pause}
                    className="kx-btn py-2.5 px-4 bg-[#232629] hover:bg-[#383d42] border-[#232629] dark:border-[#4b535c] text-[#faf9f5] text-xs font-display font-bold flex items-center justify-center gap-2"
                  >
                    <Pause className="w-4 h-4" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={tracker.resume}
                    className="kx-btn py-2.5 px-4 bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4" />
                    Resume
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleFinishRoomRace()}
                  className="kx-btn py-2.5 px-4 bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold flex items-center justify-center gap-2"
                >
                  <Square className="w-4 h-4" />
                  Finish at Line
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
          center={mapCenter}
          sport={roomDoc?.sport ?? sport}
          markers={
            activeRoomId
              ? markers
              : [
                  {
                    id: 'preview-home',
                    label: 'Your Area',
                    position: userCenter,
                    color: '#4F6F61',
                    isHome: true,
                  },
                ]
          }
          finishLine={
            roomDoc?.finishLineLat !== undefined && roomDoc?.finishLineLng !== undefined
              ? {
                  position: { lat: roomDoc.finishLineLat, lng: roomDoc.finishLineLng },
                  label: roomDoc.finishLineName || 'Common Finish Line',
                }
              : null
          }
          roomRoutes={roomRoutes}
          breadcrumbPath={tracker.breadcrumbPath}
          pickModeActive={pickHomeMode}
          onMapClick={(coords) => {
            if (pickHomeMode) {
              void updateMyHome(coords, 'Picked Home Location');
            }
          }}
          onRoomRoutesComputed={setRouteSummaries}
          theme={theme}
        />
      </div>
    </div>
  );
};
