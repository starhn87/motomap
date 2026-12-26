import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const DURATION_MS = 240;

/**
 * 목록에서 항목을 뺄 때 흐려지며 접혀 아래 내용이 빈자리로 올라온다. 다 접히면 onClosed를 부른다.
 * animateIn이면 접힌 상태에서 펼쳐지며 나타난다. '동작 줄이기'에서는 바로 바뀐다.
 */
export default function Collapsible({ open, animateIn = false, onClosed, children }: {
  open: boolean;
  animateIn?: boolean;
  onClosed?: () => void;
  children: ReactNode;
}) {
  const progress = useSharedValue(open && !animateIn ? 1 : 0);
  const height = useSharedValue(0);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  const finish = useRef(() => closed.current?.()).current;

  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, { duration: DURATION_MS, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished && !open) runOnJS(finish)();
    });
  }, [finish, open, progress]);

  const style = useAnimatedStyle(() => progress.value >= 1
    ? { height: 'auto', opacity: 1 }
    : { height: height.value * progress.value, opacity: progress.value });

  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[styles.clip, style]}>
      {/* 바깥 높이가 0이어도 내용의 원래 높이를 잰다. */}
      <View style={styles.content} onLayout={(event) => { height.value = event.nativeEvent.layout.height; }}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // hidden이면 내용도 줄어든 높이로 재어져 새 항목이 펼쳐지지 못한다. scroll은 똑같이 잘라 내면서 원래 높이를 잰다.
  clip: { overflow: 'scroll' },
  content: { flexShrink: 0 },
});
