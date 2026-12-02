import { supabase } from '@/lib/supabase';
import { locationUseAllowed, useLocationPrivacyStore, withLocationUse } from '@/stores/useLocationPrivacyStore';
import { getCurrentUser } from '@/lib/auth';
import { getProfile } from '@/lib/nickname';
import { BIKE_SPECS, canonicalBikeModel } from '@/constants/bikes';
import type { PlaceCategory } from '@/types';
import type { Json } from '@/lib/database.types';
import { approxMeters } from '@/lib/distance';
import { findPersonalPlaceRideIds } from '@/lib/ridePlaceStats';
import type { MyPlace, MyPlaceSlot } from '@/stores/useMyPlacesStore';

// 장소별 라이딩 기록 — 길안내를 그 장소(도착지/경유지)로 마치고 도착지 300m
// 안에서 끝났을 때 1회. 기록은 로그인 라이더만(RLS), 집계 조회는 누구나(RPC).

/**
 * 기록 대상 — 등록 장소는 place_id 로, 일반 장소는 이름+좌표로 남긴다(037).
 * 일반 장소분은 앱에 표시하지 않는다: 진입 경로마다 좌표가 미세하게 달라
 * 사람 간 집계가 과소계상된다. 미등록 장소 발굴(주간 다이제스트) 전용이다.
 */
type PlaceRideBase = {
  id?: string;
  role: 'goal' | 'via';
  excluded_from_place_stats: boolean;
};

export type PlaceRide =
  | (PlaceRideBase & { place_id: string })
  | {
      id?: string;
      role: PlaceRideBase['role'];
      excluded_from_place_stats: boolean;
      name: string;
      latitude: number;
      longitude: number;
      general_place_id?: string;
    };

export interface RideBike {
  model: string;
  riders: number;
}

export interface PlaceRideSummary {
  /** 누적 라이딩 횟수 (도착 + 경유) */
  total: number;
  /** 기종별 라이더 수 — 많은 순 최대 5종 */
  bikes: RideBike[];
}

export const EMPTY_RIDE_SUMMARY: PlaceRideSummary = { total: 0, bikes: [] };

function jsonObject(value: Json): { [key: string]: Json | undefined } | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
}

function jsonNumber(value: Json | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function parseRideBikes(value: Json | undefined): RideBike[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const bike = jsonObject(item);
    return bike && typeof bike.model === 'string'
      ? [{ model: bike.model, riders: jsonNumber(bike.riders) }]
      : [];
  });
}

/**
 * 도착 라이딩 기록. 비로그인이거나 실패해도 조용히 넘어간다 —
 * 통계가 안내 종료 흐름(리뷰 제안 등)을 방해하면 안 된다.
 */
export async function recordPlaceRides(rides: PlaceRide[], canSave: () => boolean = () => true): Promise<boolean> {
  const revision = useLocationPrivacyStore.getState().revision;
  const valid = () => canSave() && locationUseAllowed() && useLocationPrivacyStore.getState().historyAllowed
    && useLocationPrivacyStore.getState().revision === revision;
  if (!valid()) return false;
  if (rides.length === 0) return true;
  try {
    const user = await getCurrentUser();
    if (!user || !valid()) return false;
    const bike_model = (await getProfile())?.bike_model ?? null;
    const bikeKey = bike_model ? canonicalBikeModel(bike_model) ?? bike_model.trim() : null;
    const bike_category = bikeKey ? BIKE_SPECS[bikeKey]?.category ?? null : null;
    if (!valid() || (await getCurrentUser())?.id !== user.id) return false;
    let saved = false;
    await withLocationUse('arrival','motomap',async () => {
      if (!valid()) return;
      const rows = rides.map(r => ({ ...r, user_id: user.id, bike_model, bike_category }));
      const table = supabase.from('place_rides');
      const { error } = await (rides.every(r => !!r.id)
        ? table.upsert(rows, { onConflict: 'id', ignoreDuplicates: true }) : table.insert(rows));
      if (error) throw error;
      saved = true;
    });
    return saved;
  } catch { return false; }
}

/**
 * 기존 기록은 본인의 목적지 좌표만 받아 로컬 집·회사와 비교한다. 서버에는
 * 일치한 기록 id만 돌려주므로 집·회사 좌표나 슬롯 종류를 새로 저장하지 않는다.
 */
export async function syncPersonalPlaceRideExclusions(
  places: Partial<Record<MyPlaceSlot, MyPlace>>,
): Promise<number> {
  if (!places.home && !places.work) return 0;

  const { data: targets, error: targetError } = await supabase.rpc(
    'my_unexcluded_place_ride_targets',
  );
  if (targetError) throw targetError;

  const ids = findPersonalPlaceRideIds(targets ?? [], places);
  let updated = 0;
  for (let i = 0; i < ids.length; i += 1000) {
    const { data, error } = await supabase.rpc('exclude_personal_place_rides', {
      p_ride_ids: ids.slice(i, i + 1000),
    });
    if (error) throw error;
    updated += data ?? 0;
  }
  return updated;
}

/** 장소의 누적 라이딩 횟수와 어떤 바이크들이 다녀갔는지 */
export async function fetchPlaceRideSummary(placeId: string): Promise<PlaceRideSummary> {
  const { data, error } = await supabase.rpc('place_ride_summary', { p_place_id: placeId });
  if (error || !data) return EMPTY_RIDE_SUMMARY;
  const summary = jsonObject(data);
  if (!summary) return EMPTY_RIDE_SUMMARY;
  return { total: jsonNumber(summary.total), bikes: parseRideBikes(summary.bikes) };
}

export interface MyRideStats {
  rides: number;
  places: number;
  bikes: { model: string; rides: number }[];
}

export const EMPTY_MY_RIDE_STATS: MyRideStats = { rides: 0, places: 0, bikes: [] };

function parseMyRideBikes(value: Json | undefined): MyRideStats['bikes'] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const bike = jsonObject(item);
    return bike && typeof bike.model === 'string'
      ? [{ model: bike.model, rides: jsonNumber(bike.rides) }]
      : [];
  });
}

export interface MyRideBreakdown {
  goals: number;
  vias: number;
  total: number;
  lastAt: string;
}

/** 장소별 내 라이딩 — 라이딩 기록 화면의 한 행 */
export interface MyRidePlace extends MyRideBreakdown {
  key: string;
  /** 등록 장소면 id, 미등록 일반 장소면 null */
  placeId: string | null;
  generalPlaceId: string | null;
  name: string;
  /** 미등록 장소의 기록 좌표 — 지도 포커스용 (등록 장소는 null, id 로 간다) */
  latitude: number | null;
  longitude: number | null;
  category: PlaceCategory | null;
  /** 기록 당시 기종별 횟수 — 현재 프로필 기종을 바꿔도 과거 기록은 유지된다 */
  byBike: Record<string, MyRideBreakdown>;
}

/**
 * 어디를 몇 번 갔는지 — 내 원시 기록(RLS 로 본인 행만)을 장소별로 묶는다.
 * 등록 장소명은 조인으로 현재 이름을, 미등록 장소는 기록 당시 이름을 쓴다.
 */
export async function fetchMyRides(): Promise<MyRidePlace[]> {
  const { data, error } = await supabase
    .from('place_rides')
    .select('place_id, general_place_id, name, latitude, longitude, role, bike_model, created_at, places(name, category)')
    .eq('excluded_from_place_stats', false)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error || !data) return [];
  const groups: MyRidePlace[] = [];
  const byIdentity = new Map<string, MyRidePlace>();
  const byName = new Map<string, MyRidePlace[]>();
  const nameKeyFor = (name: string | null) => name?.normalize('NFKC').replace(/\s/g, '').toLowerCase();
  // 먼저 ID가 있는 기록에서 이름 표기들을 모아, 기록 순서와 상관없이 옛 이름을 찾는다.
  const namesById = new Map<string, Set<string>>();
  for (const r of data) {
    const nameKey = nameKeyFor(r.name);
    if (r.place_id || !r.general_place_id || !nameKey) continue;
    const aliases = namesById.get(r.general_place_id);
    if (aliases) aliases.add(nameKey);
    else namesById.set(r.general_place_id, new Set([nameKey]));
  }
  for (const r of data) {
    const name = r.places?.name ?? r.name ?? '이름 없는 장소';
    const id = r.place_id ? `place:${r.place_id}` : r.general_place_id ? `general:${r.general_place_id}` : null;
    const nameKey = nameKeyFor(r.name);
    const names = (r.general_place_id ? namesById.get(r.general_place_id) : undefined) ?? (nameKey ? [nameKey] : []);
    const latitude = r.latitude;
    const longitude = r.longitude;
    const pointKey = nameKey && latitude !== null && longitude !== null
      ? `point:${nameKey}:${latitude}:${longitude}` : null;
    const identity = id ?? pointKey;
    const known = identity ? byIdentity.get(identity) : undefined;
    const candidates = !known && !r.place_id && latitude !== null && longitude !== null
      ? [...new Set(Array.from(names).flatMap(alias => byName.get(alias) ?? []))].filter(group =>
        group.latitude !== null && group.longitude !== null &&
        approxMeters({ latitude, longitude }, { latitude: group.latitude, longitude: group.longitude }) <= 100)
      : [];

    // 등록 ID는 우선 유지한다. 일반 장소는 같은 이름과 가까운 좌표가 모두 있어야 연결한다.
    let cur = known ?? (candidates.length === 1 ? candidates[0] : undefined);
    if (!cur) {
      cur = {
        key: identity ?? `unknown:${r.created_at}:${groups.length}`,
        placeId: r.place_id ?? null,
        generalPlaceId: r.general_place_id ?? null,
        name,
        latitude,
        longitude,
        category: (r.places?.category ?? null) as PlaceCategory | null,
        goals: 0,
        vias: 0,
        total: 0,
        lastAt: r.created_at,
        byBike: Object.create(null),
      };
      groups.push(cur);
    }
    if (!r.place_id) {
      for (const alias of names) {
        const sameName = byName.get(alias);
        if (!sameName) byName.set(alias, [cur]);
        else if (!sameName.includes(cur)) sameName.push(cur);
      }
    }
    if (identity) byIdentity.set(identity, cur);
    if (!cur.generalPlaceId && r.general_place_id) {
      cur.generalPlaceId = r.general_place_id;
      if (id) cur.key = id;
    }
    cur.total += 1;
    if (r.role === 'via') cur.vias += 1;
    else cur.goals += 1;
    const bike = typeof r.bike_model === 'string' ? r.bike_model.trim() : '';
    if (bike) {
      const bikeRide = cur.byBike[bike] ?? {
        goals: 0,
        vias: 0,
        total: 0,
        lastAt: r.created_at,
      };
      bikeRide.total += 1;
      if (r.role === 'via') bikeRide.vias += 1;
      else bikeRide.goals += 1;
      cur.byBike[bike] = bikeRide;
    }
  }
  // 많이 간 곳 먼저, 동률이면 최근에 간 곳 먼저 (조회가 created_at 내림차순이라
  // lastAt 은 처음 만든 행의 값이 곧 최신이다)
  return groups.sort(
    (a, b) => b.total - a.total || b.lastAt.localeCompare(a.lastAt),
  );
}

/** 내 라이딩 통계 — 내 바이크 화면의 기록 카드 */
export async function fetchMyRideStats(): Promise<MyRideStats> {
  const { data, error } = await supabase.rpc('my_ride_stats');
  if (error || !data) return EMPTY_MY_RIDE_STATS;
  const stats = jsonObject(data);
  if (!stats) return EMPTY_MY_RIDE_STATS;
  return {
    rides: jsonNumber(stats.rides),
    places: jsonNumber(stats.places),
    bikes: parseMyRideBikes(stats.bikes),
  };
}
