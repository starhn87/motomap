import { useEffect, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

export const GUIDE_LOOKUP_ORIENTATIONS = ['portrait', 'landscape-left', 'landscape-right'] as const;

type Props = {
  landscape: boolean;
  leadingInset?: number;
  onClose: () => void;
  children: ReactNode;
};

export default function GuideLookupSheet(props: Props) {
  return <SafeAreaProvider><SheetContent {...props} /></SafeAreaProvider>;
}

function SheetContent({ landscape, leadingInset, onClose, children }: Props) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const compact = Platform.OS === 'android' && landscape && keyboardVisible;
  useEffect(() => {
    if (Platform.OS !== 'android' || !landscape) return;
    setKeyboardVisible(Keyboard.isVisible());
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, [landscape]);
  const [drag] = useState(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 8 && Math.abs(gesture.dx) < gesture.dy,
    onPanResponderRelease: (_, gesture) => { if (gesture.dy > 40) onClose(); },
  }));
  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable accessibilityRole="button" accessibilityLabel="검색 패널 밖에서 닫기"
        style={StyleSheet.absoluteFill} onPress={onClose} />
      <View accessibilityViewIsModal style={[
        styles.sheet,
        landscape && styles.landscape,
        { backgroundColor: colors.background, marginTop: landscape ? (compact ? 64 : 98) : insets.top + 100,
          marginLeft: landscape ? (leadingInset === undefined ? Math.max(insets.left, 12) : leadingInset + 12) : 0,
          paddingBottom: insets.bottom },
      ]}>
        {!compact && <View {...drag.panHandlers} style={styles.handleTarget}>
          <View style={[styles.handle, { backgroundColor: colors.textSecondary }]} />
        </View>}
        {children}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  sheet: { flex: 1, overflow: 'hidden', borderTopLeftRadius: 22, borderTopRightRadius: 22, elevation: 8 },
  landscape: { width: '48%', maxWidth: 420 },
  handleTarget: { height: 20, alignItems: 'center', justifyContent: 'center' },
  handle: { borderRadius: 3, width: 36, height: 4, opacity: 0.45 },
});
