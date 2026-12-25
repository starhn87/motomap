import assert from 'node:assert/strict';
import test from 'node:test';
import * as headerSpacing from '../components/navigation/headerSpacing';
import { loadModule } from './helpers/loadModule';

const jsx = (type: any, props: any) => ({ type, props });
const exported = (value: any) => ({ __esModule: true, default: value });
const nodes = (node: any): any[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props
  ? [node, ...nodes(node.props.children)] : [];
const views = { ...Object.fromEntries(['Host', 'Menu', 'Picker', 'Text', 'VStack', 'HStack', 'ZStack', 'Image', 'Spacer', 'Button', 'Divider', 'ProgressView']
  .map(name => [name, name])), Overlay: Object.assign(() => null, { Content: 'OverlayContent' }) };
const modifiers: Record<string, any> = Object.fromEntries(['accessibilityLabel', 'accessibilityValue', 'disabled', 'frame', 'labelsHidden', 'pickerStyle', 'tag', 'contentShape',
  'accessibilityIdentifier', 'accessibilityElement', 'accessibilityHidden', 'buttonStyle', 'controlSize', 'font', 'foregroundStyle', 'opacity', 'padding'].map(name => [name, (value: any) => ({ name, value })]));
modifiers.shapes = { rectangle: () => ({ shape: 'rectangle' }) };
const colors = { text: 'black', textSecondary: 'gray', surface: 'white' };
function createTapGesture() {
  const gesture = {
    onEnd: (handler: (event: { x: number }, success: boolean) => void) => handler,
    enabled: () => gesture,
    maxDistance: () => gesture,
    cancelsTouchesInView: () => gesture,
    runOnJS: () => gesture,
  };
  return gesture;
}
const deps = {
  '@/lib/typography': { APP_FONT_FAMILY: 'Pretendard' },
  react: {
    Fragment: 'Fragment',
    useRef: <T>(current: T) => ({ current }),
    useLayoutEffect: (effect: () => void) => effect(),
  },
  'react/jsx-runtime': { jsx, jsxs: jsx },
  'react-native': { View: 'View', I18nManager: { isRTL: false }, useWindowDimensions: () => ({ fontScale: 1 }) },
  'react-native-gesture-handler': { Gesture: { Tap: createTapGesture }, GestureDetector: 'GestureDetector' },
  '@/lib/nativeUI': { nativeUI: { views, modifiers } }, '@/constants/Colors': { ...exported({ light: colors, dark: colors }), semantic: { danger: 'red', success: 'green' } },
  '@/components/useColorScheme': { useColorScheme: () => 'light' },
};

test('미지원 플랫폼·옛 계약·모듈 누락 설치본은 Expo UI JS를 평가하지 않는다', () => {
  for (const [os, version, features, installed] of [
    ['android', 40, ['native_ui_controls'], true], ['ios', 39, ['native_ui_controls'], true],
    ['ios', 40, [], true], ['ios', 40, ['native_ui_controls'], false],
  ] as const) {
    const module = loadModule<any>('lib/nativeUI.ts', {
      'react-native': { Platform: { OS: os } },
      expo: { requireOptionalNativeModule: (name: string) => name === 'KakaoNavi'
        ? { bridgeVersion: version, features } : installed ? {} : null },
      // guarded require가 잘못 실행되면 loadModule이 누락 의존성 오류로 실패한다.
    });
    assert.equal(module.nativeUI, null);
  }
  const supported = loadModule<any>('lib/nativeUI.ts', {
    'react-native': { Platform: { OS: 'ios' } }, expo: { requireOptionalNativeModule: (name: string) => name === 'KakaoNavi'
      ? { bridgeVersion: 40, features: ['native_ui_controls'] } : {} },
    '@expo/ui/swift-ui': views, '@expo/ui/swift-ui/modifiers': modifiers,
  });
  assert.equal(supported.nativeUI.views, views);
});

test('네이티브 선택은 유효한 변경만 전달하고 비활성·초기 동일 값은 무시한다', () => {
  let changes = 0;
  const module = loadModule<any>('components/ui/NativeChoiceControl.tsx', deps);
  const props = { value: 'all', options: [{ value: 'all', label: '전체' }, { value: 'places', label: '장소' }],
    label: '제보 종류', presentation: 'menu', onChange: () => changes++ };
  const tree = module.default(props);
  assert.equal(tree.props.colorScheme, 'light');
  assert.equal(tree.props.ignoreSafeArea, 'container', '화면 safe area는 부모 RN 레이아웃이 관리한다');
  const menu = nodes(tree).find(node => node.type === 'Menu');
  const picker = nodes(tree).find(node => node.type === 'Picker');
  assert.equal(tree.props.style.width, 72); assert.equal(tree.props.style.height, 32);
  assert.equal(picker.props.label, '제보 종류');
  assert.equal(picker.props.modifiers.some((modifier: any) => modifier.name === 'accessibilityLabel'), false,
    'Picker 자체 label을 다시 덮어 VoiceOver 이름을 중복하지 않는다');
  assert.ok(menu.props.modifiers.some((modifier: any) => modifier.name === 'accessibilityIdentifier' && modifier.value === 'native-choice-제보 종류'));
  picker.props.onSelectionChange('all'); picker.props.onSelectionChange(null); picker.props.onSelectionChange('unknown');
  assert.equal(changes, 0);
  picker.props.onSelectionChange('places'); assert.equal(changes, 1);
  nodes(module.default({ ...props, enabled: false })).find(node => node.type === 'Picker').props.onSelectionChange('places');
  assert.equal(changes, 1);
  assert.deepEqual(module.default({ ...props, presentation: 'segmented' }).props.style.width, '100%');
});

test('설정 네이티브 행은 표시 전용·중복 잠금·파괴적 확인 진입을 구분한다', () => {
  const calls: string[] = [];
  const module = loadModule<any>('components/ui/NativeSettingsGroup.tsx', deps);
  const tree = module.default({ rows: [
    { key: 'version', label: '버전', value: '1.2.11' },
    { key: 'kakao', label: '카카오', disabled: true, onPress: () => calls.push('link') },
    { key: 'naver', label: '네이버', loading: true, onPress: () => calls.push('link') },
    { key: 'delete-account', label: '회원 탈퇴', destructive: true, onPress: () => calls.push('confirmation') },
  ] });
  const buttons = nodes(tree).filter(node => node.type === 'Button');
  assert.equal(nodes(tree).find(node => node.type === 'Host').props.ignoreSafeArea, 'container');
  assert.equal(buttons.length, 3, '최신 버전 행에는 스토어 액션을 만들지 않는다');
  assert.ok(buttons.every(button => button.props.children.props.modifiers.some((modifier: any) =>
    modifier.name === 'contentShape' && modifier.value.shape === 'rectangle')), '글자 외의 행 여백도 같은 탭 영역이다');
  buttons.forEach(button => button.props.onPress());
  assert.deepEqual(calls, ['confirmation']);
  assert.equal(buttons[2].props.role, 'destructive');
});

test('로그인 수단의 연결 여부를 완료 아이콘과 연결 버튼으로 표시한다', () => {
  let presses = 0;
  const module = loadModule<any>('components/ui/NativeSettingsGroup.tsx', deps);
  const tree = module.default({ rows: [
    { key: 'email', label: '이메일', value: '연결됨', connected: true },
    { key: 'apple', label: 'Apple', value: '연결됨', actionLabel: '연결', onPress: () => presses++ },
    { key: 'kakao', label: '카카오', value: '연결됨', actionLabel: '연결', loading: true, onPress: () => presses++ },
    { key: 'google', label: 'Google', value: '연결됨', actionLabel: '연결', connected: true, onPress: () => presses++ },
  ] });
  assert.equal(nodes(tree).find(node => node.type === 'Image')?.props.systemName, 'checkmark.circle.fill');
  const [link, loading, connected] = nodes(tree).filter(node => node.type === 'Button');
  assert.ok(nodes(link).some(node => node.type === 'Text' && node.props.children === '연결'));
  assert.ok(link.props.modifiers.some((modifier: any) => modifier.name === 'buttonStyle' && modifier.value === 'bordered'));
  assert.ok(nodes(loading).some(node => node.type === 'Text' && node.props.children === '연결'));
  assert.ok(nodes(loading).some(node => node.type === 'OverlayContent' && node.props.children.type === 'ProgressView'));
  assert.ok(link.props.modifiers.some((modifier: any) => modifier.name === 'accessibilityLabel' && modifier.value === 'Apple 연결'));
  assert.ok(connected.props.modifiers.some((modifier: any) => modifier.name === 'accessibilityHidden'));
  assert.equal(nodes(tree).filter(node => node.type === 'ZStack').length, 3);
  link.props.onPress();
  loading.props.onPress();
  connected.props.onPress();
  assert.equal(presses, 1);
});

test('설정 화면은 네이티브 행에서도 업데이트·테마·로그인 연결·탈퇴 확인 조건을 보존한다', () => {
  let hasUpdate = false, storeOpens = 0, deletes = 0;
  const modes: string[] = [], alerts: any[][] = [], routes: string[] = [];
  const user = { identities: [{ provider: 'email' }, { provider: 'kakao' }] };
  const module = loadModule<any>('app/settings.tsx', {
    ...deps,
    react: { useState: (initial: any) => [typeof initial === 'function' ? initial() : initial, () => {}], useEffect() {} },
    'react-native': { Platform: { OS: 'ios' }, ScrollView: 'Scroll', View: 'View', Text: 'Text',
      Pressable: 'Pressable', Switch: 'Switch', StyleSheet: { create: (s: any) => s } },
    'expo-router': { router: { push: (path: string) => routes.push(path), replace() {} } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 60, bottom: 30 }) },
    '@/components/navigation/headerScroll': { useTrackHeaderScroll: () => () => {} },
    '@/components/navigation/headerSpacing': headerSpacing,
    '@expo/vector-icons/Ionicons': exported('Icon'),
    '@/hooks/useAppUpdate': { useAppUpdate: () => ({ current: '1.2.11', hasUpdate, openStore: () => storeOpens++ }) },
    '@/stores/useAuthStore': { useAuthStore: (select: any) => select({ user }) },
    '@/stores/useThemeStore': { useThemeStore: () => ({ mode: 'system', setMode: (mode: string) => modes.push(mode) }) },
    '@/stores/useHapticsStore': { useHapticsStore: (select: any) => select({ enabled: true, setEnabled() {} }) },
    '@/lib/api/account': { deleteAccount: () => { deletes++; } }, '@/lib/toast': {},
    '@/lib/dialog': { appAlert: (...args: any[]) => alerts.push(args) },
    '@/lib/supabase': {}, '@/lib/socialAuthError': {}, '@/lib/haptics': { haptics: {} },
    '@/components/ui/NativeChoiceControl': exported('NativeChoice'),
    '@/components/ui/NativeSettingsGroup': exported('NativeGroup'),
  });
  let tree = module.default();
  const rows = () => nodes(tree).filter(node => node.type === 'NativeGroup').flatMap(node => Array.from(node.props.rows)) as any[];
  assert.equal(rows().find(row => row.key === 'version').onPress, undefined);
  hasUpdate = true; tree = module.default();
  rows().find(row => row.key === 'version').onPress(); assert.equal(storeOpens, 1);
  nodes(tree).find(node => node.type === 'NativeChoice').props.onChange('dark');
  assert.deepEqual(modes, ['dark']);
  rows().find(row => row.key === 'terms').onPress(); assert.deepEqual(routes, ['/legal/terms']);
  rows().find(row => row.key === 'delete-account').onPress();
  assert.equal(alerts.length, 1); assert.equal(deletes, 0);
  alerts[0][2][1].onPress(); assert.equal(alerts.length, 2); assert.equal(deletes, 0);
  const login = nodes(tree).find(node => typeof node.type === 'function');
  const methods = login.type(login.props).props.rows;
  assert.equal(methods.find((row: any) => row.key === 'kakao').onPress, undefined);
  assert.equal(methods.find((row: any) => row.key === 'kakao').connected, true);
  assert.equal(typeof methods.find((row: any) => row.key === 'naver').onPress, 'function');
});

test('UIKit 선택 모듈은 native41 capability와 실제 view가 모두 있을 때만 로드한다', () => {
  for (const [version, features, installed, expected] of [
    [40, ['native_ui_controls', 'native_segmented_controls'], true, false],
    [41, ['native_ui_controls'], true, false],
    [41, ['native_ui_controls', 'native_segmented_controls'], false, false],
    [41, ['native_ui_controls', 'native_segmented_controls'], true, true],
  ] as const) {
    const control = () => null;
    const module = loadModule<any>('lib/nativeUI.ts', {
      'react-native': { Platform: { OS: 'ios' }, UIManager: { getViewManagerConfig: () => installed ? {} : null } },
      expo: { requireOptionalNativeModule: (name: string) => name === 'KakaoNavi' ? { bridgeVersion: version, features } : {} },
      '@expo/ui/swift-ui': views, '@expo/ui/swift-ui/modifiers': modifiers,
      ...(expected ? { '@react-native-segmented-control/segmented-control': { default: control } } : {}),
    });
    assert.equal(module.NativeSegmentedControl, expected ? control : null);
  }
});

test('UIKit 세그먼트는 실제44pt·큰 글자 높이를 갖고 잘못된 선택과 비활성을 무시한다', () => {
  const Control = () => null; let changes = 0;
  const module = loadModule<any>('components/ui/NativeChoiceControl.tsx', {
    ...deps, 'react-native': { ...deps['react-native'], useWindowDimensions: () => ({ fontScale: 1.5 }) },
    '@/lib/nativeUI': { nativeUI: { views, modifiers }, NativeSegmentedControl: Control },
  });
  const props = { presentation: 'segmented', value: 'a', label: '활동 종류', options: [
    { value: 'a', label: '내 제보' }, { value: 'b', label: '알림 2', accessibilityLabel: '읽지 않은 알림2개' },
  ], onChange: () => changes++ };
  const choice = (enabled: boolean) => nodes(module.default({ ...props, enabled })).find(node => node.type === Control);
  const tree = choice(true);
  assert.equal(tree.props.style.height, 54);
  assert.equal(tree.props.fontStyle.fontFamily, 'Pretendard-Medium');
  assert.equal(tree.props.activeFontStyle.fontFamily, 'Pretendard-SemiBold');
  assert.equal(tree.props.accessibilityHint, '읽지 않은 알림2개');
  assert.deepEqual(Array.from(tree.props.values), ['내 제보', '알림 2'], '접근성 설명을 보이는 라벨로 늘이지 않는다');
  tree.props.onChange({ nativeEvent: { selectedSegmentIndex: -1 } });
  tree.props.onChange({ nativeEvent: { selectedSegmentIndex: 0 } });
  assert.equal(changes, 0);
  tree.props.onChange({ nativeEvent: { selectedSegmentIndex: 1 } }); assert.equal(changes, 1);
  choice(false).props.onChange({ nativeEvent: { selectedSegmentIndex: 1 } });
  assert.equal(changes, 1);
});

test('세그먼트는 가로 배치 안에서도 폭이 0으로 줄지 않는다', () => {
  // 설정의 테마 행처럼 flexDirection row인 부모에서는 폭을 정하지 않은 감싸는 뷰가 사라진다.
  for (const UIKit of [() => null, null]) {
    const module = loadModule<any>('components/ui/NativeChoiceControl.tsx', {
      ...deps, '@/lib/nativeUI': { nativeUI: { views, modifiers }, NativeSegmentedControl: UIKit },
    });
    const tree = module.default({ presentation: 'segmented', label: '테마', value: 'a', options: [{ value: 'a', label: '가' }], onChange() {} });
    const outer = tree.type === 'GestureDetector' ? tree.props.children : tree;
    assert.equal(outer.props.style.width, '100%', UIKit ? 'UIKit' : 'SwiftUI');
  }
});

test('UIKit 탭 이벤트가 빠져도 선택하고, 드래그와 중복 이벤트는 기존 경로를 따른다', () => {
  const Control = () => null;
  for (const isRTL of [false, true]) {
    const selected: string[] = [];
    const module = loadModule<any>('components/ui/NativeChoiceControl.tsx', {
      ...deps, 'react-native': { ...deps['react-native'], I18nManager: { isRTL } },
      '@/lib/nativeUI': { nativeUI: { views, modifiers }, NativeSegmentedControl: Control },
    });
    const tree = module.default({ presentation: 'segmented', label: '제보 종류', value: 'place', options: [
      { value: 'place', label: '장소' }, { value: 'hazard', label: '위험' }, { value: 'feedback', label: '건의' },
    ], onChange: (value: string) => selected.push(value) });
    const tap = tree.props.gesture;
    tap({ x: 50 }, true);
    tree.props.children.props.onLayout({ nativeEvent: { layout: { width: 300 } } });
    tap({ x: isRTL ? 50 : 250 }, false);
    tap({ x: 300 }, true);
    assert.deepEqual(selected, []);
    tap({ x: isRTL ? 50 : 250 }, true);
    const native = tree.props.children.props.children;
    native.props.onChange({ nativeEvent: { selectedSegmentIndex: 2 } });
    native.props.onChange({ nativeEvent: { selectedSegmentIndex: 1 } });
    assert.deepEqual(selected, ['feedback', 'hazard']);
  }
});

test('테마 세그먼트는 다음 렌더 전에 원래 항목으로 돌아와도 마지막 선택을 전달한다', () => {
  const Control = () => null;
  for (const UIKit of [Control, null]) {
    const selected: string[] = [];
    const module = loadModule<any>('components/ui/NativeChoiceControl.tsx', {
      ...deps, '@/lib/nativeUI': { nativeUI: { views, modifiers }, NativeSegmentedControl: UIKit },
    });
    const tree = module.default({ presentation: 'segmented', label: '테마', value: 'system', options: [
      { value: 'system', label: '시스템' }, { value: 'light', label: '라이트' }, { value: 'dark', label: '다크' },
    ], onChange: (value: string) => selected.push(value) });
    if (UIKit) {
      const native = nodes(tree).find(node => node.type === UIKit);
      const choose = (index: number) => native.props.onChange({ nativeEvent: { selectedSegmentIndex: index } });
      choose(2);
      choose(0);
      choose(0);
    } else {
      const picker = nodes(tree).find(node => node.type === 'Picker');
      picker.props.onSelectionChange('dark');
      picker.props.onSelectionChange('system');
      picker.props.onSelectionChange('system');
    }
    assert.deepEqual(selected, ['dark', 'system'], UIKit ? 'UIKit' : 'SwiftUI');
  }
});
