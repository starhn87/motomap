import { createContext, useEffect, useId, useMemo, useRef, type RefObject } from 'react';
import { StyleSheet, View, type ImageLoadEventData, type NativeSyntheticEvent } from 'react-native';
import { Portal, PortalHost } from '@gorhom/portal';
import { MARKER_MORPH_FRAME, MARKER_MORPH_IMAGES } from '@/constants/markerMorphImages';
import type { NaverMapMarkerOverlayProps, NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import Animated, { Easing, ReduceMotion, interpolate, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export type Marker = NaverMapMarkerOverlayProps;
type Coordinate = Pick<Marker, 'latitude' | 'longitude'>;
type Point = { x: number; y: number };

type MarkerMotionController = {
  hostName: string;
  watchCamera: (stop: () => void) => () => void;
  project: (point: Coordinate) => Promise<Point | null>;
};

export const MarkerMotionContext = createContext<MarkerMotionController | null>(null);

export function useMapMarkerMotion(map: RefObject<NaverMapViewRef | null>) {
  const hostName = useId();
  return useMemo(() => {
    let moving = false;
    const listeners = new Set<() => void>();
    const controller: MarkerMotionController = {
      hostName,
      watchCamera(stop) {
        listeners.add(stop);
        return () => { listeners.delete(stop); };
      },
      async project(point) {
        if (moving) return null;
        const screen = await map.current?.coordinateToScreen(point);
        if (moving || !screen?.isValid || !Number.isFinite(screen.screenX) || !Number.isFinite(screen.screenY)) return null;
        return { x: screen.screenX, y: screen.screenY };
      },
    };
    return {
      controller,
      cameraChanged() {
        moving = true;
        listeners.forEach(stop => stop());
      },
      cameraIdle() { moving = false; },
    };
  }, [hostName, map]);
}

export function MarkerMotionHost({ name }: { name: string }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <PortalHost name={name} />
    </View>
  );
}

type Glyph = { source: number; width: number; height: number; anchor: Point };
export function markerGlyph(marker: Marker | null): Glyph | null {
  if (typeof marker?.image !== 'number' || !marker.width || !marker.height) return null;
  return { source: marker.image, width: marker.width, height: marker.height, anchor: marker.anchor ?? { x: 0.5, y: 1 } };
}

const TRANSITION_MS = 140;
const FRAME = MARKER_MORPH_FRAME;

export type MarkerMotion = {
  hostName: string;
  point: Point;
  from: Glyph | null;
  to: Glyph | null;
  onBegin: () => void;
  onFinish: () => void;
  onError: () => void;
};

export function MarkerMotionSprite({ motion }: { motion: MarkerMotion }) {
  const frameRequest = useRef<number | null>(null);
  const loaded = useRef(false);
  const progress = useSharedValue(0);
  const { from, to, point, onBegin, onFinish, onError } = motion;
  const reverse = !!from && !!to && from.anchor.y > to.anchor.y;
  const circle = reverse ? to : from;
  const pin = reverse ? from : to;
  const strip = circle && pin ? MARKER_MORPH_IMAGES[`${circle.source}:${pin.source}:${pin.width}`] : undefined;
  const glyph = to ?? from;

  useEffect(() => {
    if (from && to && !strip) onError();
    return () => {
      if (frameRequest.current !== null) cancelAnimationFrame(frameRequest.current);
    };
  }, [from, to, strip, onError]);

  const start = ({ nativeEvent: { source } }: NativeSyntheticEvent<ImageLoadEventData>) => {
    if (loaded.current) return;
    loaded.current = true;
    // RN은 누락된 이미지도 투명한 1px 대체 이미지로 로드됐다고 알린다.
    if (source.width <= 1 || source.height <= 1) { onError(); return; }
    onBegin();
    // 첫 프레임이 그려지고 지도 아이콘이 교체된 뒤 모션을 시작한다.
    frameRequest.current = requestAnimationFrame(() => {
      frameRequest.current = requestAnimationFrame(() => {
        progress.value = withTiming(1, {
          duration: TRANSITION_MS,
          easing: Easing.inOut(Easing.quad),
          reduceMotion: ReduceMotion.System,
        }, finished => { if (finished) runOnJS(onFinish)(); });
      });
    });
  };

  const animatedStyle = useAnimatedStyle(() => {
    if (strip) {
      const index = Math.round(progress.value * (FRAME.count - 1));
      const cell = reverse ? FRAME.count - 1 - index : index;
      return { transform: [{ translateX: -cell * FRAME.width }], opacity: strip.opacity };
    }
    // SDK 기본 심벌 위의 앱 핀은 한 장만 올라오고 물러난다.
    return {
      opacity: to ? progress.value : 1 - progress.value,
      transform: [{ scale: interpolate(progress.value, [0, 1], to ? [0.88, 1] : [1, 0.88]) }],
    };
  });

  if (!glyph || (from && to && !strip)) return null;
  const width = strip ? FRAME.width : glyph.width;
  const height = strip ? FRAME.height : glyph.height;
  const x = strip ? FRAME.x : glyph.width * glyph.anchor.x;
  const y = strip ? FRAME.y : glyph.height * glyph.anchor.y;
  const initialCell = reverse ? FRAME.count - 1 : 0;

  return (
    <Portal hostName={motion.hostName}>
      <View style={{ position: 'absolute', left: point.x - x, top: point.y - y, width, height, overflow: 'hidden' }}>
        <Animated.Image source={strip?.source ?? glyph.source} resizeMode="stretch" fadeDuration={0} accessible={false}
          onLoad={start} onError={onError} style={[
            { width: strip ? width * FRAME.count : width, height },
            strip ? { transform: [{ translateX: -initialCell * FRAME.width }] } : undefined,
            animatedStyle,
          ]} />
      </View>
    </Portal>
  );
}
