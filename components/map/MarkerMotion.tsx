import { createContext, useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { StyleSheet, View, type ImageLoadEventData, type NativeSyntheticEvent } from 'react-native';
import { Portal, PortalHost } from '@gorhom/portal';
import { MARKER_MORPH_FRAME, MARKER_MORPH_IMAGES } from '@/constants/markerMorphImages';
import type { NaverMapMarkerOverlayProps, NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import Animated, { cancelAnimation, Easing, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export type Marker = NaverMapMarkerOverlayProps;
type Coordinate = Pick<Marker, 'latitude' | 'longitude'>;
export type MarkerScreenPoint = { x: number; y: number };

type MarkerMotionController = {
  hostName: string;
  watchCamera: (stop: () => void) => () => void;
  project: (point: Coordinate) => Promise<MarkerScreenPoint | null>;
};

export const MarkerMotionContext = createContext<MarkerMotionController | null>(null);

export function useMapMarkerMotion(map: RefObject<Pick<NaverMapViewRef, 'coordinateToScreen'> | null>) {
  const hostName = useId();
  return useMemo(() => {
    let moving = false;
    let revision = 0;
    let projectionMap: Pick<NaverMapViewRef, 'coordinateToScreen'> | null = null;
    let pendingProjection = Promise.resolve<MarkerScreenPoint | null>(null);
    const listeners = new Set<() => void>();
    const controller: MarkerMotionController = {
      hostName,
      watchCamera(stop) {
        listeners.add(stop);
        return () => { listeners.delete(stop); };
      },
      async project(point) {
        const view = map.current;
        if (moving || !view) return null;
        if (view !== projectionMap) {
          projectionMap = view;
          pendingProjection = Promise.resolve(null);
        }
        const request = revision;
        // SDK 브리지가 변환 응답 콜백을 하나만 보관한다.
        const projection = pendingProjection.then(async () => {
          if (request !== revision || view !== map.current) return null;
          const screen = await view.coordinateToScreen(point);
          if (request !== revision || view !== map.current || !screen?.isValid ||
            !Number.isFinite(screen.screenX) || !Number.isFinite(screen.screenY)) return null;
          return { x: screen.screenX, y: screen.screenY };
        });
        pendingProjection = projection.catch(() => null);
        return projection;
      },
    };
    return {
      controller,
      cameraChanged() {
        moving = true;
        revision++;
        listeners.forEach(stop => stop());
      },
      cameraIdle() { moving = false; },
      layoutChanged() {
        revision++;
        listeners.forEach(stop => stop());
      },
    };
  }, [hostName, map]);
}

export function MarkerMotionHost({ name, onLayout }: { name: string; onLayout?: () => void }) {
  return (
    <View pointerEvents="none" onLayout={onLayout} style={StyleSheet.absoluteFill}>
      <PortalHost name={name} />
    </View>
  );
}

export type MarkerGlyph = { source: number; width: number; height: number; anchor: MarkerScreenPoint };
export function markerGlyph(marker: Marker | null): MarkerGlyph | null {
  if (typeof marker?.image !== 'number' || !marker.width || !marker.height) return null;
  return { source: marker.image, width: marker.width, height: marker.height, anchor: marker.anchor ?? { x: 0.5, y: 1 } };
}

export const MARKER_TRANSITION_MS = 140;
const FRAME = MARKER_MORPH_FRAME;

export type MarkerMotion = {
  hostName: string;
  point: MarkerScreenPoint;
  from: MarkerGlyph;
  to: MarkerGlyph;
  reverse: boolean;
  selected?: boolean;
  onBegin: () => void;
  onFinish: (selected?: boolean) => void;
  onError: () => void;
};

export function MarkerMotionSprite({ motion }: { motion: MarkerMotion }) {
  const frameRequest = useRef<number | null>(null);
  const loaded = useRef(false);
  const progress = useSharedValue(0);
  const { from, to, reverse, point, selected, onBegin, onFinish, onError } = motion;
  const visible = useSharedValue(selected === undefined);
  const [ready, setReady] = useState(false);
  const circle = reverse ? to : from;
  const pin = reverse ? from : to;
  const strip = MARKER_MORPH_IMAGES[`${circle.source}:${pin.source}:${pin.width}`];

  useEffect(() => {
    if (!strip) onError();
    return () => {
      if (frameRequest.current !== null) cancelAnimationFrame(frameRequest.current);
    };
  }, [strip, onError]);

  useEffect(() => {
    if (!ready || selected === undefined) return;
    onBegin();
    const target = selected !== reverse ? 1 : 0;
    frameRequest.current = requestAnimationFrame(() => {
      frameRequest.current = requestAnimationFrame(() => {
        progress.value = withTiming(target, {
          duration: MARKER_TRANSITION_MS,
          easing: Easing.inOut(Easing.quad),
          reduceMotion: ReduceMotion.System,
        }, finished => { if (finished) runOnJS(onFinish)(selected); });
      });
    });
    return () => {
      if (frameRequest.current !== null) cancelAnimationFrame(frameRequest.current);
      cancelAnimation(progress);
    };
  }, [onBegin, onFinish, progress, ready, reverse, selected]);

  const start = ({ nativeEvent: { source } }: NativeSyntheticEvent<ImageLoadEventData>) => {
    if (loaded.current) return;
    loaded.current = true;
    // RN은 누락된 이미지도 투명한 1px 대체 이미지로 로드됐다고 알린다.
    if (source.width <= 1 || source.height <= 1) { onError(); return; }
    if (selected !== undefined) {
      frameRequest.current = requestAnimationFrame(() => {
        visible.value = true;
        frameRequest.current = requestAnimationFrame(() => setReady(true));
      });
      return;
    }
    onBegin();
    frameRequest.current = requestAnimationFrame(() => {
      frameRequest.current = requestAnimationFrame(() => {
        progress.value = withTiming(1, {
          duration: MARKER_TRANSITION_MS,
          easing: Easing.inOut(Easing.quad),
          reduceMotion: ReduceMotion.System,
        }, finished => { if (finished) runOnJS(onFinish)(); });
      });
    });
  };

  const animatedStyle = useAnimatedStyle(() => {
    const index = Math.round(progress.value * (FRAME.count - 1));
    const cell = reverse ? FRAME.count - 1 - index : index;
    return { transform: [{ translateX: -cell * FRAME.width }], opacity: visible.value ? strip?.opacity : 0 };
  });

  if (!strip) return null;
  const { width, height, x, y } = FRAME;
  const initialCell = reverse ? FRAME.count - 1 : 0;

  return (
    <Portal hostName={motion.hostName}>
      <View style={{ position: 'absolute', left: point.x - x, top: point.y - y, width, height, overflow: 'hidden' }}>
        <Animated.Image source={strip.source} resizeMode="stretch" fadeDuration={0} accessible={false}
          onLoad={start} onError={onError} style={[
            { width: width * FRAME.count, height, transform: [{ translateX: -initialCell * FRAME.width }] },
            animatedStyle,
          ]} />
      </View>
    </Portal>
  );
}

export function PoiMarkerSprite({ hostName, point, glyph, visible, onHidden, onError }: {
  hostName: string;
  point: MarkerScreenPoint;
  glyph: MarkerGlyph;
  visible: boolean;
  onHidden: () => void;
  onError: () => void;
}) {
  const [ready, setReady] = useState(false);
  const progress = useSharedValue(0);
  const { width, height, source } = glyph;

  useEffect(() => {
    if (!ready) {
      if (!visible) onHidden();
      return;
    }
    progress.value = withTiming(visible ? 1 : 0, {
      duration: MARKER_TRANSITION_MS,
      easing: Easing.inOut(Easing.quad),
      reduceMotion: ReduceMotion.System,
    }, finished => { if (finished && !visible) runOnJS(onHidden)(); });
    return () => cancelAnimation(progress);
  }, [ready, visible, progress, onHidden]);

  const style = useAnimatedStyle(() => {
    const scale = 0.65 + 0.35 * progress.value;
    return { opacity: progress.value, transform: [{ translateY: (1 - scale) * height / 2 }, { scale }] };
  });

  return (
    <Portal hostName={hostName}>
      <Animated.Image accessible={false} source={source} resizeMode="stretch" fadeDuration={0}
        onLoad={({ nativeEvent }) => {
          if (nativeEvent.source.width <= 1 || nativeEvent.source.height <= 1) onError();
          else setReady(true);
        }} onError={onError} style={[
          { position: 'absolute', left: point.x - width / 2, top: point.y - height, width, height, opacity: 0 },
          style,
        ]} />
    </Portal>
  );
}
