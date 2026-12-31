import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';

import { fetchAllPlaces } from '@/lib/api/places';
import { queryKeys } from '@/lib/queryKeys';
import type { Place } from '@/types';

// 저장하는 Place 모양이 바뀌면 번호를 올린다. 번호가 다른 저장값은 읽지 않는다.
const STORAGE_KEY = 'place-catalog';
const STORAGE_VERSION = 1;
// Android 저장소는 한 항목이 약 2MB를 넘으면 읽지 못한다. 한글은 글자당 3바이트라 넉넉히 아래로 둔다.
const MAX_STORED_LENGTH = 500_000;

/** 지도·추천 화면이 함께 쓰는 등록 장소 전체 목록. 좌표를 보내지 않고 화면 범위와 카테고리는 폰에서 거른다. */
export const placeCatalogQuery = {
  queryKey: queryKeys.places.catalog,
  queryFn: async ({ signal }: { signal: AbortSignal }) => {
    const places = await fetchAllPlaces(signal);
    void savePlaceCatalog(places);
    return places;
  },
  gcTime: Infinity,
};

async function savePlaceCatalog(places: Place[]): Promise<void> {
  try {
    // 공개 장소 정보만 남긴다. 제보한 사람의 계정 ID는 저장하지 않는다.
    const value = JSON.stringify({ version: STORAGE_VERSION, places: places.map(({ submittedBy: _, ...place }) => place) });
    if (value.length <= MAX_STORED_LENGTH) await AsyncStorage.setItem(STORAGE_KEY, value);
    else await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // 저장하지 못해도 이번 실행의 지도는 그대로다.
  }
}

function isStoredPlace(value: unknown): value is Omit<Place, 'submittedBy'> {
  if (!value || typeof value !== 'object') return false;
  const place = value as Record<string, unknown>;
  return ['id', 'name', 'description', 'category', 'address', 'createdAt'].every((key) => typeof place[key] === 'string')
    && ['latitude', 'longitude', 'rating', 'reviewCount'].every((key) => Number.isFinite(place[key]))
    && Array.isArray(place.photos) && Array.isArray(place.tags);
}

/** 깨졌거나 형식이 다른 값은 일부만 쓰지 않고 통째로 버린다. */
export function parsePlaceCatalog(raw: string | null): Place[] | null {
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw) as { version?: unknown; places?: unknown } | null;
    if (stored?.version !== STORAGE_VERSION || !Array.isArray(stored.places) || !stored.places.every(isStoredPlace)) return null;
    return stored.places.map((place) => ({ ...place, submittedBy: '' }));
  } catch {
    return null;
  }
}

/** 지난 실행의 목록을 먼저 보인다. 이미 오래된 값으로 넣어 지도가 열리면 바로 새로 받는다. */
export async function restorePlaceCatalog(client: QueryClient): Promise<void> {
  try {
    const places = parsePlaceCatalog(await AsyncStorage.getItem(STORAGE_KEY));
    // 읽는 사이 서버 응답이 먼저 왔으면 그 값을 덮지 않는다.
    if (places && !client.getQueryData(placeCatalogQuery.queryKey)) {
      client.setQueryData(placeCatalogQuery.queryKey, places, { updatedAt: 0 });
    }
  } catch {
    // 저장값을 읽지 못하면 전처럼 서버 응답을 기다린다.
  }
}
