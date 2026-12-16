import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { guideControlColor } from './guideControlColor';

export type GuideZoomAction = 'zoomIn' | 'zoomOut';

export default function GuideZoomControls({ visible, night, right, bottom, onPress }: {
  visible: boolean; night: boolean; right: number; bottom: number; onPress: (action: GuideZoomAction) => void;
}) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(visible ? 1 : 0, {
      duration: 220, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System,
    });
  }, [opacity, visible]);
  const motion = useAnimatedStyle(() => ({
    opacity: opacity.value, transform: [{ translateX: (1 - opacity.value) * 36 }],
  }));
  return <Animated.View pointerEvents={visible ? 'box-none' : 'none'} accessibilityElementsHidden={!visible}
    importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    style={[styles.stack, { right, bottom }, motion]}>
    {(['zoomIn', 'zoomOut'] as const).map(action => {
      const zoomIn = action === 'zoomIn';
      return <Pressable key={action} accessibilityRole="button" accessibilityLabel={zoomIn ? '지도 확대' : '지도 축소'}
        onPress={() => onPress(action)} onAccessibilityTap={() => onPress(action)}
        style={({ pressed }) => [styles.button, { backgroundColor: guideControlColor(night) }, pressed && styles.pressed]}>
        <Ionicons name={zoomIn ? 'add' : 'remove'} size={25} color="#FFFFFF" />
      </Pressable>;
    })}
  </Animated.View>;
}

const styles = StyleSheet.create({
  stack: { position: 'absolute', gap: 8 },
  button: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.74 },
});
