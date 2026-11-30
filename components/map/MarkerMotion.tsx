import { createContext, useEffect, useId, useMemo, useState, type RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { Portal, PortalHost } from '@gorhom/portal';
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

const TRANSITION_HALF_MS = 70;
const SWAP_PROGRESS = 0.5;

export type MarkerMotion = {
  hostName: string;
  point: Point;
  from: Glyph | null;
  to: Glyph | null;
  onSwap: () => void;
  onFinish: () => void;
  onError: () => void;
};

export function MarkerMotionSprite({ motion }: { motion: MarkerMotion }) {
  const [loaded, setLoaded] = useState(0);
  const progress = useSharedValue(0);
  const { from, to, point, onSwap, onFinish, onError } = motion;
  const expected = (from ? 1 : 0) | (to ? 2 : 0);

  useEffect(() => {
    if (loaded !== expected) return;
    const timing = {
      duration: TRANSITION_HALF_MS,
      easing: Easing.inOut(Easing.quad),
      reduceMotion: ReduceMotion.System,
    };
    // 두 이미지가 모두 온전히 그려진 시점에 지도 마커를 한 번만 교체한다.
    progress.value = withTiming(SWAP_PROGRESS, timing, finished => {
      if (!finished) return;
      runOnJS(onSwap)();
      progress.value = withTiming(1, timing, done => { if (done) runOnJS(onFinish)(); });
    });
  }, [loaded, expected, progress, onSwap, onFinish]);

  const outgoing = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, SWAP_PROGRESS, 1], [1, 1, 0]),
    transform: [{ scale: interpolate(progress.value, [0, SWAP_PROGRESS, 1], [1, 1, 0.91]) }],
  }));
  const incoming = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, SWAP_PROGRESS, 1], [0, 1, 1]),
    transform: [
      { translateY: interpolate(progress.value, [0, SWAP_PROGRESS, 1], [3, 0, 0]) },
      { scale: interpolate(progress.value, [0, SWAP_PROGRESS, 1], [0.92, 1, 1]) },
    ],
  }));
  const position = ({ width, height, anchor }: Glyph) => ({
    position: 'absolute' as const,
    width,
    height,
    left: point.x - width * anchor.x,
    top: point.y - height * anchor.y,
  });

  return (
    <Portal hostName={motion.hostName}>
      {from && <Animated.Image source={from.source} resizeMode="stretch" accessible={false}
        onLoad={() => setLoaded(value => value | 1)} onError={onError} style={[position(from), outgoing]} />}
      {to && <Animated.Image source={to.source} resizeMode="stretch" accessible={false}
        onLoad={() => setLoaded(value => value | 2)} onError={onError} style={[position(to), incoming]} />}
    </Portal>
  );
}
