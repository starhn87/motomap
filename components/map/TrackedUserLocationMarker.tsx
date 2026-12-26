import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { UserLocationMarker } from '@/components/map/UserLocationMarker';
import { useUserLocation, type HomeStartup } from '@/hooks/useUserLocation';
import { markerHeadingMotion, markerPositionMotion, type TrackingStatus } from '@/lib/userLocationTracking';
import { useMapStore } from '@/stores/useMapStore';

function useMarkerTransition<T>(
  target: T | null,
  enabled: boolean,
  duration: number,
  interpolate: (from: T, to: T) => ((progress: number) => T) | null,
) {
  const [displayed, setDisplayed] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    const motion = enabled && from !== null && target !== null ? interpolate(from, target) : null;
    if (!motion) {
      current.current = target;
      setDisplayed(target);
      return;
    }
    let frame: number;
    const started = performance.now();
    const draw = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / duration));
      const next = progress === 1 ? target : motion(1 - (1 - progress) ** 2);
      current.current = next;
      setDisplayed(next);
      if (progress < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [target, enabled, duration, interpolate]);

  return enabled ? displayed ?? target : target;
}

const MapLocationContext = createContext({ heading: 0, tracking: false });

// 센서 수명은 지도 준비와 분리하고 방향 갱신은 위치 마커에만 전달한다.
export function MapLocationTracking({ enabled, retry, homeStartup, statusRef, children }: {
  enabled: boolean;
  retry: number;
  homeStartup?: HomeStartup;
  statusRef?: { current: TrackingStatus };
  children: ReactNode;
}) {
  const location = useUserLocation(enabled, true, retry, homeStartup, undefined, statusRef);
  return <MapLocationContext.Provider value={location}>{children}</MapLocationContext.Provider>;
}

export function TrackedUserLocationMarker({ isHome }: { isHome: boolean }) {
  const userLocation = useMapStore((state) => state.userLocation);
  const { heading, tracking } = useContext(MapLocationContext);
  const reduceMotion = useReducedMotion();
  const animate = Platform.OS === 'android' && isHome && tracking && !reduceMotion;
  const position = useMarkerTransition(userLocation, animate, 320, markerPositionMotion);
  const direction = useMarkerTransition(heading, animate, 240, markerHeadingMotion);

  if (!userLocation || !position) return null;

  return (
    <UserLocationMarker
      latitude={position.latitude}
      longitude={position.longitude}
      heading={direction ?? heading}
    />
  );
}
