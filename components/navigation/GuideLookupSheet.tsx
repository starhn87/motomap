import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

export const GUIDE_LOOKUP_ORIENTATIONS = ['portrait', 'landscape-left', 'landscape-right'] as const;
const motion = { easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };

type Props = {
  visible: boolean;
  landscape: boolean;
  leadingInset?: number;
  onClose: () => void;
  onShow?: () => void;
  onDismiss?: () => void;
  children: ReactNode;
};

export default function GuideLookupSheet(props: Props) {
  const [presented, setPresented] = useState(props.visible);
  const [ready, setReady] = useState(false);
  const dismiss = useCallback(() => setPresented(false), []);
  const { visible, onDismiss } = props;
  useEffect(() => {
    // Android Modal은 onDismiss를 보내지 않아 닫는 애니메이션이 끝나고 창을 내린 뒤 완료한다.
    if (Platform.OS === 'android' && !presented && !visible) onDismiss?.();
  }, [onDismiss, presented, visible]);
  return (
    <Modal visible={presented} transparent presentationStyle="overFullScreen" animationType="none"
      supportedOrientations={[...GUIDE_LOOKUP_ORIENTATIONS]} statusBarTranslucent
      onShow={() => setReady(true)} onDismiss={onDismiss} onRequestClose={props.onClose}>
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider><SheetContent {...props} ready={ready} dismiss={dismiss} /></SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

function SheetContent({ visible, landscape, leadingInset, onClose, onShow, children, ready, dismiss }: Props & {
  ready: boolean; dismiss: () => void;
}) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const offset = useSharedValue(height);
  const dragOrigin = useSharedValue(0);
  const closing = useSharedValue(false);
  const started = useRef(false);
  const showCallback = useRef(onShow);
  const [opened, setOpened] = useState(false);
  useEffect(() => { showCallback.current = onShow; }, [onShow]);
  const didOpen = useCallback(() => {
    setOpened(true);
    showCallback.current?.();
  }, []);
  useEffect(() => {
    if (visible) {
      if (!ready || started.current) return;
      started.current = true;
      offset.value = height;
    } else {
      closing.value = true;
    }
    offset.value = withTiming(visible ? 0 : height, { ...motion, duration: visible ? 280 : 240 }, finished => {
      if (finished) runOnJS(visible ? didOpen : dismiss)();
    });
  }, [closing, didOpen, dismiss, height, offset, ready, visible]);

  const drag = Gesture.Pan().enabled(visible && opened)
    .activeOffsetY(6).failOffsetX([-16, 16])
    .onStart(() => { dragOrigin.value = offset.value; })
    .onUpdate(event => { offset.value = Math.max(0, Math.min(height, dragOrigin.value + event.translationY)); })
    .onEnd((event, success) => {
      if (closing.value) return;
      if (success && (event.translationY >= 72 || (event.translationY >= 24 && event.velocityY >= 650))) {
        runOnJS(onClose)();
      } else {
        offset.value = withTiming(0, { ...motion, duration: 180 });
      }
    });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));

  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const compact = Platform.OS === 'android' && landscape && keyboardVisible;
  useEffect(() => {
    if (Platform.OS !== 'android' || !landscape) return;
    setKeyboardVisible(Keyboard.isVisible());
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, [landscape]);
  return (
    <KeyboardAvoidingView style={styles.root} pointerEvents={visible ? 'auto' : 'none'}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable accessibilityRole="button" accessibilityLabel="패널 밖에서 닫기"
        style={StyleSheet.absoluteFill} onPress={onClose} />
      <Animated.View accessibilityViewIsModal style={[
        styles.sheet,
        landscape && styles.landscape,
        { backgroundColor: colors.background, marginTop: landscape ? (compact ? 64 : 98) : insets.top + 100,
          marginLeft: landscape ? (leadingInset === undefined ? Math.max(insets.left, 12) : leadingInset + 12) : 0,
          paddingBottom: insets.bottom },
        slide,
      ]}>
        <GestureDetector gesture={drag}>
          <Pressable accessibilityRole="button" accessibilityLabel="패널 내리기"
            onPress={onClose} onAccessibilityTap={onClose} style={[styles.handleTarget, compact && styles.compactHandle]}>
            <View style={[styles.handle, { backgroundColor: colors.textSecondary }]} />
          </Pressable>
        </GestureDetector>
        {children}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  sheet: { flex: 1, overflow: 'hidden', borderTopLeftRadius: 22, borderTopRightRadius: 22, elevation: 8 },
  landscape: { width: '48%', maxWidth: 420 },
  handleTarget: { height: 32, alignItems: 'center', justifyContent: 'center' },
  compactHandle: { height: 24 },
  handle: { borderRadius: 3, width: 36, height: 4, opacity: 0.45 },
});
