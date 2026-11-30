import { useLayoutEffect, useRef, useState } from 'react';
import { NaverMapMarkerOverlay, type NaverMapMarkerOverlayProps } from '@mj-studio/react-native-naver-map';
import { useReducedMotion } from 'react-native-reanimated';

const TRANSITION_MS = 150;

function usePinProgress(selected: boolean, initiallySelected = selected) {
  const reduceMotion = useReducedMotion();
  const [progress, setProgress] = useState(initiallySelected ? 1 : 0);
  const currentProgress = useRef(progress);

  useLayoutEffect(() => {
    const target = selected ? 1 : 0;
    const from = currentProgress.current;
    if (from === target) return;
    if (reduceMotion) {
      currentProgress.current = target;
      setProgress(target);
      return;
    }

    let startedAt: number | undefined;
    let frame = requestAnimationFrame(step);
    function step(timestamp: number) {
      startedAt ??= timestamp;
      const elapsed = Math.min(1, (timestamp - startedAt) / TRANSITION_MS);
      const eased = elapsed * elapsed * (3 - 2 * elapsed);
      const next = from + (target - from) * eased;
      currentProgress.current = next;
      setProgress(next);
      if (elapsed < 1) frame = requestAnimationFrame(step);
    }

    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, selected]);

  return reduceMotion ? Number(selected) : progress;
}

type Marker = NaverMapMarkerOverlayProps;

function pinAnchor(progress: number) {
  return { x: 0.5, y: 0.73 + 0.27 * progress };
}

export default function PlaceMarkerTransition({ circle, pin, selected }: {
  circle: Marker;
  pin: Marker;
  selected: boolean;
}) {
  const progress = usePinProgress(selected);
  return (
    <>
      {progress < 1 && <NaverMapMarkerOverlay {...circle} alpha={1 - progress}
        caption={progress < 0.5 || !circle.caption ? circle.caption : { ...circle.caption, text: '' }} />}
      {progress > 0 && <NaverMapMarkerOverlay {...pin} alpha={progress}
        anchor={pinAnchor(progress)}
        caption={progress >= 0.5 || !pin.caption ? pin.caption : { ...pin.caption, text: '' }} />}
    </>
  );
}

// 지도 SDK 기본 POI는 앱이 원형 레이어를 제어할 수 없다. 선택 핀만 좌표에서 떠오른다.
export function SelectedPoiMarker({ marker }: { marker: Marker | null }) {
  const previous = useRef<Marker | null>(null);
  useLayoutEffect(() => {
    if (marker) previous.current = marker;
  }, [marker]);

  const pin = marker ?? previous.current;
  if (!pin) return null;
  return <PoiPin key={`${pin.latitude}:${pin.longitude}`} marker={pin} selected={!!marker} />;
}

function PoiPin({ marker, selected }: { marker: Marker; selected: boolean }) {
  const progress = usePinProgress(selected, false);
  if (progress === 0) return null;
  return <NaverMapMarkerOverlay {...marker} alpha={progress} anchor={pinAnchor(progress)} />;
}
