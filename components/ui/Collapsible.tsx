import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, measure, runOnJS, useAnimatedRef, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

const DURATION_MS = 240;

/**
 * 목록에서 항목을 뺄 때 흐려지며 접혀 아래 내용이 빈자리로 올라온다. 다 접히면 onClosed를 부른다.
 * animateIn이면 접힌 상태에서 펼쳐지며 나타난다. '동작 줄이기'에서는 바로 바뀐다.
 * 펼친 정도(0~1)를 밖에서도 써야 하면 progress로 넘긴다. 이때 처음 모습은 넘긴 값을 따른다.
 */
export default function Collapsible({ open, animateIn = false, progress: sharedProgress, onClosed, children }: {
  open: boolean;
  animateIn?: boolean;
  progress?: SharedValue<number>;
  onClosed?: () => void;
  children: ReactNode;
}) {
  const ownProgress = useSharedValue(open && !animateIn ? 1 : 0);
  const progress = sharedProgress ?? ownProgress;
  const content = useAnimatedRef<View>();
  const height = useSharedValue(0);
  const closed = useRef(onClosed);
  closed.current = onClosed;
  const finish = useRef(() => closed.current?.()).current;

  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, { duration: DURATION_MS, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished && !open) runOnJS(finish)();
    });
  }, [finish, open, progress]);

  const style = useAnimatedStyle(() => {
    if (progress.value >= 1) return { height: 'auto' as const, opacity: 1 };
    // onLayout은 한두 프레임 늦어, 접는 순간 내용이 바뀌면 옛 높이로 튄다. 지금 배치된 높이를 먼저 쓴다.
    const laidOut = height.value;
    return { height: (measure(content)?.height ?? laidOut) * progress.value, opacity: progress.value };
  });

  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[styles.clip, style]}>
      {/* 바깥 높이가 0이어도 내용의 원래 높이를 잰다. */}
      <View ref={content} collapsable={false} style={styles.content} onLayout={(event) => { height.value = event.nativeEvent.layout.height; }}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // hidden이면 내용도 줄어든 높이로 재어져 새 항목이 펼쳐지지 못한다. scroll은 똑같이 잘라 내면서 원래 높이를 잰다.
  clip: { overflow: 'scroll' },
  content: { flexShrink: 0 },
});
