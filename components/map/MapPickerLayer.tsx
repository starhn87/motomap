import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

// 이미 열린 모달 안에서 지도 선택을 모달처럼 아래에서 올린다. iOS에서 모달을 겹치면 함께 닫을 수 없다(SEARCH-043).
export default function MapPickerLayer({ visible, height, children }: { visible: boolean; height: number; children: ReactNode }) {
  const [mounted, setMounted] = useState(visible);
  const offset = useSharedValue(height);
  useEffect(() => {
    if (visible) setMounted(true);
    offset.value = withTiming(visible ? 0 : height, {
      duration: 320, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System,
    }, (finished) => { if (finished && !visible) runOnJS(setMounted)(false); });
  }, [height, offset, visible]);
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));
  if (!visible && !mounted) return null;
  return <Animated.View accessibilityViewIsModal style={[StyleSheet.absoluteFill, slide]}>{children}</Animated.View>;
}
