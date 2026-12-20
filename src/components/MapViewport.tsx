import React, { useEffect, useRef } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Flag } from 'lucide-react';
import type { LatLng, RouteSummary, SportType, ThemeMode } from '../types';
import { haversineMeters } from '../utils/geo';

export interface MapRunnerMarker {
  id: string;
  label: string;
  position: LatLng;
  color: string;
  isCurrentUser?: boolean;
  isHome?: boolean;
  progressPct?: number;
}

export interface RoomRouteLeg {
  memberId: string;
  color: string;
  origin: LatLng;
  destination: LatLng;
}

interface MapViewportProps {
  center: LatLng;
  zoom?: number;
  sport: SportType;
  theme?: ThemeMode;
  markers: MapRunnerMarker[];
  finishLine?: { position: LatLng; label: string } | null;
  soloRoute?: { origin: LatLng; destination: LatLng } | null;
  selectedRoutePath?: LatLng[] | null;
  selectedRouteIsRoad?: boolean;
  roomRoutes?: RoomRouteLeg[];
  breadcrumbPath?: LatLng[];
  pickModeActive?: boolean;
  onMapClick?: (coords: LatLng) => void;
  onSoloRouteComputed?: (summary: RouteSummary) => void;
  onRoomRoutesComputed?: (summaries: Record<string, RouteSummary>) => void;
  onRouteError?: (message: string | null) => void;
}

const ROUTE_COLORS = ['#4F6F61', '#3B4854', '#6B665B', '#5F7380', '#475560', '#596B63'];

function checkMapsError(err: unknown): 'quota' | 'permission' | 'other' {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return 'quota';
  }
  if (
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('REQUEST_DENIED') ||
    msg.includes('ROUTES_COMPUTE_ROUTES') ||
    msg.includes('RefererNotAllowedMapError') ||
    msg.includes('ApiNotActivatedMapError')
  ) {
    window.dispatchEvent(
      new CustomEvent('gmp-auth-error', {
        detail: {
          code: msg.includes('RefererNotAllowedMapError')
            ? 'REFERER_NOT_ALLOWED'
            : 'ROUTES_PERMISSION_DENIED',
        },
      })
    );
    return 'permission';
  }
  return 'other';
}

function createDashedFallbackPolyline(
  map: google.maps.Map,
  path: LatLng[],
  color: string
): google.maps.Polyline {
  return new google.maps.Polyline({
    map,
    path,
    strokeColor: color,
    strokeOpacity: 0,
    icons: [
      {
        icon: {
          path: 'M 0,-1 0,1',
          strokeOpacity: 0.85,
          strokeWeight: 4,
          strokeColor: color,
          scale: 3,
        },
        offset: '0',
        repeat: '14px',
      },
    ],
  });
}

function buildFallbackSummary(
  memberId: string,
  origin: LatLng,
  destination: LatLng,
  sport: SportType
): RouteSummary {
  const dist = Math.max(50, Math.round(haversineMeters(origin, destination)));
  const speedMps = sport === 'cycle' ? 5.5 : 2.8;
  return {
    memberId,
    distanceMeters: dist,
    durationMillis: Math.round((dist / speedMps) * 1000),
    path: [origin, destination],
  };
}

function toLatLngLiteral(pt: unknown): LatLng {
  const p = pt as { lat: number | (() => number); lng: number | (() => number) };
  return {
    lat: typeof p.lat === 'function' ? p.lat() : Number(p.lat),
    lng: typeof p.lng === 'function' ? p.lng() : Number(p.lng),
  };
}

const RouteOverlayController: React.FC<{
  sport: SportType;
  soloRoute?: { origin: LatLng; destination: LatLng } | null;
  selectedRoutePath?: LatLng[] | null;
  selectedRouteIsRoad?: boolean;
  roomRoutes?: RoomRouteLeg[];
  breadcrumbPath?: LatLng[];
  onSoloRouteComputed?: (summary: RouteSummary) => void;
  onRoomRoutesComputed?: (summaries: Record<string, RouteSummary>) => void;
  onRouteError?: (message: string | null) => void;
}> = ({
  sport,
  soloRoute,
  selectedRoutePath,
  selectedRouteIsRoad,
  roomRoutes,
  breadcrumbPath,
  onSoloRouteComputed,
  onRoomRoutesComputed,
  onRouteError,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const breadcrumbRef = useRef<google.maps.Polyline | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const routesDeniedRef = useRef(false);
  const inFlightKeyRef = useRef<string | null>(null);

  const onSoloRef = useRef(onSoloRouteComputed);
  const onRoomRef = useRef(onRoomRoutesComputed);
  const onErrorRef = useRef(onRouteError);

  useEffect(() => {
    onSoloRef.current = onSoloRouteComputed;
    onRoomRef.current = onRoomRoutesComputed;
    onErrorRef.current = onRouteError;
  });

  const travelMode: google.maps.TravelModeString =
    sport === 'cycle' ? 'BICYCLING' : 'WALKING';

  // Serialize route inputs into primitive strings to prevent infinite useEffect loops
  const soloKey = soloRoute
    ? `solo:${soloRoute.origin.lat.toFixed(5)},${soloRoute.origin.lng.toFixed(5)}->${soloRoute.destination.lat.toFixed(5)},${soloRoute.destination.lng.toFixed(5)}:${travelMode}`
    : '';

  const roomKey =
    roomRoutes && roomRoutes.length > 0
      ? `room:${roomRoutes
          .map(
            (r) =>
              `${r.memberId}:${r.origin.lat.toFixed(5)},${r.origin.lng.toFixed(5)}->${r.destination.lat.toFixed(5)},${r.destination.lng.toFixed(5)}`
          )
          .join('|')}:${travelMode}`
      : '';

  const selectedKey =
    selectedRoutePath && selectedRoutePath.length >= 2
      ? `selected:${selectedRouteIsRoad ? 'road' : 'dash'}:${selectedRoutePath.length}:${selectedRoutePath[0].lat.toFixed(5)},${selectedRoutePath[0].lng.toFixed(5)}:${selectedRoutePath[Math.floor(selectedRoutePath.length / 2)].lat.toFixed(5)},${selectedRoutePath[Math.floor(selectedRoutePath.length / 2)].lng.toFixed(5)}:${selectedRoutePath[selectedRoutePath.length - 1].lat.toFixed(5)},${selectedRoutePath[selectedRoutePath.length - 1].lng.toFixed(5)}`
      : '';

  const activeRequestKey = selectedKey || roomKey || soloKey;

  useEffect(() => {
    if (!activeRequestKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      return;
    }

    if (!map) return;
    if (lastFetchedKeyRef.current === activeRequestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    if (selectedKey && selectedRoutePath && selectedRoutePath.length >= 2) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      const poly = selectedRouteIsRoad
        ? new google.maps.Polyline({
            map,
            path: selectedRoutePath,
            strokeColor: '#4F6F61',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          })
        : createDashedFallbackPolyline(map, selectedRoutePath, '#4F6F61');
      polylinesRef.current = [poly];
      const bounds = new google.maps.LatLngBounds();
      selectedRoutePath.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, 52);
      lastFetchedKeyRef.current = activeRequestKey;
      return;
    }

    const applyFallbackPreview = (reason: 'permission' | 'quota' | 'other') => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];

      if (roomRoutes && roomRoutes.length > 0) {
        const summaries: Record<string, RouteSummary> = {};
        const bounds = new google.maps.LatLngBounds();
        const created: google.maps.Polyline[] = [];
        roomRoutes.forEach((leg, i) => {
          const color = leg.color || ROUTE_COLORS[i % ROUTE_COLORS.length];
          created.push(createDashedFallbackPolyline(map, [leg.origin, leg.destination], color));
          summaries[leg.memberId] = buildFallbackSummary(
            leg.memberId,
            leg.origin,
            leg.destination,
            sport
          );
          bounds.extend(leg.origin);
          bounds.extend(leg.destination);
        });
        polylinesRef.current = created;
        map.fitBounds(bounds, 56);
        onRoomRef.current?.(summaries);
      } else if (soloRoute) {
        const line = createDashedFallbackPolyline(
          map,
          [soloRoute.origin, soloRoute.destination],
          '#4F6F61'
        );
        polylinesRef.current = [line];
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(soloRoute.origin);
        bounds.extend(soloRoute.destination);
        map.fitBounds(bounds, 48);
        onSoloRef.current?.(
          buildFallbackSummary('self', soloRoute.origin, soloRoute.destination, sport)
        );
      }

      if (reason === 'permission') {
        onErrorRef.current?.(
          'Showing direct path preview — enable Routes API on your Google Maps key for turn-by-turn roads.'
        );
      } else if (reason === 'quota') {
        onErrorRef.current?.('Showing direct path preview — Maps quota reached.');
      } else {
        onErrorRef.current?.('Showing direct path preview — road routing unavailable.');
      }
    };

    if (routesDeniedRef.current) {
      lastFetchedKeyRef.current = activeRequestKey;
      applyFallbackPreview('permission');
      return;
    }

    if (!routesLib) return;
    if (inFlightKeyRef.current === activeRequestKey) return;

    let cancelled = false;
    inFlightKeyRef.current = activeRequestKey;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    onErrorRef.current?.(null);

    const runCompute = async () => {
      try {
        if (roomRoutes && roomRoutes.length > 0) {
          const summaries: Record<string, RouteSummary> = {};
          const bounds = new google.maps.LatLngBounds();
          const createdPolylines: google.maps.Polyline[] = [];

          for (let i = 0; i < roomRoutes.length; i++) {
            const leg = roomRoutes[i];
            if (cancelled) return;
            const request: google.maps.routes.ComputeRoutesRequest = {
              origin: { lat: leg.origin.lat, lng: leg.origin.lng },
              destination: { lat: leg.destination.lat, lng: leg.destination.lng },
              travelMode,
              fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
            };
            const { routes } = await routesLib.Route.computeRoutes(request);
            if (cancelled) return;
            const primary = routes?.[0];
            if (primary) {
              const color = leg.color || ROUTE_COLORS[i % ROUTE_COLORS.length];
              const lines = primary.createPolylines();
              lines.forEach((poly) => {
                poly.setOptions({
                  strokeColor: color,
                  strokeOpacity: 0.88,
                  strokeWeight: 5,
                });
                poly.setMap(map);
                createdPolylines.push(poly);
              });
              const pathPoints: LatLng[] = (primary.path ?? []).map((pt) =>
                toLatLngLiteral(pt)
              );
              summaries[leg.memberId] = {
                memberId: leg.memberId,
                distanceMeters: primary.distanceMeters ?? 0,
                durationMillis: primary.durationMillis ?? 0,
                path: pathPoints,
              };
            }
            bounds.extend(leg.origin);
            bounds.extend(leg.destination);
          }

          if (!cancelled) {
            lastFetchedKeyRef.current = activeRequestKey;
            polylinesRef.current = createdPolylines;
            map.fitBounds(bounds, 56);
            onRoomRef.current?.(summaries);
          }
        } else if (soloRoute) {
          const request: google.maps.routes.ComputeRoutesRequest = {
            origin: { lat: soloRoute.origin.lat, lng: soloRoute.origin.lng },
            destination: { lat: soloRoute.destination.lat, lng: soloRoute.destination.lng },
            travelMode,
            fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
          };
          const { routes } = await routesLib.Route.computeRoutes(request);
          if (cancelled) return;
          lastFetchedKeyRef.current = activeRequestKey;
          const primary = routes?.[0];
          if (primary) {
            const lines = primary.createPolylines();
            lines.forEach((poly) => {
              poly.setOptions({
                strokeColor: '#2563EB',
                strokeOpacity: 0.72,
                strokeWeight: 5,
              });
              poly.setMap(map);
            });
            polylinesRef.current = lines;
            if (primary.viewport) {
              map.fitBounds(primary.viewport, 48);
            }
            const pathPoints: LatLng[] = (primary.path ?? []).map((pt) =>
              toLatLngLiteral(pt)
            );
            onSoloRef.current?.({
              memberId: 'self',
              distanceMeters: primary.distanceMeters ?? 0,
              durationMillis: primary.durationMillis ?? 0,
              path: pathPoints,
            });
          } else {
            applyFallbackPreview('other');
          }
        }
      } catch (err: unknown) {
        if (cancelled) return;
        lastFetchedKeyRef.current = activeRequestKey;
        const kind = checkMapsError(err);
        if (kind === 'permission') {
          routesDeniedRef.current = true;
        }
        console.warn('Routes API unavailable, using direct path preview:', err);
        applyFallbackPreview(kind);
      } finally {
        if (inFlightKeyRef.current === activeRequestKey) {
          inFlightKeyRef.current = null;
        }
      }
    };

    void runCompute();

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, activeRequestKey, selectedKey, selectedRoutePath, selectedRouteIsRoad, travelMode, sport]);

  // Render live GPS breadcrumb trail without re-fetching routes
  useEffect(() => {
    if (!map) return;
    if (!breadcrumbPath || breadcrumbPath.length < 2) {
      breadcrumbRef.current?.setMap(null);
      return;
    }
    if (!breadcrumbRef.current) {
      breadcrumbRef.current = new google.maps.Polyline({
        strokeColor: '#232629',
        strokeOpacity: 0.95,
        strokeWeight: 5,
        zIndex: 20,
      });
    }
    breadcrumbRef.current.setPath(breadcrumbPath);
    if (breadcrumbRef.current.getMap() !== map) {
      breadcrumbRef.current.setMap(map);
    }
  }, [map, breadcrumbPath]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      breadcrumbRef.current?.setMap(null);
      breadcrumbRef.current = null;
    };
  }, []);

  return null;
};

export const MapViewport: React.FC<MapViewportProps> = ({
  center,
  zoom = 14,
  sport,
  theme = 'light',
  markers,
  finishLine,
  soloRoute,
  selectedRoutePath,
  selectedRouteIsRoad,
  roomRoutes,
  breadcrumbPath,
  pickModeActive,
  onMapClick,
  onSoloRouteComputed,
  onRoomRoutesComputed,
  onRouteError,
}) => {
  return (
    <div className="relative w-full h-full min-h-[420px] overflow-hidden kx-card border-[#232629] dark:border-[#4b535c] bg-[#e9e7e0] dark:bg-[#1c2024]">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        colorScheme={theme === 'dark' ? 'DARK' : 'LIGHT'}
        defaultCenter={center}
        defaultZoom={zoom}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%', minHeight: '420px' }}
        onClick={(ev) => {
          if (ev.detail.latLng && onMapClick) {
            onMapClick({ lat: ev.detail.latLng.lat, lng: ev.detail.latLng.lng });
          }
        }}
      >
        <RouteOverlayController
          sport={sport}
          soloRoute={soloRoute}
          selectedRoutePath={selectedRoutePath}
          selectedRouteIsRoad={selectedRouteIsRoad}
          roomRoutes={roomRoutes}
          breadcrumbPath={breadcrumbPath}
          onSoloRouteComputed={onSoloRouteComputed}
          onRoomRoutesComputed={onRoomRoutesComputed}
          onRouteError={onRouteError}
        />

        {markers.map((m) => (
          <AdvancedMarker key={m.id} position={m.position} title={m.label}>
            {m.isHome ? (
              <div
                className="px-2 py-1 rounded-[2px] text-[10px] font-display font-bold text-[#faf9f5] border-2 border-[#232629] whitespace-nowrap shadow-[2px_2px_0_#23262980]"
                style={{ backgroundColor: m.color }}
              >
                {m.label} (Home)
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div
                  className="px-2 py-0.5 rounded-[2px] text-[10px] font-display font-bold text-[#faf9f5] border-2 border-[#232629] whitespace-nowrap shadow-[2px_2px_0_#23262980]"
                  style={{ backgroundColor: m.isCurrentUser ? '#4F6F61' : m.color }}
                >
                  {m.label}
                  {m.progressPct !== undefined ? ` · ${Math.round(m.progressPct)}%` : ''}
                </div>
                <div
                  className="w-3 h-3 rounded-[2px] border-2 border-[#faf9f5] shadow mt-0.5"
                  style={{ backgroundColor: m.isCurrentUser ? '#4F6F61' : m.color }}
                />
              </div>
            )}
          </AdvancedMarker>
        ))}

        {finishLine && (
          <AdvancedMarker position={finishLine.position} title={finishLine.label}>
            <div className="flex flex-col items-center">
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-[2px] bg-[#232629] text-[#faf9f5] text-[10px] font-display font-bold border-2 border-[#faf9f5] shadow-[2px_2px_0_#23262980] whitespace-nowrap">
                <Flag className="w-3 h-3 text-[#9dbab0] shrink-0" />
                <span>{finishLine.label}</span>
              </div>
              <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[7px] border-t-[#232629] -mt-px" />
            </div>
          </AdvancedMarker>
        )}
      </GoogleMap>

      {pickModeActive && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-xs font-medium px-3.5 py-2 rounded-lg shadow-lg pointer-events-none">
          Click anywhere on the map to set your location
        </div>
      )}
    </div>
  );
};
