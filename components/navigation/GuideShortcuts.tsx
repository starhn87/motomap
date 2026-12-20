import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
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
const weather = { action: 'weather', accessibilityLabel: '길안내 날씨' } as const;
export type GuideLookupShortcut = (typeof buttons)[number]['action'];
export type GuideScreenShortcut = GuideLookupShortcut | typeof weather.action;

const portraitMotion = {
  duration: 270,
  easing: Easing.bezier(0.42, 0, 0.58, 1),
  reduceMotion: ReduceMotion.System,
};

function PortraitShortcuts({ right, top, menuOpen, children }: { right: number; top: number; menuOpen: boolean; children: ReactNode }) {
  const position = useSharedValue(top);
  useEffect(() => {
    position.value = withTiming(top, portraitMotion);
  }, [position, top]);
  const offset = useAnimatedStyle(() => ({ transform: [{ translateY: position.value }] }));
  return <Animated.View pointerEvents={menuOpen ? 'none' : 'box-none'} accessibilityElementsHidden={menuOpen}
    importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} style={[styles.docked, styles.portrait, { right, top: 0 }, offset]}>
    {children}
  </Animated.View>;
}

export default function GuideShortcuts({ edgeInset, dark, disabled, showWeather = false, horizontal = false, docked = false,
  browsing = false, landscapeBottom = 64, portraitTop, nextTurnNight = dark, menuOpen = false, onPress }: {
  edgeInset: number;
  dark: boolean;
  disabled: boolean;
  showWeather?: boolean;
  horizontal?: boolean;
  docked?: boolean;
  browsing?: boolean;
  landscapeBottom?: number;
  portraitTop?: number;
  nextTurnNight?: boolean;
  menuOpen?: boolean;
  onPress: (action: GuideScreenShortcut) => void;
}) {
  const { bridgeVersion } = getKakaoNaviCapabilities();
  const blocked = disabled || menuOpen;
  const glassInk = Colors[useColorScheme()].text;
  const fallbackStyle = {
    backgroundColor: guideControlColor(nextTurnNight),
    borderColor: dark ? '#FFFFFF38' : '#18181B24',
    borderWidth: 1,
  };
  function button({ action, accessibilityLabel }: (typeof buttons)[number] | typeof weather, separate = false) {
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
              : <Ionicons name={action === 'weather' ? 'partly-sunny-outline' : 'search-outline'} size={28} color={color} />}
          </Pressable>;
        }}
      </GlassSurface>
    );
  }
  if (docked && horizontal) {
    return <View pointerEvents={menuOpen ? 'none' : 'box-none'} accessibilityElementsHidden={menuOpen}
      importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} style={[styles.docked, styles.dockedRow,
      bridgeVersion >= 99 && styles.spaced, { left: edgeInset, bottom: landscapeBottom }]}>
      {(showWeather ? [...buttons, weather] : buttons).map(item => button(item))}
    </View>;
  }
  if (docked) {
    return <PortraitShortcuts right={edgeInset} top={portraitTop ?? (browsing ? 80 : 12)} menuOpen={menuOpen}>
      {button(buttons[0])}
      {showWeather ? <View style={styles.weatherRow}>{button(weather)}{button(buttons[1])}</View>
        : button(buttons[1], bridgeVersion < 100)}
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
  portrait: { alignItems: 'flex-end' },
  weatherRow: { flexDirection: 'row', gap: 6 },
  dockedRow: { flexDirection: 'row' },
  spaced: { gap: 14 },
  separate: { marginTop: 12 },
  button: { borderWidth: 0 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
