import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import { parseNaviParams, type NaviRouteParams } from '@/lib/naviParams';
import type * as Navigation from '../lib/navigation';

const goal = { name: '카페', latitude: 37.5, longitude: 127.1, address: '서울시 강남구 테헤란로 1' };
const start = { name: '집', latitude: 37.4, longitude: 127, address: '서울시 송파구 1' };
const via = { name: '주유소', latitude: 37.45, longitude: 127.05, address: '서울시 서초구 1' };

/** 길찾기에서 미리보기로 넘어갈 때 실제로 전달되는 값. */
async function opened(...points: Parameters<typeof Navigation.openNavigation>) {
  let params: NaviRouteParams | undefined;
  const { openNavigation, getLaunchCheck } = loadModule<typeof Navigation>('lib/navigation.ts', {
    zustand: { create: (init: () => object) => Object.assign(() => {}, { getState: init, setState() {} }) },
    'expo-router': { router: { push: (route: { params: NaviRouteParams }) => { params = route.params; } } },
    '@/lib/dialog': {}, '@/constants/hazards': { HAZARDS: {} },
    '@/stores/useMapStore': { useMapStore: { getState: () => ({ userLocation: null }) } },
    '@/lib/api/hazards': { fetchNearbyHazards: async () => [] },
    '@/lib/api/weather': { checkRouteWeather: async () => null },
  });
  const entered = openNavigation(...points);
  assert.ok(params, '날씨·위험 확인을 기다리지 않고 미리보기를 연다');
  getLaunchCheck(params.check)!.settle(true);
  assert.equal(await entered, true);
  return params!;
}

test('목적지·출발지·경유지의 주소는 미리보기로 이동한 뒤에도 남는다', async () => {
  const parsed = parseNaviParams(await opened(goal, start, [via]))!;
  assert.equal(parsed.goal.address, goal.address);
  assert.equal(parsed.startAddress, start.address);
  assert.equal(parsed.userVias[0].address, via.address);
});

test('주소를 모르는 목적지에는 주소를 만들지 않는다', async () => {
  const params = await opened({ ...goal, address: undefined });
  assert.ok(!('addr' in params));
  assert.equal(parseNaviParams(params)!.goal.address, undefined);
});

test('주소가 비었거나 이상해도 길안내는 열린다', async () => {
  const params = await opened(goal);
  for (const addr of ['  ', 'ㄱ'.repeat(5000), '서울\n강남']) {
    const parsed = parseNaviParams({ ...params, addr });
    assert.equal(parsed?.goal.name, goal.name);
    assert.equal(parsed?.goal.address, undefined);
  }
});
