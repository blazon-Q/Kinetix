import type { LatLng } from '../types';

export function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function interpolateAlongPath(path: LatLng[], distanceMeters: number): LatLng {
  if (path.length === 0) return { lat: 37.7749, lng: -122.4194 };
  if (path.length === 1 || distanceMeters <= 0) return path[0];

  let remaining = distanceMeters;
  for (let i = 0; i < path.length - 1; i++) {
    const start = path[i];
    const end = path[i + 1];
    const segLen = haversineMeters(start, end);
    if (segLen <= 0) continue;
    if (remaining <= segLen) {
      const ratio = remaining / segLen;
      return {
        lat: start.lat + (end.lat - start.lat) * ratio,
        lng: start.lng + (end.lng - start.lng) * ratio,
      };
    }
    remaining -= segLen;
  }
  return path[path.length - 1];
}

export function offsetCoordinate(origin: LatLng, distanceMeters: number, bearingDeg: number): LatLng {
  const R = 6371000;
  const brng = (bearingDeg * Math.PI) / 180;
  const lat1 = (origin.lat * Math.PI) / 180;
  const lng1 = (origin.lng * Math.PI) / 180;
  const d = distanceMeters / R;

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
      Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: Number(((lat2 * 180) / Math.PI).toFixed(6)),
    lng: Number(((lng2 * 180) / Math.PI).toFixed(6)),
  };
}

export function bearingDegrees(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const dLng = toRad(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function getSharedRouteRadiusMeters(sport: 'run' | 'cycle'): number {
  return sport === 'cycle' ? 5000 : 2000;
}

/**
 * Generates intermediate detour waypoints between origin and destination so all
 * difficulties share the EXACT same displacement/radius while varying turns and path shape.
 */
export function buildRouteWaypoints(
  origin: LatLng,
  destination: LatLng,
  difficulty: 'casual' | 'tempo' | 'endurance'
): LatLng[] {
  if (difficulty === 'casual') return [];
  const dist = haversineMeters(origin, destination);
  if (dist < 40) return [];
  const brng = bearingDegrees(origin, destination);

  const specs =
    difficulty === 'tempo'
      ? [
          { t: 0.34, lateralFactor: 0.22 },
          { t: 0.68, lateralFactor: -0.17 },
        ]
      : [
          { t: 0.2, lateralFactor: 0.3 },
          { t: 0.42, lateralFactor: -0.32 },
          { t: 0.64, lateralFactor: 0.32 },
          { t: 0.82, lateralFactor: -0.25 },
        ];

  return specs.map(({ t, lateralFactor }) => {
    const along = offsetCoordinate(origin, dist * t, brng);
    const perpBrng = (brng + (lateralFactor >= 0 ? 90 : -90) + 360) % 360;
    return offsetCoordinate(along, dist * Math.abs(lateralFactor), perpBrng);
  });
}

export function buildRouteOptionPath(
  origin: LatLng,
  destination: LatLng,
  difficulty: 'casual' | 'tempo' | 'endurance'
): LatLng[] {
  return [origin, ...buildRouteWaypoints(origin, destination, difficulty), destination];
}

export function computePolylineDistanceMeters(path: LatLng[]): number {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += haversineMeters(path[i], path[i + 1]);
  }
  return Math.round(total);
}

export function countSignificantTurns(path: LatLng[], thresholdDeg = 28): number {
  if (path.length < 3) return 0;
  let turns = 0;
  let prevBrng = bearingDegrees(path[0], path[1]);
  let lastTurnIdx = 0;
  for (let i = 1; i < path.length - 1; i++) {
    const segLen = haversineMeters(path[i], path[i + 1]);
    if (segLen < 12) continue;
    const nextBrng = bearingDegrees(path[i], path[i + 1]);
    const diff = Math.abs(((nextBrng - prevBrng + 540) % 360) - 180);
    if (diff >= thresholdDeg && i - lastTurnIdx >= 1) {
      turns += 1;
      lastTurnIdx = i;
      prevBrng = nextBrng;
    }
  }
  return turns;
}

export async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateRoomCode(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < length; i++) {
    result += chars[bytes[i] % chars.length];
  }
  return result;
}

export function generateProofToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatPaceOrSpeed(
  sport: 'run' | 'cycle',
  distanceMeters: number,
  durationSeconds: number
): string {
  if (distanceMeters < 10 || durationSeconds <= 0) {
    return sport === 'cycle' ? '0.0 km/h' : '--:-- /km';
  }
  if (sport === 'cycle') {
    const kmh = (distanceMeters / 1000) / (durationSeconds / 3600);
    return `${kmh.toFixed(1)} km/h`;
  }
  const secPerKm = durationSeconds / (distanceMeters / 1000);
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.floor(secPerKm % 60);
  if (mins > 59) return '--:-- /km';
  return `${mins}:${String(secs).padStart(2, '0')} /km`;
}
