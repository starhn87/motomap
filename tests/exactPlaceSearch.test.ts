import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

type Row = { placeName: string; latitude: number; longitude: number; address: string; roadAddress: string; phone: string };
const near = { latitude: 37.5, longitude: 127 };
const row = (placeName: string, latitude = 37.5, longitude = 127): Row =>
  ({ placeName, latitude, longitude, address: '주소', roadAddress: '', phone: '' });
const place = (id: string, name: string, latitude = 37.5) => ({ id, name, latitude, longitude: 127, category: 'cafe' });
const page = (results: Row[], extra = {}) =>
  ({ results, totalCount: results.length, pageableCount: results.length, isEnd: true, ...extra });

function fixture(responses: { places?: ReturnType<typeof place>[]; page?: ReturnType<typeof page>; failed?: boolean }[]) {
  const keys: unknown[][] = [];
  const events: [string, Record<string, unknown>][] = [];
  const opened: unknown[] = [];
  const module = loadModule<typeof import('../lib/exactPlaceSearch')>('lib/exactPlaceSearch.ts', {
    '@/lib/api/search': { SEARCH_RADIUS_M: 20_000 },
    '@/lib/api/externalPlaces': { externalPlaceSource: () => 'kakao',
      externalPlaceCounts: (rows: unknown[]) => ({ kakao_count: rows.length, naver_count: 0, external_count: rows.length }) },
    '@/lib/analytics': { track: new Proxy({}, { get: (_t, name: string) => (p: Record<string, unknown>) => events.push([name, p]) }) },
    '@/lib/distance': { approxMeters: (a: typeof near, b: typeof near) => Math.hypot(a.latitude - b.latitude, a.longitude - b.longitude) * 111_000 },
    '@/lib/mapFocus': { focusPlaceOnMap: (id: string) => opened.push(id), focusPointOnMap: (p: { name: string }) => opened.push(p.name) },
    '@/lib/placeSearchResults': { sameSearchPlace: (a: { name: string }, b: Row) => a.name === b.placeName },
    '@/lib/providerErrors': { retryProviderQuery: false },
    '@/lib/queryClient': { queryClient: { fetchQuery: async ({ queryKey }: { queryKey: unknown[] }) => {
      keys.push(queryKey);
      const response = responses[Number(queryKey.at(-1))];
      if (response.failed) throw new Error('offline');
      return queryKey[0] === 'search' ? { places: response.places ?? [], ridingGuides: [] } : response.page ?? page([]);
    } } },
    '@/lib/queryKeys': { queryKeys: { search: { registered: (...k: unknown[]) => ['search', ...k], kakao: (...k: unknown[]) => ['kakao', ...k] } } },
    '@/lib/recentSearches': { addRecentSearch: async () => {} },
  });
  return { ...module, keys, events, opened };
}
const none = () => false;

test('이름이 정확히 하나만 맞으면 결과 지도와 같은 조회로 바로 정한다', async () => {
  const f = fixture([{ places: [place('p1', '바이콩즈')], page: page([row('바이콩즈'), row('바이콩즈 주차장')]) }]);
  const exact = await f.resolveExactSearch('바이 콩즈', near, none);
  assert.ok(exact?.target.kind === 'place' && exact.target.place.id === 'p1');
  assert.equal(exact.scope, 'near');
  assert.deepEqual(f.keys.map((key) => key.slice(1)), [['바이 콩즈', '37.500,127.000', 0], ['바이 콩즈', '37.500,127.000', 0]]);
});

test('20km 밖의 고유 상호는 그 자리에서 한 번 더 확인한다', async () => {
  const f = fixture([{ page: page([row('먼카페', 35)]) }, { places: [place('p2', '먼카페', 35)], page: page([row('먼카페', 35)]) }]);
  const exact = await f.resolveExactSearch('먼카페', near, none);
  assert.ok(exact?.target.kind === 'place' && exact.target.place.id === 'p2');
  assert.equal(exact.scope, 'all');
  assert.equal(f.keys.length, 4);
});

test('여럿이거나 빠진 결과가 있거나 즐겨찾기 후보가 있거나 실패하면 결과 지도에 맡긴다', async () => {
  const one = { page: page([row('카페')]) };
  for (const [response, saved] of [
    [{ page: page([row('카페'), row('카페', 37.51)]) }, none],
    [{ page: page([row('카페')], { totalCount: 40 }) }, none],
    [{ page: page([row('다른 카페')]) }, none],
    [{ page: page([row('카페')], { failedSources: ['kakao'] }) }, none],
    [one, () => true],
  ] as const) assert.equal(await fixture([response]).resolveExactSearch('카페', near, saved), null);
  await assert.rejects(fixture([{ failed: true }]).resolveExactSearch('카페', near, none));
});

test('바로 열 때도 결과 조회 뒤 선택을 같은 검색 ID로 기록한다', async () => {
  const f = fixture([{ page: page([row('바이콩즈')]) }]);
  const exact = await f.resolveExactSearch('바이콩즈', near, none);
  assert.ok(exact);
  f.trackSearchResults({ ...exact, searchId: 's1', source: 'search_screen', query: '바이콩즈' });
  f.openExactPlace(exact.target, 's1', 'search_screen');
  assert.deepEqual(f.events.map(([name, p]) => [name, p.search_id]),
    [['searchResultsViewed', 's1'], ['searchNoResults', 's1'], ['searchResultSelected', 's1']]);
  assert.deepEqual(f.opened, ['바이콩즈']);
});
