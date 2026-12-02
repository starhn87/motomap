import assert from 'node:assert/strict';
import test from 'node:test';
import * as distance from '../lib/distance';
import { loadModule } from './helpers/loadModule';
function setup(rideRows: Record<string, unknown>[] = []) {
  let user = 'rider', revision = 1, guard = true;
  let hold: Promise<void> | undefined, release: (() => void) | undefined;
  const writes: any[] = [];
  const mod = loadModule<any>('lib/api/rides.ts', {
    '@/lib/supabase': { supabase: { from: () => ({
      select: () => ({ eq: () => ({ order: () => ({ limit: () => Promise.resolve({ data: rideRows, error: null }) }) }) }),
      upsert: async (rows: any, options: any) => { writes.push({ rows, options }); return { error: null }; },
      insert: async (rows: any) => { writes.push({ rows }); return { error: null }; },
    }) } },
    '@/stores/useLocationPrivacyStore': { locationUseAllowed: () => true,
      useLocationPrivacyStore: { getState: () => ({ revision, historyAllowed: true }) }, withLocationUse: async (_p: any, _v: any, work: any) => work() },
    '@/lib/auth': { getCurrentUser: async () => ({ id: user }) },
    '@/lib/nickname': { getProfile: async () => { await hold; return null; } },
    '@/constants/bikes': { BIKE_SPECS: {}, canonicalBikeModel: () => null },
    '@/lib/ridePlaceStats': {},
    '@/lib/distance': distance,
  });
  return { mod, writes, valid: () => guard,
    block: () => { hold = new Promise<void>(resolve => { release = resolve; }); }, release: () => release?.(),
    revoke: () => { revision++; }, switchUser: () => { user = 'other'; }, cancel: () => { guard = false; } };
}
const rows = [{ id: '00000000-0000-4000-8000-000000000001', place_id: 'place', role: 'goal' }];
test('도착 저장은 기존 id PK에 중복 무시 INSERT를 사용한다', async () => {
  const f = setup(); assert.equal(await f.mod.recordPlaceRides(rows, f.valid), true);
  assert.deepEqual(JSON.parse(JSON.stringify(f.writes[0].options)), { onConflict: 'id', ignoreDuplicates: true });
  assert.equal(f.writes[0].rows[0].user_id, 'rider');
});
for (const action of ['revoke', 'switchUser', 'cancel'] as const) test(`프로필 조회 대기 중 ${action}면 방문 쓰기를 중단한다`, async () => {
  const f = setup(); f.block(); const pending = f.mod.recordPlaceRides(rows, f.valid);
  await Promise.resolve(); await Promise.resolve(); f[action](); f.release();
  assert.equal(await pending, false); assert.equal(f.writes.length, 0);
});

test('같은 일반 장소의 이전 좌표 기록과 서로 다른 공급자 기록을 한 행으로 묶는다', async () => {
  const point = { name: '금광리치아노오피스텔', latitude: 37.45, longitude: 127.16 };
  const f = setup([
    { ...point, role: 'goal', bike_model: 'CB500X', created_at: '2026-12-02T10:00:00Z' },
    { ...point, general_place_id: 'naver-place', role: 'via', bike_model: 'CB500X', created_at: '2026-12-01T10:00:00Z' },
    { ...point, name: '금광 리치아노 오피스텔', general_place_id: 'kakao-place', longitude: 127.16018,
      role: 'goal', bike_model: 'MT-07', created_at: '2026-11-30T10:00:00Z' },
  ]);
  const rides = await f.mod.fetchMyRides();
  assert.equal(rides.length, 1);
  assert.equal(rides[0].generalPlaceId, 'naver-place');
  assert.equal(rides[0].goals, 2);
  assert.equal(rides[0].vias, 1);
  assert.equal(rides[0].total, 3);
  assert.equal(rides[0].lastAt, '2026-12-02T10:00:00Z');
  assert.equal(rides[0].byBike.CB500X.total, 2);
  assert.equal(rides[0].byBike['MT-07'].total, 1);
});

test('이름이 같은 먼 지점과 같은 건물의 다른 상호에는 다른 목록 키를 사용한다', async () => {
  const point = { latitude: 37.45, longitude: 127.16, role: 'goal', created_at: '2026-12-02T10:00:00Z' };
  const f = setup([
    { ...point, name: '같은 카페' },
    { ...point, name: '같은 카페', latitude: 37.47 },
    { ...point, name: '다른 상호' },
  ]);
  const rides = await f.mod.fetchMyRides();
  assert.equal(rides.length, 3);
  assert.equal(new Set(rides.map((item: { key: string }) => item.key)).size, 3);
});

test('같은 등록 ID는 좌표가 없어도 묶고 이름이 겹치는 등록 장소는 분리한다', async () => {
  const row = { places: { name: '바이크 카페', category: 'cafe' }, role: 'goal', created_at: '2026-12-02T10:00:00Z' };
  const f = setup([
    { ...row, place_id: 'place-a' },
    { ...row, place_id: 'place-a', role: 'via' },
    { ...row, place_id: 'place-b' },
  ]);
  const rides = await f.mod.fetchMyRides();
  assert.equal(rides.length, 2);
  assert.equal(rides[0].placeId, 'place-a');
  assert.equal(rides[0].total, 2);
  assert.equal(rides[0].vias, 1);
});

test('같은 일반 장소 ID의 옛 이름으로 남은 좌표 기록도 합친다', async () => {
  const point = { latitude: 37.45, longitude: 127.16, role: 'goal' };
  const f = setup([
    { ...point, name: '새 이름', general_place_id: 'same-place', created_at: '2026-12-02T10:00:00Z' },
    { ...point, name: '옛 이름', created_at: '2026-12-01T10:00:00Z' },
    { ...point, name: '옛 이름', general_place_id: 'same-place', created_at: '2026-11-30T10:00:00Z' },
  ]);
  const rides = await f.mod.fetchMyRides();
  assert.equal(rides.length, 1);
  assert.equal(rides[0].name, '새 이름');
  assert.equal(rides[0].total, 3);
});
