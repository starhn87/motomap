import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { loadModule } from './helpers/loadModule';
import * as typographySizing from '../lib/typographySizing';

type Element = { type: any; props: any };
const jsx = (type: any, props: any) => ({ type, props });
const exported = (value: any) => ({ __esModule: true, default: value });
const colors = { text: 'black', textSecondary: 'gray', tint: 'black', tabIconSelected: '#007AFF', background: 'white', surfaceElevated: 'elevated', border: 'gray' };
const darkColors = { ...colors, text: '#FAFAFA', textSecondary: '#A1A1AA', tint: '#FAFAFA', tabIconSelected: '#FAFAFA', surfaceElevated: '#1A1A1A' };
const nodes = (node: any): Element[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];

function layout(os: string, unread: number, scheme = 'light', version = 27, hasNativeBars = true) {
  // 상태와 effect를 렌더 사이에 이어 준다. 타이머는 advance로만 흐른다.
  const states: unknown[] = [];
  let cursor = 0;
  let pathname = '/';
  let effect: { deps: unknown[]; cleanup?: () => void } | undefined;
  let timers: { at: number; run: () => void }[] = [];
  let now = 0;
  const trigger = Object.assign(() => null, { Icon: 'NativeIcon', Label: 'NativeLabel', Badge: 'NativeBadge' });
  const NativeTabs = Object.assign(() => null, { Trigger: trigger });
  const insets = { top: 59, bottom: 34, left: 0, right: 0 };
  const barThemes: (boolean | null)[] = [];
  let blur: (() => void) | void;
  const module = loadModule<{ default: () => Element }>('app/(tabs)/_layout.tsx', {
    '@/lib/typography': { APP_FONT_FAMILY: 'Pretendard' },
    '@/lib/typographySizing': typographySizing,
    '@/components/ui/AppText': { useAppTypographyScale: () => os === 'android' ? typographySizing.getAndroidTypographyScale(360) : 1 },
    react: { ...exported({}), useCallback: (callback: () => void) => callback,
      useState: (initial: unknown) => {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (value: unknown) => { states[index] = value; }];
      },
      useEffect: (run: () => (() => void) | void, deps: unknown[]) => {
        if (effect && effect.deps.every((dep, index) => dep === deps[index])) return;
        effect?.cleanup?.();
        effect = { deps, cleanup: run() || undefined };
      } },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    expo: { requireOptionalNativeModule: (name: string) => hasNativeBars && name === 'MotoTabSystemBarsModule' ? {
      setTheme: async (dark: boolean | null) => { barThemes.push(dark); },
    } : null },
    'react-native': { Platform: { OS: os, Version: version }, Pressable: 'Button', View: 'View', useWindowDimensions: () => ({ fontScale: 1 }),
      StyleSheet: { create: (style: unknown) => style, hairlineWidth: 0.5 } },
    '@expo/vector-icons/Ionicons': exported('Icon'),
    'expo-router': { Tabs: Object.assign(() => null, { Screen: 'LegacyScreen' }), usePathname: () => pathname,
      useFocusEffect: (focus: () => (() => void) | void) => { blur = focus(); } },
    'expo-router/unstable-native-tabs': { NativeTabs },
    'react-native-safe-area-context': { useSafeAreaInsets: () => insets },
    'react-native-reanimated': { ...exported({ View: 'AnimatedView' }), useSharedValue: () => ({ value: 1 }),
      useAnimatedStyle: (style: () => unknown) => style() },
    '@/constants/Colors': { ...exported({ light: colors, dark: darkColors }), semantic: { danger: 'red' } },
    '@/components/useColorScheme': { useColorScheme: () => scheme },
    '@/hooks/useNotifications': { useUnreadCount: () => unread },
    '@/components/navigation/SettingsButton': exported('Settings'),
    '@/assets/navigation/activity-unread/light-outline.png': 1,
    '@/assets/navigation/activity-unread/light-filled.png': 2,
    '@/assets/navigation/activity-unread/dark-outline.png': 3,
    '@/assets/navigation/activity-unread/dark-filled.png': 4,
    '@/components/navigation/NativeTabScreen': { NativeTabDeviceInsetsContext: { Provider: 'DeviceInsets' } },
    '@/components/navigation/tabOcclusion': {
      TabOcclusionContext: { Provider: 'TabOcclusion' },
      FLOATING_TAB_BAR_HEIGHT: 56,
      FLOATING_TAB_LIFT: 10,
      ANDROID_TAB_BAR_HEIGHT: 58,
      ANDROID_TAB_LIFT: 8,
      ANDROID_TAB_SIDE_INSET: 20,
      useJsTabOcclusion: () => insets.bottom + (os === 'android' ? 8 + 58 : 10 + 56),
    },
  }, {
    setTimeout: (run: () => void, delay: number) => { const timer = { at: now + delay, run }; timers.push(timer); return timer; },
    clearTimeout: (timer: unknown) => { timers = timers.filter(item => item !== timer); },
  });
  const render = () => { cursor = 0; const entry = module.default(); return entry.type(entry.props); };
  return { tree: render(), NativeTabs, trigger, insets, barThemes, blur: () => blur?.(),
    update(next: { unread?: number; pathname?: string }) {
      unread = next.unread ?? unread; pathname = next.pathname ?? pathname;
      return render();
    },
    advance(ms: number) {
      now += ms;
      const due = timers.filter(timer => timer.at <= now);
      timers = timers.filter(timer => timer.at > now);
      due.forEach(timer => timer.run());
      return render();
    } };
}

test('iOS는 UIKit 탭 4개와 작은 미읽음 점을 표시하고 탭 높이나 가짜 블러를 지정하지 않는다', () => {
  const { tree, NativeTabs, trigger, insets } = layout('ios', 12);
  assert.equal(tree.type, 'DeviceInsets');
  assert.equal(tree.props.value, insets);
  const native = nodes(tree).find(node => node.type === NativeTabs)!;
  assert.equal(native.props.minimizeBehavior, 'never');
  assert.equal(native.props.sidebarAdaptable, false);
  assert.equal(native.props.badgeBackgroundColor, 'red');
  assert.equal(native.props.style, undefined);
  assert.equal(native.props.backgroundColor, undefined);
  assert.equal(native.props.blurEffect, undefined);
  assert.equal(native.props.disableTransparentOnScrollEdge, undefined);
  assert.equal(native.props.unstable_nativeProps.tabBarHidden, undefined, '지도 시트 때문에 바를 숨기거나 레이아웃을 바꾸지 않는다');
  const tabs = nodes(tree).filter(node => node.type === trigger);
  assert.deepEqual(tabs.map(tab => tab.props.name), ['index', 'submit', 'courses', 'profile']);
  assert.ok(tabs.every(tab => tab.props.disableAutomaticContentInsets));
  assert.equal(tabs[0].props.disablePopToTop, true);
  assert.equal(tabs[0].props.disableScrollToTop, true);
  assert.deepEqual(nodes(tree).filter(node => node.type === 'NativeLabel').map(node => node.props.children), ['지도', '제보', '활동', '내 정보']);
  assert.equal(nodes(tree).some(node => node.type === 'NativeBadge'), false);
  for (const tab of [tabs[0], tabs[1], tabs[3]]) {
    const icon = nodes(tab).find(node => node.type === 'NativeIcon')!;
    assert.ok(icon.props.sf.default && icon.props.sf.selected);
  }
  assert.equal(tabs[2].props.accessibilityLabel, '활동, 읽지 않은 알림 있음');
  const lightIcon = nodes(tabs[2]).find(node => node.type === 'NativeIcon')!;
  assert.equal(lightIcon.props.renderingMode, 'original');
  assert.deepEqual({ ...lightIcon.props.src }, { default: 1, selected: 2 });

  const dark = layout('ios', 1, 'dark');
  const darkActivity = nodes(dark.tree).find(node => node.type === dark.trigger && node.props.name === 'courses')!;
  const darkIcon = nodes(darkActivity).find(node => node.type === 'NativeIcon')!;
  assert.equal(darkIcon.props.renderingMode, 'original');
  assert.deepEqual({ ...darkIcon.props.src }, { default: 3, selected: 4 });

  const read = layout('ios', 0);
  const readActivity = nodes(read.tree).find(node => node.type === read.trigger && node.props.name === 'courses')!;
  assert.equal(readActivity.props.accessibilityLabel, '활동');
  const readIcon = nodes(readActivity).find(node => node.type === 'NativeIcon')!;
  assert.equal(readIcon.props.src, undefined);
  assert.deepEqual({ ...readIcon.props.sf }, { default: 'bell', selected: 'bell.fill' });
});

test('iOS 활동 탭 아이콘은 탭 이동이 멎은 뒤 한 번만 바뀌고 접근성 이름은 바로 바뀐다', () => {
  const app = layout('ios', 2);
  const activity = (tree: Element) => {
    const tab = nodes(tree).find(node => node.type === app.trigger && node.props.name === 'courses')!;
    return { dot: !!nodes(tab).find(node => node.type === 'NativeIcon')!.props.src, label: tab.props.accessibilityLabel };
  };
  // 활동 탭으로 들어가자마자 읽음 처리된다
  app.update({ pathname: '/courses' });
  assert.deepEqual(activity(app.update({ unread: 0 })), { dot: true, label: '활동' });
  assert.equal(activity(app.advance(500)).dot, true, '유리 렌즈가 지나는 동안에는 아이콘을 바꾸지 않는다');
  // 바뀌기 전에 다른 탭으로 옮기면 새 이동이 멎을 때까지 다시 기다린다
  app.update({ pathname: '/' });
  assert.equal(activity(app.advance(500)).dot, true);
  assert.equal(activity(app.advance(200)).dot, false);
  // 들어가면서 새로 받은 알림이 곧바로 읽음 처리되면 점을 띄우지 않는다
  app.update({ unread: 1, pathname: '/courses' });
  assert.equal(activity(app.advance(200)).dot, false);
  app.update({ unread: 0 });
  assert.equal(activity(app.advance(1000)).dot, false);
  // 머무는 동안 온 알림의 점은 켜진다
  app.update({ unread: 1 });
  assert.equal(activity(app.advance(700)).dot, true);
});

test('Android·웹은 기존 JS 탭과 4개 경로를 유지하고 탭은 화면 높이를 차지하지 않는다', () => {
  for (const os of ['android', 'web']) {
    const { tree } = layout(os, 0);
    assert.equal(tree.type, 'TabOcclusion');
    const tabs = tree.props.children;
    assert.deepEqual(nodes(tabs).filter(node => node.type === 'LegacyScreen').map(node => node.props.name), ['index', 'submit', 'courses', 'profile']);
    assert.equal(tabs.props.screenOptions.tabBarStyle.position, 'absolute');
    assert.equal(tabs.props.screenOptions.tabBarActiveTintColor, os === 'android' ? darkColors.text : colors.tabIconSelected);
    const bar = tabs.props.screenOptions.tabBarStyle;
    assert.equal(bar.height, os === 'android' ? 58 : 56);
    assert.equal(bar.bottom, os === 'android' ? 42 : 44);
    assert.equal(tree.props.value, bar.height + bar.bottom);
    if (os === 'android') {
      assert.equal(bar.start, 20);
      assert.equal(bar.end, 20);
      assert.equal(bar.paddingBottom, 6);
    }
    assert.equal(tabs.props.screenOptions.headerTitleStyle.fontWeight, '700');
    assert.equal(tabs.props.screenOptions.headerStyle.backgroundColor, colors.background);
  }
});

test('Android 탭은 브랜드 표면과 대비되는 전경색 및 선택·미선택 아이콘 형태를 사용한다', () => {
  const expected = [['map', 'map-outline'], ['add-circle', 'add-circle-outline'],
    ['notifications', 'notifications-outline'], ['person', 'person-outline']];
  for (const scheme of ['light', 'dark']) {
    const { tree, barThemes, blur } = layout('android', 0, scheme);
    const tabs = tree.props.children;
    const screens = nodes(tabs).filter(node => node.type === 'LegacyScreen');
    const options = tabs.props.screenOptions;
    assert.equal(options.tabBarStyle.backgroundColor, scheme === 'light' ? colors.tint : darkColors.surfaceElevated);
    assert.equal(options.tabBarActiveTintColor, darkColors.text);
    assert.equal(options.tabBarInactiveTintColor, darkColors.textSecondary);
    assert.deepEqual(barThemes, [scheme === 'dark']);
    blur();
    assert.deepEqual(barThemes, [scheme === 'dark', null]);
    screens.forEach((screen, index) => {
      const icon = (focused: boolean) => screen.props.options.tabBarIcon({ color: 'black', focused }).props.name;
      assert.deepEqual([icon(true), icon(false)], expected[index]);
    });
  }
});

test('시스템 바 모듈이 없는 Android에서도 브랜드 탭을 렌더한다', () => {
  const { tree, barThemes, blur } = layout('android', 0, 'light', 27, false);
  assert.equal(tree.props.children.props.screenOptions.tabBarStyle.backgroundColor, colors.tint);
  blur();
  assert.deepEqual(barThemes, []);
});

test('Android 활동 탭은 5dp 원형의 미읽음 점을 표시하고 기존 버튼으로 터치를 전달한다', () => {
  for (const unread of [0, 3]) {
    const { tree } = layout('android', unread);
    const activity = nodes(tree).find(node => node.props.name === 'courses')!;
    const options = activity.props.options;
    assert.equal(options.tabBarBadge, undefined);
    for (const focused of [false, true]) {
      const entry = options.tabBarIcon({ color: 'black', focused });
      const icon = nodes(entry.type(entry.props));
      assert.equal(icon.find(node => node.type === 'Icon')?.props.name, focused ? 'notifications' : 'notifications-outline');
      const dots = icon.filter(node => node.type === 'View');
      assert.equal(dots.length, unread > 0 ? 1 : 0);
      if (dots.length) {
        const { style, pointerEvents, accessible, importantForAccessibility } = dots[0].props;
        assert.deepEqual([style.position, style.width, style.height, style.borderRadius, style.backgroundColor],
          ['absolute', 5, 5, 2.5, 'red']);
        assert.deepEqual([pointerEvents, accessible, importantForAccessibility], ['none', false, 'no']);
      }
      let taps = 0;
      const entryButton = options.tabBarButton({ onPress: () => { taps++; }, accessibilityLabel: '활동',
        accessibilityState: { selected: focused }, children: entry });
      const button = entryButton.type(entryButton.props);
      assert.equal(button.props.children, entry);
      assert.equal(button.props.accessibilityRole, 'button');
      assert.equal(button.props.accessibilityLabel, '활동');
      assert.equal(button.props.accessibilityState.selected, focused);
      button.props.onPress();
      assert.equal(taps, 1);
    }
  }
});

test('웹 활동 탭은 기존 텍스트 배지 옵션을 사용한다', () => {
  const activity = nodes(layout('web', 3).tree).find(node => node.props.name === 'courses')!;
  assert.equal(activity.props.options.tabBarBadge, '');
  assert.deepEqual({ ...activity.props.options.tabBarBadgeStyle }, { backgroundColor: 'red', minWidth: 7, width: 7, height: 7 });
});

test('iOS 탭은 host 테마를 상속하고 trigger에 이전 테마를 복사해 고정하지 않는다', () => {
  for (const scheme of ['light', 'dark']) {
    const { tree, NativeTabs, trigger } = layout('ios', 0, scheme);
    const native = nodes(tree).find(node => node.type === NativeTabs)!;
    assert.equal(native.props.unstable_nativeProps.colorScheme, scheme);
    const selected = scheme === 'light' ? 'black' : '#FAFAFA';
    assert.equal(native.props.tintColor, selected);
    assert.equal(native.props.iconColor.selected, selected);
    const tabs = nodes(tree).filter(node => node.type === trigger);
    assert.ok(tabs.every(tab => tab.props.unstable_nativeProps?.ios?.experimental_userInterfaceStyle === undefined));
  }
});

test('Glass 이전 iOS도 라이트 외형에 다크 배경·흰 선택색을 강제하지 않는다', () => {
  const { tree, NativeTabs } = layout('ios', 0, 'light', 18);
  const native = nodes(tree).find(node => node.type === NativeTabs)!;
  assert.equal(native.props.unstable_nativeProps.colorScheme, 'light');
  assert.equal(native.props.backgroundColor, undefined);
  assert.equal(native.props.blurEffect, undefined);
  assert.equal(native.props.disableTransparentOnScrollEdge, undefined);
  assert.equal(native.props.iconColor.selected, 'black');
});


function frameFixture(os = 'ios') {
  let focused = false;
  let cursor = 0;
  const states: unknown[] = [];
  let effects: (() => void)[] = [];
  const insets = { top: 59, bottom: 34, left: 0, right: 0 };
  const Screen = () => null;
  const module = loadModule<any>('components/navigation/NativeTabScreen.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: { createContext: () => ({ Provider: 'DeviceInsets' }), useContext: () => insets,
      useState: (initial: unknown) => {
        const index = cursor++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (value: unknown) => { states[index] = typeof value === 'function' ? (value as (prev: unknown) => unknown)(states[index]) : value; }];
      },
      useEffect: (fn: () => void) => effects.push(fn) },
    'expo-router': { useIsFocused: () => focused },
    'react-native': { Platform: { OS: os }, Text: 'Text', View: 'View', StyleSheet: { create: (style: any) => style, hairlineWidth: 0.5 } },
    'react-native-screens/experimental': { SafeAreaView: 'NativeSafeArea' },
    'react-native-safe-area-context': { SafeAreaInsetsContext: { Provider: 'DeviceEdges' }, useSafeAreaInsets: () => insets },
    './headerScroll': { HeaderScrollProvider: 'ScrollProvider' },
    './headerInset': { HeaderInsetContext: { Provider: 'HeaderInset' } },
    '@/components/ui/HeaderBackdrop': exported('Backdrop'),
    './tabOcclusion': { TabOcclusionContext: { Provider: 'TabOcclusion' } },
    '@/constants/Colors': exported({ light: colors }), '@/components/useColorScheme': { useColorScheme: () => 'light' }, './SettingsButton': exported('Settings'),
  });
  const wrap = (options: any) => module.withNativeTabScreen(Screen, options);
  const render = (wrapped: () => Element) => {
    cursor = 0;
    const entry = wrapped();
    if (entry.type === Screen) return entry;
    const tree = entry.type(entry.props);
    effects.forEach(fn => fn()); effects = [];
    return tree;
  };
  return { Screen, wrap, render, insets, focus(value: boolean) { focused = value; } };
}

test('상단 안전영역은 헤더에 한 번만 포함하고 콘텐츠는 같은 총높이를 피한다', () => {
  const app = frameFixture(); app.focus(true);
  const screen = app.wrap({ title: '내 정보' });
  let tree = app.render(screen);
  assert.equal(nodes(tree).find(node => node.type === 'NativeSafeArea')?.props.edges.top, false);
  assert.equal(nodes(tree).find(node => node.type === 'HeaderInset')?.props.value, app.insets.top + 44);
  const header = nodes(tree).find(node => node.type === 'View' && Array.isArray(node.props.style) && node.props.style[0]?.zIndex === 10)!;
  header.props.onLayout({ nativeEvent: { layout: { height: app.insets.top + 44 } } });
  tree = app.render(screen);
  assert.equal(nodes(tree).find(node => node.type === 'HeaderInset')?.props.value, app.insets.top + 44);
});

test('iOS 화면은 첫 포커스 전까지 본체를 미루고 이후에는 탭 이탈에도 같은 본체를 보존한다', () => {
  const app = frameFixture();
  const wrapped = app.wrap({ title: '내 정보', settings: true });
  assert.equal(nodes(app.render(wrapped)).some(node => node.type === app.Screen), false);
  app.focus(true);
  let tree = app.render(wrapped);
  assert.equal(nodes(tree).some(node => node.type === app.Screen), true);
  app.focus(false);
  tree = app.render(wrapped);
  assert.equal(nodes(tree).find(node => node.type === app.Screen)?.type, app.Screen);
  assert.equal(nodes(tree).find(node => node.type === 'Text')?.props.children, '내 정보');
  assert.equal(nodes(tree).some(node => node.type === 'Settings'), true);
  const header = nodes(tree).find(node => node.type === 'View' && Array.isArray(node.props.style) && node.props.style[0]?.zIndex === 10);
  assert.equal(header?.props.style[0].borderBottomWidth, undefined);
  assert.equal(nodes(header).some(node => node.type === 'Backdrop'), true);
  assert.equal(nodes(tree).find(node => node.type === 'HeaderInset')?.props.value, app.insets.top + 44);
  assert.equal(tree.props.value, app.insets, '전체화면 모달에는 탭 높이가 섞이지 않은 기기 inset을 전달');
  assert.deepEqual({ ...nodes(tree).find(node => node.type === 'NativeSafeArea')?.props.edges }, { top: false, bottom: false, left: true, right: true });
});

test('지도에는 새 상단 헤더가 없고 Android에는 native safe-area·중복 헤더를 추가하지 않는다', () => {
  const app = frameFixture();
  app.focus(true);
  const tree = app.render(app.wrap({}));
  assert.equal(nodes(tree).some(node => node.type === 'Text'), false);
  assert.equal(nodes(tree).find(node => node.type === 'NativeSafeArea')?.props.edges.top, false);
  const android = frameFixture('android');
  assert.equal(android.render(android.wrap({ title: '탐색' })).type, android.Screen);
});

test('설정은 로그인과 무관하게 텍스트 없는 44pt Glass 아이콘으로 연다', () => {
  let pushed = '';
  const module = loadModule<any>('components/navigation/SettingsButton.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    '@expo/vector-icons/Ionicons': exported('Icon'), 'expo-router': { router: { push: (url: string) => { pushed = url; } } },
    'react-native': { Pressable: 'Button', Text: 'Text', View: 'View', StyleSheet: { create: (style: any) => style } },
    '@/constants/Colors': { ...exported({ light: colors }), semantic: { danger: 'red' } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/components/ui/GlassButton': exported('Glass'),
  });
  const tree = module.default();
  assert.equal(tree.props.accessibilityLabel, '설정');
  assert.equal(nodes(tree).some(node => node.type === 'Text'), false);
  const glass = nodes(tree).find(node => node.type === 'Glass')!;
  assert.equal(glass.props.style.width, 44); assert.equal(glass.props.style.height, 44);
  tree.props.onPress(); assert.equal(pushed, '/settings');
});

test('지도 마커는 상세만 열고 검색 결과는 지도 높이에 맞춰 카메라를 보정한다', () => {
  const path = 'components/map/MapHome.tsx';
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const markerHandlers = ['handleMarkerPress', 'handleTempPlaceSelect'];
  const searchHandlers = ['handleSearchSelect', 'handleSearchPointSelect'];
  const names = [...markerHandlers, ...searchHandlers];
  const handlers = new Map<string, ts.Expression>();
  let offset: ts.FunctionDeclaration | undefined, onLayout: ts.Expression | undefined;
  function visit(node: ts.Node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === 'sheetLatOffset') offset = node;
    if (ts.isJsxAttribute(node) && node.name.getText(ast) === 'onLayout' && node.initializer && ts.isJsxExpression(node.initializer)) {
      const expression = node.initializer.expression;
      if (expression?.getText(ast).includes('setMapViewportHeight')) onLayout = expression;
    }
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isCallExpression(node.initializer)) {
      const name = node.name.getText(ast);
      if (names.includes(name)) handlers.set(name, node.initializer.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(offset && onLayout);
  assert.equal(handlers.size, names.length);
  const definitions = [...handlers].map(([name, handler]) => `${name}: ${handler.getText(ast)}`).join(', ');
  const { outputText } = ts.transpileModule(`${offset.getText(ast)}\nmodule.exports = { layout: ${onLayout.getText(ast)}, ${definitions} };`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  });
  const context: any = {
    mapViewportHeight: 900,
    setMapViewportHeight: (height: number) => { context.mapViewportHeight = height; },
    followingRef: { current: true },
    didCenterOnUserRef: { current: false },
    mapRef: { current: { animateCameraTo: (camera: any) => { context.camera = camera; } } },
    track: { placeViewed() {} },
    setHighlightReview() {}, setSelectedPlaceId() {}, setSelectedStation() {},
    setSelectedPlace: (place: any) => { context.selectedPlace = place; },
    setTempPlace: (place: any) => { context.tempPlace = place; },
    module: { exports: {} },
  };
  new Script(outputText).runInNewContext(context);
  const api = context.module.exports;
  const place = { id: 'place', latitude: 37.5, longitude: 127 };
  api.handleMarkerPress(place);
  assert.equal(context.selectedPlace, place);
  assert.equal(context.camera, undefined);
  assert.equal(context.didCenterOnUserRef.current, true);
  assert.equal(context.followingRef.current, false);
  context.followingRef.current = true;
  context.didCenterOnUserRef.current = false;
  api.handleTempPlaceSelect(place);
  assert.equal(context.tempPlace, place);
  assert.equal(context.camera, undefined);
  assert.equal(context.didCenterOnUserRef.current, true);
  assert.equal(context.followingRef.current, false);

  for (const name of searchHandlers) {
    api.layout({ nativeEvent: { layout: { height: 700 } } });
    assert.equal(context.mapViewportHeight, 700);
    api[name](place);
    const first = context.camera.latitude;
    api.layout({ nativeEvent: { layout: { height: 400 } } });
    api[name](place);
    assert.ok(context.camera.latitude > first, '가용 지도 높이가 줄면 수직 보정도 줄어야 함');
    assert.equal(context.camera.longitude, 127);
  }
});
