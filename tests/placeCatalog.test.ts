import assert from 'node:assert/strict';
import test from 'node:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { loadModule } from './helpers/loadModule';
import { queryKeys } from '../lib/queryKeys';

const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const row = (id: string, category = 'cafe') => ({ id, name: `장소 ${id}`, description: null, category, latitude: 37.5, longitude: 127, address: '서울',
  phone: null, photos: null, rating: '4.5', review_count: 2, tags: null, opening_hours: null, hours: null, parking_info: null,
  submitted_by: 'account-uuid', approved: true, created_at: '2026-01-01T00:00:00Z' });

/** 서버처럼 한 번에 pageLimit개까지만 주고 전체 수를 함께 알린다. */
function setup({ rows = [row('a'), row('b', 'repair_shop')], stored = null as string | null, pageLimit = 1000, counted = undefined as number | undefined } = {}) {
  const requests: { name: string; args: unknown; from: number; to: number }[] = [];
  const storage = new Map<string, string>(stored === null ? [] : [['place-catalog', stored]]);
  const server = { rows };
  const coordinateUses: unknown[] = [];
  const api = loadModule<typeof import('../lib/api/places')>('lib/api/places.ts', {
    '@/lib/supabase': { supabase: { rpc(name: string, args: unknown) {
      const query: any = {
        order: () => query, abortSignal: (signal: AbortSignal) => { query.signal = signal; return query; },
        range(from: number, to: number) { requests.push({ name, args, from, to }); query.window = [from, Math.min(to + 1, from + pageLimit)]; return query; },
        then(resolve: (value: unknown) => void) {
          resolve(query.signal?.aborted ? { data: null, error: new Error('취소'), count: null }
            : { data: server.rows.slice(...query.window), error: null, count: counted ?? server.rows.length });
        },
      };
      return query;
    } } },
    '@/stores/useLocationPrivacyStore': { withCoordinateUse: (point: unknown) => { coordinateUses.push(point); } },
    '@/lib/auth': {},
  });
  const catalog = loadModule<typeof import('../lib/placeCatalog')>('lib/placeCatalog.ts', {
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async (key: string) => storage.get(key) ?? null,
      setItem: async (key: string, value: string) => { storage.set(key, value); },
      removeItem: async (key: string) => { storage.delete(key); },
    } },
    '@/lib/api/places': api, '@/lib/queryKeys': { queryKeys },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  return { api, catalog, client, requests, server, storage, coordinateUses };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

test('등록 장소는 좌표 없이 한 번 받고, 지도를 다시 그려도 새로 부르지 않는다', async () => {
  const f = setup();
  const observers = [0, 1, 2].map(() => new QueryObserver(f.client, f.catalog.placeCatalogQuery as any));
  const stop = observers.map((observer) => observer.subscribe(() => {}));
  await settle();
  assert.equal(f.requests.length, 1);
  assert.deepEqual(plain(f.requests[0].args), {});
  assert.equal(f.coordinateUses.length, 0);
  assert.equal((observers[2].getCurrentResult().data as unknown[]).length, 2);
  stop.forEach((end) => end());
});

test('서버의 행 수 제한을 넘으면 끝까지 나눠 받고, 모자라면 일부만 보이지 않고 실패한다', async () => {
  const rows = Array.from({ length: 2300 }, (_, i) => row(`p${i}`));
  const f = setup({ rows });
  assert.equal((await f.api.fetchAllPlaces()).length, 2300);
  assert.deepEqual(f.requests.map((request) => request.from), [0, 1000, 2000]);
  // 서버 제한이 요청한 크기보다 작아도 받은 만큼 이어 받는다.
  assert.equal((await setup({ rows, pageLimit: 700 }).api.fetchAllPlaces()).length, 2300);
  await assert.rejects(setup({ rows, counted: 2400 }).api.fetchAllPlaces());
  assert.deepEqual(plain(await setup({ rows: [] }).api.fetchAllPlaces()), []);
});

test('다음 실행은 저장된 목록을 먼저 보이고 바로 새로 받아, 사라진 장소를 화면과 저장값에서 지운다', async () => {
  const first = setup();
  await first.client.fetchQuery(first.catalog.placeCatalogQuery as any);
  await settle();
  const stored = first.storage.get('place-catalog')!;
  assert.doesNotMatch(stored, /account-uuid|submittedBy/, '제보한 계정은 저장하지 않는다');

  const next = setup({ stored, rows: [row('b', 'repair_shop')] });
  await next.catalog.restorePlaceCatalog(next.client);
  const ids = () => (next.client.getQueryData(queryKeys.places.catalog) as { id: string }[]).map((place) => place.id);
  const observer = new QueryObserver(next.client, next.catalog.placeCatalogQuery as any);
  assert.deepEqual(plain(ids()), ['a', 'b']);
  assert.equal(next.requests.length, 0);
  const stop = observer.subscribe(() => {});
  await settle();
  assert.equal(next.requests.length, 1, '저장된 목록은 신선한 것으로 치지 않는다');
  assert.deepEqual(plain(ids()), ['b']);
  assert.equal(JSON.parse(next.storage.get('place-catalog')!).places.length, 1);

  // 제보 승인과 리뷰 작성이 쓰는 무효화가 같은 목록을 다시 받는다.
  next.server.rows = [row('b', 'repair_shop'), row('c')];
  await next.client.invalidateQueries({ queryKey: ['places'] });
  assert.deepEqual(plain(ids()), ['b', 'c']);

  // 앱을 켤 때 위치 동의를 읽거나 로그아웃하면 캐시를 비운다. 지도는 가진 목록을 잃지 않는다.
  next.client.clear();
  observer.setOptions(next.catalog.placeCatalogQuery as any);
  assert.deepEqual(plain(ids()), ['b', 'c']);
  await settle();
  assert.equal(next.requests.length, 3);
  stop();
});

test('저장값이 깨졌거나 형식이 다르면 버리고, 먼저 도착한 서버 응답은 덮지 않는다', async () => {
  const f = setup();
  await f.client.fetchQuery(f.catalog.placeCatalogQuery as any);
  await settle();
  const good = JSON.parse(f.storage.get('place-catalog')!);
  const [place] = good.places;
  for (const bad of ['', '{', 'null', '[]', JSON.stringify({ ...good, version: 0 }), JSON.stringify({ version: good.version }),
    JSON.stringify({ ...good, places: [place, { ...place, latitude: null }] }), JSON.stringify({ ...good, places: [{ ...place, tags: undefined }] })]) {
    const next = setup({ stored: bad });
    await next.catalog.restorePlaceCatalog(next.client);
    new QueryObserver(next.client, next.catalog.placeCatalogQuery as any);
    assert.equal(next.client.getQueryData(queryKeys.places.catalog), undefined, bad);
  }
  const late = setup({ stored: JSON.stringify(good), rows: [row('new')] });
  await late.client.fetchQuery(late.catalog.placeCatalogQuery as any);
  await late.catalog.restorePlaceCatalog(late.client);
  assert.equal((late.client.getQueryData(queryKeys.places.catalog) as { id: string }[])[0].id, 'new');

  // 지도가 먼저 조회를 시작했어도 응답 전에 읽힌 저장값을 바로 보인다.
  const early = setup({ stored: JSON.stringify(good) });
  const observer = new QueryObserver(early.client, early.catalog.placeCatalogQuery as any);
  await early.catalog.restorePlaceCatalog(early.client);
  assert.equal((observer.getCurrentResult().data as unknown[] | undefined)?.length ?? (early.client.getQueryData(queryKeys.places.catalog) as unknown[]).length, 2);
});

test('취소된 이전 조회는 새 목록을 옛 목록으로 덮어 저장하지 않는다', async () => {
  const f = setup();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(f.catalog.placeCatalogQuery.queryFn({ signal: controller.signal }));
  await settle();
  assert.equal(f.storage.size, 0);
});
