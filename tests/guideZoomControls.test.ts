import assert from 'node:assert/strict';
import test from 'node:test';
import type { GuideZoomAction } from '@/components/navigation/GuideZoomControls';
import { guideControlColor } from '@/components/navigation/guideControlColor';
import { loadModule } from './helpers/loadModule';

type Element = { type: unknown; props: Record<string, any> };
const jsx = (type: unknown, props: Element['props']): Element => ({ type, props });

function fixture(platform: 'ios' | 'android') {
  const actions: GuideZoomAction[] = [];
  const transitions: [number, number, string][] = [];
  const { default: Controls } = loadModule<{ default: (props: unknown) => Element }>(
    'components/navigation/GuideZoomControls.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx },
      react: { useEffect: (effect: () => void) => effect() },
      'react-native': {
        Platform: { OS: platform }, Pressable: 'Pressable', View: 'View',
        StyleSheet: { create: (style: unknown) => style },
      },
      'react-native-reanimated': {
        __esModule: true, default: { View: 'Animated.View' },
        Easing: { inOut: () => 'ease', quad: 'quad' }, ReduceMotion: { System: 'system' },
        useSharedValue: (value: number) => ({ value }),
        useAnimatedStyle: (read: () => unknown) => read(),
        withTiming: (target: number, options: { duration: number; reduceMotion: string }) => {
          transitions.push([target, options.duration, options.reduceMotion]);
          return target;
        },
      },
      '@/components/ui/GlassSurface': { __esModule: true, default: 'GlassSurface' },
      '@/components/useColorScheme': { useColorScheme: () => 'light' },
      '@/constants/Colors': { __esModule: true, default: { light: { text: '#18181B' } } },
      './guideControlColor': { guideControlColor },
    },
  );
  const render = (visible: boolean, night = false) => Controls({
    visible, night, right: 12, bottom: 84, lookupRightInset: 62,
    onPress: (action: GuideZoomAction) => actions.push(action),
  }).props;
  return { render, actions, transitions };
}

test('iOS 확대·축소의 유리는 투명도를 0으로 바꾸지 않고 안전 여백 밖으로 이동한다', () => {
  const { render, transitions } = fixture('ios');
  for (const visible of [false, true, false, true]) {
    const stack = render(visible);
    assert.equal(stack.style[2].opacity, undefined);
    assert.equal(stack.style[2].transform[0].translateX, visible ? 0 : 48 + 12 + 62 + 12);
    assert.equal(stack.pointerEvents, visible ? 'box-none' : 'none');
    assert.equal(stack.accessibilityElementsHidden, !visible);
    assert.equal(stack.importantForAccessibility, visible ? 'auto' : 'no-hide-descendants');
  }
  assert.deepEqual(transitions, [0, 1, 0, 1].map(target => [target, 220, 'system']));
});

test('길안내 확대·축소는 각각 원형 Glass와 기존 단색 폴백을 쓰고 같은 동작을 호출한다', () => {
  const { render, actions } = fixture('android');
  const hidden = render(false);
  assert.equal(hidden.style[2].opacity, 0);
  assert.equal(hidden.style[2].transform[0].translateX, 36);
  const stack = render(true, true);
  assert.equal(stack.style[2].opacity, 1);
  const surfaces: Element[] = stack.children;
  for (const [index, surface] of surfaces.entries()) {
    assert.equal(surface.type, 'GlassSurface');
    assert.equal(surface.props.interactive, true);
    assert.equal(surface.props.circleDiameter, 48);
    assert.equal(surface.props.fallbackStyle.backgroundColor, guideControlColor(true));
    const glass = surface.props.children(true);
    const fallback = surface.props.children(false);
    assert.equal(glass.props.accessibilityLabel, ['지도 확대', '지도 축소'][index]);
    for (const [control, color] of [[glass, '#18181B'], [fallback, '#FFFFFF']] as const) {
      const bars = control.props.children.filter(Boolean).map((bar: Element) => Object.assign({}, ...bar.props.style.flat()));
      assert.equal(bars.length, index === 0 ? 2 : 1, '+는 두 줄, -는 한 줄이다');
      assert.ok(bars.every((bar: { backgroundColor: string }) => bar.backgroundColor === color));
      assert.equal(bars[1]?.transform[0].rotate, index === 0 ? '90deg' : undefined);
    }
    assert.equal(glass.props.style({ pressed: true })[1], false);
    assert.equal(fallback.props.style({ pressed: true })[1].opacity, 0.74);
    (index === 0 ? glass.props.onPress : fallback.props.onAccessibilityTap)();
  }
  assert.deepEqual(actions, ['zoomIn', 'zoomOut']);
});
