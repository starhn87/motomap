import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Place } from '@/types';
import type { NavTarget } from '@/lib/navigation';

// 검색에서 선택한 장소·라이딩 추천 최근 기록 (최신순).
// 길찾기 지점 검색은 전부, 검색 화면은 앞 5개만 보이고 펼쳐서 나머지를 본다.
const KEY = 'recent-searches';
export const MAX_RECENT_SEARCHES = 30;

export type RecentSearch =
  | { type: 'place'; place: Place }
  | { type: 'riding'; id: string; name: string }
  | {
      type: 'kakao';
      name: string;
      address: string;
      latitude: number;
      longitude: number;
      phone?: string;
      providerId?: string;
      placeUrl?: string;
      generalPlaceId?: string;
      source?: 'kakao' | 'naver';
    };

export function recentKey(entry: RecentSearch): string {
  if (entry.type === 'place') return `place-${entry.place.id}`;
  if (entry.type === 'riding') return `riding-${entry.id}`;
  return `kakao-${entry.latitude},${entry.longitude}`;
}

export async function loadRecentSearches(): Promise<RecentSearch[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    // 이전 앱에서 저장한 항목은 열기 경로를 만들지 않고 목록에서 제외한다.
    const entries = raw ? (JSON.parse(raw) as (RecentSearch | { type: 'course' })[]) : [];
    return entries.filter(entry => entry.type !== 'course');
  } catch {
    return [];
  }
}

// 읽고 고쳐 쓰는 작업을 차례로 돌려, 연달아 지울 때 먼저 지운 항목이 되살아나지 않게 한다.
let lastChange: Promise<unknown> = Promise.resolve();
function inOrder<T>(change: () => Promise<T>): Promise<T> {
  const run = lastChange.then(change);
  lastChange = run.catch(() => {});
  return run;
}

export function addRecentSearch(entry: RecentSearch): Promise<RecentSearch[]> {
  return inOrder(() => storeRecentSearch(entry));
}

async function storeRecentSearch(entry: RecentSearch): Promise<RecentSearch[]> {
  const current = await loadRecentSearches();
  const next = [entry, ...current.filter((e) => recentKey(e) !== recentKey(entry))].slice(0, MAX_RECENT_SEARCHES);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 저장 실패해도 반환값으로 UI는 갱신된다
  }
  return next;
}

// 승격 등으로 목록을 통째로 바꿀 때 사용
export async function saveRecentSearches(list: RecentSearch[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 무시
  }
}

export async function clearRecentSearches(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // 무시
  }
}

// 좌표가 있는 최근 검색만 길찾기 지점이 될 수 있다 (콘텐츠 항목은 제외)
function recentAsTarget(entry: RecentSearch): NavTarget | null {
  if (entry.type === 'place') {
    return {
      name: entry.place.name,
      latitude: entry.place.latitude,
      longitude: entry.place.longitude,
      placeId: entry.place.id,
      address: entry.place.address,
    };
  }
  if (entry.type === 'kakao') {
    return {
      name: entry.name,
      latitude: entry.latitude,
      longitude: entry.longitude,
      address: entry.address,
      generalPlaceId: entry.generalPlaceId,
    };
  }
  return null;
}

/** 같은 장소가 두 형태로 쌓였어도 한 지점으로 본다. */
export function recentTargetKey(target: Pick<NavTarget, 'name' | 'latitude' | 'longitude'>): string {
  return `${target.name}|${target.latitude.toFixed(4)},${target.longitude.toFixed(4)}`;
}

/** 목록에서 지운 지점을 저장소에서 뺀다. 합쳐 보이던 다른 형태도 함께 빼 다시 나타나지 않게 한다. */
export function removeRecentTarget(target: NavTarget): Promise<void> {
  const key = recentTargetKey(target);
  return inOrder(async () => saveRecentSearches((await loadRecentSearches()).filter((entry) => {
    const saved = recentAsTarget(entry);
    return !saved || recentTargetKey(saved) !== key;
  })));
}

// 길찾기·미리보기의 지점 검색이 함께 쓰는 최근 검색 지점 목록.
// 같은 장소가 등록 장소(place)와 카카오 검색(kakao) 두 형태로 쌓일 수 있어
// 이름+좌표(±10m)로 합친다 — 먼저 온(최신) 항목이 남는다.
export function recentTargets(
  entries: RecentSearch[],
): { entry: RecentSearch; target: NavTarget }[] {
  const seen = new Set<string>();
  const out: { entry: RecentSearch; target: NavTarget }[] = [];
  for (const entry of entries) {
    const target = recentAsTarget(entry);
    if (!target) continue;
    const key = recentTargetKey(target);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ entry, target });
  }
  return out;
}
