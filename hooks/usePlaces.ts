import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fetchNearbyPlaces } from '@/lib/api/places';
import { placeCatalogQuery } from '@/lib/placeCatalog';
import type { Place, PlaceCategory } from '@/types';
import { regionOf } from '@/lib/region';

export {
  isInMapRenderWindow,
  MAP_WINDOW_OVERSCAN,
  mapRenderWindowRadius,
  type MapCenter,
} from '@/lib/mapWindow';

/** 등록 장소 전체에서 카테고리만 거른다. 지도 범위는 각 지도가 화면 창으로 거르므로 옮겨도 서버를 부르지 않는다. */
export function usePlaces(category?: PlaceCategory | null, enabled = true) {
  const { data } = useQuery({ ...placeCatalogQuery, enabled });
  const places = useMemo(
    () => (category ? data?.filter((place) => place.category === category) : data),
    [data, category],
  );
  return { data: places };
}

/**
 * 어떤 장소 주변의 다른 등록 장소 — 장소 상세의 "근처 다른 장소" 섹션용.
 * 자기 자신은 빼고 가까운 순으로 limit 개까지. RPC 가 이미 거리순으로 준다.
 * 기본 반경 20km 는 실측으로 정했다(5km 는 장소의 43%만 이웃이 있어 섹션이
 * 대부분 비었고, 20km 면 78%). 바이크로 20~30분이라 "가는 김에" 범위에도 맞다.
 */
export function useNearbyPlacesOf(place: Place | null, radiusMeters = 20_000, limit = 8) {
  return useQuery({
    queryKey: ['nearby-of', place?.id, radiusMeters, limit],
    queryFn: async () => {
      const list = await fetchNearbyPlaces({
        latitude: place!.latitude,
        longitude: place!.longitude,
        radiusMeters,
      });
      return list.filter((p) => p.id !== place!.id).slice(0, limit);
    },
    enabled: !!place,
  });
}

export interface RecommendedPlaces {
  all: Place[];
  recent: Place[];
  topRated: Place[];
  /** 칩으로 띄울 시도 목록 — 장소가 많은 지역 순 (선택과 무관하게 전체 기준) */
  regions: string[];
}

// 추천 목적지 — 기존 장소 DB를 재사용 (새로 등록된 곳 + 고평점)
export function useRecommendedPlaces(region?: string | null) {
  return useQuery({
    ...placeCatalogQuery,
    select: (places: Place[]): RecommendedPlaces => {
      const counts: Record<string, number> = {};
      for (const p of places) {
        const r = regionOf(p.address);
        if (r) counts[r] = (counts[r] ?? 0) + 1;
      }
      const scoped = region ? places.filter((p) => regionOf(p.address) === region) : places;

      return {
        all: scoped,
        recent: [...scoped]
          .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
          .slice(0, 8),
        topRated: [...scoped]
          .filter((p) => p.reviewCount > 0)
          .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
          .slice(0, 8),
        regions: Object.entries(counts)
          .sort((a, b) => b[1] - a[1])
          .map(([name]) => name),
      };
    },
  });
}
