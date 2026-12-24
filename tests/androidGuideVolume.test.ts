import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

type Element = { type: any; props: any };
const jsx = (type: any, props: any) => ({ type, props });
const nodes = (node: any): Element[] =>
  Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];

async function volumeFixture(initial = 0.4) {
  const rootHooks: any[] = [];
  const volumeHooks: any[] = [];
  let hooks = rootHooks;
  let cursor = 0;
  let effects: (() => void)[] = [];
  let now = 1000;
  let timerId = 0;
  const timers = new Map<number, { at: number; run: () => void }>();
  let listener: (payload: unknown) => void;
  const token = 'guide-qa';
  const snapshot = (volume: number) => ({ token, expanded: true, state: { volume } });
  const commands: { action: string; value: number; resolve: () => void; reject: () => void }[] = [];
  const bridge = {
    connectAndroidGuidePanel: async () => snapshot(initial),
    addListener: (_: string, cb: typeof listener) => { listener = cb; return { remove() {} }; },
    androidGuidePanelAction: (_: string, action: string, value: number) =>
      new Promise<void>((resolve, reject) => { commands.push({ action, value, resolve, reject }); }),
  };
  const { default: Panel } = loadModule<{ default: (props: { token: string }) => Element | null }>(
    'components/navigation/AndroidGuidePanel.tsx', {
      'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
      react: {
        useEffect: (fn: () => (() => void) | void, deps?: unknown[]) => {
          const i = cursor++, scope = hooks;
          const prev = scope[i];
          if (prev?.deps && deps?.every((dep, index) => Object.is(prev.deps[index], dep))) return;
          effects.push(() => {
            prev?.cleanup?.();
            scope[i] = { deps, cleanup: fn() };
          });
        },
        useRef: (initial: unknown) => {
          const i = cursor++;
          return hooks[i] ?? (hooks[i] = { current: initial });
        },
        useState: (initial: unknown) => {
          const i = cursor++, scope = hooks;
          if (!(i in scope)) scope[i] = initial;
          return [scope[i], (next: unknown) => { scope[i] = next; }];
        },
        useMemo: (fn: () => unknown) => fn(),
        useCallback: (fn: unknown) => fn,
      },
      'react-native': {
        View: 'View', Text: 'Text', Pressable: 'Pressable', useColorScheme: () => 'light',
        useWindowDimensions: () => ({ fontScale: 1 }),
        StyleSheet: { create: (value: unknown) => value },
        PanResponder: { create: () => ({ panHandlers: {} }) },
        AccessibilityInfo: { addEventListener: () => ({ remove() {} }), isReduceMotionEnabled: async () => false },
      },
      'react-native-reanimated': {
        __esModule: true, default: { View: 'AnimatedView' }, useSharedValue: (value: number) => ({ value }),
        useAnimatedStyle: (fn: () => unknown) => fn(), withTiming: (value: number) => value,
        Easing: { out: (fn: unknown) => fn, cubic: () => {} },
      },
      '@expo/vector-icons/Ionicons': 'Ionicons',
      '@expo/vector-icons/MaterialIcons': 'MaterialIcons',
      'expo-modules-core': { requireOptionalNativeModule: () => bridge },
      './useGuidePlaceLabel': { useGuidePlaceLabel: () => ({ place: '목적지', destination: true }) },
      '@/lib/guideDistance': { formatRemainingDistance: () => '' },
      '@/lib/typography': { APP_FONT_FAMILY: 'Pretendard' },
      '@/components/ui/AppText': { Text: 'Text' },
      './GuideSummaryMetrics': { __esModule: true, default: 'GuideSummaryMetrics' },
      './GuideLaneStrip': { __esModule: true, default: 'GuideLaneStrip' },
      './GuideLookupShortcuts': { __esModule: true, default: 'GuideShortcuts' },
      './GuideZoomControls': { __esModule: true, default: 'GuideZoomControls' },
    }, {
      setInterval: () => 0, clearInterval: () => {}, Date: { now: () => now },
      setTimeout: (run: () => void, delay: number) => {
        timers.set(++timerId, { at: now + delay, run });
        return timerId;
      },
      clearTimeout: (id: number) => timers.delete(id),
    });
  hooks = rootHooks;
  Panel({ token });
  effects.forEach(fn => fn());
  await Promise.resolve();

  function render() {
    hooks = rootHooks;
    cursor = 0;
    effects = [];
    const entry = nodes(Panel({ token })).find(node => node.type.name === 'Volume')!;
    hooks = volumeHooks;
    cursor = 0;
    effects = [];
    const tree = nodes(entry.type(entry.props));
    effects.forEach(fn => fn());
    const track = tree.find(node => node.props.accessibilityRole === 'adjustable')!.props;
    const mute = tree.find(node => /^안내 (음소거|음량 100%)/.test(node.props.label))!.props;
    const percent = track.accessibilityValue.now;
    const [fill, thumb] = track.children.props.children;
    assert.equal(fill.props.style[1].width, `${percent}%`);
    assert.equal(thumb.props.style[1].left, `${percent}%`);
    return { track, mute, percent };
  }
  render().track.onLayout({ nativeEvent: { layout: { width: 100 } } });
  const touch = (pageX: number, locationX: number) => ({ nativeEvent: { pageX, locationX } });
  const event = (name: string, ...args: unknown[]) => render().track[name](...args);
  const echo = (next: number) => { listener(snapshot(Math.fround(next))); return render().percent; };
  const complete = async (index: number) => { commands[index].resolve(); await Promise.resolve(); };
  const reject = async (index: number) => { commands[index].reject(); await Promise.resolve(); };
  const advance = (ms: number) => {
    now += ms;
    for (const [id, timer] of timers) {
      if (timer.at > now) continue;
      timers.delete(id);
      timer.run();
    }
    return render().percent;
  };
  const values = () => commands.map(command => {
    assert.equal(command.action, 'volume');
    return command.value;
  });
  return { render, event, touch, echo, complete, reject, advance, values };
}

test('Android 음량 손잡이는 responder 바깥을 지나도 처음 잡은 트랙 좌표에서 움직인다', async () => {
  const f = await volumeFixture();
  f.event('onResponderGrant', f.touch(100, 25));
  assert.equal(f.render().percent, 25);
  f.event('onResponderMove', f.touch(140, 65));
  assert.equal(f.render().percent, 65);
  // Android MOVE의 locationX는 슬라이더를 벗어난 뒤 다른 히트 뷰를 기준으로 계산될 수 있다.
  f.event('onResponderMove', f.touch(70, 60));
  assert.equal(f.render().percent, 0);
  f.event('onResponderMove', f.touch(190, 15));
  assert.equal(f.render().percent, 100);
  f.event('onResponderRelease', f.touch(155, 35));
  assert.equal(f.render().percent, 80);
  assert.deepEqual(f.values(), [0.25, 0.65, 0, 1, 0.8]);
});

test('Android 음량 손잡이는 손을 뗀 뒤 중간 네이티브 응답을 지나 최종 값까지 유지한다', async () => {
  const f = await volumeFixture();
  f.event('onResponderGrant', f.touch(125, 50));
  f.event('onResponderMove', f.touch(160, 85));
  f.event('onResponderRelease', f.touch(160, 85));
  assert.equal(f.render().percent, 85);
  assert.equal(f.echo(0.5), 85);
  await f.complete(0);
  assert.equal(f.render().percent, 85);
  assert.equal(f.echo(0.85), 85);
  await f.complete(1);
  f.render();
  assert.equal(f.echo(0.6), 60);
});

test('Android 음량은 같은 값으로 되돌린 드래그의 최종 응답까지 기다린다', async () => {
  const f = await volumeFixture(0.5);
  f.event('onResponderGrant', f.touch(125, 50));
  f.event('onResponderMove', f.touch(140, 65));
  f.event('onResponderRelease', f.touch(125, 50));
  await f.reject(0);
  assert.equal(f.echo(0.65), 50);
  await f.complete(1);
  assert.equal(f.render().percent, 50);
  assert.equal(f.echo(0.5), 50);
  assert.equal(f.echo(0.72), 72);
  assert.deepEqual(f.values(), [0.65, 0.5]);
});

test('Android 음량은 마지막 적용이 실패하면 네이티브 값으로 복귀한다', async () => {
  const f = await volumeFixture(0.5);
  f.event('onResponderGrant', f.touch(125, 50));
  f.event('onResponderMove', f.touch(145, 70));
  assert.equal(f.render().percent, 70);
  await f.reject(0);
  assert.equal(f.advance(1000), 70);
  f.event('onResponderRelease', f.touch(145, 70));
  f.render();
  assert.equal(f.advance(1000), 50);
});

test('Android 음량은 확인 응답이 사라져도 손을 뗀 뒤에 실제 값으로 복귀한다', async () => {
  const f = await volumeFixture();
  f.event('onResponderGrant', f.touch(125, 50));
  await f.complete(0); // 네이티브가 요청을 무시해도 브리지 Promise가 resolve될 수 있다.
  f.render();
  assert.equal(f.advance(1000), 50);
  f.event('onResponderRelease', f.touch(125, 50));
  f.render();
  assert.equal(f.advance(1000), 40);

  f.event('onResponderGrant', f.touch(145, 70));
  f.event('onResponderRelease', f.touch(145, 70));
  await f.complete(1);
  assert.equal(f.render().percent, 70);
  assert.equal(f.advance(1000), 40);
});

test('Android 음량은 탭·취소·음소거·접근성 조절과 양 끝을 보존한다', async () => {
  const f = await volumeFixture();
  const right = f.touch(175, 100);
  f.event('onResponderGrant', right);
  f.event('onResponderRelease', right);
  assert.equal(f.render().percent, 100);
  assert.equal(f.echo(1), 100);
  await f.complete(0);
  f.event('onResponderGrant', f.touch(125, 50));
  f.event('onResponderTerminate', f.touch(40, 0));
  assert.equal(f.render().percent, 50, '취소 좌표로 음량을 보내지 않는다');
  assert.equal(f.echo(0.5), 50);
  await f.complete(1);
  f.render().mute.onPress();
  assert.equal(f.render().percent, 0);
  assert.equal(f.render().mute.label, '안내 음량 100%로 켜기');
  f.render().mute.onPress();
  assert.equal(f.render().percent, 100);
  for (const name of ['increment', 'decrement', 'increment']) {
    f.event('onAccessibilityAction', { nativeEvent: { actionName: name } });
  }
  assert.equal(f.render().percent, 100);
  assert.deepEqual(f.values(), [1, 0.5, 0, 1, 0.9, 1]);
});
