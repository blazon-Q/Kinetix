import React, { useEffect, useRef } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import type { LatLng, RouteSummary, SportType, ThemeMode } from '../types';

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
  roomRoutes?: RoomRouteLeg[];
  breadcrumbPath?: LatLng[];
  pickModeActive?: boolean;
  onMapClick?: (coords: LatLng) => void;
  onSoloRouteComputed?: (summary: RouteSummary) => void;
  onRoomRoutesComputed?: (summaries: Record<string, RouteSummary>) => void;
  onRouteError?: (message: string | null) => void;
}

const ROUTE_COLORS = ['#EA580C', '#2563EB', '#059669', '#7C3AED', '#DB2777', '#0891B2'];

function checkQuotaError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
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
  roomRoutes?: RoomRouteLeg[];
  breadcrumbPath?: LatLng[];
  onSoloRouteComputed?: (summary: RouteSummary) => void;
  onRoomRoutesComputed?: (summaries: Record<string, RouteSummary>) => void;
  onRouteError?: (message: string | null) => void;
}> = ({
  sport,
  soloRoute,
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

  const activeRequestKey = roomKey || soloKey;

  useEffect(() => {
    if (!activeRequestKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      return;
    }

    if (!map || !routesLib) return;
    if (lastFetchedKeyRef.current === activeRequestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    lastFetchedKeyRef.current = activeRequestKey;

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
            onErrorRef.current?.('No drivable/walkable route found for this path.');
          }
        }
      } catch (err: unknown) {
        if (cancelled) return;
        checkQuotaError(err);
        console.error('Route computation failed:', err);
        onErrorRef.current?.('Unable to load route directions right now.');
      }
    };

    void runCompute();

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, activeRequestKey, travelMode]);

  // Render live GPS breadcrumb trail without re-fetching routes
  useEffect(() => {
    if (!map) return;
    if (!breadcrumbPath || breadcrumbPath.length < 2) {
      breadcrumbRef.current?.setMap(null);
      return;
    }
    if (!breadcrumbRef.current) {
      breadcrumbRef.current = new google.maps.Polyline({
        strokeColor: '#EA580C',
        strokeOpacity: 1,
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
  roomRoutes,
  breadcrumbPath,
  pickModeActive,
  onMapClick,
  onSoloRouteComputed,
  onRoomRoutesComputed,
  onRouteError,
}) => {
  return (
    <div className="relative w-full h-full min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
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
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-white shadow-md border border-white/80 whitespace-nowrap"
                style={{ backgroundColor: m.color }}
              >
                {m.label} (Home)
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div
                  className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-white shadow-md border border-white/90 whitespace-nowrap"
                  style={{ backgroundColor: m.isCurrentUser ? '#EA580C' : m.color }}
                >
                  {m.label}
                  {m.progressPct !== undefined ? ` · ${Math.round(m.progressPct)}%` : ''}
                </div>
                <div
                  className="w-3 h-3 rounded-full border-2 border-white shadow mt-0.5"
                  style={{ backgroundColor: m.isCurrentUser ? '#EA580C' : m.color }}
                />
              </div>
            )}
          </AdvancedMarker>
        ))}

        {finishLine && (
          <AdvancedMarker position={finishLine.position} title={finishLine.label}>
            <Pin
              background="#0F172A"
              borderColor="#FFFFFF"
              glyphColor="#F97316"
              scale={1.25}
              glyphText="★"
            />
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
