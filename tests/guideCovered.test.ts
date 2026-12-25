import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

function setup() {
  const timers: { fn: () => void; delay: number; cleared: boolean }[] = [];
  let change: ((state: string) => void) | undefined;
  const { waitForGuideCover, GUIDE_DRAWN_MS } = loadModule<any>('lib/guideCovered.ts', {
    'react-native': { AppState: { addEventListener: (_: string, fn: any) => { change = fn; return { remove() { change = undefined; } }; } } },
  }, {
    setTimeout: (fn: () => void, delay: number) => timers.push({ fn, delay, cleared: false }),
    clearTimeout: (id?: number) => { if (id) timers[id - 1].cleared = true; },
  });
  let done = false;
  void waitForGuideCover().then(() => { done = true; });
  return { timers, GUIDE_DRAWN_MS, emit: (state: string) => change?.(state), listening: () => !!change,
    done: async () => { await Promise.resolve(); await Promise.resolve(); return done; } };
}

test('안내 화면이 앞으로 나온 뒤 그려질 시간을 두고 끝난다', async () => {
  const f = setup();
  f.emit('active');
  assert.equal(f.timers.length, 1, '앱을 벗어나기 전의 active는 신호가 아니다');
  f.emit('background'); f.emit('active'); f.emit('active');
  assert.equal(f.timers.length, 2);
  assert.equal(await f.done(), false);
  assert.equal(f.timers[1].delay, f.GUIDE_DRAWN_MS);
  f.timers[1].fn();
  assert.equal(await f.done(), true);
  assert.equal(f.timers[0].cleared, true);
  assert.equal(f.listening(), false);
});

test('신호가 오지 않아도 끝난다', async () => {
  const f = setup();
  assert.ok(f.timers[0].delay <= 5000);
  f.timers[0].fn();
  assert.equal(await f.done(), true);
  assert.equal(f.listening(), false);
});
