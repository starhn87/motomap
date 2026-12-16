import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/AppText';
import type { GuideShortcut } from '@/lib/guideSession';
import { supportsKakaoNaviFeature } from '@/modules/kakao-navi';

const buttons = [
  { action: 'fuel', label: '주유소', accessibilityLabel: '주변 주유소' },
  { action: 'search', label: '검색', accessibilityLabel: '길안내 장소 검색' },
  { action: 'voice', label: '음성', accessibilityLabel: '길안내 음성 검색' },
] as const;

export default function GuideShortcuts({ edgeInset, dark, disabled, horizontal = false, docked = false,
  browsing = false, bottomInset = 0, portraitTop, onPress }: {
  edgeInset: number;
  dark: boolean;
  disabled: boolean;
  horizontal?: boolean;
  docked?: boolean;
  browsing?: boolean;
  bottomInset?: number;
  portraitTop?: number;
  onPress: (action: GuideShortcut) => void;
}) {
  const color = dark ? '#FAFAFA' : '#18181B';
  function button({ action, label, accessibilityLabel }: (typeof buttons)[number], separate = false) {
    return (
      <Pressable key={action} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }} disabled={disabled}
        onAccessibilityTap={disabled ? undefined : () => onPress(action)} onPress={() => onPress(action)}
        style={({ pressed }) => [styles.button, separate && styles.separate, {
          backgroundColor: dark ? '#18181B' : '#FAFAFA',
          borderColor: dark ? '#3F3F46' : '#E4E4E7',
          opacity: disabled ? 0.5 : pressed ? 0.76 : 1,
        }]}>
        {action === 'fuel' ? <MaterialIcons name="local-gas-station" size={21} color={color} />
          : <Ionicons name={action === 'search' ? 'search-outline' : 'mic-outline'} size={21} color={color} />}
        <Text maxFontSizeMultiplier={1.2} style={[styles.label, { color }]}>{label}</Text>
      </Pressable>
    );
  }
  const [fuel, search, voice] = buttons;
  if (docked && horizontal) {
    if (!supportsKakaoNaviFeature('guide_lookup_overlay')) {
      return <View pointerEvents="box-none" style={[styles.docked, { left: edgeInset, bottom: 64 + bottomInset }]}>
        {button(voice)}
        <View pointerEvents="box-none" style={styles.legacyRow}>{button(search)}{button(fuel)}</View>
      </View>;
    }
    return <View pointerEvents="box-none" style={[styles.docked, styles.dockedRow, { left: edgeInset, bottom: 64 + bottomInset }]}>
      {button(voice)}{button(search)}{button(fuel)}
    </View>;
  }
  if (docked) {
    return <View pointerEvents="box-none" style={[styles.docked, { right: edgeInset, top: portraitTop ?? (browsing ? 80 : 12) }]}>
      {button(voice)}{button(search, true)}{button(fuel)}
    </View>;
  }
  return (
    <View pointerEvents="box-none" style={[styles.stack, horizontal && styles.row, { right: edgeInset }]}>
      {buttons.map(item => button(item))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { position: 'absolute', bottom: 124, gap: 6 },
  row: { bottom: 132, flexDirection: 'row' },
  docked: { position: 'absolute', alignItems: 'flex-start', gap: 6 },
  dockedRow: { flexDirection: 'row' },
  legacyRow: { flexDirection: 'row', gap: 6 },
  separate: { marginTop: 12 },
  button: { width: 48, height: 48, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 1 },
  label: { fontSize: 10, fontWeight: '600' },
});
