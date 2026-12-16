import assert from 'node:assert/strict';
import test from 'node:test';
import type { GuideShortcut } from '@/lib/guideSession';
import { loadModule } from './helpers/loadModule';

type Element = { type: string | ((props: Record<string, unknown>) => Element); props: Record<string, any> };
const jsx = (type: Element['type'], props: Element['props']): Element => ({ type, props });

function fixture(bridgeVersion = 99) {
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
      '@/modules/kakao-navi': {
        supportsKakaoNaviFeature: () => bridgeVersion >= 98,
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

test('가로에서 검색 버튼은 음성·주유소와 한 행에 표시된다', () => {
  const f = fixture();
  const row = f.render({ horizontal: true, browsing: true });
  assert.ok(row.props.style.some((style: { flexDirection?: string }) => style.flexDirection === 'row'));
  assert.equal(Object.assign({}, ...row.props.style).gap, 14);
  assert.deepEqual(Array.from(row.props.children, (button: Element) => button.props.accessibilityLabel),
    ['길안내 음성 검색', '길안내 장소 검색', '주변 주유소']);
  assert.equal(f.motion.length, 0);
});

test('기존 네이티브 브리지의 가로 단축 버튼은 기존 터치 영역과 간격을 맞춘다', () => {
  const props = { horizontal: true };
  const row = fixture(98).render(props);
  assert.equal(Object.assign({}, ...row.props.style).gap, 6);
  assert.equal(row.props.children.length, 3);
  const stacked = fixture(97).render(props);
  assert.equal(stacked.props.children[1].props.children.length, 2);
});

test('길안내의 음성·장소 검색과 주유소는 안내 위 패널에서 열고 취소한다', () => {
  let mode: GuideShortcut | null = null;
  let legacy = false;
  const forwarded: GuideShortcut[] = [];
  const { default: Shortcuts } = loadModule<{ default: (props: Record<string, unknown>) => Element }>(
    'components/navigation/GuideLookupShortcuts.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: { useState: () => [mode, (value: GuideShortcut | null) => { mode = value; }] },
      './GuideShortcuts': { __esModule: true, default: 'Shortcuts' },
      './GuideLookupOverlay': { default: 'Overlay' },
      '@/modules/kakao-navi': { supportsKakaoNaviFeature: () => !legacy },
    });
  const render = () => Shortcuts({
    horizontal: true, lookupLeadingInset: 20, onPress: (action: GuideShortcut) => forwarded.push(action),
  }).props.children;

  for (const action of ['voice', 'search', 'fuel'] as const) {
    render()[0].props.onPress(action);
    const [buttons, overlay] = render();
    assert.equal(buttons.props.disabled, true);
    assert.equal(overlay.props.mode, action);
    assert.equal(overlay.props.landscape, true);
    overlay.props.onDismiss();
    assert.equal(render()[1], null);
  }
  assert.deepEqual(forwarded, []);
  legacy = true;
  render()[0].props.onPress('voice');
  assert.deepEqual(forwarded, ['voice']);
  assert.equal(render()[1], null);
});
