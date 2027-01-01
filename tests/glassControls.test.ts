import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
const jsx = (type: any, props: any) => ({ type, props });
const exported = (value: any) => ({ __esModule: true, default: value });
const native = { Pressable: 'Button', View: 'View', Text: 'Text', StyleSheet: { create: (s: any) => s } };

test('Glass 버튼은 native 상호작용을 켜고 폴백일 때만 눌림 투명도를 적용한다', () => {
  const module = loadModule<any>('components/ui/GlassButton.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native, './GlassSurface': exported('Glass'),
  });
  let calls = 0;
  const tree = module.default({ children: 'icon', style: { width: 44 }, accessibilityLabel: '설정', onPress: () => calls++ });
  assert.equal(tree.props.interactive, true);
  const button = tree.props.children(true);
  assert.equal(button.props.style({ pressed: true })[1].opacity, 1);
  assert.equal(tree.props.children(false).props.style({ pressed: true })[1].opacity, 0.7);
  button.props.onPress(); assert.equal(calls, 1);
  assert.equal(button.props.accessibilityLabel, '설정');
  const regular = module.default({ children: 'icon', glassEffectStyle: 'regular' });
  assert.equal(regular.props.glassEffectStyle, 'regular');
  assert.equal(regular.props.children(true).props.glassEffectStyle, undefined);
  const onLayout = () => {};
  const measured = module.default({ children: 'icon', onLayout });
  assert.equal(measured.props.onLayout, onLayout);
  assert.equal(measured.props.children(true).props.onLayout, undefined, '절대 위치의 측정은 표면에서 받는다');
  const disabled = module.default({ children: 'icon', disabled: true });
  assert.equal(disabled.props.interactive, false);
  assert.equal(disabled.props.children(false).props.disabled, true);
  const compact = module.default({ children: 'icon', compact: true });
  assert.equal(compact.props.children(true).props.style({ pressed: false })[2].minWidth, 36);
  assert.equal(compact.props.children(true).props.style({ pressed: false })[2].minHeight, 36);
  const customFeedback = module.default({ children: 'icon', pressFeedback: false });
  assert.equal(customFeedback.props.interactive, false);
  assert.equal(customFeedback.props.children(false).props.style({ pressed: true })[1].opacity, 1);
});

test('스와이프는 삭제 버튼만 드러내며 확인 전이나 취소 시에는 삭제하지 않는다', () => {
  const alerts: any[] = [];
  let deleted = 0, closed = 0;
  const confirmation = loadModule<any>('components/ui/simpleConfirmation.ts', {
    'react-native': { Platform: { OS: 'ios' }, Alert: { alert: (...args: any[]) => alerts.push(args) } },
    '@/lib/dialog': { appAlert: () => assert.fail('iOS에서는 시스템 확인창을 열어야 한다') },
    '@/stores/useThemeStore': { useThemeStore: { getState: () => ({ mode: 'dark' }) } },
  });
  const module = loadModule<any>('components/activity/SwipeDeleteRow.tsx', {
    react: { useRef: () => ({ current: { close: () => closed++ } }) },
    'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native,
    'react-native-reanimated': { ...exported({ View: 'AnimatedView' }), useAnimatedStyle: (style: () => object) => style() },
    'react-native-gesture-handler/ReanimatedSwipeable': exported('Swipe'),
    '@expo/vector-icons/Ionicons': exported('Icon'), '@/constants/Colors': { semantic: { danger: 'red' } },
    '@/components/ui/simpleConfirmation': confirmation,
  });
  const tree = module.default({ label: '제보 목록에서 삭제', message: '내 목록에서만 숨겨요.', children: () => 'row', onDelete: () => deleted++ });
  assert.equal(tree.props.overshootRight, false); assert.equal(tree.props.onSwipeableOpen, undefined);
  const swiped = (row: any, progress: number) => row.props.renderRightActions({ value: progress });
  const opacity = (node: any) => node.type(node.props).props.style[1].opacity;
  assert.equal(opacity(swiped(tree, 0)), 0, '밀지 않으면 누르는 동안 반투명해진 카드 뒤로 비치지 않는다');
  assert.equal(opacity(swiped(tree, 0.1)), 1);
  const [frame] = swiped(tree, 1).type(swiped(tree, 1).props).props.style;
  const fill = swiped(tree, 1).props.children.props.style({ pressed: false })[0];
  assert.equal(frame.width, 80);
  assert.equal(-fill.marginLeft, tree.props.containerStyle.borderRadius, '카드의 둥근 모서리 밑까지 버튼 색이 이어진다');
  assert.equal(fill.paddingLeft, -fill.marginLeft, '아이콘과 글자는 보이는 버튼의 가운데에 남는다');
  const action = swiped(tree, 1).props.children; assert.equal(deleted, 0);
  action.props.onPress(); assert.equal(deleted, 0); assert.equal(closed, 1);
  const buttons = alerts[0][2]; assert.equal(buttons[0].style, 'cancel');
  assert.equal(alerts[0][3].userInterfaceStyle, 'dark');
  buttons[1].onPress(); assert.equal(deleted, 1);
  const busy = module.default({ busy: true, label: '리뷰 삭제', children: () => 'row', onDelete: () => deleted++ });
  assert.equal(busy.props.enabled, false); assert.equal(swiped(busy, 1).props.children.props.disabled, true);
});

test('Blur 모듈이 없는 설치본은 native view를 로드하지 않고 불투명 헤더를 유지한다', () => {
  let nativeLoads = 0;
  const module = loadModule<any>('components/ui/HeaderBackdrop.tsx', {
    '@/components/navigation/headerScroll': { useHeaderScrolled: () => false },
    expo: { requireOptionalNativeModule: () => null }, react: { useState: () => [true], useEffect() {} },
    'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': { ...native, Platform: { OS: 'ios' } },
    '@/constants/Colors': exported({ light: { background: 'white' } }), '@/components/useColorScheme': { useColorScheme: () => 'light' },
    'expo-blur': { get BlurView() { nativeLoads++; return 'Blur'; } },
  });
  const tree = module.default(); assert.equal(nativeLoads, 0); assert.equal(tree.props.style[1].backgroundColor, 'white');
});

test('고정 헤더는 맨 위에서 단색이며 스크롤했을 때만 약한 반투명 배경을 표시한다', async () => {
  let state = true, effect: any, scrolled = false;
  const module = loadModule<any>('components/ui/HeaderBackdrop.tsx', {
    expo: { requireOptionalNativeModule: () => ({}) },
    react: { useState: () => [state, (value: boolean) => { state = value; }], useEffect: (fn: any) => { effect = fn; } },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { ...native, Platform: { OS: 'ios' }, AccessibilityInfo: {
      addEventListener: () => ({ remove() {} }), isReduceTransparencyEnabled: async () => false,
    } },
    '@/constants/Colors': exported({ light: { background: '#FFFFFF' } }), '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/components/navigation/headerScroll': { useHeaderScrolled: () => scrolled },
    'expo-blur': { BlurView: 'Blur' },
  });
  module.default(); effect(); await Promise.resolve();
  let tree = module.default();
  assert.equal(tree.props.children, false, '미스크롤 상태에 blur를 미리 그리지 않는다');
  assert.equal(tree.props.style[1].backgroundColor, '#FFFFFF');
  scrolled = true; tree = module.default();
  assert.equal(tree.props.children.type, 'Blur'); assert.ok(tree.props.children.props.intensity <= 20);
});
