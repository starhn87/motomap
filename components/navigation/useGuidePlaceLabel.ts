import { useEffect, useRef, useState } from 'react';

const LABEL_INTERVAL_MS = 5000;

/** 안내 중에는 목적지와 지금 있는 곳을 번갈아, 도착 뒤에는 지금 있는 곳만 보여준다. 이름을 모르면 목적지를 쓴다. */
export function useGuidePlaceLabel(goalName?: string, currentName?: string, enabled = false, arrived = false) {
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

  const shown = arrived ? location : enabled ? shownLocation : '';
  return shown
    ? { place: shown, destination: false }
    : { place: goal, destination: true };
}
