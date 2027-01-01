import { useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { Text } from '@/components/ui/AppText';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Ionicons from '@expo/vector-icons/Ionicons';
import { semantic } from '@/constants/Colors';
import { simpleConfirmation } from '@/components/ui/simpleConfirmation';

type Props = { children: (confirmDelete: () => void) => ReactNode; label: string; message: string; onDelete: () => void; busy?: boolean };

// 알림, 내 제보, 리뷰 카드가 모두 쓰는 모서리.
const CARD_RADIUS = 14;

/** 밀 때만 보인다. 항상 깔려 있으면 누르는 동안 반투명해진 카드와 둥근 모서리로 비친다. */
function SwipeAction({ progress, children }: { progress: SharedValue<number>; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({ opacity: progress.value > 0 ? 1 : 0 }));
  return <Animated.View style={[styles.actionFrame, style]}>{children}</Animated.View>;
}

/** 끝까지 밀어도 지우지 않는다. 드러난 버튼을 눌러 확인한 경우에만 실행한다. */
export default function SwipeDeleteRow({ children, label, message, onDelete, busy = false }: Props) {
  const ref = useRef<SwipeableMethods>(null);
  const confirm = () => {
    ref.current?.close();
    simpleConfirmation(label, message, { text: '삭제', style: 'destructive', onPress: onDelete });
  };
  return <Swipeable ref={ref} enabled={!busy} friction={2} rightThreshold={40} overshootRight={false}
    renderRightActions={progress => <SwipeAction progress={progress}><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy}
      onPress={confirm} style={({ pressed }) => [styles.action, { opacity: pressed ? 0.7 : 1 }]}>
      <Ionicons name="trash-outline" size={22} color="#FFFFFF" />
      <Text style={styles.label}>삭제</Text>
    </Pressable></SwipeAction>} containerStyle={styles.container}>
    {children(() => { if (!busy) confirm(); })}
  </Swipeable>;
}

const styles = StyleSheet.create({
  container: { borderRadius: CARD_RADIUS, overflow: 'hidden' },
  actionFrame: { width: 80 },
  // 바탕만 카드의 둥근 모서리 밑까지 넣어 회전 카드처럼 이어 보인다. 보이는 80pt와 글자 위치는 그대로다(NOTIFY-018).
  action: { flex: 1, marginLeft: -CARD_RADIUS, paddingLeft: CARD_RADIUS, backgroundColor: semantic.danger, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
