import { create } from 'zustand';
import { router } from 'expo-router';

import { appAlert } from '@/lib/dialog';

import { useMapStore } from '@/stores/useMapStore';
import { fetchNearbyHazards } from '@/lib/api/hazards';
import { HAZARDS } from '@/constants/hazards';
import type { RoadHazard } from '@/types';
import { checkRouteWeather } from '@/lib/api/weather';

export interface NavTarget {
  name: string;
  latitude: number;
  longitude: number;
  /** 이미 알고 있을 때만 채운다. 도착 카드에 보이며 새로 조회하지 않는다 */
  address?: string;
  /** 등록 장소면 그 id — 도착 후 리뷰 연결에 쓴다 */
  placeId?: string;
  /** 등록되지 않은 일반 장소의 안정적인 id — 도착 기록·리뷰 연결에 쓴다 */
  generalPlaceId?: string;
}

// 길안내는 항상 앱 안 미리보기 화면(app/navi.tsx)으로 간다 — 옵션별 경로를
// 지도로 보여주고 고르면 KNSDK 안내를 시작한다. 외부 내비 앱 선택은 제거했다.
// userVias 는 길찾기에서 직접 고른 지점들 — 미리보기에서 계속 편집할 수 있다.
// start 를 주면 그 지점에서 출발(길찾기), 없으면 현재 위치에서 출발.
function launchInAppNavi(
  target: NavTarget,
  opts: { userVias?: NavTarget[]; start?: NavTarget; check?: string; covered?: boolean } = {},
) {
  const { userVias, start, check, covered } = opts;
  router.push({
    pathname: '/navi',
    params: {
      lng: String(target.longitude),
      lat: String(target.latitude),
      name: target.name,
      ...(target.address ? { addr: target.address } : {}),
      ...(userVias && userVias.length > 0 ? { uvias: JSON.stringify(userVias) } : {}),
      ...(target.placeId ? { pid: target.placeId } : {}),
      ...(target.generalPlaceId ? { gpid: target.generalPlaceId } : {}),
      ...(start
        ? {
            slng: String(start.longitude),
            slat: String(start.latitude),
            sname: start.name,
            ...(start.address ? { saddr: start.address } : {}),
          }
        : {}),
      ...(check ? { check } : {}),
      ...(covered ? { covered: '1' } : {}),
    },
  });
}

// 경유지 상한에 맞춰 추림 — 첫 점은 보존하고 나머지를 고르게 선택.
// 실측(영남알프스 순환 코스, 도로 스냅 지오메트리 기준 재현율): 3개 47% → 5개 77%
// → 12개 94% → 20개 100%. KNSDK 가 20개를 거부하면 /navi 가 줄여가며 재시도한다.
export function sampleWaypoints<T>(points: T[], max: number): T[] {
  if (points.length <= max) return points;
  const [first, ...rest] = points;
  const picked = [first];
  for (let i = 0; i < max - 1; i++) {
    picked.push(rest[Math.round(((i + 1) * rest.length) / (max - 1)) - 1]);
  }
  return picked;
}

// iOS는 닫히는 중인 모달 위에 다음 모달을 띄우지 못한다. 다 내려갈 때까지 기다리는 시간.
export const MODAL_CLOSE_MS = 500;

export interface LaunchWarning {
  title: string;
  message: string;
}

// 내비 출발 전 경로 지점들의 날씨를 확인하고, 비·눈·뇌우가 있으면 알릴 문구를 만든다.
// 날씨가 좋거나 확인에 실패하면 null (출발을 막지 않는다).
async function routeWeatherWarning(
  points: { latitude: number; longitude: number }[],
): Promise<LaunchWarning | null> {
  const userLocation = useMapStore.getState().userLocation;
  const allPoints = userLocation ? [userLocation, ...points] : points;
  const warning = await checkRouteWeather(allPoints);
  if (!warning) return null;

  const popText = warning.maxPop > 0 ? ` (강수확률 최대 ${warning.maxPop}%)` : '';
  const where =
    warning.regions.length > 0
      ? warning.regions.join(', ')
      : `경로 위 ${warning.count}개 지점`;
  const caution =
    warning.worstCondition === '천둥·번개'
      ? '낙뢰 위험이 있으니 출발을 미뤄 주세요.'
      : '노면이 미끄러울 수 있어요.';
  return {
    title: '경로 날씨 주의',
    message: `${where}에 ${warning.worstCondition} 소식이 있어요${popText}.\n${caution}`,
  };
}

// 오래된 제보는 경고까지 띄우지 않고, 겹쳐 잡힌 건 id 로 합친다.
// 조회 실패는 빈 목록 — 위험 조회 실패로 안내를 막지는 않는다.
function freshHazards(found: RoadHazard[]): RoadHazard[] {
  const byId = new Map<string, RoadHazard>();
  for (const h of found) {
    if (h.staleness === 0) byId.set(h.id, h);
  }
  return [...byId.values()];
}

// 목적지 안내용 — 출발지·도착지 등 지점 몇 개의 주변만 본다
async function hazardsAroundPoints(
  points: { latitude: number; longitude: number }[],
): Promise<RoadHazard[]> {
  const userLocation = useMapStore.getState().userLocation;
  const allPoints = userLocation ? [userLocation, ...points] : points;
  try {
    const found = await Promise.all(
      allPoints.map((p) => fetchNearbyHazards(p.latitude, p.longitude, 1500)),
    );
    return freshHazards(found.flat());
  } catch {
    return [];
  }
}

// 경로 주변의 노면 위험을 모아 출발 전에 알린다. 백그라운드 위치 없이도
// 성립하는 알림이라 이 자리가 이 정보의 제일 쓸모 있는 지점이다.
function hazardWarning(hazards: RoadHazard[]): LaunchWarning | null {
  if (hazards.length === 0) return null;

  const counts = new Map<string, number>();
  for (const h of hazards) {
    const label = HAZARDS[h.type].label;
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const summary = [...counts.entries()].map(([label, n]) => `${label} ${n}곳`).join(', ');

  return {
    title: '경로 주의 구간',
    message: `경로 주변에 ${summary}이 제보됐어요. 감속해서 지나가세요.`,
  };
}

/** 경고를 차례로 묻는다. 하나라도 취소하면 false, 답하기 전에 signal로 거두면 창을 치우고 null */
export async function confirmLaunchWarnings(warnings: LaunchWarning[], signal?: AbortSignal): Promise<boolean | null> {
  for (const [index, { title, message }] of warnings.entries()) {
    if (index) await new Promise((resolve) => setTimeout(resolve, MODAL_CLOSE_MS));
    if (signal?.aborted) return null;
    const go = await new Promise<boolean | null>((resolve) => {
      const close = appAlert(title, message, [
        { text: '취소', style: 'cancel', onPress: () => resolve(false) },
        { text: '출발', onPress: () => resolve(true) },
      ]);
      signal?.addEventListener('abort', () => { close(); resolve(null); });
    });
    if (!go) return go;
  }
  return true;
}

// 날씨·위험 확인은 수 초 걸린다. 기다리지 않고 미리보기를 먼저 연 뒤 그 위에서 이어 간다(NAV-209).
// 조회는 여기서 시작하고, 묻는 일은 화면이 다 나타난 미리보기가 맡는다.
export interface LaunchCheck {
  warnings: Promise<LaunchWarning[]>;
  /** 미리보기가 화면에 붙어 위의 검색 창을 치워도 된다 */
  ready: () => void;
  /** 확인이 끝났거나 미리보기를 떠났다. 취소면 false */
  settle: (entered: boolean) => void;
}
const launchChecks = new Map<string, LaunchCheck>();
let launchSequence = 0;
// 미리보기가 준비 신호를 못 보내도 버튼이 잠기거나 검색 창이 남지 않게 한다.
const LAUNCH_READY_FALLBACK_MS = 1500;

export const getLaunchCheck = (token: unknown): LaunchCheck | undefined =>
  typeof token === 'string' ? launchChecks.get(token) : undefined;

// 내비 시작 연타 방지 + 진행 표시 — 미리보기가 나타날 때까지 재진입을 막고,
// 버튼들이 이 상태를 구독해 스피너를 보여준다.
export const useNavLaunching = create<{ launching: boolean }>(() => ({ launching: false }));

const beginLaunch = (): boolean => {
  if (useNavLaunching.getState().launching) return false;
  useNavLaunching.setState({ launching: true });
  return true;
};
const endLaunch = () => useNavLaunching.setState({ launching: false });

/**
 * 미리보기를 바로 연다. 날씨·위험 확인에서 취소하면 false, 그 밖에는 true로 끝난다.
 * onReady를 주면 검색 창 같은 모달 아래에서 여는 것이다. 미리보기가 화면에 붙은 뒤 불러 그때 모달을 닫게 한다.
 */
export function openNavigation(
  target: NavTarget,
  start?: NavTarget,
  userVias?: NavTarget[],
  onReady?: () => void,
): Promise<boolean> {
  if (!beginLaunch()) return Promise.resolve(false);
  const points = [...(start ? [start] : []), ...(userVias ?? []), target];
  const check = String(++launchSequence);
  return new Promise((resolve, reject) => {
    let waiting = true;
    const ready = () => {
      if (!waiting) return;
      waiting = false;
      clearTimeout(fallback);
      endLaunch();
      onReady?.();
    };
    const fallback = setTimeout(ready, LAUNCH_READY_FALLBACK_MS);
    launchChecks.set(check, {
      warnings: Promise.all([
        routeWeatherWarning(points).catch(() => null),
        hazardsAroundPoints(points).then(hazardWarning).catch(() => null),
      ]).then((found) => found.filter((warning) => warning !== null)),
      ready,
      settle: (entered) => {
        launchChecks.delete(check);
        ready();
        resolve(entered);
      },
    });
    try {
      launchInAppNavi(target, { start, userVias, check, covered: !!onReady });
    } catch (error) {
      launchChecks.delete(check);
      ready();
      reject(error);
    }
  });
}
