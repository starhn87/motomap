import { searchAll, SEARCH_RADIUS_M, type SearchResults } from '@/lib/api/search';
import { externalPlaceCounts, externalPlaceSource, searchExternalPlacesPage } from '@/lib/api/externalPlaces';
import type { KakaoLocalResult, KakaoLocalSearchPage } from '@/lib/api/kakaoLocal';
import { track, type SearchSource } from '@/lib/analytics';
import { approxMeters } from '@/lib/distance';
import { focusPlaceOnMap, focusPointOnMap } from '@/lib/mapFocus';
import { sameSearchPlace } from '@/lib/placeSearchResults';
import { retryProviderQuery } from '@/lib/providerErrors';
import { queryClient } from '@/lib/queryClient';
import { queryKeys } from '@/lib/queryKeys';
import { addRecentSearch } from '@/lib/recentSearches';
import type { Place } from '@/types';

// 검색 입력 화면과 결과 지도가 함께 쓰는 "이름이 정확히 하나만 맞는 장소" 판정(SEARCH-004, SEARCH-042).

type Coordinate = { latitude: number; longitude: number };
export type ExactPlaceTarget = { kind: 'place'; place: Place } | { kind: 'kakao'; k: KakaoLocalResult };

export function compactPlaceName(value: string): string {
  return value.trim().toLowerCase().replace(/[\s·._-]/g, '');
}

export function searchNearKey(near: Coordinate | undefined): string {
  return near ? `${near.latitude.toFixed(3)},${near.longitude.toFixed(3)}` : 'all';
}

/** 결과 지도의 두 조회. 입력 화면이 먼저 받아 두면 결과 지도가 같은 캐시를 그대로 쓴다. */
export function searchResultQueries(query: string, near: Coordinate | undefined, revision: number) {
  const nearKey = searchNearKey(near);
  return {
    registered: {
      queryKey: queryKeys.search.registered(query, nearKey, revision),
      queryFn: ({ signal }: { signal: AbortSignal }) => searchAll(query, near, true, signal),
      retry: retryProviderQuery,
    },
    external: {
      queryKey: queryKeys.search.kakao(query, nearKey, revision),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        searchExternalPlacesPage(query, near, { throwOnError: true, signal }),
      retry: retryProviderQuery,
    },
  };
}

export function exactKakaoRows(query: string, rows: KakaoLocalResult[] | undefined): KakaoLocalResult[] {
  const name = compactPlaceName(query);
  if (!name) return [];
  return (rows ?? []).filter((row) =>
    compactPlaceName(row.placeName) === name &&
    Number.isFinite(row.latitude) && Number.isFinite(row.longitude) &&
    row.latitude >= 32 && row.latitude <= 39 && row.longitude >= 124 && row.longitude <= 132);
}

/** 동명 장소가 더 있을 수 없는 응답인지. 이때만 유일하다고 판정한다. */
export function isCompleteKakaoPage(page: KakaoLocalSearchPage | undefined): boolean {
  return !!page && page.isEnd && page.totalCount === page.pageableCount &&
    page.pageableCount === page.results.length &&
    page.results.every((row) => externalPlaceSource(row) === 'kakao');
}

export function nearbyExternalRows(rows: KakaoLocalResult[] | undefined, places: Place[], near: Coordinate | undefined) {
  return (rows ?? []).filter((row) =>
    !!near && approxMeters(row, near) <= SEARCH_RADIUS_M && !places.some((place) => sameSearchPlace(place, row)));
}

export function exactPlaceTargets(query: string, places: Place[], kakaoRows: KakaoLocalResult[]): ExactPlaceTarget[] {
  const name = compactPlaceName(query);
  if (!name) return [];
  const targets: ExactPlaceTarget[] = places
    .filter((place) => compactPlaceName(place.name) === name)
    .map((place) => ({ kind: 'place' as const, place }));
  for (const k of kakaoRows) {
    const registered = places.find((place) => sameSearchPlace(place, k));
    if (!registered) targets.push({ kind: 'kakao', k });
    else if (!targets.some((target) => target.kind === 'place' && target.place.id === registered.id)) {
      targets.push({ kind: 'place', place: registered });
    }
  }
  return targets;
}

export type ExactSearch = {
  target: ExactPlaceTarget;
  results: SearchResults;
  nearbyExternal: KakaoLocalResult[];
  scope: 'near' | 'all';
};

/**
 * 결과 지도와 같은 순서로 판정한다. 20km 밖의 고유 상호는 그 자리에서 한 번 더 조회한다. 하나로 정해지지 않거나
 * 조회가 일부라도 실패하면 null이고, 결과 지도가 이어서 처리한다.
 */
export async function resolveExactSearch(
  query: string,
  near: Coordinate,
  hasSavedCandidate: (places: Place[], external: KakaoLocalResult[], near: Coordinate) => boolean,
): Promise<ExactSearch | null> {
  let center = near;
  for (const scope of ['near', 'all'] as const) {
    const queries = searchResultQueries(query, center, scope === 'near' ? 0 : 1);
    const [results, page] = await Promise.all([
      queryClient.fetchQuery(queries.registered), queryClient.fetchQuery(queries.external),
    ]);
    if (results.failedSources?.length || page.failedSources?.length || !isCompleteKakaoPage(page)) return null;
    const nearbyExternal = nearbyExternalRows(page.results, results.places, center);
    if (hasSavedCandidate(results.places, nearbyExternal, center)) return null;
    const rows = exactKakaoRows(query, page.results);
    const targets = exactPlaceTargets(query, results.places, rows);
    if (targets.length !== 1) return null;
    if (scope === 'near' && rows.length === 1 && approxMeters(rows[0], center) > SEARCH_RADIUS_M) {
      center = { latitude: rows[0].latitude, longitude: rows[0].longitude };
      continue;
    }
    return { target: targets[0], results, nearbyExternal, scope };
  }
  return null;
}

export function trackSearchResults({ searchId, source, query, results, nearbyExternal, scope }: {
  searchId: string; source: SearchSource; query: string; results: SearchResults | undefined;
  nearbyExternal: KakaoLocalResult[]; scope: 'near' | 'all';
}) {
  const registeredCount = results?.places.length ?? 0;
  const externalCounts = externalPlaceCounts(nearbyExternal);
  track.searchResultsViewed({
    search_id: searchId, source, query, registered_count: registeredCount, ...externalCounts,
    course_count: 0, riding_guide_count: results?.ridingGuides.length ?? 0, scope,
  });
  if (registeredCount === 0) track.searchNoResults({ search_id: searchId, source, query, ...externalCounts });
}

/** 등록 장소를 우선해 지도 상세로 보내고, 등록되지 않은 곳만 카카오 좌표로 연다. */
export function openExactPlace(target: ExactPlaceTarget, searchId: string, source: SearchSource) {
  track.searchResultSelected({
    search_id: searchId,
    result_type: target.kind === 'place' ? 'registered' : externalPlaceSource(target.k),
    rank: 0,
    source,
  });
  if (target.kind === 'place') {
    void addRecentSearch({ type: 'place', place: target.place });
    focusPlaceOnMap(target.place.id, { source: 'search', place: target.place });
    return;
  }
  const { k } = target;
  const point = {
    name: k.placeName, address: k.roadAddress || k.address, latitude: k.latitude, longitude: k.longitude,
    providerId: k.providerId, placeUrl: k.placeUrl, generalPlaceId: k.generalPlaceId,
  };
  void addRecentSearch({ type: 'kakao', ...point, phone: k.phone, source: k.source });
  focusPointOnMap({ ...point, phone: k.phone || undefined,
    categoryGroupCode: k.categoryGroupCode, categoryName: k.categoryName });
}
