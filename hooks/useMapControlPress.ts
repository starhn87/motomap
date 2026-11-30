import { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

const EASE_OUT = Easing.out(Easing.cubic);

export function useMapControlPress() {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return {
    animatedStyle,
    onPressIn: () => {
      if (!reduceMotion) scale.value = withTiming(0.92, { duration: 100, easing: EASE_OUT });
    },
    onPressOut: () => {
      if (!reduceMotion) scale.value = withTiming(1, { duration: 130, easing: EASE_OUT });
    },
  };
}
