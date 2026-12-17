import React, { useCallback, useMemo, useState } from 'react';
import { Bike, Footprints, LocateFixed, Pause, Play, RotateCcw, Square } from 'lucide-react';
import {
  DIFFICULTIES,
  getTargetDistanceMeters,
  type DifficultyType,
  type LatLng,
  type RouteSummary,
  type SportType,
  type ThemeMode,
} from '../types';
import { useActivityTracker } from '../hooks/useActivityTracker';
import {
  formatDistance,
  formatDuration,
  formatPaceOrSpeed,
  offsetCoordinate,
} from '../utils/geo';
import { MapViewport, type MapRunnerMarker } from './MapViewport';
import { PlaceSearchInput } from './PlaceSearchInput';

interface SoloTrackerPanelProps {
  userCenter: LatLng;
  isSignedIn: boolean;
  onLocateUser: () => void;
  onSaveActivity: (payload: {
    mode: 'solo';
    sport: SportType;
    difficulty: DifficultyType;
    title: string;
    distanceMeters: number;
    durationSeconds: number;
    finishLineLabel?: string;
  }) => Promise<void>;
  onRequireSignIn: () => void;
  theme?: ThemeMode;
}

export const SoloTrackerPanel: React.FC<SoloTrackerPanelProps> = ({
  userCenter,
  isSignedIn,
  onLocateUser,
  onSaveActivity,
  onRequireSignIn,
  theme = 'light',
}) => {
  const [sport, setSport] = useState<SportType>('run');
  const [difficulty, setDifficulty] = useState<DifficultyType>('casual');
  const [bearingDeg, setBearingDeg] = useState(45);
  const [customFinish, setCustomFinish] = useState<{ coords: LatLng; label: string } | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [pickMode, setPickMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const targetDistanceMeters = getTargetDistanceMeters(sport, difficulty);

  const destination = useMemo(() => {
    if (customFinish) return customFinish.coords;
    // Offset point ~85% of target straight-line distance so road distance matches target closely
    return offsetCoordinate(userCenter, targetDistanceMeters * 0.85, bearingDeg);
  }, [customFinish, userCenter, targetDistanceMeters, bearingDeg]);

  const effectiveTargetMeters = routeSummary?.distanceMeters || targetDistanceMeters;

  const tracker = useActivityTracker({
    origin: userCenter,
    sport,
    targetDistanceMeters: effectiveTargetMeters,
    routePath: routeSummary?.path ?? [],
  });

  const handleMapClick = useCallback(
    (coords: LatLng) => {
      if (!pickMode) return;
      setCustomFinish({ coords, label: 'Custom Finish Pin' });
      setPickMode(false);
    },
    [pickMode]
  );

  const handleFinishAndSave = async () => {
    tracker.finish();
    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    setSavedBanner(null);
    try {
      await onSaveActivity({
        mode: 'solo',
        sport,
        difficulty,
        title: `Solo ${DIFFICULTIES[difficulty].label} ${sport === 'cycle' ? 'Ride' : 'Run'}`,
        distanceMeters: tracker.distanceMeters,
        durationSeconds: tracker.elapsedSeconds,
        finishLineLabel: customFinish?.label || 'Local Route Target',
      });
      setSavedBanner('Activity saved to your History.');
    } finally {
      setSaving(false);
    }
  };

  const markers: MapRunnerMarker[] = [
    {
      id: 'self',
      label: 'You',
      position: tracker.currentPosition,
      color: '#EA580C',
      isCurrentUser: true,
      progressPct: tracker.status === 'idle' ? undefined : tracker.progressPct,
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <div className="lg:col-span-4 flex flex-col gap-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Solo Tracking</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live GPS tracking with a Google Maps route matched to your difficulty.
          </p>
        </div>

        {/* Sport Selector */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">Activity</label>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              disabled={tracker.status !== 'idle'}
              onClick={() => setSport('run')}
              className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                sport === 'run'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              } disabled:opacity-60`}
            >
              <Footprints className="w-3.5 h-3.5" />
              Run
            </button>
            <button
              type="button"
              disabled={tracker.status !== 'idle'}
              onClick={() => setSport('cycle')}
              className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                sport === 'cycle'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              } disabled:opacity-60`}
            >
              <Bike className="w-3.5 h-3.5" />
              Cycle
            </button>
          </div>
        </div>

        {/* Difficulty Selector */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
            Difficulty &amp; Distance Allocation
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['casual', 'tempo', 'endurance'] as DifficultyType[]).map((tier) => {
              const spec = DIFFICULTIES[tier];
              const km = sport === 'cycle' ? spec.cycleKm : spec.runKm;
              return (
                <button
                  key={tier}
                  type="button"
                  disabled={tracker.status !== 'idle'}
                  onClick={() => setDifficulty(tier)}
                  className={`py-2 px-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    difficulty === tier
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  } disabled:opacity-60`}
                >
                  {spec.label} ({km} km)
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{DIFFICULTIES[difficulty].description}</p>
        </div>

        {/* Destination Picker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Finish Target</label>
            <div className="flex items-center gap-3 text-xs">
              <button
                type="button"
                disabled={tracker.status !== 'idle'}
                onClick={() => {
                  setCustomFinish(null);
                  setBearingDeg((b) => (b + 75) % 360);
                }}
                className="text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 font-medium whitespace-nowrap disabled:opacity-50"
              >
                Rotate Route
              </button>
              <button
                type="button"
                disabled={tracker.status !== 'idle'}
                onClick={() => setPickMode((p) => !p)}
                className="text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium underline whitespace-nowrap disabled:opacity-50"
              >
                {pickMode ? 'Cancel Pick' : 'Pick on Map'}
              </button>
            </div>
          </div>

          <PlaceSearchInput
            placeholder="Search a custom finish landmark..."
            locationBias={userCenter}
            onPlaceSelected={(coords, label) => setCustomFinish({ coords, label })}
          />

          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pt-1">
            <span>
              Planned: {formatDistance(effectiveTargetMeters)}
            </span>
            <button
              type="button"
              onClick={onLocateUser}
              className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-medium whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              Use My GPS
            </button>
          </div>
        </div>

        {/* Live Telemetry Block */}
        <div className="bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 text-white rounded-xl p-4 space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <div className="text-[11px] text-slate-400">Distance</div>
              <div className="text-lg font-bold font-mono-tabular">
                {formatDistance(tracker.distanceMeters)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">Elapsed</div>
              <div className="text-lg font-bold font-mono-tabular">
                {formatDuration(tracker.elapsedSeconds)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-400">
                {sport === 'cycle' ? 'Speed' : 'Pace'}
              </div>
              <div className="text-lg font-bold font-mono-tabular">
                {formatPaceOrSpeed(sport, tracker.distanceMeters, tracker.elapsedSeconds)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-slate-300 font-mono-tabular">
              <span>Route Progress</span>
              <span>{Math.round(tracker.progressPct)}%</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-orange-500 transition-all duration-300"
                style={{ width: `${tracker.progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="space-y-3">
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
              onClick={tracker.start}
              className="w-full py-2.5 px-4 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-4 h-4" />
              Start {sport === 'cycle' ? 'Ride' : 'Run'}
            </button>
          )}

          {(tracker.status === 'running' || tracker.status === 'paused') && (
            <div className="grid grid-cols-2 gap-2">
              {tracker.status === 'running' ? (
                <button
                  type="button"
                  onClick={tracker.pause}
                  className="py-2.5 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
                >
                  <Pause className="w-4 h-4" />
                  Pause
                </button>
              ) : (
                <button
                  type="button"
                  onClick={tracker.resume}
                  className="py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  Resume
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleFinishAndSave()}
                disabled={saving}
                className="py-2.5 px-4 bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                <Square className="w-4 h-4" />
                {saving ? 'Saving...' : 'Finish & Save'}
              </button>
            </div>
          )}

          {tracker.status === 'finished' && (
            <button
              type="button"
              onClick={tracker.reset}
              className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              New Solo Session
            </button>
          )}

          {tracker.gpsError && (
            <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
              {tracker.gpsError}
            </p>
          )}
          {routeError && (
            <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg px-3 py-2">
              {routeError}
            </p>
          )}
          {savedBanner && (
            <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
              {savedBanner}
            </p>
          )}
        </div>
      </div>

      <div className="lg:col-span-8 min-h-[520px]">
        <MapViewport
          center={userCenter}
          sport={sport}
          markers={markers}
          finishLine={{
            position: destination,
            label: customFinish?.label || 'Finish Target',
          }}
          soloRoute={{ origin: userCenter, destination }}
          breadcrumbPath={tracker.breadcrumbPath}
          pickModeActive={pickMode}
          onMapClick={handleMapClick}
          onSoloRouteComputed={setRouteSummary}
          onRouteError={setRouteError}
          theme={theme}
        />
      </div>
    </div>
  );
};
