import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

function setup() {
  const store = new Map<string, string>();
  const AsyncStorage = {
    getItem: async (key: string) => store.get(key) ?? null,
    setItem: async (key: string, value: string) => { store.set(key, value); },
    removeItem: async (key: string) => { store.delete(key); },
  };
  return loadModule<any>('lib/recentSearches.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: AsyncStorage },
  }, { JSON });
}

const riding = (i: number) => ({ type: 'riding', id: `r${i}`, name: `라이딩 ${i}` });

test('최근 검색은 5개를 넘겨 저장하고 최신순·중복 제거를 유지한다', async () => {
  const mod = setup();
  for (let i = 0; i < 8; i++) await mod.addRecentSearch(riding(i));
  let list = await mod.addRecentSearch(riding(2));
  assert.equal(list.length, 8);
  assert.equal(list.slice(0, 2).map((e: any) => e.id).join(), 'r2,r7');
  for (let i = 8; i < 40; i++) list = await mod.addRecentSearch(riding(i));
  assert.equal(list.length, mod.MAX_RECENT_SEARCHES);
  assert.equal(list[0].id, 'r39');
});

test('지점을 연달아 지워도 되살아나지 않고, 합쳐 보이던 다른 형태도 함께 지운다', async () => {
  const mod = setup();
  const spot = (name: string, latitude: number) => ({ type: 'kakao', name, address: '', latitude, longitude: 127 });
  await mod.addRecentSearch(riding(1));
  await mod.addRecentSearch({ type: 'place', place: { id: 'p', name: '가', latitude: 37, longitude: 127 } });
  for (const entry of [spot('가', 37.00001), spot('나', 37.1), spot('다', 37.2)]) await mod.addRecentSearch(entry);
  const targets = mod.recentTargets(await mod.loadRecentSearches()).map((row: any) => row.target);
  assert.deepEqual(Array.from(targets, (row: any) => row.name), ['다', '나', '가']);
  await Promise.all([mod.removeRecentTarget(targets[2]), mod.removeRecentTarget(targets[0]), mod.addRecentSearch(spot('라', 37.3))]);
  const left = await mod.loadRecentSearches();
  assert.deepEqual(Array.from(left, (entry: any) => entry.name), ['라', '나', '라이딩 1']);
});
