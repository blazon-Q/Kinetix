import React, { useEffect, useId, useMemo, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Play, X } from 'lucide-react';
import type { DifficultyType, LatLng, SportType } from '../types';
import {
  buildRouteOptionPath,
  buildRouteWaypoints,
  computePolylineDistanceMeters,
  countSignificantTurns,
  formatDistance,
  haversineMeters,
} from '../utils/geo';
import {
  getDifficultyLabel,
  getDifficultyPointsMultiplier,
} from '../utils/gameProgress';
import { playTap } from '../utils/sound';

const ROUTE_ORDER: DifficultyType[] = ['casual', 'tempo', 'endurance'];

let modalRoutesDenied = false;

export interface ChosenRouteOption {
  difficulty: DifficultyType;
  path: LatLng[];
  distanceMeters: number;
  turns: number;
  isRoadSnapped: boolean;
}

interface RouteChoiceModalProps {
  open: boolean;
  sport: SportType;
  origin: LatLng;
  destination: LatLng;
  initialDifficulty: DifficultyType;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  onConfirm: (option: ChosenRouteOption) => void;
  onClose: () => void;
}

interface ProjectionBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cosLat: number;
}

function toLatLngLiteral(pt: unknown): LatLng {
  const p = pt as { lat: number | (() => number); lng: number | (() => number) };
  return {
    lat: typeof p.lat === 'function' ? p.lat() : Number(p.lat),
    lng: typeof p.lng === 'function' ? p.lng() : Number(p.lng),
  };
}

function computeSharedBounds(paths: LatLng[][]): ProjectionBounds {
  const allPts = paths.flat();
  const avgLat =
    allPts.reduce((sum, p) => sum + p.lat, 0) / Math.max(1, allPts.length);
  const cosLat = Math.max(0.2, Math.cos((avgLat * Math.PI) / 180));

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const pt of allPts) {
    const x = pt.lng * cosLat;
    const y = -pt.lat;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return { minX, maxX, minY, maxY, cosLat };
}

function projectPoint(
  pt: LatLng,
  bounds: ProjectionBounds,
  width: number,
  height: number,
  pad: number
): { x: number; y: number } {
  const spanX = Math.max(1e-6, bounds.maxX - bounds.minX);
  const spanY = Math.max(1e-6, bounds.maxY - bounds.minY);
  const drawW = width - pad * 2;
  const drawH = height - pad * 2;
  const scale = Math.min(drawW / spanX, drawH / spanY);
  const offsetX = pad + (drawW - spanX * scale) / 2;
  const offsetY = pad + (drawH - spanY * scale) / 2;

  return {
    x: offsetX + (pt.lng * bounds.cosLat - bounds.minX) * scale,
    y: offsetY + (-pt.lat - bounds.minY) * scale,
  };
}

function buildFallbackOptions(
  origin: LatLng,
  destination: LatLng
): Record<DifficultyType, ChosenRouteOption> {
  const result = {} as Record<DifficultyType, ChosenRouteOption>;
  for (const diff of ROUTE_ORDER) {
    const path = buildRouteOptionPath(origin, destination, diff);
    result[diff] = {
      difficulty: diff,
      path,
      distanceMeters: computePolylineDistanceMeters(path),
      turns: countSignificantTurns(path),
      isRoadSnapped: false,
    };
  }
  return result;
}

const RouteSnapshotSvg: React.FC<{
  path: LatLng[];
  origin: LatLng;
  destination: LatLng;
  bounds: ProjectionBounds;
  selected: boolean;
}> = ({ path, origin, destination, bounds, selected }) => {
  const patternId = useId();
  const width = 148;
  const height = 98;
  const pad = 16;

  const projected = path.map((pt) => projectPoint(pt, bounds, width, height, pad));
  const polylinePoints = projected
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const startPt = projectPoint(origin, bounds, width, height, pad);
  const endPt = projectPoint(destination, bounds, width, height, pad);

  // Highlight intermediate turn markers when using a concise waypoint path
  const showVertices = path.length > 2 && path.length <= 10;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-[94px] rounded-[2px] border border-current/20"
      aria-hidden="true"
    >
      {/* Subtle tactical grid */}
      <defs>
        <pattern
          id={patternId}
          width="14"
          height="14"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 14 0 L 0 0 0 14"
            fill="none"
            stroke={selected ? 'rgba(250,249,245,0.12)' : 'rgba(35,38,41,0.08)'}
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect
        width={width}
        height={height}
        fill={selected ? '#3f5a4e' : 'rgba(0,0,0,0.03)'}
      />
      <rect
        width={width}
        height={height}
        fill={`url(#${patternId})`}
      />

      {/* Shared displacement / straight-line radius reference */}
      <line
        x1={startPt.x}
        y1={startPt.y}
        x2={endPt.x}
        y2={endPt.y}
        stroke={selected ? 'rgba(250,249,245,0.35)' : 'rgba(79,111,97,0.35)'}
        strokeWidth="1.5"
        strokeDasharray="3 4"
      />

      {/* Actual route path polyline */}
      <polyline
        points={polylinePoints}
        fill="none"
        stroke={selected ? '#faf9f5' : '#4f6f61'}
        strokeWidth="3.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />

      {/* Turn vertices */}
      {showVertices &&
        projected.slice(1, -1).map((pt, i) => (
          <rect
            key={i}
            x={pt.x - 2.5}
            y={pt.y - 2.5}
            width="5"
            height="5"
            fill={selected ? '#d5e0db' : '#232629'}
          />
        ))}

      {/* Start marker (square pixel dot) */}
      <rect
        x={startPt.x - 4.5}
        y={startPt.y - 4.5}
        width="9"
        height="9"
        fill={selected ? '#faf9f5' : '#4f6f61'}
        stroke={selected ? '#232629' : '#faf9f5'}
        strokeWidth="1.5"
      />

      {/* Finish marker (diamond flag) */}
      <polygon
        points={`${endPt.x},${endPt.y - 6} ${endPt.x + 6},${endPt.y} ${endPt.x},${endPt.y + 6} ${endPt.x - 6},${endPt.y}`}
        fill="#232629"
        stroke={selected ? '#faf9f5' : '#9dbab0'}
        strokeWidth="1.5"
      />
    </svg>
  );
};

export const RouteChoiceModal: React.FC<RouteChoiceModalProps> = ({
  open,
  sport,
  origin,
  destination,
  initialDifficulty,
  title = 'Choose Your Route',
  subtitle = 'Same start and finish radius — harder routes add more turns for higher points.',
  confirmLabel = 'Start',
  onConfirm,
  onClose,
}) => {
  const routesLib = useMapsLibrary('routes');
  const [selected, setSelected] = useState<DifficultyType>(initialDifficulty);
  const [options, setOptions] = useState<Record<DifficultyType, ChosenRouteOption>>(() =>
    buildFallbackOptions(origin, destination)
  );
  const [loadingRoads, setLoadingRoads] = useState(false);

  const straightLineRadius = useMemo(
    () => Math.round(haversineMeters(origin, destination)),
    [origin, destination]
  );

  const coordKey = `${sport}:${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}->${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`;

  useEffect(() => {
    if (!open) return;
    setSelected(initialDifficulty);
    setOptions(buildFallbackOptions(origin, destination));
  }, [open, initialDifficulty, coordKey]);

  // Upgrade snapshots with real Google Routes API road-snapped paths when available
  useEffect(() => {
    if (!open || !routesLib || modalRoutesDenied) return;
    let cancelled = false;
    setLoadingRoads(true);

    const travelMode: google.maps.TravelModeString =
      sport === 'cycle' ? 'BICYCLING' : 'WALKING';

    const computeAll = async () => {
      try {
        const entries = await Promise.all(
          ROUTE_ORDER.map(async (diff): Promise<[DifficultyType, ChosenRouteOption] | null> => {
            const intermediates: google.maps.routes.Waypoint[] = buildRouteWaypoints(
              origin,
              destination,
              diff
            ).map((wp) => ({
              location: { lat: wp.lat, lng: wp.lng },
              via: true,
            }));
            const request: google.maps.routes.ComputeRoutesRequest = {
              origin: { lat: origin.lat, lng: origin.lng },
              destination: { lat: destination.lat, lng: destination.lng },
              ...(intermediates.length > 0 ? { intermediates } : {}),
              travelMode,
              fields: ['path', 'distanceMeters'],
            };
            const { routes } = await routesLib.Route.computeRoutes(request);
            const primary = routes?.[0];
            if (!primary?.path || primary.path.length < 2) return null;
            const path = primary.path.map((pt) => toLatLngLiteral(pt));
            return [
              diff,
              {
                difficulty: diff,
                path,
                distanceMeters:
                  primary.distanceMeters ?? computePolylineDistanceMeters(path),
                turns: countSignificantTurns(path, 35),
                isRoadSnapped: true,
              },
            ];
          })
        );
        if (cancelled) return;
        setOptions((prev) => {
          const next = { ...prev };
          for (const entry of entries) {
            if (entry) next[entry[0]] = entry[1];
          }
          return next;
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('REQUEST_DENIED') ||
          msg.includes('ROUTES_COMPUTE_ROUTES')
        ) {
          modalRoutesDenied = true;
        }
        // Keep clean procedural route snapshots without spamming errors
      } finally {
        if (!cancelled) setLoadingRoads(false);
      }
    };

    void computeAll();
    return () => {
      cancelled = true;
    };
  }, [open, routesLib, coordKey, sport]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const sharedBounds = useMemo(
    () =>
      computeSharedBounds(
        ROUTE_ORDER.map((diff) => options[diff].path)
      ),
    [options]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14171a]/70 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="route-choice-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#7ea392] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#232629] dark:bg-[#111417] text-[#faf9f5] px-5 py-3.5 border-b-2 border-[#232629] dark:border-[#4b535c] flex items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-display text-[#9dbab0] tracking-wide uppercase">
              ▸ {sport === 'cycle' ? 'Ride' : 'Run'} · Same Radius {formatDistance(straightLineRadius)}
            </div>
            <h2
              id="route-choice-title"
              className="text-base font-bold font-display mt-0.5"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close route selector"
            className="p-1 text-[#c8cdd2] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[#5c636a] dark:text-[#98a0a8]">
            <span>{subtitle}</span>
            {loadingRoads && (
              <span className="text-[10px] font-mono-tabular whitespace-nowrap shrink-0">
                Updating roads…
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {ROUTE_ORDER.map((diff) => {
              const opt = options[diff];
              const isSelected = selected === diff;
              const label = getDifficultyLabel(diff);
              const multiplier = getDifficultyPointsMultiplier(diff);

              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => {
                    playTap();
                    setSelected(diff);
                  }}
                  aria-pressed={isSelected}
                  className={`flex flex-col gap-2 p-2 rounded-[2px] border-2 text-left transition-colors ${
                    isSelected
                      ? 'bg-[#4f6f61] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] shadow-[3px_3px_0px_#232629] dark:shadow-[3px_3px_0px_#0b0d0f]'
                      : 'bg-[#f3f2ed] dark:bg-[#252a2f] border-[#232629]/30 dark:border-[#4b535c] text-[#232629] dark:text-[#ecebe4] hover:border-[#4f6f61] dark:hover:border-[#8eb3a2]'
                  }`}
                >
                  <RouteSnapshotSvg
                    path={opt.path}
                    origin={origin}
                    destination={destination}
                    bounds={sharedBounds}
                    selected={isSelected}
                  />

                  <div className="px-0.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-display font-bold uppercase">
                        {label}
                      </span>
                      <span
                        className={`text-[10px] font-mono-tabular font-bold ${
                          isSelected
                            ? 'text-[#e9eeea]'
                            : 'text-[#4f6f61] dark:text-[#8eb3a2]'
                        }`}
                      >
                        {multiplier}×
                      </span>
                    </div>
                    <div
                      className={`text-[10px] font-mono-tabular ${
                        isSelected
                          ? 'text-[#d5e0db]'
                          : 'text-[#6a7178] dark:text-[#98a0a8]'
                      }`}
                    >
                      {formatDistance(opt.distanceMeters)} · {opt.turns}{' '}
                      {opt.turns === 1 ? 'turn' : 'turns'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="kx-btn flex-1 py-2.5 px-3 bg-[#e9e7e0] dark:bg-[#252a2f] hover:bg-[#dedbd2] dark:hover:bg-[#31383f] border-[#232629]/40 dark:border-[#4b535c] text-[#232629] dark:text-[#ecebe4] text-xs font-display font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onConfirm(options[selected])}
              className="kx-btn flex-[2] py-2.5 px-4 bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5" />
              {confirmLabel} {getDifficultyLabel(selected)} ({getDifficultyPointsMultiplier(selected)}× pts)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
