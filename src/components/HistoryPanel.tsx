import React from 'react';
import { Trash2 } from 'lucide-react';
import type { ActivityRecord } from '../types';
import { formatDistance, formatDuration, formatPaceOrSpeed } from '../utils/geo';

interface HistoryPanelProps {
  activities: ActivityRecord[];
  loading: boolean;
  onDelete: (id: string) => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  activities,
  loading,
  onDelete,
}) => {
  const totalMeters = activities.reduce((sum, a) => sum + a.distanceMeters, 0);
  const totalSeconds = activities.reduce((sum, a) => sum + a.durationSeconds, 0);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
            Activity Log
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Completed solo runs, global connect races, and friend room convergences.
          </p>
        </div>
        <div className="flex items-center gap-6 text-sm">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Total Distance</div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono-tabular">
              {formatDistance(totalMeters)}
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Moving Time</div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono-tabular">
              {formatDuration(totalSeconds)}
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 dark:bg-slate-800" />
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Sessions</div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono-tabular">
              {activities.length}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse"
            />
          ))}
        </div>
      ) : activities.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No activities recorded yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Complete a Solo workout, Global Connect race, or Private Room run to see your splits and progress logged here.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {activities.map((act) => (
            <div
              key={act.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {act.title}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="capitalize">{act.mode} Mode</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{act.sport}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{act.difficulty}</span>
                  {act.finishLineLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[220px]">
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

              <div className="flex items-center gap-6 shrink-0">
                <div className="text-right">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Distance</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
                    {formatDistance(act.distanceMeters)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500 dark:text-slate-400">Time</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
                    {formatDuration(act.durationSeconds)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {act.sport === 'cycle' ? 'Avg Speed' : 'Avg Pace'}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
                    {formatPaceOrSpeed(act.sport, act.distanceMeters, act.durationSeconds)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDelete(act.id)}
                  aria-label="Delete activity"
                  className="p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
