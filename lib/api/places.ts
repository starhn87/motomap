import { supabase } from '@/lib/supabase';
import { withCoordinateUse } from '@/stores/useLocationPrivacyStore';
import type { Place, PlaceCategory } from '@/types';
import type { Hours } from '@/lib/hours';
import type { Json } from '@/lib/database.types';
import { requireUser } from '@/lib/auth';

// nearby_places / all_places RPC 가 반환하는 행 (PostGIS location 을 lat/lng 로 풀어서 준다)
export interface PlaceRow {
  id: string;
  name: string;
  description: string | null;
  category: string;
  latitude: number;
  longitude: number;
  address: string;
  phone: string | null;
  photos: string[] | null;
  rating: number | string | null;
  review_count: number | null;
  tags: string[] | null;
  opening_hours: string | null;
  hours: Hours | Json | null;
  parking_info: string | null;
  submitted_by: string;
  approved: boolean;
  created_at: string;
}

const PLACE_PAGE_SIZE = 1000;

interface NearbyParams {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
  category?: PlaceCategory | null;
}

interface SubmitPlaceParams {
  photos?: string[];
  name: string;
  description: string;
  category: PlaceCategory;
  latitude: number;
  longitude: number;
  address: string;
  sourceProvider?: 'kakao' | 'coordinate';
  sourcePlaceId?: string;
}

export function rowToPlace(row: PlaceRow): Place {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    // public RPC는 text로 노출되지만 places_category_check가 앱 카테고리만 허용한다.
    category: row.category as PlaceCategory,
    latitude: row.latitude,
    longitude: row.longitude,
    address: row.address,
    phone: row.phone ?? undefined,
    photos: row.photos ?? [],
    rating: Number(row.rating) || 0,
    reviewCount: row.review_count ?? 0,
    tags: row.tags ?? [],
    openingHours: row.opening_hours ?? undefined,
    hours: (row.hours as Hours | null) ?? undefined,
    parkingInfo: row.parking_info ?? undefined,
    submittedBy: row.submitted_by,
    approved: row.approved,
    createdAt: row.created_at,
  };
}

export async function fetchNearbyPlaces({
  latitude,
  longitude,
  radiusMeters = 5000,
  category,
}: NearbyParams): Promise<Place[]> {
  const { data, error } = await withCoordinateUse({latitude,longitude},'search','motomap',async () => await supabase.rpc('nearby_places', {
    lat: latitude,
    lng: longitude,
    radius_meters: radiusMeters,
    category_filter: category ?? undefined,
  }));

  if (error) throw error;

  return (data ?? []).map(rowToPlace);
}

/** 코스 경로선 반경 내 장소 — 코스 진행 순서(route_fraction 오름차순)로 온다 */
export async function fetchPlacesNearCourse(
  courseId: string
): Promise<{ place: Place; routeFraction: number }[]> {
  const { data, error } = await supabase.rpc('places_near_course', {
    course_id: courseId,
  });

  if (error) throw error;

  return ((data ?? []) as (PlaceRow & { route_fraction: number })[]).map((row) => ({
    place: rowToPlace(row),
    routeFraction: row.route_fraction,
  }));
}

/** 등록 장소 전체. 서버가 한 번에 주는 행 수(1,000)를 넘으면 나눠 받고, 서버가 센 수와 다르면 일부만 보이지 않고 실패한다. */
export async function fetchAllPlaces(signal?: AbortSignal): Promise<Place[]> {
  const places = new Map<string, Place>();
  for (let from = 0; ; ) {
    let page = supabase.rpc('all_places', {}, { count: 'exact' })
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, from + PLACE_PAGE_SIZE - 1);
    if (signal) page = page.abortSignal(signal);
    const { data, error, count } = await page;
    if (error) throw error;
    for (const row of data ?? []) places.set(row.id, rowToPlace(row));
    from += data?.length ?? 0;
    if (!data?.length || from >= (count ?? 0)) {
      if (places.size !== count) throw new Error('등록 장소를 모두 받지 못했어요.');
      return [...places.values()];
    }
  }
}

/**
 * 같은 주소의 살아있는 제보/장소가 있는지 확인 (RLS 우회 RPC — 존재 여부만 반환).
 * 'approved' 이미 등록됨 | 'pending' 검토 중 | null 없음.
 * 체크 실패(네트워크 등) 시엔 제출을 막지 않도록 null 을 반환한다(fail-open).
 */
export async function checkPlaceDuplicate(
  address: string,
): Promise<'approved' | 'pending' | null> {
  const { data, error } = await supabase.rpc('place_exists_at_address', {
    p_address: address,
  });
  if (error) return null;
  return (data as 'approved' | 'pending' | null) ?? null;
}

export async function submitPlace(params: SubmitPlaceParams): Promise<void> {
  const user = await requireUser();

  const { error } = await supabase.from('places').insert({
    name: params.name,
    description: params.description,
    category: params.category,
    location: `POINT(${params.longitude} ${params.latitude})`,
    address: params.address,
    submitted_by: user.id,
    ...(params.photos?.length ? { photos: params.photos } : {}),
    source_provider: params.sourceProvider ?? null,
    source_place_id: params.sourcePlaceId ?? null,
  });

  if (error) throw error;
}
