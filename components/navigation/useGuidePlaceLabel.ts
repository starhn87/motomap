import { useEffect, useRef, useState } from 'react';

const LABEL_INTERVAL_MS = 5000;

export function useGuidePlaceLabel(goalName?: string, currentName?: string, enabled = false) {
  const goal = goalName?.trim() || '목적지';
  const name = currentName?.trim();
  const location = name && name !== '현재 위치' ? name : '';
  const latestLocation = useRef(location);
  const [shownLocation, setShownLocation] = useState('');
  const canSchedule = enabled && (!!shownLocation || !!location);

  useEffect(() => {
    latestLocation.current = location;
  }, [location]);

  useEffect(() => {
    if (!enabled) {
      setShownLocation('');
      return;
    }
    if (!canSchedule) return;
    // 위치가 갱신되거나 잠시 비어도 이미 표시한 이름은 이번 5초 동안 유지한다.
    const timer = setTimeout(() => {
      setShownLocation(shownLocation ? '' : latestLocation.current);
    }, LABEL_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [canSchedule, enabled, shownLocation]);

  return enabled && shownLocation
    ? { place: shownLocation, destination: false }
    : { place: goal, destination: true };
}
