import assert from 'node:assert/strict';
import test from 'node:test';
import { hangulInitials, isLocalPlaceSearch, placeSearchRegions, readPlaceSearchIntent } from '../supabase/functions/_shared/placeSearchIntent';
import { filterRegisteredSearchDuplicates, selectExternalSearchRows, uniqueExternalSearchRows } from '../lib/placeSearchResults';
import type { KakaoLocalResult } from '../lib/api/kakaoLocal';

test('업종·지역·근처 의도를 분리하고 한글 초성을 생성한다', () => {
  const regions = new Set(placeSearchRegions('서울 성동구 성수동1가 100'));
  const intent = readPlaceSearchIntent('내 주변 성수 주차 가능한 카페', regions);
  assert.deepEqual(intent.regions, ['성수']);
  assert.equal(intent.nearby, true);
  assert.equal(intent.parking, true);
  assert.equal(intent.category, 'cafe');
  assert.equal(isLocalPlaceSearch(readPlaceSearchIntent('야간 카페')), true);
  assert.equal(isLocalPlaceSearch(readPlaceSearchIntent('카페 피내스')), false);
  assert.equal(hangulInitials('두물머리'), 'ㄷㅁㅁㄹ');
});

const external = (placeName: string, patch: Partial<KakaoLocalResult> = {}): KakaoLocalResult => ({
  placeName, latitude: 37.5446, longitude: 127.056, phone: '', address: '서울 성동구 성수동1가 1',
  roadAddress: '서울 성동구 성수로 1', ...patch,
});

test('두 공급자를 합칠 때 업종·지역을 지키고 가까운 카페를 우선한다', () => {
  const rows = [
    external('첫 카페', { providerId: '1', categoryGroupCode: 'CE7', longitude: 127.061 }),
    external('주차장', { providerId: '2', categoryGroupCode: 'PK6' }),
    external('첫 카페', { source: 'naver', categoryName: '카페,디저트', longitude: 127.0611 }),
    external('옆 카페', { source: 'naver', categoryName: '카페,디저트' }),
    external('다른 지역 카페', { source: 'naver', categoryName: '카페', address: '경기 파주시 야당동 1', roadAddress: '경기 파주시 가람로 5', latitude: 37.79, longitude: 126.82 }),
  ];
  assert.deepEqual(selectExternalSearchRows('근처 카페', rows, rows[1]).map(row => row.placeName), ['옆 카페', '첫 카페']);
  assert.deepEqual(selectExternalSearchRows('성수 카페', rows).map(row => row.placeName), ['첫 카페', '옆 카페']);
});

test('등록 장소의 축약명은 중복 제거하고 같은 건물의 다른 상호는 보존한다', () => {
  const place = { name: '한국외국어대학교 명수당', latitude: 37.5446, longitude: 127.056, address: '서울 성동구 성수로 1' };
  const rows = [
    external('명수당', { source: 'naver' }),
    external('뮤지엄 카페', { providerId: 'cafe1' }),
    external('뮤지엄 카페 2호점', { providerId: 'cafe2' }),
  ];
  assert.deepEqual(filterRegisteredSearchDuplicates([place], rows).map(row => row.placeName), ['뮤지엄 카페', '뮤지엄 카페 2호점']);
});

test('카카오 ID로 연결된 네이버 결과는 표기명이 달라도 중복 제거한다', () => {
  const rows = [
    external('CU 용인외대점', { providerId: '123' }),
    external('씨유 한국외국어대학교점', { source: 'naver', providerId: '123',
      generalPlaceSource: { provider: 'kakao', providerId: '123' } }),
    external('CU 용인외대후문점', { providerId: '124' }),
  ];
  assert.deepEqual(uniqueExternalSearchRows(rows), [rows[0], rows[2]]);
});

test('공급자 응답이 다른 지역에만 있어도 표준 지역명을 필터로 유지한다', () => {
  const rows = [external('제주당 서울점', { categoryGroupCode: 'CE7' })];
  assert.deepEqual(selectExternalSearchRows('제주 카페', rows), []);
  assert.deepEqual(readPlaceSearchIntent('제주도 카페', new Set(['서울'])).regions, ['제주']);
});

test('같은 건물의 대표 전화번호를 공유하는 서로 다른 상호를 보존한다', () => {
  const rows = [external('더라운지', { phone: '02-1234-5678' }),
    external('파티세리', { phone: '02-1234-5678', source: 'naver' })];
  assert.deepEqual(uniqueExternalSearchRows(rows), rows);
});
