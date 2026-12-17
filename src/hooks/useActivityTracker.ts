import { useCallback, useEffect, useRef, useState } from 'react';
import type { LatLng, SportType } from '../types';
import { haversineMeters, interpolateAlongPath } from '../utils/geo';

export type TrackerStatus = 'idle' | 'running' | 'paused' | 'finished';

interface UseActivityTrackerOptions {
  origin: LatLng;
  sport: SportType;
  targetDistanceMeters: number;
  routePath: LatLng[];
}

export function useActivityTracker({
  origin,
  sport,
  targetDistanceMeters,
  routePath,
}: UseActivityTrackerOptions) {
  const [status, setStatus] = useState<TrackerStatus>('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [currentPosition, setCurrentPosition] = useState<LatLng>(origin);
  const [breadcrumbPath, setBreadcrumbPath] = useState<LatLng[]>([origin]);
  const [demoPacerEnabled, setDemoPacerEnabled] = useState(false);
  const [demoSpeedBoost, setDemoSpeedBoost] = useState<1 | 4 | 10>(4);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const lastGpsRef = useRef<LatLng>(origin);
  const routePathRef = useRef<LatLng[]>(routePath);
  const distanceRef = useRef(0);

  useEffect(() => {
    routePathRef.current = routePath;
  }, [routePath]);

  useEffect(() => {
    if (status === 'idle') {
      setCurrentPosition(origin);
      setBreadcrumbPath([origin]);
      lastGpsRef.current = origin;
    }
  }, [origin.lat, origin.lng, status]);

  // 1-second clock while running
  useEffect(() => {
    if (status !== 'running') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  // Real browser GPS watchPosition OR Demo Pacer along route
  useEffect(() => {
    if (status !== 'running') return;

    if (demoPacerEnabled) {
      // Realistic base speed: Run ~3.1 m/s (~11.1 km/h), Cycle ~6.8 m/s (~24.5 km/h)
      const baseMetersPerSec = sport === 'cycle' ? 6.8 : 3.1;
      const stepMeters = baseMetersPerSec * demoSpeedBoost;

      const simTimer = window.setInterval(() => {
        const nextDist = distanceRef.current + stepMeters;
        distanceRef.current = nextDist;
        setDistanceMeters(nextDist);

        const activePath = routePathRef.current;
        if (activePath.length >= 2) {
          const pt = interpolateAlongPath(activePath, nextDist);
          setCurrentPosition(pt);
          setBreadcrumbPath((prev) => {
            const last = prev[prev.length - 1];
            if (!last || haversineMeters(last, pt) > 4) {
              return [...prev.slice(-300), pt];
            }
            return prev;
          });
        }
      }, 1000);

      return () => window.clearInterval(simTimer);
    }

    if (!('geolocation' in navigator)) {
      setGpsError('Geolocation is not supported in this browser. Enable Demo Pacer to test.');
      return;
    }

    setGpsError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextPt: LatLng = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const delta = haversineMeters(lastGpsRef.current, nextPt);
        // Filter GPS jitter < 3m or unrealistic jumps > 150m/s
        if (delta >= 3 && delta < 250) {
          lastGpsRef.current = nextPt;
          const nextDist = distanceRef.current + delta;
          distanceRef.current = nextDist;
          setDistanceMeters(nextDist);
          setCurrentPosition(nextPt);
          setBreadcrumbPath((prev) => [...prev.slice(-400), nextPt]);
        }
      },
      (err) => {
        setGpsError(err.message || 'Location permission denied. Use Demo Pacer for indoor testing.');
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [status, demoPacerEnabled, demoSpeedBoost, sport]);

  const start = useCallback(() => {
    distanceRef.current = 0;
    setElapsedSeconds(0);
    setDistanceMeters(0);
    setCurrentPosition(origin);
    setBreadcrumbPath([origin]);
    lastGpsRef.current = origin;
    setStatus('running');
  }, [origin]);

  const pause = useCallback(() => setStatus('paused'), []);
  const resume = useCallback(() => setStatus('running'), []);
  const finish = useCallback(() => setStatus('finished'), []);

  const reset = useCallback(() => {
    distanceRef.current = 0;
    setElapsedSeconds(0);
    setDistanceMeters(0);
    setCurrentPosition(origin);
    setBreadcrumbPath([origin]);
    lastGpsRef.current = origin;
    setGpsError(null);
    setStatus('idle');
  }, [origin]);

  const progressPct =
    targetDistanceMeters > 0
      ? Math.min(100, (distanceMeters / targetDistanceMeters) * 100)
      : 0;

  return {
    status,
    elapsedSeconds,
    distanceMeters,
    progressPct,
    currentPosition,
    breadcrumbPath,
    demoPacerEnabled,
    setDemoPacerEnabled,
    demoSpeedBoost,
    setDemoSpeedBoost,
    gpsError,
    start,
    pause,
    resume,
    finish,
    reset,
  };
}
