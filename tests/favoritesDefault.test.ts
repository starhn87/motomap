import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from 'zustand';
import { loadModule } from './helpers/loadModule';

function setup(getItem: () => Promise<string | null>) {
  const saved: string[] = [], seen: unknown[] = [];
  const { useMapStore: store } = loadModule<typeof import('../stores/useMapStore')>('stores/useMapStore.ts', {
    zustand: { create },
    '@react-native-async-storage/async-storage': { __esModule: true, default: { getItem, setItem: async (_key: string, value: string) => { saved.push(value); } } },
  });
  store.subscribe((state) => seen.push(state.showFavorites));
  return { store, saved, seen };
}

test('즐겨찾기 표시는 저장값이 없거나 읽지 못하면 켜지고, 직접 끈 사용자는 꺼짐을 유지한다', async () => {
  for (const [getItem, expected] of [
    [async () => null, true], [async () => '1', true], [async () => '0', false],
    [async () => { throw Error('storage'); }, true],
  ] as const) {
    const f = setup(getItem);
    assert.equal(f.store.getState().showFavorites, null, '읽기 전에는 정하지 않는다');
    await f.store.getState().loadShowFavorites();
    assert.deepEqual(f.seen, [expected], '다른 값을 거치지 않는다');
    assert.deepEqual(f.saved, [], '기본값을 사용자의 선택처럼 저장하지 않는다');
  }
});

test('한 번 끄면 저장하고, 화면을 다시 만들어도 이번 선택을 되돌리지 않는다', async () => {
  const f = setup(async () => null);
  await f.store.getState().loadShowFavorites();
  f.store.getState().toggleShowFavorites();
  assert.deepEqual(f.saved, ['0']);
  await f.store.getState().loadShowFavorites();
  assert.equal(f.store.getState().showFavorites, false);
});
