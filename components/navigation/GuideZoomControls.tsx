import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import GlassSurface from '@/components/ui/GlassSurface';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { guideControlColor } from './guideControlColor';

export type GuideZoomAction = 'zoomIn' | 'zoomOut';

const BUTTON_SIZE = 48;
// 검색 아이콘(Ionicons search 28)의 선 굵기에 맞춘다. 아이콘 글꼴의 +와 -에는 이 굵기가 없어 직접 그린다.
const SIGN_SIZE = 16;
const SIGN_STROKE = 2.75;
const nativeGlassPlatform = Platform.OS === 'ios';

export default function GuideZoomControls({ visible, night, right, bottom, lookupRightInset = 0, onPress }: {
  visible: boolean; night: boolean; right: number; bottom: number; lookupRightInset?: number;
  onPress: (action: GuideZoomAction) => void;
}) {
  const glassInk = Colors[useColorScheme()].text;
  const reveal = useSharedValue(0);
  useEffect(() => {
    reveal.value = withTiming(visible ? 1 : 0, {
      duration: 220, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System,
    });
  }, [reveal, visible]);
  // iOS Glass는 부모 투명도가 0이면 복귀할 때 사라질 수 있어 화면 밖으로 밀어 숨긴다.
  const slide = nativeGlassPlatform ? BUTTON_SIZE + right + lookupRightInset + 12 : 36;
  const motion = useAnimatedStyle(() => ({
    ...(nativeGlassPlatform ? {} : { opacity: reveal.value }),
    transform: [{ translateX: (1 - reveal.value) * slide }],
  }));
  const fallbackStyle = { backgroundColor: guideControlColor(night) };
  return <Animated.View pointerEvents={visible ? 'box-none' : 'none'} accessibilityElementsHidden={!visible}
    importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    style={[styles.stack, { right, bottom }, motion]}>
    {(['zoomIn', 'zoomOut'] as const).map(action => {
      const zoomIn = action === 'zoomIn';
      const press = () => onPress(action);
      return <GlassSurface key={action} interactive circleDiameter={BUTTON_SIZE} style={styles.button} fallbackStyle={fallbackStyle}>
        {glass => {
          const bar = [styles.bar, { backgroundColor: glass ? glassInk : '#FFFFFF' }];
          return <Pressable accessibilityRole="button" accessibilityLabel={zoomIn ? '지도 확대' : '지도 축소'}
            onPress={press} onAccessibilityTap={press}
            style={({ pressed }) => [styles.content, pressed && !glass && styles.pressed]}>
            <View style={bar} />
            {zoomIn && <View style={[bar, styles.upright]} />}
          </Pressable>;
        }}
      </GlassSurface>;
    })}
  </Animated.View>;
}

const styles = StyleSheet.create({
  stack: { position: 'absolute', gap: 8 },
  button: { borderWidth: 0 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bar: { position: 'absolute', width: SIGN_SIZE, height: SIGN_STROKE, borderRadius: SIGN_STROKE / 2 },
  upright: { transform: [{ rotate: '90deg' }] },
  pressed: { opacity: 0.74 },
});
