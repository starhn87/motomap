import { useEffect, useRef, useState } from 'react';

const LABEL_INTERVAL_MS = 5000;

/** 안내 중에는 목적지와 지금 있는 곳을 번갈아, 도착 뒤에는 목적지 주소(없으면 이름)만 보여준다. */
export function useGuidePlaceLabel(
  goalName?: string, currentName?: string, enabled = false, arrived = false, goalAddress?: string,
) {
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

  if (!arrived && enabled && shownLocation) {
    return { place: shownLocation, destination: false, label: `현재 위치 ${shownLocation}` };
  }
  const place = (arrived && goalAddress?.trim()) || goal;
  return { place, destination: true, label: `목적지 ${place}` };
}
