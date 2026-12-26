import { supabase } from '@/lib/supabase';
import type { Place, RidingGuideSearchResult } from '@/types';
import { rowToPlace, type PlaceRow } from '@/lib/api/places';
import type { KakaoLocalResult } from '@/lib/api/kakaoLocal';
import { searchExternalPlacesPage } from '@/lib/api/externalPlaces';
import { approxMeters } from '@/lib/distance';
import { searchIndexedPlaces } from '@/lib/api/registeredPlaceSearch';
import { filterRegisteredSearchDuplicates } from '@/lib/placeSearchResults';
import { ProviderError, providerHttpError } from '@/lib/providerErrors';
import { locationUseAllowed, withCoordinateUse } from '@/stores/useLocationPrivacyStore';
import { PLACE_SEARCH_RADIUS_M as SEARCH_RADIUS_M, placeSearchSynonyms } from '@/supabase/functions/_shared/placeSearchIntent';

export { isSamePlace, isSameExternalPlace } from '@/lib/searchMatching';

export interface SearchResults {
  places: Place[];
  ridingGuides: RidingGuideSearchResult[];
  failedSources?: ('places' | 'ridingGuides' | 'kakao' | 'naver')[];
}

export interface UnifiedPlaceSearchResults extends SearchResults {
  kakaoOnly: KakaoLocalResult[];
}

export { SEARCH_RADIUS_M };

/**
 * 검색어가 이 필드들에 걸리는지.
 *
 * 장소 이름의 띄어쓰기는 제보한 사람마다 다르다("더티트렁크" vs "더티 트렁크") —
 * 공백을 지운 통짜끼리 비교해 그 차이를 없앤다. 여러 낱말을 친 경우엔
 * 전부 들어 있기만 하면 걸리게 한다("파주 카페" → 파주·카페가 다 있는 곳).
 */
function compact(value: string): string {
  return value.toLowerCase().replace(/[\s·._-]/g, '');
}

function alternatives(word: string): string[] {
  return (placeSearchSynonyms[compact(word)] ?? [word]).map(compact);
}

function searchTermGroups(query: string): string[][] {
  return query.split(/\s+/).filter(Boolean).map(alternatives);
}

export async function searchAll(
  query: string,
  /** 있으면 이 좌표(보통 지금 보는 지도 중심)의 반경 안 결과만 반환한다.
      반경 안에 하나도 없을 때만 전국 결과로 폴백한다. */
  near?: { latitude: number; longitude: number },
  /** true면 반경 밖 결과로 폴백하지 않는다 — 결과 지도의 '이 지역' 범위용 */
  nearOnly = false,
  signal?: AbortSignal,
): Promise<SearchResults> {
  if (!locationUseAllowed()) { near=undefined; nearOnly=false; }
  const trimmed = query.trim();
  // 최근 검색의 일반 장소를 등록 장소로 승격하는 1회성 전체 장소 조회 경로. 실제
  // 검색은 2자 이상에서만 실행되므로 아래 RPC의 결과 상한과 분리한다.
  if (!trimmed && !nearOnly) {
    const request = supabase.rpc('all_places', { category_filter: undefined });
    const placesRes = await (signal ? request.abortSignal(signal) : request);
    if (placesRes.error) throw placesRes.error;
    return {
      places: (placesRes.data ?? []).map((row: PlaceRow) => rowToPlace(row)),
      ridingGuides: [],
    };
  }

  const sharedParams = {
    p_query: trimmed,
    p_term_groups: searchTermGroups(trimmed),
    p_lat: near?.latitude,
    p_lng: near?.longitude,
    p_radius_meters: SEARCH_RADIUS_M,
    p_near_only: nearOnly,
  };
  const placesRequest = async () => {
    const indexed = await searchIndexedPlaces(trimmed, near, nearOnly, signal);
    if (indexed) return { data: indexed, error: null, status: 200 };
    if (signal?.aborted) throw new ProviderError('supabase', 'search', 'cancelled');
    const request = supabase.rpc('search_places_v2', { ...sharedParams, p_limit: 50 });
    return await (signal ? request.abortSignal(signal) : request);
  };
  const ridingGuidesRequest = supabase.rpc('search_riding_guides_v1', {
    ...sharedParams,
    p_limit: 30,
  });
  const requests = async () => Promise.allSettled([
    placesRequest(),
    signal ? ridingGuidesRequest.abortSignal(signal) : ridingGuidesRequest,
  ]);
  const [placesResult, guidesResult] = near ? await withCoordinateUse(near,'search','motomap',requests) : await requests();
  if (signal?.aborted) throw new ProviderError('supabase', 'search', 'cancelled');
  const placesRes = placesResult.status === 'fulfilled' ? placesResult.value : null;
  const ridingGuidesRes = guidesResult.status === 'fulfilled' ? guidesResult.value : null;
  const placesFailed = !placesRes || !!placesRes.error;
  const guidesFailed = !ridingGuidesRes || !!ridingGuidesRes.error;
  if (placesFailed && guidesFailed) {
    const status = placesRes?.status ?? ridingGuidesRes?.status;
    throw status ? providerHttpError('supabase', 'search', status)
      : new ProviderError('supabase', 'search', 'offline');
  }
  return {
    failedSources: [
      ...(placesFailed ? ['places' as const] : []),
      ...(guidesFailed ? ['ridingGuides' as const] : []),
    ],
    places: (placesFailed ? [] : placesRes!.data ?? []).map((row: PlaceRow) => rowToPlace(row)),
    ridingGuides: (guidesFailed ? [] : ridingGuidesRes!.data ?? []).map((row: any) => ({
      id: row.id,
      title: row.title,
      summary: row.summary,
      featuredRoads: row.featured_roads ?? [],
      regions: row.regions ?? [],
      tags: row.tags ?? [],
      coverImageUrl: row.cover_image_url ?? undefined,
      publishedAt: row.published_at,
      primaryLatitude: row.primary_latitude,
      primaryLongitude: row.primary_longitude,
    })),
  };
}

// 한쪽 응답이 끝내 오지 않아도 다른 쪽 결과를 보여 준다. 로그인 토큰 갱신처럼 요청을 보내기 전에
// 멈추는 경우는 요청 취소로 끝나지 않아 기다리는 시간 자체를 제한한다.
const SOURCE_TIMEOUT_MS = 12_000;

async function withinTime<T>(work: (signal: AbortSignal) => Promise<T>, outer?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  outer?.addEventListener('abort', abort, { once: true });
  if (outer?.aborted) abort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work(controller.signal), new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new ProviderError('search', 'query', 'timeout'));
        abort();
      }, SOURCE_TIMEOUT_MS);
    })]);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener('abort', abort);
  }
}

/** 등록 장소·라이딩 추천·일반 장소를 같은 검색 요청 생명주기로 묶는다. */
export async function searchUnifiedPlaces(
  query: string,
  near?: { latitude: number; longitude: number },
  options: { signal?: AbortSignal; nearOnly?: boolean } = {},
): Promise<UnifiedPlaceSearchResults> {
  const [registeredResult, kakaoResult] = await Promise.allSettled([
    withinTime((signal) => searchAll(query, near, options.nearOnly, signal), options.signal),
    withinTime((signal) => searchExternalPlacesPage(query, near, { signal }), options.signal),
  ]);
  if (options.signal?.aborted) throw new ProviderError('search', 'query', 'cancelled');
  if (registeredResult.status === 'rejected' && kakaoResult.status === 'rejected') {
    throw kakaoResult.reason;
  }
  const registered: SearchResults = registeredResult.status === 'fulfilled' ? registeredResult.value
    : { places: [], ridingGuides: [], failedSources: ['places', 'ridingGuides'] };
  const kakao = kakaoResult.status === 'fulfilled' ? kakaoResult.value.results : [];
  const kakaoOnly = filterRegisteredSearchDuplicates(registered.places, kakao.filter(
    result => !options.nearOnly || !near || approxMeters(near, result) <= SEARCH_RADIUS_M,
  ));
  return { ...registered, kakaoOnly, failedSources: [
    ...(registered.failedSources ?? []), ...(kakaoResult.status === 'rejected'
      ? ((kakaoResult.reason as { failedSources?: ('kakao' | 'naver')[] })?.failedSources ?? ['kakao' as const, 'naver' as const])
      : kakaoResult.value.failedSources ?? []),
  ] };
}
