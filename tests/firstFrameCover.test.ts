import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

function setup(os: string, iosCoverMs?: number) {
  let paused = false;
  const slots: any[] = [], effects: any[] = [];
  let cursor = 0;
  const timers: { fn: () => void; delay: number; cleared: boolean }[] = [];
  const react = {
    useState(initial: any) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], (v: any) => { slots[i] = v; }]; },
    useEffect(fn: any, deps: any[]) { const i = cursor++; const old = effects[i]; if (old && deps.every((v, n) => Object.is(v, old.deps[n]))) return;
      old?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; },
  };
  const { useFirstFrameCover } = loadModule<any>('components/map/useFirstFrameCover.tsx', {
    react, 'react/jsx-runtime': { jsx: (type: any, props: any) => ({ type, props }) },
    'react-native': { Platform: { OS: os }, StyleSheet: { absoluteFill: {} } },
    'expo-router': { useNavigation: () => ({ addListener: () => () => {} }) },
    'react-native-reanimated': { __esModule: true, default: { View: 'cover' }, ReduceMotion: {}, FadeOut: { duration: () => ({ reduceMotion: () => 'fade' }) } },
  }, {
    setTimeout: (fn: () => void, delay: number) => timers.push({ fn, delay, cleared: false }),
    clearTimeout: (id: number) => { timers[id - 1].cleared = true; },
  });
  return { render: (mapReady: boolean) => { cursor = 0; return useFirstFrameCover({ mapReady, backgroundColor: '#000', iosCoverMs, paused }); },
    pause: (value: boolean) => { paused = value; },
    timers: () => timers.filter((timer) => !timer.cleared) };
}

test('iOS는 기본으로 덮지 않고, 야간 덮개는 지도 신호와 관계없이 정한 시간에 한 번만 걷는다', () => {
  assert.equal(setup('ios').render(false).cover, null);
  const night = setup('ios', 200);
  const first = night.render(false);
  assert.ok(first.cover);
  assert.equal(first.mapMounted, true, '지도는 덮는 동안에도 바로 만든다');
  night.render(true);
  assert.deepEqual(night.timers().map((timer) => timer.delay), [200], '지도가 준비돼도 시간을 다시 재지 않는다');
  night.timers()[0].fn();
  assert.equal(night.render(true).cover, null);
});

test('iOS 덮개 시간은 Android에 영향을 주지 않는다', () => {
  const f = setup('android', 200);
  f.render(false);
  assert.ok(f.timers().every((timer) => timer.delay !== 200));
});

test('위치를 기다리는 동안은 덮개 시간을 재지 않고, 지도를 만들 때부터 덮는다', () => {
  const f = setup('android');
  f.pause(true);
  assert.equal(f.render(false).cover, null, '확인 중 표시를 가리지 않는다');
  const waiting = f.timers().length;
  f.pause(false);
  assert.ok(f.render(false).cover);
  assert.equal(f.timers().length, waiting + 1);
});
