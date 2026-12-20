import assert from 'node:assert/strict';
import test from 'node:test';
import type { GuideLookupShortcut, GuideScreenShortcut } from '@/components/navigation/GuideShortcuts';
import { loadModule } from './helpers/loadModule';
import { guideControlColor } from '@/components/navigation/guideControlColor';

type Element = { type: string | ((props: Record<string, unknown>) => Element); props: Record<string, any> };
const jsx = (type: Element['type'], props: Element['props']): Element => ({ type, props });

function fixture(bridgeVersion = 100) {
  const motion: { target: number; duration: number; reduceMotion: string }[] = [];
  let shared: { value: number } | undefined;
  let lastTop: unknown;
  const { default: Shortcuts } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideShortcuts.tsx',
    {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: { useEffect: (apply: () => void, [, top]: unknown[]) => {
        if (lastTop !== top) apply();
        lastTop = top;
      } },
      'react-native': { Pressable: 'Pressable', View: 'View', StyleSheet: { create: (style: unknown) => style } },
      'react-native-reanimated': {
        __esModule: true, default: { View: 'Animated.View' },
        Easing: { bezier: () => 'ease-in-out' }, ReduceMotion: { System: 'system' },
        useSharedValue: (value: number) => shared ??= { value },
        useAnimatedStyle: (read: () => unknown) => read(),
        withTiming: (target: number, options: { duration: number; reduceMotion: string }) => {
          motion.push({ target, duration: options.duration, reduceMotion: options.reduceMotion });
          return target;
        },
      },
      '@expo/vector-icons/Ionicons': 'Ionicons',
      '@expo/vector-icons/MaterialIcons': 'MaterialIcons',
      '@/components/ui/GlassSurface': { __esModule: true, default: 'GlassSurface' },
      '@/components/useColorScheme': { useColorScheme: () => 'light' },
      '@/constants/Colors': { __esModule: true, default: { light: { text: '#18181B' } } },
      './guideControlColor': { guideControlColor },
      '@/modules/kakao-navi': {
        getKakaoNaviCapabilities: () => ({ bridgeVersion }),
      },
    },
  );
  const layout = (props: Record<string, unknown>) => Shortcuts({ docked: true, onPress() {}, ...props });
  const render = (props: Record<string, unknown>) => {
    const tree = layout(props);
    return typeof tree.type === 'function' ? tree.type(tree.props) : tree;
  };
  return { layout, render, motion };
}

test('세로 단축 버튼은 iOS 둘러보기와 복귀에서 같은 타이밍으로 움직인다', () => {
  const f = fixture();
  for (const browsing of [false, true, false]) f.render({ browsing });
  assert.deepEqual(f.motion, [12, 80, 12].map(target => ({ target, duration: 270, reduceMotion: 'system' })));
});

test('Android 세로 단축 버튼의 시작과 끝은 네이티브 터치 좌표를 사용한다', () => {
  const f = fixture();
  for (const portraitTop of [36, 90, 36]) f.render({ portraitTop });
  assert.deepEqual(f.motion.map(frame => frame.target), [36, 90, 36]);
});

test('가로와 세로의 검색·주유소는 유리 표면 안에서 탭을 받고 폴백은 회전 카드 색을 쓴다', () => {
  for (const horizontal of [true, false]) {
    const f = fixture();
    const actions: GuideLookupShortcut[] = [];
    const row = f.render({ horizontal, browsing: true, nextTurnNight: horizontal,
      onPress: (action: GuideLookupShortcut) => actions.push(action) });
    const surfaces: Element[] = row.props.children;
    for (const [index, surface] of surfaces.entries()) {
      assert.equal(surface.type, 'GlassSurface');
      assert.equal(surface.props.interactive, true);
      assert.equal(surface.props.circleDiameter, 48);
      const glassButton = surface.props.children(true);
      const fallbackButton = surface.props.children(false);
      assert.equal(glassButton.props.accessibilityLabel, ['길안내 장소 검색', '주변 주유소'][index]);
      assert.equal(glassButton.props.children.props.color, '#18181B');
      assert.equal(glassButton.props.style({ pressed: true }).at(-1).opacity, 1);
      assert.equal(fallbackButton.props.children.props.color, '#FFFFFF');
      assert.equal(fallbackButton.props.style({ pressed: true }).at(-1).opacity, 0.76);
      assert.equal(surface.props.fallbackStyle.backgroundColor, horizontal ? '#33333B' : '#3B3B43');
      (index === 0 ? glassButton.props.onPress : fallbackButton.props.onAccessibilityTap)();
    }
    assert.deepEqual(actions, ['search', 'fuel']);
    if (horizontal) {
      const layout = Object.assign({}, ...row.props.style);
      assert.equal(layout.flexDirection, 'row');
      assert.equal(layout.gap, 14);
      assert.equal(f.motion.length, 0);
    }
  }
});

test('기존 네이티브 브리지의 가로 단축 버튼은 기존 터치 영역과 간격을 맞춘다', () => {
  const props = { horizontal: true };
  const row = fixture(98).render(props);
  assert.equal(Object.assign({}, ...row.props.style).gap, 6);
  assert.equal(row.props.children.length, 2);
  assert.equal(fixture(97).render(props).props.children.length, 2);
  const portraitFuelStyle = (version: number) =>
    Object.assign({}, ...fixture(version).render({ horizontal: false }).props.children[1].props.style);
  assert.equal(portraitFuelStyle(99).marginTop, 12);
  assert.equal(portraitFuelStyle(100).marginTop, undefined);
});

test('날씨 버튼은 세로에서 주유소와 나란히 배치하고 가로에서 한 줄에 둔다', () => {
  const f = fixture(125);
  const pressed: GuideScreenShortcut[] = [];
  const props = { showWeather: true, onPress: (action: GuideScreenShortcut) => pressed.push(action) };
  const fuelRow = f.render(props).props.children[1];
  assert.equal(fuelRow.props.style.flexDirection, 'row');
  const landscape = f.render({ ...props, horizontal: true }).props.children;
  for (const surface of [fuelRow.props.children[0], landscape[2]]) {
    assert.equal(surface.props.circleDiameter, 48);
    const button = surface.props.children(true);
    assert.equal(button.props.accessibilityLabel, '길안내 날씨');
    button.props.onPress();
  }
  assert.deepEqual(pressed, ['weather', 'weather']);
});

test('길안내 메뉴가 열려도 두 바로가기는 제자리에 표시된다', () => {
  for (const horizontal of [false, true]) {
    const f = fixture();
    const closed = f.render({ horizontal, edgeInset: 12 });
    const open = f.render({ horizontal, edgeInset: 12, menuOpen: true });
    assert.deepEqual(open.props.style, closed.props.style);
    assert.equal(open.props.importantForAccessibility, 'no-hide-descendants');
    for (const surface of open.props.children) {
      assert.equal(surface.props.interactive, false);
      for (const glass of [true, false]) {
        const button = surface.props.children(glass);
        assert.equal(button.props.disabled, true);
        assert.equal(button.props.onPress, undefined);
        assert.equal(button.props.onAccessibilityTap, undefined);
        assert.equal(button.props.style({ pressed: false }).at(-1).opacity, 1);
      }
    }
  }
});

test('길안내의 장소 검색과 주유소는 안내 위 패널에서 열고 취소한다', () => {
  let mode: GuideScreenShortcut | null = null;
  let bridgeVersion = 125;
  let legacy = false;
  const forwarded: GuideLookupShortcut[] = [];
  const inlineLookup: boolean[] = [];
  const { default: Shortcuts } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideLookupShortcuts.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: { useState: () => [mode, (value: GuideScreenShortcut | null) => { mode = value; }] },
      'react-native': { StyleSheet: { absoluteFill: {} }, View: 'View' },
      './GuideShortcuts': { __esModule: true, default: 'Shortcuts' },
      './GuideLookupOverlay': { default: 'Overlay' },
      './GuideWeatherOverlay': { default: 'WeatherOverlay' },
      '@/modules/kakao-navi': { supportsKakaoNaviFeature: () => !legacy, getKakaoNaviCapabilities: () => ({ bridgeVersion }) },
    });
  const render = (horizontal = true) => Shortcuts({
    edgeInset: 12, horizontal, lookupLeftInset: 47, lookupRightInset: 9, lookupBottomInset: 20,
    children: '하단 안내 바',
    onPress: (action: GuideLookupShortcut) => forwarded.push(action),
    setInlineLookup: (open: boolean) => { inlineLookup.push(open); },
  }).props.children;

  for (const action of ['search', 'fuel'] as const) {
    const [closed] = render();
    closed.props.children[0].props.onPress(action);
    const [opened, overlay] = render();
    const [buttons, bar] = opened.props.children;
    assert.equal(buttons.props.disabled, true);
    assert.equal(buttons.props.edgeInset, 12);
    assert.equal(bar, '하단 안내 바');
    assert.deepEqual(Object.assign({}, ...opened.props.style), { left: 47, right: 9, bottom: 20 });
    assert.deepEqual(opened.props.style, closed.props.style);
    assert.deepEqual(render(false)[0].props.style, closed.props.style);
    assert.equal(overlay.props.mode, action);
    assert.equal(overlay.props.landscape, true);
    assert.equal(overlay.props.inline, true);
    overlay.props.onDismiss();
    assert.deepEqual(render()[0].props.style, closed.props.style);
    assert.equal(render()[1], null);
  }
  assert.deepEqual(forwarded, []);
  assert.deepEqual(inlineLookup, [true, false, true, false]);
  const buttons = () => render()[0].props.children[0];
  assert.equal(buttons().props.showWeather, true);
  buttons().props.onPress('weather');
  assert.equal(render()[1], null);
  assert.equal(render()[2].type, 'WeatherOverlay');
  assert.equal(render()[2].props.inline, true);
  render()[2].props.onDismiss();
  assert.deepEqual(inlineLookup, [true, false, true, false, true, false]);
  assert.deepEqual(forwarded, []);
  bridgeVersion = 124;
  assert.equal(buttons().props.showWeather, false);
  buttons().props.onPress('weather');
  assert.equal(render()[2], null);
  legacy = true;
  render()[0].props.children[0].props.onPress('search');
  assert.deepEqual(forwarded, ['search']);
  assert.equal(render()[1], null);
});

test('길안내 날씨는 동의와 최신 안내 위치가 있을 때만 반올림한 좌표를 조회한다', async () => {
  let allowed = false;
  let revision = 1;
  let gpsRequests = 0;
  let position: unknown;
  let effect = () => {};
  let weatherRequest: [number | null, number | null] = [null, null];
  const { default: WeatherOverlay } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideWeatherOverlay.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: {
        useEffect: (run: () => void) => { effect = run; },
        useState: (initial: unknown) => initial === undefined
          ? [position, (value: unknown) => { position = value; }] : [initial, () => {}],
      },
      'react-native': {
        ActivityIndicator: 'ActivityIndicator', Pressable: 'Pressable', ScrollView: 'ScrollView', View: 'View',
        StyleSheet: { absoluteFill: {}, create: (styles: unknown) => styles },
      },
      '@expo/vector-icons/Ionicons': 'Ionicons',
      '@tanstack/react-query': { QueryClientProvider: 'QueryClientProvider' },
      'react-native-safe-area-context': { SafeAreaProvider: 'SafeAreaProvider' },
      '@/components/map/WeatherSheet': { RidingWeatherDetails: 'RidingWeatherDetails' },
      '@/components/ui/AppText': { Text: 'Text' },
      '@/components/useColorScheme': { useColorScheme: () => 'light' },
      '@/constants/Colors': { __esModule: true, default: { light: {} } },
      '@/hooks/useProviderLocationAllowed': { useProviderLocationAllowed: (provider: string) => {
        assert.equal(provider, 'kma');
        return allowed;
      } },
      '@/hooks/useWeather': {
        weatherGridCoordinate: (value: number | undefined) => value === undefined ? null : +value.toFixed(2),
        useWeather: (latitude: number | null, longitude: number | null) => {
          weatherRequest = [latitude, longitude];
          return { data: {} };
        },
      },
      '@/lib/queryClient': { queryClient: {} },
      '@/modules/kakao-navi': { __esModule: true, default: { getGuideLookupContext: async (route: boolean) => {
        assert.equal(route, false);
        gpsRequests++;
        return { location: { latitude: 37.551234, longitude: 126.912345 } };
      } } },
      '@/stores/useLocationPrivacyStore': { useLocationPrivacyStore: (select: (state: { revision: number }) => unknown) =>
        select({ revision }) },
      './GuideLookupSheet': { default: 'GuideLookupSheet' },
    },
  );
  const sheet = WeatherOverlay({ inline: true, landscape: false }).props.children.props.children;
  const content = sheet.props.children as Element;
  assert.equal(typeof content.type, 'function');
  const render = content.type as Exclude<Element['type'], string>;

  render(content.props);
  effect();
  assert.equal(gpsRequests, 0);
  assert.deepEqual(weatherRequest, [null, null]);

  allowed = true;
  render(content.props);
  effect();
  await new Promise<void>(resolve => setImmediate(resolve));
  const rendered = render(content.props);
  assert.equal(gpsRequests, 1);
  assert.deepEqual(weatherRequest, [37.55, 126.91]);
  const details = rendered.props.children[1].props.children;
  assert.equal(details.type, 'RidingWeatherDetails');
  assert.equal(details.props.locationLabel, '현재 위치');

  const closing = render({ ...content.props, visible: false });
  assert.equal(closing.props.children[1].props.children.type, 'RidingWeatherDetails');
  effect();
  assert.equal(gpsRequests, 1);

  revision++;
  render(content.props);
  assert.deepEqual(weatherRequest, [null, null]);
});

test('안내 안에 붙는 검색·주유소 시트는 별도 모달을 띄우지 않는다', () => {
  const pan = {
    enabled: () => pan, activeOffsetY: () => pan, failOffsetX: () => pan,
    onStart: () => pan, onUpdate: () => pan, onEnd: () => pan,
  };
  const { default: Sheet } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideLookupSheet.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: { useState: (value: unknown) => [value, () => {}], useCallback: (callback: unknown) => callback,
        useEffect: () => {}, useRef: (current: unknown) => ({ current }) },
      'react-native': { Modal: 'Modal', Platform: { OS: 'android' }, useWindowDimensions: () => ({ height: 400 }),
        StyleSheet: { absoluteFill: {}, create: (styles: unknown) => styles } },
      'react-native-gesture-handler': { GestureHandlerRootView: 'GestureRoot', Gesture: { Pan: () => pan } },
      'react-native-reanimated': { __esModule: true, default: { View: 'Animated.View' }, Easing: { out: () => null },
        ReduceMotion: { System: 'system' }, useSharedValue: (value: unknown) => ({ value }), useAnimatedStyle: () => ({}) },
      'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, left: 35, right: 8, bottom: 0 }) },
      '@/constants/Colors': { light: { background: 'white', textSecondary: 'gray' } },
      '@/components/useColorScheme': { useColorScheme: () => 'light' },
      '@/modules/kakao-navi': { getKakaoNaviCapabilities: () => ({ bridgeVersion: 106 }) },
    });
  const props = { visible: true, landscape: true, onClose: () => {}, children: '시트 내용' };
  const inline = Sheet({ ...props, inline: true });
  assert.equal(inline.type, 'GestureRoot');
  assert.equal(inline.props.children.props.children, '시트 내용');
  assert.equal(Sheet(props).type, 'Modal');
  const content = inline.props.children.type(inline.props.children.props);
  const sheetStyle = Object.assign({}, ...content.props.children[1].props.style);
  assert.equal(sheetStyle.alignSelf, 'stretch');
  assert.equal(sheetStyle.width, undefined);
  assert.equal(sheetStyle.maxWidth, undefined);
  assert.equal(sheetStyle.paddingLeft, 35);
  assert.equal(sheetStyle.paddingRight, 8);
});
