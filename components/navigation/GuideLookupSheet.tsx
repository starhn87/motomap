import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { Easing, ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { getKakaoNaviCapabilities } from '@/modules/kakao-navi';

export const GUIDE_LOOKUP_ORIENTATIONS = ['portrait', 'landscape-left', 'landscape-right'] as const;
// iOS 키보드는 약 0.5초에 걸쳐 내려간다. 시트가 먼저 빠지면 지도 위에 키보드만 떠 있어 함께 내려가게 한다.
const IOS_KEYBOARD_CLOSE_MS = 450;
// Android 키보드는 제자리에서 약 0.2초에 걸쳐 흐려진다. 그동안 시트가 키보드 자리를 덮고 있도록 천천히 출발해 빠르게 내려간다.
const ANDROID_KEYBOARD_HIDE_MS = 200;
const ANDROID_KEYBOARD_CLOSE = { duration: 340, easing: Easing.in(Easing.cubic) };
const motion = { easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System };

type Props = {
  visible: boolean;
  landscape: boolean;
  inline?: boolean;
  onClose: () => void;
  onShow?: () => void;
  onDismiss?: () => void;
  children: ReactNode;
};

const dismissKeyboard = () => Keyboard.dismiss();

export default function GuideLookupSheet(props: Props) {
  const [presented, setPresented] = useState(props.visible);
  const [ready, setReady] = useState(false);
  const dismiss = useCallback(() => setPresented(false), []);
  const { visible, inline, onClose, onDismiss } = props;
  useEffect(() => {
    if ((inline || Platform.OS === 'android') && !presented && !visible) onDismiss?.();
  }, [inline, onDismiss, presented, visible]);
  useEffect(() => {
    if (!inline || !presented || Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => back.remove();
  }, [inline, onClose, presented]);
  if (inline) {
    return <GestureHandlerRootView style={styles.inline}>
      <SheetContent {...props} ready dismiss={dismiss} />
    </GestureHandlerRootView>;
  }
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

function SheetContent({ visible, landscape, inline, onClose, onShow, children, ready, dismiss }: Props & {
  ready: boolean; dismiss: () => void;
}) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const offset = useSharedValue(height);
  const dragOrigin = useSharedValue(0);
  const closing = useSharedValue(false);
  const started = useRef(false);
  const viewportHeight = useRef(height);
  const sheetHeight = useRef(0);
  if (visible) viewportHeight.current = height;
  const keyboardHiddenAt = useRef(0);
  const showCallback = useRef(onShow);
  const [opened, setOpened] = useState(false);
  useEffect(() => { showCallback.current = onShow; }, [onShow]);
  const didOpen = useCallback(() => {
    setOpened(true);
    showCallback.current?.();
  }, []);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    // 이 이벤트는 키보드가 흐려지기 시작할 때 온다.
    const hide = Keyboard.addListener('keyboardDidHide', () => { keyboardHiddenAt.current = Date.now(); });
    return () => hide.remove();
  }, []);
  useEffect(() => {
    if (visible) {
      if (!ready || started.current) return;
      started.current = true;
      offset.value = viewportHeight.current;
    } else {
      closing.value = true;
    }
    const keyboardVisible = !visible && Keyboard.isVisible();
    const closeDuration = Platform.OS === 'ios' && keyboardVisible ? IOS_KEYBOARD_CLOSE_MS : 240;
    const androidKeyboard = Platform.OS === 'android' && !visible &&
      (keyboardVisible || Date.now() - keyboardHiddenAt.current < ANDROID_KEYBOARD_HIDE_MS);
    if (androidKeyboard) dismissKeyboard();
    offset.value = withTiming(visible ? 0 : viewportHeight.current, {
      ...motion, duration: visible ? 280 : closeDuration, ...(androidKeyboard && ANDROID_KEYBOARD_CLOSE),
    }, finished => {
      if (finished) runOnJS(visible ? didOpen : dismiss)();
    });
  }, [closing, didOpen, dismiss, offset, ready, visible]);

  // 가로에서는 키보드가 내려가면 위 여백이 커진다. Android에서 끄는 동안 시트가 손가락에서 떨어지지 않게 여백을 붙잡아 둔다.
  const [compactHeld, setCompactHeld] = useState(false);
  const startDrag = () => {
    if (Platform.OS === 'android') setCompactHeld(compact);
    dismissKeyboard();
  };
  const cancelDrag = () => setCompactHeld(false);
  const drag = Gesture.Pan().enabled(visible && opened)
    .activeOffsetY(6).failOffsetX([-16, 16])
    .onStart(() => {
      dragOrigin.value = offset.value;
      // 끌어 내린 시트가 키보드 뒤로 들어가면 지도 위에 키보드만 남는다.
      runOnJS(startDrag)();
    })
    .onUpdate(event => { offset.value = Math.max(0, Math.min(height, dragOrigin.value + event.translationY)); })
    .onEnd((event, success) => {
      if (closing.value) return;
      if (success && (event.translationY >= 72 || (event.translationY >= 24 && event.velocityY >= 650))) {
        runOnJS(onClose)();
      } else {
        runOnJS(cancelDrag)();
        offset.value = withTiming(0, { ...motion, duration: 180 });
      }
    });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value }] }));

  const manualKeyboardPadding = Platform.OS === 'android' && Boolean(inline) &&
    getKakaoNaviCapabilities().bridgeVersion >= 106;
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const compact = landscape && (keyboardHeight > 0 || compactHeld) && (inline || Platform.OS === 'android');
  useEffect(() => {
    if (!visible || (!manualKeyboardPadding && (!landscape || (!inline && Platform.OS !== 'android')))) return;
    setKeyboardHeight(Keyboard.metrics()?.height ?? 0);
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      event => setKeyboardHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, [inline, landscape, manualKeyboardPadding, visible]);
  const keyboardPadding = manualKeyboardPadding && keyboardHeight > 0 ? keyboardHeight + insets.bottom : 0;
  const marginTop = landscape ? (compact ? (inline ? 32 : 64) : 98) : insets.top + 100;
  return (
    <KeyboardAvoidingView style={styles.root}
      pointerEvents={visible ? 'auto' : 'none'} behavior={!manualKeyboardPadding && (Platform.OS === 'ios' || inline) ? 'padding' : undefined}>
      <Pressable accessibilityRole="button" accessibilityLabel="패널 밖에서 닫기"
        style={StyleSheet.absoluteFill} onPress={onClose} />
      {/* iOS 시트는 키보드만큼 짧아진다. 키보드가 오르내리는 동안 그 사이로 지도가 비치지 않게 시트 뒤를 화면 끝까지 채운다. */}
      <Animated.View testID="guide-lookup-backdrop"
        style={[styles.backdrop, { top: marginTop + 32, backgroundColor: colors.background }, slide]} />
      <Animated.View accessibilityViewIsModal onAccessibilityEscape={onClose} testID="guide-lookup-sheet"
        onLayout={event => { if (visible) sheetHeight.current = event.nativeEvent.layout.height; }} style={[
        styles.sheet,
        { backgroundColor: colors.background, marginTop,
          paddingLeft: insets.left, paddingRight: insets.right,
          // Android는 시트를 줄이지 않고 안쪽만 비운다. 짧아진 시트의 아랫변 그림자가 바탕 위에 줄로 보이지 않는다.
          paddingBottom: insets.bottom + keyboardPadding },
        !visible && sheetHeight.current > 0 && { flex: 0, height: sheetHeight.current },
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
  inline: StyleSheet.absoluteFill,
  sheet: { flex: 1, alignSelf: 'stretch', overflow: 'hidden', borderTopLeftRadius: 22, borderTopRightRadius: 22, elevation: 8 },
  backdrop: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  handleTarget: { height: 32, alignItems: 'center', justifyContent: 'center' },
  compactHandle: { height: 24 },
  handle: { borderRadius: 3, width: 36, height: 4, opacity: 0.45 },
});
