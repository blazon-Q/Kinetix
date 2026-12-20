import React from 'react';
import { Award, CheckSquare } from 'lucide-react';
import type { BadgeDef } from '../utils/gameProgress';
import { BadgeGlyph } from './BadgeGlyph';
import { formatDistance, formatDuration } from '../utils/geo';

export interface RouteClearedSummary {
  title: string;
  distanceMeters: number;
  durationSeconds: number;
  xpEarned: number;
  points?: number;
  outcome?: 'won' | 'lost';
  rank?: number;
  playerCount?: number;
  newBadges: BadgeDef[];
  leveledUpTo?: number;
}

interface VictoryBannerProps {
  summary: RouteClearedSummary | null;
  onDismiss: () => void;
}

export const VictoryBanner: React.FC<VictoryBannerProps> = ({ summary, onDismiss }) => {
  if (!summary) return null;

  const isLost = summary.outcome === 'lost';
  const headerTag =
    summary.outcome === 'won'
      ? `▸ Victory — You Won${summary.rank && summary.playerCount ? ` (#${summary.rank} of ${summary.playerCount})` : ''}`
      : summary.outcome === 'lost'
        ? `▸ Finished — You Lost${summary.rank && summary.playerCount ? ` (#${summary.rank} of ${summary.playerCount})` : ''}`
        : '▸ Route Cleared';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14171a]/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
    >
      <div className="w-full max-w-md kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#7ea392] overflow-hidden">
        <div
          className={`px-6 py-4 border-b-2 border-[#232629] dark:border-[#4b535c] flex items-center justify-between gap-3 ${
            isLost
              ? 'bg-[#383d42] dark:bg-[#1b1f23] text-[#ecebe4]'
              : 'bg-[#232629] dark:bg-[#111417] text-[#faf9f5]'
          }`}
        >
          <div>
            <div className="text-[11px] font-display text-[#9dbab0]">{headerTag}</div>
            <h2 id="victory-title" className="text-lg font-bold font-display mt-0.5">
              {summary.title}
            </h2>
          </div>
          <CheckSquare className="w-7 h-7 text-[#9dbab0] shrink-0" />
        </div>

        <div className="p-6 space-y-5">
          <div className={`grid gap-3 text-center ${summary.points !== undefined ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
            <div className="bg-[#f3f2ed] dark:bg-[#252a2f] border-2 border-[#232629]/25 dark:border-[#4b535c] rounded-[2px] p-3">
              <div className="text-[11px] font-medium text-[#5c636a] dark:text-[#98a0a8]">
                Distance
              </div>
              <div className="text-sm font-bold font-mono-tabular text-[#232629] dark:text-[#ecebe4]">
                {formatDistance(summary.distanceMeters)}
              </div>
            </div>
            <div className="bg-[#f3f2ed] dark:bg-[#252a2f] border-2 border-[#232629]/25 dark:border-[#4b535c] rounded-[2px] p-3">
              <div className="text-[11px] font-medium text-[#5c636a] dark:text-[#98a0a8]">Time</div>
              <div className="text-sm font-bold font-mono-tabular text-[#232629] dark:text-[#ecebe4]">
                {formatDuration(summary.durationSeconds)}
              </div>
            </div>
            {summary.points !== undefined && (
              <div className="bg-[#f3f2ed] dark:bg-[#252a2f] border-2 border-[#232629]/40 dark:border-[#7ea392] rounded-[2px] p-3">
                <div className="text-[11px] font-semibold text-[#4f6f61] dark:text-[#9dbab0]">
                  Points
                </div>
                <div className="text-sm font-bold font-mono-tabular text-[#232629] dark:text-[#ecebe4]">
                  {summary.points}
                </div>
              </div>
            )}
            <div className="bg-[#e9eeea] dark:bg-[#222d29] border-2 border-[#4f6f61] dark:border-[#7ea392] rounded-[2px] p-3">
              <div className="text-[11px] font-semibold text-[#3f5a4e] dark:text-[#9dbab0]">
                XP Earned
              </div>
              <div className="text-sm font-bold font-mono-tabular text-[#232629] dark:text-[#ecebe4]">
                +{summary.xpEarned}
              </div>
            </div>
          </div>

          {summary.leveledUpTo && (
            <div className="flex items-center gap-3 bg-[#e9eeea] dark:bg-[#222d29] border-2 border-[#4f6f61] dark:border-[#7ea392] px-4 py-3 text-xs font-display font-bold text-[#232629] dark:text-[#ecebe4] rounded-[2px]">
              <Award className="w-5 h-5 text-[#4f6f61] dark:text-[#9dbab0] shrink-0" />
              <span>Level Up! Reached Lv.{summary.leveledUpTo}</span>
            </div>
          )}

          {summary.newBadges.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-display font-bold text-[#232629] dark:text-[#ecebe4]">
                New Badge Unlocked
              </div>
              <div className="flex flex-wrap gap-3">
                {summary.newBadges.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center gap-2.5 bg-[#f3f2ed] dark:bg-[#252a2f] border-2 border-[#232629]/30 dark:border-[#4b535c] px-3 py-2 rounded-[2px]"
                  >
                    <BadgeGlyph badge={b} size={34} />
                    <div>
                      <div className="text-xs font-display font-bold text-[#232629] dark:text-[#ecebe4]">
                        {b.name}
                      </div>
                      <div className="text-[11px] text-[#5c636a] dark:text-[#98a0a8]">
                        {b.requirement}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onDismiss}
            className="kx-btn w-full py-3 px-4 bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold"
          >
            ▸ Continue
          </button>
        </div>
      </div>
    </div>
  );
};
