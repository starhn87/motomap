import { approxMeters } from '@/lib/distance';
import type { KakaoLocalResult } from '@/lib/api/kakaoLocal';
import {
  compactPlaceSearch, isLocalPlaceSearch, placeSearchRegions, PLACE_SEARCH_RADIUS_M, readPlaceSearchIntent,
} from '@/supabase/functions/_shared/placeSearchIntent';

export const kakaoPlaceCategory: Readonly<Record<string, string>> = {
  cafe: 'CE7', restaurant: 'FD6', parking_lot: 'PK6', convenience: 'CS2', pharmacy: 'PM9', gas_station: 'OL7',
};

type SearchPlace = { name: string; address?: string; roadAddress?: string; latitude: number; longitude: number;
  tags?: string[]; providerId?: string; source?: string; generalPlaceId?: string;
  generalPlaceSource?: KakaoLocalResult['generalPlaceSource'] };

export function asSearchPlace(row: KakaoLocalResult): SearchPlace {
  return { ...row, name: row.placeName, source: row.source ?? 'kakao' };
}

export function sameSearchPlace(place: SearchPlace, external: KakaoLocalResult): boolean {
  if (place.generalPlaceId && external.generalPlaceId) return place.generalPlaceId === external.generalPlaceId;
  const placeProvider = place.generalPlaceSource ?? { provider: place.source, providerId: place.providerId };
  const externalProvider = external.generalPlaceSource ?? { provider: external.source ?? 'kakao', providerId: external.providerId };
  if (placeProvider.providerId && externalProvider.providerId && placeProvider.provider === externalProvider.provider) {
    return placeProvider.providerId === externalProvider.providerId;
  }
  const distance = approxMeters(place, external);
  if (!Number.isFinite(distance) || distance > 150) return false;
  const name = compactPlaceSearch(place.name);
  const other = compactPlaceSearch(external.placeName);
  if (!name || !other) return false;
  const address = compactPlaceSearch(place.roadAddress || place.address || '');
  const otherAddresses = [external.roadAddress, external.address].filter(Boolean).map(compactPlaceSearch);
  const sameAddress = !!address && otherAddresses.includes(address);
  if (name === other) return sameAddress || distance < 45;
  if (place.tags?.some(tag => compactPlaceSearch(tag) === other && other.length >= 3)) return distance < 45 || sameAddress;
  const [shorter, longer] = name.length < other.length ? [name, other] : [other, name];
  return shorter.length >= 3 && (sameAddress && longer.includes(shorter) || distance < 45 && longer.endsWith(shorter)) &&
    !/\d+호점$/.test(longer);
}

export function uniqueExternalSearchRows(rows: readonly KakaoLocalResult[]) {
  const kept: KakaoLocalResult[] = [];
  for (const row of rows) {
    if (!kept.some(prior => sameSearchPlace(asSearchPlace(prior), row))) kept.push(row);
  }
  return kept;
}

export function filterRegisteredSearchDuplicates(registered: readonly SearchPlace[], rows: readonly KakaoLocalResult[]) {
  return rows.filter(row => !registered.some(place => sameSearchPlace(place, row)));
}

function categoryMatches(row: KakaoLocalResult, category: string) {
  const code = kakaoPlaceCategory[category];
  if (code && row.categoryGroupCode) return row.categoryGroupCode === code;
  const label = row.categoryName ?? '';
  if (!label) return true; // 구버전 네이버 프록시는 업종을 반환하지 않는다.
  if (category === 'restaurant') return /음식점|한식|양식|일식|중식|분식|뷔페|패스트푸드/.test(label) && !/카페|디저트/.test(label);
  const labels: Readonly<Record<string, RegExp>> = {
    cafe: /카페|커피숍|커피전문점|디저트|베이커리/, parking_lot: /주차장/,
    convenience: /편의점/, pharmacy: /약국/, gas_station: /주유소|충전소/,
    car_wash: /세차/, repair_shop: /수리|정비|카센터/, camping: /캠핑|야영/,
    gear_shop: /용품점|오토바이용품|오토바이부품/, rest_stop: /휴게소/,
  };
  return labels[category]?.test(label) ?? true;
}

export function selectExternalSearchRows(
  query: string, rows: readonly KakaoLocalResult[],
  near?: { latitude: number; longitude: number },
) {
  const byRegion = (row: KakaoLocalResult) => [...placeSearchRegions(row.roadAddress ?? ''), ...placeSearchRegions(row.address ?? '')];
  const regions = new Set(rows.flatMap(byRegion));
  const intent = readPlaceSearchIntent(query, regions);
  const matched = rows.filter(row =>
    (!intent.category || categoryMatches(row, intent.category)) &&
    intent.regions.every(region => byRegion(row).includes(region)));
  const nearby = near ? matched.filter(row => approxMeters(near, row) <= PLACE_SEARCH_RADIUS_M) : matched;
  const hasLocalIntent = isLocalPlaceSearch(intent);
  const candidates = near && hasLocalIntent ? nearby : matched;
  if (near && hasLocalIntent && intent.category !== 'restaurant') {
    candidates.sort((a, b) => approxMeters(near, a) - approxMeters(near, b));
  }
  return uniqueExternalSearchRows(candidates);
}
