import assert from 'node:assert/strict';
import { createRegisteredPlaceSearchHandler } from './registeredPlaceSearch.ts';

const far = { id: 'd681aef9-f4c9-4853-b498-f7657a43cf51', name: '카페피네스', category: 'cafe',
  address: '경기 이천시 경충대로 227', latitude: 37.28, longitude: 127.43, approved: true };
const near = { id: 'ea74e6ca-d073-47a7-b632-11f5a36825b2', name: 'RSG', category: 'cafe',
  address: '서울 성동구 성수동1가 100', latitude: 37.54, longitude: 127.05, approved: true, tags: ['심야', '24시간'] };

function fixture() {
  let revision = '22';
  let rows = [far, near];
  let reads = 0;
  let onHydration = () => {};
  let afterRevision = () => {};
  const handler = createRegisteredPlaceSearchHandler({
    supabaseUrl: 'https://catalog.invalid', supabaseKey: 'public-test-key', limit: () => Promise.resolve(null),
    fetch: input => {
      const url = new URL(String(input));
      assert.equal(url.hostname, 'catalog.invalid');
      if (url.pathname.endsWith('/get_place_catalog_revision')) {
        const response = Response.json(revision);
        afterRevision();
        return Promise.resolve(response);
      }
      assert.ok(url.pathname.endsWith('/all_places'));
      const ids = url.searchParams.get('id');
      if (ids) {
        onHydration();
        return Promise.resolve(Response.json(rows.filter(row => ids.includes(row.id)).reverse()));
      }
      reads++;
      return Promise.resolve(Response.json(rows));
    },
  });
  const request = (body: unknown) => handler(new Request('https://search.invalid/', { method: 'POST', body: JSON.stringify(body) }));
  const search = async (query: string, extra: object = {}) => {
    const response = await request({ query, ...extra });
    assert.equal(response.status, 200);
    const body = await response.json() as { places: typeof rows };
    return body.places.map(row => row.name);
  };
  return { request, search, reads: () => reads,
    change: (catalog: typeof rows) => { rows = catalog; revision = String(Number(revision) + 1); },
    duringHydration: (callback: () => void) => { onHydration = callback; },
    duringRevision: (callback: () => void) => { afterRevision = callback; } };
}

Deno.test('한글 상호·오타·초성, 업종과 거리 필터를 제공한다', async () => {
  const qa = fixture();
  assert.deepEqual(await qa.search('카페 피내스'), ['카페피네스']);
  assert.deepEqual(await qa.search('카페 네피스'), ['카페피네스']);
  assert.deepEqual(await qa.search('ㅋㅍㅍㄴㅅ'), ['카페피네스']);
  assert.deepEqual(await qa.search('알에스지'), ['RSG']);
  assert.deepEqual(await qa.search('서울 카페'), ['RSG']);
  assert.deepEqual(await qa.search('야간 카페'), ['RSG']);
  assert.deepEqual(await qa.search('근처 카페', { near }), ['RSG']);
  assert.deepEqual(await qa.search('근처 카페'), []);
  assert.deepEqual(await qa.search('카페피네스', { near }), ['카페피네스']);
  assert.deepEqual(await qa.search('카페피네스', { near, nearOnly: true }), []);
  assert.equal(qa.reads(), 1);
});

Deno.test('붙여 쓴 상호의 뒷부분으로도 찾되 앞부분이 맞은 결과의 순서와 범위를 지킨다', async () => {
  const qa = fixture();
  assert.deepEqual(await qa.search('피네스'), ['카페피네스']);
  assert.deepEqual(await qa.search('이천 피네스'), ['카페피네스']);
  assert.deepEqual(await qa.search('SG'), ['RSG']);
  assert.deepEqual(await qa.search('피네스', { near, nearOnly: true }), []);
  const starts = { ...far, id: '0a3c1f5e-6b52-4c1c-9d8b-1f0c6f2f7a11', name: '피네스 라운지' };
  qa.change([far, near, starts]);
  assert.deepEqual(await qa.search('피네스'), ['피네스 라운지', '카페피네스']);
  // 이름 뒷부분만 맞은 가까운 곳 때문에 앞부분이 맞은 먼 곳이 사라지지 않는다.
  qa.change([starts, { ...near, name: '성수피네스' }]);
  assert.deepEqual(await qa.search('피네스', { near }), ['피네스 라운지', '성수피네스']);
});

Deno.test('동시 요청의 색인을 재사용하고 공개 revision이 바뀌면 다시 읽는다', async () => {
  const qa = fixture();
  assert.deepEqual(await Promise.all([qa.search('카페피네스'), qa.search('RSG')]), [['카페피네스'], ['RSG']]);
  assert.equal(qa.reads(), 1);
  qa.change([near]);
  assert.deepEqual(await qa.search('카페피네스'), []);
  assert.equal(qa.reads(), 2);
});

Deno.test('조회 중 승인 상태가 바뀌면 구 색인을 정상 응답으로 반환하지 않는다', async () => {
  const qa = fixture();
  qa.duringHydration(() => qa.change([near]));
  assert.equal((await qa.request({ query: '카페피네스' })).status, 503);
  assert.deepEqual(await qa.search('카페피네스'), []);
});

Deno.test('빈 결과를 반환하기 전에 현재 공개 revision을 확인한다', async () => {
  const qa = fixture();
  assert.deepEqual(await qa.search('카페피네스'), ['카페피네스']);
  qa.duringRevision(() => {
    qa.duringRevision(() => {});
    qa.change([{ ...near, name: '새장소' }]);
  });
  assert.equal((await qa.request({ query: '새장소' })).status, 503);
  assert.deepEqual(await qa.search('새장소'), ['새장소']);
});

Deno.test('잘못된 좌표와 과도한 요청 본문을 거절한다', async () => {
  const qa = fixture();
  assert.equal((await qa.request({ query: '카페', near: { latitude: 91, longitude: 127 } })).status, 400);
  assert.equal((await qa.request('가'.repeat(2400))).status, 413);
  assert.equal(qa.reads(), 0);
});
