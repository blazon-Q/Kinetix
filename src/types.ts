export type SportType = 'run' | 'cycle';
export type DifficultyType = 'casual' | 'tempo' | 'endurance';
export type GameMode = 'solo' | 'connect' | 'room' | 'history' | 'settings';
export type ThemeMode = 'light' | 'dark';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface DifficultySpec {
  id: DifficultyType;
  label: string;
  description: string;
  runKm: number;
  cycleKm: number;
}

export const DIFFICULTIES: Record<DifficultyType, DifficultySpec> = {
  casual: {
    id: 'casual',
    label: 'Casual',
    description: 'Accessible warm-up pace on flat local roads',
    runKm: 2,
    cycleKm: 5,
  },
  tempo: {
    id: 'tempo',
    label: 'Tempo',
    description: 'Steady threshold effort across neighborhood loops',
    runKm: 5,
    cycleKm: 15,
  },
  endurance: {
    id: 'endurance',
    label: 'Endurance',
    description: 'Long-haul challenge for serious distance athletes',
    runKm: 10,
    cycleKm: 30,
  },
};

export function getTargetDistanceMeters(sport: SportType, difficulty: DifficultyType): number {
  const spec = DIFFICULTIES[difficulty];
  return (sport === 'cycle' ? spec.cycleKm : spec.runKm) * 1000;
}

export interface ActivityRecord {
  id: string;
  userId: string;
  mode: 'solo' | 'connect' | 'room';
  sport: SportType;
  difficulty: DifficultyType;
  title: string;
  distanceMeters: number;
  durationSeconds: number;
  avgPaceSecPerKm: number;
  finishLineLabel?: string;
  rank?: number;
  playerCount?: number;
  createdAt?: unknown;
}

export interface ConnectSessionRecord {
  id: string;
  hostId: string;
  sport: SportType;
  difficulty: DifficultyType;
  targetDistanceMeters: number;
  status: 'waiting' | 'active' | 'finished';
  maxPlayers: number;
  participantIds: string[];
  briefing?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConnectParticipantRecord {
  uid: string;
  displayName: string;
  cityLabel: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  progressPct: number;
  finished: boolean;
  updatedAt?: unknown;
}

export interface PrivateRoomRecord {
  id: string;
  roomCode: string;
  joinProof: string;
  lastJoinProof?: string;
  hostId: string;
  name: string;
  sport: SportType;
  difficulty: DifficultyType;
  scheduledTime: string;
  status: 'lobby' | 'active' | 'finished';
  finishLineLat?: number;
  finishLineLng?: number;
  finishLineName?: string;
  finishLineRationale?: string;
  memberIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomMemberRecord {
  uid: string;
  displayName: string;
  homeLat: number;
  homeLng: number;
  homeLabel: string;
  currentLat: number;
  currentLng: number;
  distanceMeters: number;
  routeDistanceMeters?: number;
  progressPct: number;
  ready: boolean;
  finished: boolean;
  updatedAt?: unknown;
}

export interface LiveParticipantState {
  uid: string;
  displayName: string;
  cityLabel: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  progressPct: number;
  paceSecPerKm: number;
  speedKmh: number;
  difficulty?: DifficultyType;
  points?: number;
  finished: boolean;
  updatedAt: number;
}

export interface RouteSummary {
  memberId: string;
  distanceMeters: number;
  durationMillis: number;
  path: LatLng[];
}
