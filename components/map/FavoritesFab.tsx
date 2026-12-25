import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useMapControlPress } from '@/hooks/useMapControlPress';

interface Props {
  selected: boolean;
  onPress: () => void;
  top: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// 지도 즐겨찾기 마커의 별(scripts/generate-markers.mjs STAR_FILL)과 같은 노랑
export const FAVORITE_YELLOW = '#FACC15';
// 흰 바탕에서는 노랑이 묻혀 짙은 노랑으로 외곽선을 그린다(3.7:1).
export const FAVORITE_OUTLINE = { light: '#B07A08', dark: FAVORITE_YELLOW };
export const FAVORITE_SELECTED_STAR = '#18181B';

// 지도 우측의 즐겨찾기 표시 버튼 — 왼쪽 날씨 버튼과 크기·높이가 같다.
// 꺼짐은 노란 테두리와 옅게 채운 별, 켜짐은 버튼 전체 노랑으로 구분한다(MAP-091).
export default function FavoritesFab({ selected, onPress, top }: Props) {
  const colorScheme = useColorScheme() ?? 'light';
  const outline = FAVORITE_OUTLINE[colorScheme];
  const { animatedStyle, onPressIn, onPressOut } = useMapControlPress();
  const reduceMotion = useReducedMotion();
  const fill = useSharedValue(selected ? 1 : 0);
  const starScale = useSharedValue(1);

  useEffect(() => {
    fill.value = reduceMotion ? Number(selected) : withTiming(Number(selected), { duration: 180 });
  }, [fill, reduceMotion, selected]);

  const fillStyle = useAnimatedStyle(() => ({
    opacity: fill.value,
    transform: [{ scale: 0.5 + fill.value * 0.5 }],
  }));
  // 바탕이 다 차기 전에 어두운 별만 남아 사라져 보이지 않게 두 별을 겹쳐 바꾼다.
  const offStarStyle = useAnimatedStyle(() => ({ opacity: 1 - fill.value }));
  const onStarStyle = useAnimatedStyle(() => ({ opacity: fill.value }));
  const starStyle = useAnimatedStyle(() => ({ transform: [{ scale: starScale.value }] }));

  const handlePress = () => {
    if (!selected && !reduceMotion) {
      starScale.value = withSequence(
        withTiming(1.3, { duration: 120, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 180, easing: Easing.inOut(Easing.quad) }),
      );
    }
    onPress();
  };

  return (
    <AnimatedPressable
      accessibilityLabel={selected ? '즐겨찾기 장소 숨기기' : '즐겨찾기 장소 보기'}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={handlePress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.fab, animatedStyle, { top, backgroundColor: Colors[colorScheme].background, borderColor: outline }]}>
      <Animated.View pointerEvents="none" style={[styles.fill, fillStyle]} />
      <Animated.View pointerEvents="none" style={[styles.star, starStyle]}>
        <Animated.View style={offStarStyle}>
          <Ionicons name="star" size={26} color={FAVORITE_YELLOW} style={styles.paleStar} />
          <View style={styles.overlaidStar}>
            <Ionicons name="star-outline" size={26} color={outline} />
          </View>
        </Animated.View>
        <Animated.View style={[styles.overlaidStar, onStarStyle]}>
          <Ionicons name="star" size={26} color={FAVORITE_SELECTED_STAR} />
        </Animated.View>
      </Animated.View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 5,
  },
  // 테두리 안쪽을 정확히 채운다
  fill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 24,
    backgroundColor: FAVORITE_YELLOW,
  },
  star: { width: 26, height: 26 },
  paleStar: { opacity: 0.45 },
  overlaidStar: { position: 'absolute', top: 0, left: 0 },
});
