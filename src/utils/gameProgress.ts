import type { ActivityRecord, DifficultyType, SportType } from '../types';

export interface BadgeDef {
  id: string;
  name: string;
  color: string;
  accent: string;
  shape: 'shield' | 'diamond' | 'hex' | 'star' | 'compass' | 'crown' | 'wing' | 'bolt';
  requirement: string;
  unlocked: boolean;
}

export interface TrainerProgress {
  totalXp: number;
  level: number;
  rankTitle: string;
  xpIntoLevel: number;
  xpForNextLevel: number;
  levelPct: number;
  totalDistanceMeters: number;
  totalRaces: number;
  badges: BadgeDef[];
  unlockedCount: number;
}

export function getDifficultyLabel(difficulty: DifficultyType): 'Easy' | 'Medium' | 'Hard' {
  if (difficulty === 'endurance') return 'Hard';
  if (difficulty === 'tempo') return 'Medium';
  return 'Easy';
}

export function getDifficultyPointsMultiplier(difficulty: DifficultyType): number {
  if (difficulty === 'endurance') return 2.5;
  if (difficulty === 'tempo') return 1.5;
  return 1;
}

export function calculateRacePoints(
  distanceMeters: number,
  sport: SportType,
  difficulty: DifficultyType
): number {
  const km = Math.max(0, distanceMeters / 1000);
  const perKm = sport === 'cycle' ? 40 : 100;
  return Math.round(km * perKm * getDifficultyPointsMultiplier(difficulty));
}

export function calculateActivityXp(act: {
  mode: 'solo' | 'connect' | 'room';
  sport: SportType;
  difficulty: DifficultyType;
  distanceMeters: number;
  rank?: number;
}): number {
  const distXp = calculateRacePoints(act.distanceMeters, act.sport, act.difficulty);
  const modeBonus = act.mode === 'room' ? 150 : act.mode === 'connect' ? 120 : 60;
  const podiumBonus = act.rank === 1 && act.mode !== 'solo' ? 100 : 0;
  return Math.max(30, distXp + modeBonus + podiumBonus);
}

export function xpNeededForLevel(level: number): number {
  return 250 + (level - 1) * 150;
}

export function getRankTitle(level: number): string {
  if (level >= 20) return 'Grand Champion';
  if (level >= 14) return 'Horizon Captain';
  if (level >= 10) return 'City Ace';
  if (level >= 6) return 'Trail Blazer';
  if (level >= 3) return 'Route Scout';
  return 'Rookie Runner';
}

export function computeTrainerProgress(activities: ActivityRecord[]): TrainerProgress {
  const totalDistanceMeters = activities.reduce((sum, a) => sum + (a.distanceMeters || 0), 0);
  const totalRaces = activities.length;
  const totalXp = activities.reduce((sum, a) => sum + calculateActivityXp(a), 0);

  let level = 1;
  let remaining = totalXp;
  while (remaining >= xpNeededForLevel(level) && level < 99) {
    remaining -= xpNeededForLevel(level);
    level += 1;
  }
  const xpForNextLevel = xpNeededForLevel(level);
  const levelPct = Math.min(100, Math.round((remaining / xpForNextLevel) * 100));

  const hasConnect = activities.some((a) => a.mode === 'connect');
  const hasRoom = activities.some((a) => a.mode === 'room');
  const hasTempo = activities.some((a) => a.difficulty === 'tempo');
  const hasEndurance = activities.some((a) => a.difficulty === 'endurance');
  const hasWin = activities.some((a) => a.rank === 1 && a.mode !== 'solo');
  const totalKm = totalDistanceMeters / 1000;

  const badges: BadgeDef[] = [
    {
      id: 'first-stride',
      name: 'Stride',
      color: '#4F6F61',
      accent: '#B9CBBF',
      shape: 'shield',
      requirement: 'Finish 1 route',
      unlocked: totalRaces >= 1,
    },
    {
      id: 'road-scout',
      name: 'Scout',
      color: '#5F7380',
      accent: '#C4D0D7',
      shape: 'compass',
      requirement: 'Log 5 km total',
      unlocked: totalKm >= 5,
    },
    {
      id: 'link-challenger',
      name: 'Link',
      color: '#475560',
      accent: '#BAC3CA',
      shape: 'hex',
      requirement: 'Finish 1 Link Arena race',
      unlocked: hasConnect,
    },
    {
      id: 'squad-captain',
      name: 'Squad',
      color: '#6B665B',
      accent: '#CBC7BD',
      shape: 'diamond',
      requirement: 'Complete 1 Squad Room',
      unlocked: hasRoom,
    },
    {
      id: 'tempo-badge',
      name: 'Tempo',
      color: '#596B63',
      accent: '#C0CCC6',
      shape: 'bolt',
      requirement: 'Clear a Tempo route',
      unlocked: hasTempo,
    },
    {
      id: 'endurance-badge',
      name: 'Endure',
      color: '#4C565E',
      accent: '#BDC4C9',
      shape: 'wing',
      requirement: 'Clear an Endurance route',
      unlocked: hasEndurance,
    },
    {
      id: 'podium-crown',
      name: 'Apex',
      color: '#343A3F',
      accent: '#B4B9BD',
      shape: 'crown',
      requirement: 'Place #1 in Link or Squad',
      unlocked: hasWin,
    },
    {
      id: 'horizon-runner',
      name: 'Horizon',
      color: '#4B6B6B',
      accent: '#B8CBCB',
      shape: 'star',
      requirement: 'Log 25 km total',
      unlocked: totalKm >= 25,
    },
  ];

  return {
    totalXp,
    level,
    rankTitle: getRankTitle(level),
    xpIntoLevel: remaining,
    xpForNextLevel,
    levelPct,
    totalDistanceMeters,
    totalRaces,
    badges,
    unlockedCount: badges.filter((b) => b.unlocked).length,
  };
}
