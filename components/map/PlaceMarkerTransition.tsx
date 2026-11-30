import { useContext, useLayoutEffect, useState } from 'react';
import { NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';
import { useReducedMotion } from 'react-native-reanimated';

import { markerGlyph, MarkerMotionContext, MarkerMotionSprite, type Marker, type MarkerMotion } from './MarkerMotion';

const PIN_ANCHOR = { x: 0.5, y: 1 };

function useMarkerSelection(key: string, marker: Marker | null) {
  const controller = useContext(MarkerMotionContext);
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState({ key, marker });
  const [sprite, setSprite] = useState<MarkerMotion | null>(null);
  const native = !controller || reduceMotion || display.key === key ? marker : display.marker;

  useLayoutEffect(() => {
    setSprite(null);
    if (display.key === key) return;
    const target = { key, marker };
    const from = markerGlyph(display.marker);
    const to = markerGlyph(marker);
    const point = marker ?? display.marker;
    const samePoint = !marker || !display.marker ||
      (marker.latitude === display.marker.latitude && marker.longitude === display.marker.longitude);

    // 카메라 이동이나 빠른 재선택에는 화면 좌표의 임시 이미지를 남기지 않는다.
    if (!controller || reduceMotion || !samePoint || !point ||
      (display.marker && !from) || (marker && !to)) {
      setDisplay(target);
      return;
    }

    let active = true;
    let settleFrame: number | undefined;
    const stop = () => {
      if (!active) return;
      active = false;
      clearTimeout(timeout);
      unsubscribe();
      if (settleFrame !== undefined) cancelAnimationFrame(settleFrame);
      setDisplay(target);
      setSprite(null);
    };
    const unsubscribe = controller.watchCamera(stop);
    const timeout = setTimeout(stop, 400);
    void controller.project({ latitude: point.latitude, longitude: point.longitude }).then(screen => {
      if (!active) return;
      if (!screen) { stop(); return; }
      setSprite({
        hostName: controller.hostName,
        point: screen,
        from,
        to,
        onSwap: () => { if (active) setDisplay(target); },
        onFinish: () => {
          if (!active) return;
          setDisplay(target);
          // 지도에 최종 모양이 표시되는 다음 프레임까지 RN 이미지를 유지한다.
          settleFrame = requestAnimationFrame(() => { settleFrame = requestAnimationFrame(stop); });
        },
        onError: stop,
      });
    }).catch(stop);

    return () => {
      active = false;
      clearTimeout(timeout);
      unsubscribe();
      if (settleFrame !== undefined) cancelAnimationFrame(settleFrame);
    };
    // 선택이 달라지는 순간의 정적 이미지와 좌표만 사용한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, controller, reduceMotion]);

  return { native, sprite };
}

function MarkerSelection({ selection, marker }: { selection: string; marker: Marker | null }) {
  const { native, sprite } = useMarkerSelection(selection, marker);
  return (
    <>
      {native && <NaverMapMarkerOverlay {...native} />}
      {sprite && <MarkerMotionSprite motion={sprite} />}
    </>
  );
}

// 지도 마커는 유지하고 화면 위 정적 이미지의 합성만 애니메이션한다.
export default function PlaceMarkerTransition({ circle, pin, selected }: {
  circle: Marker;
  pin: Marker;
  selected: boolean;
}) {
  return <MarkerSelection selection={selected ? 'pin' : 'circle'}
    marker={selected ? { ...pin, anchor: PIN_ANCHOR } : circle} />;
}

// 기본 POI는 SDK가 그린다. 선택한 위치의 핀만 움직인다.
export function SelectedPoiMarker({ marker }: { marker: Marker | null }) {
  const selection = marker ? `${marker.latitude}:${marker.longitude}` : 'none';
  return <MarkerSelection selection={selection} marker={marker && { ...marker, anchor: PIN_ANCHOR }} />;
}
