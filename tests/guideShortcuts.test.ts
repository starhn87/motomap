import assert from 'node:assert/strict';
import test from 'node:test';
import type { GuideLookupShortcut } from '@/components/navigation/GuideShortcuts';
import { loadModule } from './helpers/loadModule';
import { guideControlColor } from '@/components/navigation/guideControlColor';

type Element = { type: string | ((props: Record<string, unknown>) => Element); props: Record<string, any> };
const jsx = (type: Element['type'], props: Element['props']): Element => ({ type, props });

/** 양 끝이 (0,0)과 (1,1)인 베지어 */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  return (x: number) => {
    let low = 0, high = 1;
    for (let i = 0; i < 40; i += 1) { const t = (low + high) / 2; if (at(t, x1, x2) < x) low = t; else high = t; }
    return at(low, y1, y2);
  };
}

function fixture(bridgeVersion = 100) {
  let frame: ((time: number) => void) | null = null;
  let now = 1000, reduced = false;
  const shared: { value: any }[] = [];
  let cursor = 0;
  let lastTop: unknown;
  let position = (): any => null;
  const { default: Shortcuts } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideShortcuts.tsx',
    {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      'react-native-worklets': { scheduleOnUI: (work: () => void) => work() },
      react: { useEffect: (apply: () => void, deps: unknown[]) => {
        const top = deps.at(-1);
        if (lastTop !== top) apply();
        lastTop = top;
      } },
      'react-native': { Pressable: 'Pressable', View: 'View', StyleSheet: { create: (style: unknown) => style } },
      'react-native-reanimated': {
        __esModule: true, default: { View: 'Animated.View' },
        Easing: { bezierFn: bezier }, useReducedMotion: () => reduced,
        useSharedValue: (value: unknown) => shared[cursor++] ??= { value },
        useAnimatedStyle: (read: () => unknown) => { position = read; return read(); },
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
    { requestAnimationFrame: (callback: (time: number) => void) => { frame = callback; } },
  );
  const layout = (props: Record<string, unknown>) => Shortcuts({ docked: true, onPress() {}, ...props });
  const render = (props: Record<string, unknown>) => {
    const tree = layout(props);
    cursor = 0;
    return typeof tree.type === 'function' ? tree.type(tree.props) : tree;
  };
  /** step ms마다 한 프레임씩 ms만큼 진행한 뒤 버튼의 윗선 */
  const run = (ms: number, step = 10) => {
    const tick = () => { const callback = frame; frame = null; callback?.(now); };
    for (const end = now + ms; now < end;) { now += step; tick(); }
    return position().transform[0].translateY as number;
  };
  const start = () => { const callback = frame; frame = null; callback?.(now); };
  return { layout, render, run, start, moving: () => frame !== null, reduce: () => { reduced = true; } };
}

test('세로 단축 버튼은 끌 때 먼저 비키고 복귀할 때 카드가 비킨 뒤 올라온다', () => {
  const f = fixture();
  f.render({ browsing: false });
  assert.equal(f.moving(), false);
  f.render({ browsing: true }); f.start();
  assert.equal(f.run(0), 12);
  assert.ok(f.run(90) > 60, '전환의 3분의 1에서 거의 다 비킨다');
  assert.equal(f.run(90), 80);
  assert.equal(f.run(90), 80);
  assert.equal(f.moving(), false);
  f.render({ browsing: false }); f.start();
  assert.equal(f.run(120), 80);
  assert.equal(Math.round(f.run(80)), 42);
  assert.equal(f.run(70), 12);
  assert.equal(f.moving(), false);
});

test('도중에 되돌려도 버튼은 튀거나 멈추지 않고 이어서 움직인다', () => {
  const f = fixture();
  f.render({ browsing: false });
  f.render({ browsing: true }); f.start();
  const path = [f.run(80)];
  f.render({ browsing: false });
  assert.equal(f.run(0), path[0]);
  for (let i = 0; i < 45; i += 1) path.push(f.run(10));
  assert.ok(path[3] > path[0], '가던 움직임은 이어진다');
  assert.ok(path.every((top, i) => top <= 80.001 && top >= 11.999 && (!i || Math.abs(top - path[i - 1]) < 8)));
  assert.equal(path.at(-1), 12);
});

test('올라오기 전이나 도중에 다시 끌어도 버튼은 제자리를 지나쳐 내려가지 않는다', () => {
  for (const wait of [50, 140, 260, 380]) {
    const f = fixture();
    f.render({ browsing: true });
    f.render({ browsing: false }); f.start();
    f.run(wait);
    f.render({ browsing: true });
    for (let i = 0; i < 45; i += 1) { const top = f.run(10); assert.ok(top <= 80 && top >= 12, `${wait}ms ${top}`); }
    assert.equal(f.run(0), 80);
  }
});

test('화면이 밀려도 버튼은 밀린 시간을 한 번에 건너뛰지 않는다', () => {
  const f = fixture();
  f.render({ browsing: false });
  f.render({ browsing: true }); f.start();
  assert.ok(f.run(120, 120) < 40, '120ms 멈춘 뒤에도 거의 처음 자리에서 이어 간다');
  assert.equal(f.run(450), 80);
});

test('동작 줄이기에서는 버튼을 바로 옮긴다', () => {
  const f = fixture();
  f.reduce();
  f.render({ browsing: false });
  f.render({ browsing: true });
  assert.equal(f.moving(), false);
  assert.equal(f.run(0), 80);
});

test('Android 세로 단축 버튼의 시작과 끝은 네이티브 터치 좌표를 사용한다', () => {
  const f = fixture();
  f.render({ portraitTop: 36 });
  f.render({ portraitTop: 90 }); f.start();
  assert.deepEqual([f.run(0), f.run(450)], [36, 90]);
  f.render({ portraitTop: 36 }); f.start();
  assert.deepEqual([f.run(0), f.run(450)], [90, 36]);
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
      assert.equal(f.moving(), false);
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
  let mode: GuideLookupShortcut | null = null;
  let legacy = false;
  const forwarded: GuideLookupShortcut[] = [];
  const inlineLookup: boolean[] = [];
  const { default: Shortcuts } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideLookupShortcuts.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: { useState: () => [mode, (value: GuideLookupShortcut | null) => { mode = value; }] },
      'react-native': { StyleSheet: { absoluteFill: {} }, View: 'View' },
      './GuideShortcuts': { __esModule: true, default: 'Shortcuts' },
      './GuideLookupOverlay': { default: 'Overlay' },
      '@/modules/kakao-navi': { supportsKakaoNaviFeature: () => !legacy },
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
  legacy = true;
  render()[0].props.children[0].props.onPress('search');
  assert.deepEqual(forwarded, ['search']);
  assert.equal(render()[1], null);
});

test('안내 안에 붙는 검색·주유소 시트는 별도 모달을 띄우지 않는다', () => {
  let keyboard = 0;
  const pan = {
    enabled: () => pan, activeOffsetY: () => pan, failOffsetX: () => pan,
    onStart: () => pan, onUpdate: () => pan, onEnd: () => pan,
  };
  const { default: Sheet } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideLookupSheet.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: { useState: (value: unknown) => [value === 0 ? keyboard : value, () => {}], useCallback: (callback: unknown) => callback,
        useEffect: () => {}, useRef: (current: unknown) => ({ current }) },
      'react-native': { Modal: 'Modal', Platform: { OS: 'android' }, useWindowDimensions: () => ({ height: 400 }),
        StyleSheet: { absoluteFill: {}, create: (styles: unknown) => styles } },
      'react-native-gesture-handler': { GestureHandlerRootView: 'GestureRoot', Gesture: { Pan: () => pan } },
      'react-native-reanimated': { __esModule: true, default: { View: 'Animated.View' }, Easing: { in: () => null, out: () => null },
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
  const [, backdrop, sheet] = content.props.children;
  const sheetStyle = Object.assign({}, ...sheet.props.style);
  const backdropStyle = Object.assign({}, ...backdrop.props.style);
  assert.deepEqual([backdropStyle.position, backdropStyle.bottom, backdropStyle.backgroundColor], ['absolute', 0, 'white'],
    '키보드가 시트를 밀어 올려도 그 아래로 지도가 비치지 않는다');
  assert.ok(backdropStyle.top > sheetStyle.marginTop + sheetStyle.borderTopLeftRadius, '시트의 둥근 모서리 밖으로 나오지 않는다');
  assert.equal(sheetStyle.alignSelf, 'stretch');
  assert.equal(sheetStyle.width, undefined);
  assert.equal(sheetStyle.maxWidth, undefined);
  assert.equal(sheetStyle.paddingLeft, 35);
  assert.equal(sheetStyle.paddingRight, 8);

  keyboard = 300;
  const typing = inline.props.children.type(inline.props.children.props);
  assert.equal(typing.props.style.paddingBottom, undefined, 'Android 시트가 짧아지면 아랫변 그림자가 바탕 위에 줄로 보인다');
  assert.equal(Object.assign({}, ...typing.props.children[2].props.style).paddingBottom, 300);
});

test('키보드가 떠 있으면 시트는 키보드가 사라질 때까지 그 자리를 덮으며 내려가고, 끌기 시작하면 키보드를 내린다', () => {
  const close = (os: string, keyboard: boolean, justHidden = false) => {
    const timings: unknown[] = [];
    let dismissed = 0, startDrag = () => {};
    const pan: any = {};
    for (const name of ['enabled', 'activeOffsetY', 'failOffsetX', 'onUpdate', 'onEnd']) pan[name] = () => pan;
    pan.onStart = (start: () => void) => { startDrag = start; return pan; };
    const { default: Sheet } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
      'components/navigation/GuideLookupSheet.tsx', {
        'react/jsx-runtime': { jsx, jsxs: jsx },
        react: { useState: (value: unknown) => [value, () => {}], useCallback: (callback: unknown) => callback,
          useEffect: (run: () => void) => { run(); }, useRef: (current: unknown) => ({ current }) },
        'react-native': { Modal: 'Modal', Platform: { OS: os }, useWindowDimensions: () => ({ height: 874 }),
          BackHandler: { addEventListener: () => ({ remove() {} }) },
          Keyboard: { isVisible: () => keyboard, dismiss: () => { dismissed += 1; },
            addListener: (_: string, hidden: () => void) => { if (justHidden) hidden(); return { remove() {} }; } },
          StyleSheet: { absoluteFill: {}, create: (styles: unknown) => styles } },
        'react-native-gesture-handler': { GestureHandlerRootView: 'GestureRoot', Gesture: { Pan: () => pan } },
        'react-native-reanimated': { __esModule: true, default: { View: 'Animated.View' }, Easing: { cubic: 'cubic', in: () => 'in', out: () => 'out' },
          ReduceMotion: { System: 'system' }, useSharedValue: (value: unknown) => ({ value }), useAnimatedStyle: () => ({}),
          runOnJS: (callback: unknown) => callback,
          withTiming: (_: number, options: { duration: number; easing: string }) => { timings.push(options.duration, options.easing); } },
        'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 34 }) },
        '@/constants/Colors': { light: { background: 'white', textSecondary: 'gray' } },
        '@/components/useColorScheme': { useColorScheme: () => 'light' },
        '@/modules/kakao-navi': { getKakaoNaviCapabilities: () => ({ bridgeVersion: 106 }) },
      });
    const inline = Sheet({ visible: false, landscape: false, inline: true, onClose() {}, children: null });
    (inline.props.children.type as (props: object) => Element)(inline.props.children.props);
    const dismissedOnClose = dismissed;
    startDrag();
    return [...timings, dismissedOnClose, dismissed - dismissedOnClose];
  };
  assert.deepEqual(close('ios', true), [450, 'out', 0, 1]);
  assert.deepEqual(close('ios', false), [240, 'out', 0, 1]);
  assert.deepEqual(close('android', true), [340, 'in', 1, 1]);
  assert.deepEqual(close('android', false), [240, 'out', 0, 1]);
  assert.deepEqual(close('android', false, true), [340, 'in', 1, 1], '막 내려가기 시작한 키보드도 아직 화면에 보인다');
});
