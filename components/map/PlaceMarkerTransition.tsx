import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';
import { useReducedMotion } from 'react-native-reanimated';

import { markerGlyph, MarkerMotionContext, MarkerMotionSprite, PoiMarkerSprite, type Marker, type MarkerGlyph, type MarkerMotion, type MarkerScreenPoint } from './MarkerMotion';

const PIN_ANCHOR = { x: 0.5, y: 1 };
const CIRCLE_ANCHOR = { x: 0.5, y: 0.5 };
const BLANK_ICON = require('@/assets/images/markers/blank.png');
const NATIVE_ICON_SETTLE_MS = 64;

function useMarkerSelection(key: string, marker: Marker) {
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
    const samePoint = marker.latitude === display.marker.latitude && marker.longitude === display.marker.longitude;

    // 카메라 이동이나 빠른 재선택에는 화면 좌표의 임시 이미지를 남기지 않는다.
    if (!controller || reduceMotion || !samePoint || !from || !to) {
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
    void controller.project({ latitude: marker.latitude, longitude: marker.longitude }).then(screen => {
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

  return { native: replaceIcon ? { ...native, image: BLANK_ICON } : native, sprite };
}

function MarkerSelection({ selection, marker }: { selection: string; marker: Marker }) {
  const { native, sprite } = useMarkerSelection(selection, marker);
  return (
    <>
      {native && <NaverMapMarkerOverlay {...native} />}
      {sprite && <MarkerMotionSprite key={selection} motion={sprite} />}
    </>
  );
}

export default function PlaceMarkerTransition({ circle, pin, selected }: {
  circle: Marker & { height: number };
  pin: Marker & { height: number };
  selected: boolean;
}) {
  const shape = selected ? pin : circle;
  const circleAnchor = circle.anchor ?? CIRCLE_ANCHOR;
  // 원형과 핀의 아래쪽 끝을 맞추면 핀이 위로 펼쳐져도 기존 캡션 간격이 유지된다.
  const bottom = circle.height * (1 - circleAnchor.y);
  const marker = {
    ...shape,
    anchor: selected ? { x: circleAnchor.x, y: 1 - bottom / pin.height } : circleAnchor,
    caption: circle.caption ?? pin.caption,
    isHideCollidedCaptions: circle.isHideCollidedCaptions,
  };
  // iOS는 같은 지도 마커에서 아이콘을 교체해 화면 이미지와의 표시 전환을 피한다.
  if (Platform.OS === 'ios') {
    const needsCollisionMarker = selected && circle.isHideCollidedSymbols;
    return (
      <>
        <NaverMapMarkerOverlay {...marker}
          isHideCollidedSymbols={needsCollisionMarker ? false : marker.isHideCollidedSymbols} />
        {/* 선택 상태에서도 기본 심벌과의 충돌 범위는 원형 크기로 유지한다. */}
        {needsCollisionMarker && (
          <NaverMapMarkerOverlay
            latitude={circle.latitude}
            longitude={circle.longitude}
            width={circle.width}
            height={circle.height}
            anchor={circleAnchor}
            globalZIndex={circle.globalZIndex}
            zIndex={circle.zIndex}
            image={BLANK_ICON}
            isHideCollidedSymbols
            isForceShowIcon
          />
        )}
      </>
    );
  }
  return <MarkerSelection selection={selected ? 'pin' : 'circle'} marker={marker} />;
}

type PoiPlacement = { key: string; point: MarkerScreenPoint | null; glyph: MarkerGlyph };

// 지도 정지 상태에서는 선택·유지·해제 모두 화면의 같은 이미지에서 처리한다.
export function SelectedPoiMarker({ marker }: { marker: Marker | null }) {
  const controller = useContext(MarkerMotionContext);
  const reduceMotion = useReducedMotion();
  const [placement, setPlacement] = useState<PoiPlacement | null>(null);
  const glyph = marker?.caption ? null : markerGlyph(marker);
  const key = marker && glyph ? `${marker.latitude}:${marker.longitude}:${glyph.source}` : null;
  const animated = !!controller && !reduceMotion && (!marker || !!glyph);
  const selection = useRef(key);
  const discard = useCallback(() => {
    if (!selection.current) setPlacement(null);
  }, []);
  const useNative = useCallback(() => {
    setPlacement(current => current?.point ? { ...current, point: null } : current);
  }, []);

  useLayoutEffect(() => {
    selection.current = key;
    if (!animated || !controller) { setPlacement(null); return; }
    if (!key || !marker || !glyph) {
      return placement?.point ? controller.watchCamera(discard) : undefined;
    }

    setPlacement(current => current?.key === key ? current : null);
    let active = true;
    const fallBack = () => {
      if (!active) return;
      active = false;
      clearTimeout(timeout);
      unsubscribe();
      setPlacement({ key, point: null, glyph });
    };
    const unsubscribe = controller.watchCamera(fallBack);
    const timeout = setTimeout(fallBack, 400);
    void controller.project(marker).then(point => {
      if (!active) return;
      if (!point) { fallBack(); return; }
      clearTimeout(timeout);
      setPlacement({ key, point, glyph });
    }).catch(fallBack);
    return () => {
      active = false;
      clearTimeout(timeout);
      unsubscribe();
    };
    // 같은 장소의 주소 갱신이 화면 투영을 다시 만들지 않게 한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animated, controller, discard, key]);

  const view = animated && placement && (!marker || placement.key === key) ? placement : null;
  const native = marker && (!animated || (view && !view.point)) ? marker : null;
  return (
    <>
      {native && <NaverMapMarkerOverlay {...native} anchor={PIN_ANCHOR} />}
      {controller && view?.point && <PoiMarkerSprite key={view.key} hostName={controller.hostName} point={view.point}
        glyph={view.glyph} visible={!!marker} onHidden={discard} onError={marker ? useNative : discard} />}
    </>
  );
}
