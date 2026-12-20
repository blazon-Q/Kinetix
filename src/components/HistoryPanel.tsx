import React from 'react';
import { Trash2 } from 'lucide-react';
import type { ActivityRecord } from '../types';
import { calculateActivityXp, computeTrainerProgress } from '../utils/gameProgress';
import { formatDistance, formatDuration, formatPaceOrSpeed } from '../utils/geo';
import { BadgeGlyph } from './BadgeGlyph';

interface HistoryPanelProps {
  trainerName: string;
  activities: ActivityRecord[];
  loading: boolean;
  onDelete: (id: string) => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  trainerName,
  activities,
  loading,
  onDelete,
}) => {
  const progress = computeTrainerProgress(activities);
  const totalSeconds = activities.reduce((sum, a) => sum + a.durationSeconds, 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 space-y-6">
      {/* Trainer Card */}
      <section className="kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] overflow-hidden">
        <div className="bg-[#232629] dark:bg-[#111417] text-[#faf9f5] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#232629] dark:border-[#4b535c]">
          <div>
            <div className="text-[11px] font-display text-[#9dbab0]">
              ▸ Trainer Card · {progress.rankTitle}
            </div>
            <h1 className="text-xl font-bold font-display mt-1">{trainerName}</h1>
          </div>
          <div className="flex items-center gap-6 text-sm">
            <div>
              <div className="text-[11px] text-[#9fa7ae]">Level</div>
              <div className="text-lg font-bold font-display text-[#9dbab0]">
                Lv.{progress.level}
              </div>
            </div>
            <div className="h-8 w-0.5 bg-[#444c54]" />
            <div>
              <div className="text-[11px] text-[#9fa7ae]">Badges</div>
              <div className="text-lg font-bold font-display text-[#faf9f5]">
                {progress.unlockedCount}/8
              </div>
            </div>
            <div className="h-8 w-0.5 bg-[#444c54]" />
            <div>
              <div className="text-[11px] text-[#9fa7ae]">XP</div>
              <div className="text-lg font-bold font-mono-tabular text-[#faf9f5]">
                {progress.totalXp}
              </div>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Segmented XP Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-mono-tabular font-semibold text-[#4e555b] dark:text-[#b2b9c0]">
              <span>Next Level (Lv.{progress.level + 1})</span>
              <span>
                {progress.xpIntoLevel} / {progress.xpForNextLevel} XP
              </span>
            </div>
            <div className="h-4 bg-[#e4e2da] dark:bg-[#252a2f] border-2 border-[#232629] dark:border-[#4b535c] overflow-hidden">
              <div
                className="h-full bg-[#4f6f61] dark:bg-[#7ea392] kx-gauge-fill transition-all duration-300"
                style={{ width: `${progress.levelPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-3 border-t-2 border-[#232629]/15 dark:border-[#4b535c] text-xs sm:text-sm">
            <div>
              <div className="text-xs text-[#5c636a] dark:text-[#98a0a8]">Distance Logged</div>
              <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#232629] dark:text-[#ecebe4]">
                {formatDistance(progress.totalDistanceMeters)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#5c636a] dark:text-[#98a0a8]">Active Time</div>
              <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#232629] dark:text-[#ecebe4]">
                {formatDuration(totalSeconds)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#5c636a] dark:text-[#98a0a8]">Routes Cleared</div>
              <div className="text-base sm:text-lg font-bold font-mono-tabular text-[#232629] dark:text-[#ecebe4]">
                {progress.totalRaces}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8-Slot Pixel Badge Case */}
      <section className="kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] p-5 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#232629] dark:text-[#ecebe4] font-display">
              Route Badge Case
            </h2>
            <p className="text-xs text-[#5c636a] dark:text-[#98a0a8] mt-0.5">
              Unlock all 8 pixel badges across Solo Route, Link Arena, and Squad Rooms.
            </p>
          </div>
          <span className="text-xs font-mono-tabular font-bold text-[#232629] dark:text-[#ecebe4] shrink-0">
            {progress.unlockedCount} / 8
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {progress.badges.map((badge) => (
            <div
              key={badge.id}
              className={`border-2 p-3 flex flex-col items-center text-center gap-1.5 rounded-[2px] transition-colors ${
                badge.unlocked
                  ? 'bg-[#e9eeea] dark:bg-[#222d29] border-[#4f6f61] dark:border-[#7ea392]'
                  : 'bg-[#f3f2ed] dark:bg-[#252a2f] border-[#232629]/20 dark:border-[#3c434a]'
              }`}
            >
              <BadgeGlyph badge={badge} size={44} />
              <div className="text-[11px] font-display font-bold text-[#232629] dark:text-[#ecebe4]">
                {badge.name}
              </div>
              <div className="text-[11px] text-[#5c636a] dark:text-[#98a0a8] leading-tight">
                {badge.unlocked ? 'Earned' : badge.requirement}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Route Adventure Log */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#232629] dark:text-[#ecebe4] font-display">
          Route Log
        </h2>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 bg-[#faf9f5] dark:bg-[#1c2024] border-2 border-[#232629]/20 dark:border-[#4b535c] animate-pulse"
              />
            ))}
          </div>
        ) : activities.length === 0 ? (
          <div className="kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] p-10 text-center space-y-2">
            <h3 className="text-sm font-display font-bold text-[#232629] dark:text-[#ecebe4]">
              No routes cleared yet
            </h3>
            <p className="text-sm text-[#5c636a] dark:text-[#98a0a8] max-w-md mx-auto">
              Finish a Solo Route, Link Arena race, or Squad Room convergence to earn XP and unlock
              your first badge.
            </p>
          </div>
        ) : (
          <div className="kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] divide-y-2 divide-[#232629]/15 dark:divide-[#343b42] overflow-hidden">
            {activities.map((act) => {
              const xp = calculateActivityXp(act);
              const modeLabel =
                act.mode === 'room'
                  ? 'Squad Room'
                  : act.mode === 'connect'
                    ? 'Link Arena'
                    : 'Solo Route';
              return (
                <div
                  key={act.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#efeee7] dark:hover:bg-[#23282d] transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="font-bold text-[#232629] dark:text-[#ecebe4] truncate">
                      {act.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#5c636a] dark:text-[#98a0a8]">
                      <span>{modeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{act.sport}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{act.difficulty}</span>
                      {act.finishLineLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[200px]">
                            Finish: {act.finishLineLabel}
                          </span>
                        </>
                      )}
                      {act.rank && act.playerCount && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            Rank #{act.rank} of {act.playerCount}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-5 shrink-0">
                    <div className="text-right">
                      <div className="text-[11px] text-[#4f6f61] dark:text-[#8eb3a2] font-semibold">
                        XP
                      </div>
                      <div className="text-sm font-bold text-[#4f6f61] dark:text-[#8eb3a2] font-mono-tabular">
                        +{xp}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-[#5c636a] dark:text-[#98a0a8]">Distance</div>
                      <div className="text-sm font-bold text-[#232629] dark:text-[#ecebe4] font-mono-tabular">
                        {formatDistance(act.distanceMeters)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-[#5c636a] dark:text-[#98a0a8]">Time</div>
                      <div className="text-sm font-bold text-[#232629] dark:text-[#ecebe4] font-mono-tabular">
                        {formatDuration(act.durationSeconds)}
                      </div>
                    </div>
                    <div className="text-right hidden sm:block">
                      <div className="text-[11px] text-[#5c636a] dark:text-[#98a0a8]">
                        {act.sport === 'cycle' ? 'Speed' : 'Pace'}
                      </div>
                      <div className="text-sm font-bold text-[#232629] dark:text-[#ecebe4] font-mono-tabular">
                        {formatPaceOrSpeed(act.sport, act.distanceMeters, act.durationSeconds)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDelete(act.id)}
                      aria-label="Delete route entry"
                      className="p-2 text-[#737b83] hover:text-[#232629] dark:hover:text-[#ecebe4] hover:bg-[#e4e2da] dark:hover:bg-[#31383f] rounded-[2px] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
