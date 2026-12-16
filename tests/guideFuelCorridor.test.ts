import assert from 'node:assert/strict';
import test from 'node:test';
import { guideFuelCorridor } from '@/lib/guideFuelCorridor';

const at = (east: number, north = 0) => ({ longitude: 127 + east / 88_000, latitude: 37.5 + north / 111_000 });
const flat = (...points: ReturnType<typeof at>[]) => points.flatMap(point => [point.longitude, point.latitude]);

test('주유소 검색은 진행 위치부터 전방 30km를 조회하고 경로에서 먼 지점을 거른다', () => {
  const corridor = guideFuelCorridor(flat(at(0), at(50_000)), at(5_000), 45_000)!;
  assert.equal(corridor.centers.length, 5);
  assert.ok(Math.abs(corridor.distanceToStation(at(12_000, 500))! - 7_500) < 1);
  assert.equal(corridor.distanceToStation(at(4_500)), null);
  assert.equal(corridor.distanceToStation(at(12_000, 2_000)), null);
  assert.equal(corridor.distanceToStation(at(36_000)), null);
});

test('왕복 경로의 도로가 겹쳐도 남은 거리에 해당하는 방향으로 검색한다', () => {
  const corridor = guideFuelCorridor(flat(at(0), at(10_000), at(0)), at(4_000), 4_000)!;
  assert.ok(Math.abs(corridor.distanceToStation(at(2_000))! - 2_000) < 1);
  assert.equal(corridor.distanceToStation(at(5_000)), null);
});

test('경로가 없거나 GPS가 경로에서 크게 벗어나면 직선거리 검색에 맡긴다', () => {
  assert.equal(guideFuelCorridor([], at(0)), null);
  assert.equal(guideFuelCorridor(flat(at(0), at(10_000)), at(0, 5_000)), null);
});
