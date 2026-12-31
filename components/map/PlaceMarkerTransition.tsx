import { useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { Image, Platform } from 'react-native';
import { NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';
import { useReducedMotion } from 'react-native-reanimated';
import { MARKER_MORPH_IMAGES } from '@/constants/markerMorphImages';
import { getKakaoNaviCapabilities } from '@/modules/kakao-navi';

import { useMarkerAppear } from './markerAppear';
import { markerGlyph, MARKER_TRANSITION_MS, MarkerMotionContext, MarkerMotionSprite, PoiMarkerSprite, type Marker, type MarkerGlyph, type MarkerMotion, type MarkerScreenPoint } from './MarkerMotion';

const PIN_ANCHOR = { x: 0.5, y: 1 };
const CIRCLE_ANCHOR = { x: 0.5, y: 0.5 };
const BLANK_ICON = require('@/assets/images/markers/blank.png');
const NATIVE_ICON_SETTLE_MS = Platform.OS === 'android' ? 144 : 64;

// 지도 마커가 중간 그림을 직접 재생하는 빌드. 이전 빌드에서는 JS가 그림을 바꾼다.
const NATIVE_MORPH = Platform.OS === 'android' && getKakaoNaviCapabilities().bridgeVersion >= 136;

function useMarkerSelection(key: string, marker: Marker, animateSelection: boolean) {
  const controller = useContext(MarkerMotionContext);
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState({ key, marker });
  const [sprite, setSprite] = useState<MarkerMotion | null>(null);
  const [replaceIcon, setReplaceIcon] = useState(false);
  const displayed = !animateSelection || !controller || reduceMotion || display.key === key ? { key, marker } : display;

  useLayoutEffect(() => {
    setSprite(null);
    setReplaceIcon(false);
    if (display.key === key) return;
    const target = { key, marker };
    const from = markerGlyph(display.marker);
    const to = markerGlyph(marker);
    const samePoint = marker.latitude === display.marker.latitude && marker.longitude === display.marker.longitude;

    // 카메라 이동이나 빠른 재선택에는 화면 좌표의 임시 이미지를 남기지 않는다.
    if (!animateSelection || !controller || reduceMotion || !samePoint || !from || !to) {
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
          if (Platform.OS === 'android') clearTimeout(timeout);
          setReplaceIcon(false);
          setDisplay(target);
          // 지도 렌더러가 최종 아이콘을 합성하는 동안 같은 위치에 마지막 프레임을 유지한다.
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
  }, [key, controller, reduceMotion, animateSelection]);

  return { native: animateSelection && replaceIcon ? { ...displayed.marker, image: BLANK_ICON } : displayed.marker,
    showingPin: displayed.key === 'pin', sprite: animateSelection ? sprite : null };
}

function renderSymbolCollisionFootprint(circle: Marker) {
  // 선택 핀이 커져도 기본 심벌을 가리는 영역은 원형과 같아야 한다.
  return (
    <NaverMapMarkerOverlay
      latitude={circle.latitude}
      longitude={circle.longitude}
      width={circle.width}
      height={circle.height}
      anchor={circle.anchor}
      globalZIndex={circle.globalZIndex}
      zIndex={circle.zIndex}
      image={BLANK_ICON}
      isHideCollidedSymbols
      isForceShowIcon
    />
  );
}

function MarkerSelection({ selection, marker, circle, animateSelection }: {
  selection: string; marker: Marker; circle: Marker; animateSelection: boolean;
}) {
  const { native, showingPin, sprite } = useMarkerSelection(selection, marker, animateSelection);
  const needsCollisionMarker = showingPin && circle.isHideCollidedSymbols;
  return (
    <>
      <NaverMapMarkerOverlay {...native}
        isHideCollidedSymbols={needsCollisionMarker ? false : native.isHideCollidedSymbols} />
      {needsCollisionMarker && renderSymbolCollisionFootprint(circle)}
      {sprite && <MarkerMotionSprite key={selection} motion={sprite} />}
    </>
  );
}

function OnMapMarkerSelection({ circle, pin, selected, frames }: {
  circle: Marker; pin: Marker; selected: boolean; frames: readonly number[];
}) {
  const controller = useContext(MarkerMotionContext);
  const reduceMotion = useReducedMotion();
  const canAnimate = !!controller && !reduceMotion;
  const end = frames.length + 1;
  const target = selected ? end : 0;
  const [frame, setFrame] = useState(target);
  const current = useRef(frame);

  useLayoutEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (!canAnimate) {
      current.current = target;
      setFrame(target);
      return;
    }

    const duration = MARKER_TRANSITION_MS * Math.abs(target - from) / end;
    let started: number | undefined;
    let request = requestAnimationFrame(function draw(time) {
      started ??= time;
      const progress = Math.min((time - started) / duration, 1);
      const eased = progress * progress * (3 - 2 * progress);
      const next = Math.round(from + (target - from) * eased);
      if (next !== current.current) {
        current.current = next;
        setFrame(next);
      }
      if (progress < 1) request = requestAnimationFrame(draw);
    });
    return () => cancelAnimationFrame(request);
  }, [target, end, canAnimate]);

  const visibleFrame = canAnimate ? frame : target;
  const marker = visibleFrame === 0 ? circle : pin;
  const needsCollisionMarker = visibleFrame !== 0 && circle.isHideCollidedSymbols;
  return (
    <>
      <NaverMapMarkerOverlay {...marker}
        image={frames[visibleFrame - 1] ?? marker.image}
        onTap={selected ? marker.onTap : circle.onTap}
        isHideCollidedSymbols={needsCollisionMarker ? false : marker.isHideCollidedSymbols} />
      {needsCollisionMarker && renderSymbolCollisionFootprint(circle)}
    </>
  );
}

// 선택이 바뀐 렌더에서 목표만 보낸다. 크기, 이미지, 심벌 충돌 영역은 지도 마커가 그림에 맞춰 바꾼다.
function NativeMorphMarkerSelection({ circle, pin, selected, images }: {
  circle: Marker; pin: Marker & { width: number; height: number }; selected: boolean; images: string[];
}) {
  const controller = useContext(MarkerMotionContext);
  const reduceMotion = useReducedMotion();
  return (
    <NaverMapMarkerOverlay {...circle}
      onTap={selected ? pin.onTap : circle.onTap}
      morph={{
        images,
        selected,
        duration: controller && !reduceMotion ? MARKER_TRANSITION_MS : 0,
        width: pin.width,
        height: pin.height,
        anchorY: pin.anchor?.y ?? 1,
        zIndex: pin.zIndex ?? 0,
      }} />
  );
}

function IosMarkerSelection({ circle, pin, selected }: { circle: Marker; pin: Marker; selected: boolean }) {
  const controller = useContext(MarkerMotionContext);
  const reduceMotion = useReducedMotion();
  const [nativeSelected, setNativeSelected] = useState(selected);
  const [motion, setMotion] = useState<{ key: string; sprite: MarkerMotion } | null>(null);
  const [spriteOwnsIcon, setSpriteOwnsIcon] = useState(false);
  const revision = useRef(0);
  const requested = useRef(selected);
  useLayoutEffect(() => { requested.current = selected; }, [selected]);

  const circleGlyph = markerGlyph(circle);
  const pinGlyph = markerGlyph(pin);
  const key = controller && !reduceMotion && circleGlyph && pinGlyph &&
    circle.latitude === pin.latitude && circle.longitude === pin.longitude
    ? `${circle.latitude}:${circle.longitude}:${circleGlyph.source}:${pinGlyph.source}:${pinGlyph.width}`
    : null;
  const active = key && motion?.key === key ? motion : null;
  const stop = useCallback(() => {
    revision.current++;
    setNativeSelected(requested.current);
    setSpriteOwnsIcon(false);
    setMotion(null);
  }, []);

  useLayoutEffect(() => {
    if ((motion && !active) || !key || !controller) {
      stop();
      return;
    }
    if (active) return controller.watchCamera(stop);
    if (selected === nativeSelected || !circleGlyph || !pinGlyph) return;

    const id = ++revision.current;
    let current = true;
    const unsubscribe = controller.watchCamera(stop);
    const timeout = setTimeout(stop, 400);
    void controller.project(circle).then(point => {
      if (!current || revision.current !== id) return;
      if (!point) { stop(); return; }
      setMotion({
        key,
        sprite: {
          hostName: controller.hostName,
          point,
          from: nativeSelected ? pinGlyph : circleGlyph,
          to: nativeSelected ? circleGlyph : pinGlyph,
          reverse: nativeSelected,
          onBegin: () => { if (revision.current === id) setSpriteOwnsIcon(true); },
          onFinish: target => {
            if (revision.current !== id || target !== requested.current) return;
            setNativeSelected(target);
            setSpriteOwnsIcon(false);
          },
          onError: () => { if (revision.current === id) stop(); },
        },
      });
    }).catch(() => { if (current && revision.current === id) stop(); });

    return () => {
      current = false;
      clearTimeout(timeout);
      unsubscribe();
    };
    // key는 애니메이션에 쓸 좌표와 이미지 자산을 식별한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, controller, key, motion, nativeSelected, selected, stop]);

  useLayoutEffect(() => {
    if (!active || spriteOwnsIcon) return;
    // 지도 아이콘이 복원된 뒤에 마지막 모션 프레임을 거둔다.
    const timer = setTimeout(stop, nativeSelected === selected ? NATIVE_ICON_SETTLE_MS : 400);
    return () => clearTimeout(timer);
  }, [active, nativeSelected, selected, spriteOwnsIcon, stop]);

  const showPin = key && (!motion || active) ? nativeSelected : selected;
  const marker = showPin ? pin : circle;
  const needsCollisionMarker = showPin && circle.isHideCollidedSymbols;
  return (
    <>
      <NaverMapMarkerOverlay {...marker}
        image={active && spriteOwnsIcon ? BLANK_ICON : marker.image}
        isHideCollidedSymbols={needsCollisionMarker ? false : marker.isHideCollidedSymbols} />
      {needsCollisionMarker && renderSymbolCollisionFootprint(circle)}
      {active && <MarkerMotionSprite motion={{ ...active.sprite, selected }} />}
    </>
  );
}

export default function PlaceMarkerTransition({ circle, pin, selected, animateSelection = true, morphOnMap, appearId }: {
  circle: Marker & { height: number };
  pin: Marker & { width: number; height: number };
  selected: boolean;
  animateSelection?: boolean;
  morphOnMap?: boolean;
  /** 새로 생길 때 서서히 나타날 마커의 고유 이름. 없으면 바로 나타난다. */
  appearId?: string;
}) {
  const appear = useMarkerAppear(appearId, selected);
  const circleAnchor = circle.anchor ?? CIRCLE_ANCHOR;
  // 원형과 핀의 아래쪽 끝을 맞추면 핀이 위로 펼쳐져도 기존 캡션 간격이 유지된다.
  const bottom = circle.height * (1 - circleAnchor.y);
  const shared = {
    caption: circle.caption ?? pin.caption,
    isHideCollidedCaptions: circle.isHideCollidedCaptions,
    appear,
  };
  const circleMarker = { ...circle, ...shared, anchor: circleAnchor };
  const pinMarker = { ...pin, ...shared, anchor: { x: circleAnchor.x, y: 1 - bottom / pin.height } };
  if (Platform.OS === 'ios') {
    return <IosMarkerSelection circle={circleMarker} pin={pinMarker} selected={selected} />;
  }
  if (morphOnMap && typeof circle.image === 'number' && typeof pin.image === 'number') {
    const frames = MARKER_MORPH_IMAGES[`${circle.image}:${pin.image}:${pin.width}`]?.mapFrames;
    // 다운로드된 이미지는 SDK가 비동기로 읽으므로 내장 drawable일 때만 지도에서 모프한다.
    const uri = frames && Image.resolveAssetSource(frames[0])?.uri;
    if (frames && uri && !uri.includes(':')) {
      if (NATIVE_MORPH) {
        const images = [circle.image, ...frames, pin.image].map(image => Image.resolveAssetSource(image).uri);
        return <NativeMorphMarkerSelection circle={circleMarker} pin={pinMarker} selected={selected} images={images} />;
      }
      return <OnMapMarkerSelection circle={circleMarker} pin={pinMarker} selected={selected} frames={frames} />;
    }
  }
  return <MarkerSelection selection={selected ? 'pin' : 'circle'} marker={selected ? pinMarker : circleMarker}
    circle={circleMarker} animateSelection={animateSelection} />;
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
