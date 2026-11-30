import { useContext, useLayoutEffect, useState } from 'react';
import { NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';
import { useReducedMotion } from 'react-native-reanimated';

import { MARKER_MORPH_PIN_ANCHOR_Y } from '@/constants/markerMorphImages';
import { markerGlyph, MarkerMotionContext, MarkerMotionSprite, type Marker, type MarkerMotion } from './MarkerMotion';

const PIN_ANCHOR = { x: 0.5, y: 1 };
const MORPH_PIN_ANCHOR = { x: 0.5, y: MARKER_MORPH_PIN_ANCHOR_Y };
const BLANK_ICON = require('@/assets/images/markers/blank.png');
const NATIVE_ICON_SETTLE_MS = 64;

function useMarkerSelection(key: string, marker: Marker | null) {
  const controller = useContext(MarkerMotionContext);
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState({ key, marker });
  const [sprite, setSprite] = useState<MarkerMotion | null>(null);
  const [replaceIcon, setReplaceIcon] = useState(false);
  const native = !controller || reduceMotion || display.key === key ? marker : display.marker;

  useLayoutEffect(() => {
    setSprite(null);
    setReplaceIcon(false);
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
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      if (!active) return;
      active = false;
      clearTimeout(timeout);
      unsubscribe();
      clearTimeout(settleTimer);
      setDisplay(target);
      setReplaceIcon(false);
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
        reverse: key === 'circle',
        onBegin: () => { if (active) setReplaceIcon(true); },
        onFinish: () => {
          if (!active) return;
          setReplaceIcon(false);
          setDisplay(target);
          // 고주사율에서도 지도 렌더러가 최종 아이콘을 그릴 시간을 확보한다.
          settleTimer = setTimeout(stop, NATIVE_ICON_SETTLE_MS);
        },
        onError: stop,
      });
    }).catch(stop);

    return () => {
      active = false;
      clearTimeout(timeout);
      unsubscribe();
      clearTimeout(settleTimer);
    };
    // 선택이 달라지는 순간의 정적 이미지와 좌표만 사용한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, controller, reduceMotion]);

  // 지도에는 캡션과 터치 영역만 두고 움직이는 아이콘은 한 장만 보이게 한다.
  return { native: native && replaceIcon ? { ...native, image: BLANK_ICON } : native, sprite };
}

function MarkerSelection({ selection, marker }: { selection: string; marker: Marker | null }) {
  const { native, sprite } = useMarkerSelection(selection, marker);
  return (
    <>
      {native && <NaverMapMarkerOverlay {...native} />}
      {sprite && <MarkerMotionSprite key={selection} motion={sprite} />}
    </>
  );
}

// 지도 마커는 유지하고 화면 위 정적 이미지의 합성만 애니메이션한다.
export default function PlaceMarkerTransition({ circle, pin, selected }: {
  circle: Marker;
  pin: Marker;
  selected: boolean;
}) {
  const shape = selected ? pin : circle;
  const caption = circle.caption ?? pin.caption;
  // 원형 캡션도 핀 끝 아래에 두어 확대·축소할 때 글자가 움직이지 않게 한다.
  const extraOffset = (pin.height ?? 0) * (1 - MORPH_PIN_ANCHOR.y) - (circle.height ?? 0) / 2;
  return <MarkerSelection selection={selected ? 'pin' : 'circle'}
    marker={{
      ...shape,
      anchor: selected ? MORPH_PIN_ANCHOR : circle.anchor,
      caption: caption && { ...caption, offset: (caption.offset ?? 0) + (selected ? 0 : extraOffset) },
      isHideCollidedCaptions: circle.isHideCollidedCaptions,
    }} />;
}

// 기본 POI는 SDK가 그린다. 선택한 위치의 핀만 움직인다.
export function SelectedPoiMarker({ marker }: { marker: Marker | null }) {
  const selection = marker ? `${marker.latitude}:${marker.longitude}` : 'none';
  return <MarkerSelection selection={selection} marker={marker && { ...marker, anchor: PIN_ANCHOR }} />;
}
