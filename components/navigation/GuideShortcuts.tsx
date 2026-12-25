import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import GlassSurface from '@/components/ui/GlassSurface';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import type { GuideShortcut } from '@/lib/guideSession';
import { getKakaoNaviCapabilities } from '@/modules/kakao-navi';
import { guideControlColor } from './guideControlColor';

const buttons = [
  { action: 'search', accessibilityLabel: '길안내 장소 검색' },
  { action: 'fuel', accessibilityLabel: '주변 주유소' },
] as const satisfies ReadonlyArray<{ action: GuideShortcut; accessibilityLabel: string }>;
export type GuideLookupShortcut = (typeof buttons)[number]['action'];

// 회전 카드의 전환 시간. 카드의 오른쪽 아래 모서리가 버튼 자리를 지나므로 끌 때는 버튼이 먼저 비키고,
// 돌아올 때는 카드가 비킨 뒤 올라온다. iOS 카드(KNNaviRouteView.m의 ShortcutProgress)가 같은 시간표로 버튼을 피한다.
const CARD_MOTION_MS = 450;
// 카드를 다시 배치하느라 화면이 밀리면 카드도 그만큼 늦게 출발한다. 버튼이 밀린 시간을 한 번에 건너뛰지 않게 한 프레임의 폭을 막는다.
const MAX_FRAME_MS = 34;
const leave = Easing.bezierFn(0.2, 0, 0.2, 1);
const comeBack = Easing.bezierFn(0.42, 0, 0.58, 1);

/** 움직이기 시작한 지 elapsed ms 뒤 버튼이 간 비율 */
function shortcutProgress(elapsed: number, leaving: boolean) {
  'worklet';
  const time = leaving ? elapsed / 300 : (elapsed - 200) / 250;
  return time <= 0 ? 0 : time >= 1 ? 1 : leaving ? leave(time) : comeBack(time);
}

interface Move { begin: number; from: number; to: number }

function PortraitShortcuts({ right, top, menuOpen, children }: { right: number; top: number; menuOpen: boolean; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  const target = useSharedValue(top);
  const clock = useSharedValue(0);
  const moves = useSharedValue<Move[]>([]);
  useEffect(() => {
    scheduleOnUI(() => {
      'worklet';
      const from = target.value;
      if (top === from) return;
      const now = clock.value;
      const running = moves.value.filter(move => now - move.begin < CARD_MOTION_MS);
      target.value = top;
      // 도중에 되돌리면 카드처럼 가던 움직임 위에 반대 움직임을 더한다. 카드와의 간격도 그대로 지켜진다.
      moves.value = reduceMotion ? [] : [...running, { begin: now, from, to: top }];
      if (reduceMotion || running.length) return;
      let last = 0;
      const tick = (time: number) => {
        clock.value += last ? Math.min(time - last, MAX_FRAME_MS) : 0;
        last = time;
        if (moves.value.some(move => clock.value - move.begin < CARD_MOTION_MS)) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }, [clock, moves, reduceMotion, target, top]);
  const offset = useAnimatedStyle(() => {
    let y = target.value, low = y, high = y;
    for (const { begin, from, to } of moves.value) {
      y -= (to - from) * (1 - shortcutProgress(clock.value - begin, to > from));
      low = Math.min(low, from, to);
      high = Math.max(high, from, to);
    }
    // 비키는 움직임이 더 빨라, 올라오기 전에 다시 끌면 더한 값이 제자리를 지나친다.
    return { transform: [{ translateY: Math.min(high, Math.max(low, y)) }] };
  });
  return <Animated.View pointerEvents={menuOpen ? 'none' : 'box-none'} accessibilityElementsHidden={menuOpen}
    importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} style={[styles.docked, { right, top: 0 }, offset]}>
    {children}
  </Animated.View>;
}

export default function GuideShortcuts({ edgeInset, dark, disabled, horizontal = false, docked = false,
  browsing = false, landscapeBottom = 64, portraitTop, nextTurnNight = dark, menuOpen = false, onPress }: {
  edgeInset: number;
  dark: boolean;
  disabled: boolean;
  horizontal?: boolean;
  docked?: boolean;
  browsing?: boolean;
  landscapeBottom?: number;
  portraitTop?: number;
  nextTurnNight?: boolean;
  menuOpen?: boolean;
  onPress: (action: GuideLookupShortcut) => void;
}) {
  const { bridgeVersion } = getKakaoNaviCapabilities();
  const blocked = disabled || menuOpen;
  const glassInk = Colors[useColorScheme()].text;
  const fallbackStyle = {
    backgroundColor: guideControlColor(nextTurnNight),
    borderColor: dark ? '#FFFFFF38' : '#18181B24',
    borderWidth: 1,
  };
  function button({ action, accessibilityLabel }: (typeof buttons)[number], separate = false) {
    return (
      <GlassSurface key={action} interactive={!blocked} circleDiameter={48} fallbackStyle={fallbackStyle}
        style={[styles.button, separate && styles.separate]}>
        {glass => {
          const color = glass ? glassInk : '#FFFFFF';
          return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled: blocked }} disabled={blocked}
            onAccessibilityTap={blocked ? undefined : () => onPress(action)} onPress={blocked ? undefined : () => onPress(action)}
            style={({ pressed }) => [styles.content, { opacity: disabled ? 0.5 : pressed && !glass ? 0.76 : 1 }]}>
            {action === 'fuel' ? <MaterialIcons name="local-gas-station" size={28} color={color} />
              : <Ionicons name="search-outline" size={28} color={color} />}
          </Pressable>;
        }}
      </GlassSurface>
    );
  }
  if (docked && horizontal) {
    return <View pointerEvents={menuOpen ? 'none' : 'box-none'} accessibilityElementsHidden={menuOpen}
      importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} style={[styles.docked, styles.dockedRow,
      bridgeVersion >= 99 && styles.spaced, { left: edgeInset, bottom: landscapeBottom }]}>
      {buttons.map(item => button(item))}
    </View>;
  }
  if (docked) {
    return <PortraitShortcuts right={edgeInset} top={portraitTop ?? (browsing ? 80 : 12)} menuOpen={menuOpen}>
      {button(buttons[0])}{button(buttons[1], bridgeVersion < 100)}
    </PortraitShortcuts>;
  }
  return (
    <View pointerEvents={menuOpen ? 'none' : 'box-none'} accessibilityElementsHidden={menuOpen}
      importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'}
      style={[styles.stack, horizontal && styles.row, { right: edgeInset }]}>
      {buttons.map(item => button(item))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { position: 'absolute', bottom: 124, gap: 6 },
  row: { bottom: 132, flexDirection: 'row' },
  docked: { position: 'absolute', alignItems: 'flex-start', gap: 6 },
  dockedRow: { flexDirection: 'row' },
  spaced: { gap: 14 },
  separate: { marginTop: 12 },
  button: { borderWidth: 0 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
