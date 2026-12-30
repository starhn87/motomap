import { GUIDE_MENU_ACTIONS_ENABLED, GUIDE_ROUTE_EDITING_ENABLED, GUIDE_MENU_UNAVAILABLE_MESSAGE } from '@/lib/guideMenuPolicy';
import { withLocationUse, locationUseAllowed, providerLocationAllowed, useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

import { appAlert } from '@/lib/dialog';
import * as Location from 'expo-location';

import KakaoNavi, {
  HAZARD_BUTTON_ID,
  MOTOMAP_MENU_ID,
  friendlyRouteError,
  supportsKakaoNaviFeature,
  type GuidePreviewSnapshot,
} from '@/modules/kakao-navi';
import { guideViaName, proposeGuidePoiPreview, removeGuideVia } from '@/lib/guidePreview';
import { useGuideSession, type GuideShortcut } from '@/lib/guideSession';
import { HAZARD_LIST } from '@/constants/hazards';
import { submitHazard } from '@/lib/api/hazards';
import { fetchNearbyPlaces } from '@/lib/api/places';
import { formatMeters } from '@/lib/api/directions';
import { haversine } from '@/lib/distance';
import { focusPlaceOnMap, focusPointOnMap, followMyLocationOnMap } from '@/lib/mapFocus';
import { hasGuideArrived, matchesGuideArrival, recordGuideArrival } from '@/lib/guideArrival';
import { toast } from '@/lib/toast';
import { createAnalyticsId, track } from '@/lib/analytics';
import { coordToAddress, findKakaoGasStationAt } from '@/lib/api/kakaoLocal';
import { fetchGasPricesAt, gasPriceSummary, looksLikeGasStation } from '@/lib/api/gasStations';

const guideShortcuts: Partial<Record<number, GuideShortcut>> = { 112: 'fuel', 113: 'search', 114: 'voice' };

// 길안내 전역 이벤트 — 안내가 시작되면 /navi 화면은 지도로 빠져 언마운트되므로
// 종료·메뉴 처리는 화면이 아니라 여기(루트에서 1회 등록)가 맡는다.
// 안내 맥락(목적지·옵션)은 useGuideSession 에서 읽는다.

// 안내 중 앱이 죽으면(강제 종료·크래시) navigation_ended 가 유실된다 — 시작 때
// 마커를 남기고 정상 종료 때 지운다. 다음 실행에서 마커가 남아 있으면 비정상
// 종료였던 것이므로 늦게나마 'abandoned' 로 정산해 완주율 분모를 지킨다.
// 도착 콜백은 세션 id 만 따로 남긴다. reason 은 abandoned 그대로 두고,
// had_arrived 로 "도착한 뒤 프로세스가 죽은 것"만 가른다.
const GUIDE_ACTIVE_KEY = 'guide-active';
const GUIDE_ARRIVED_KEY = 'guide-arrived-session';

type GuideStartEvent = Parameters<typeof track.navigationStarted>[0];
type ActiveGuide = GuideStartEvent & { started_at_ms: number; had_arrived?: boolean };
type GuideExit = 'user_end' | 'no_goal' | 'start_failed' | 'process_end';

// 시작 기록과 종료 정산이 겹치면 뒤늦은 쓰기가 마커를 되살리지 않게 한다.
let guideEpoch = 0;

function parseActiveGuide(raw: string): ActiveGuide | null {
  // 직전 OTA가 남긴 mode 문자열도 한 번은 정산할 수 있게 호환한다.
  if (raw === 'live' || raw === 'preview') {
    return {
      guide_session_id: createAnalyticsId('guide'),
      mode: raw,
      priority: 0,
      via_count: 0,
      started_at_ms: Date.now(),
    };
  }
  try {
    const value = JSON.parse(raw) as Partial<ActiveGuide>;
    if (
      typeof value.guide_session_id !== 'string' ||
      (value.mode !== 'live' && value.mode !== 'preview') ||
      typeof value.started_at_ms !== 'number'
    ) {
      return null;
    }
    return {
      guide_session_id: value.guide_session_id,
      mode: value.mode,
      priority: typeof value.priority === 'number' ? value.priority : 0,
      via_count: typeof value.via_count === 'number' ? value.via_count : 0,
      ...(typeof value.distance_m === 'number' ? { distance_m: value.distance_m } : {}),
      started_at_ms: value.started_at_ms,
    };
  } catch {
    return null;
  }
}

async function takeActiveGuide(): Promise<ActiveGuide | null> {
  guideEpoch += 1;
  const raw = await AsyncStorage.getItem(GUIDE_ACTIVE_KEY);
  const arrivedId = await AsyncStorage.getItem(GUIDE_ARRIVED_KEY);
  if (raw) await AsyncStorage.removeItem(GUIDE_ACTIVE_KEY);
  if (arrivedId) await AsyncStorage.removeItem(GUIDE_ARRIVED_KEY);
  const active = raw ? parseActiveGuide(raw) : null;
  if (!active) return null;
  return { ...active, had_arrived: arrivedId === active.guide_session_id };
}

function trackGuideEnd(
  active: ActiveGuide | null,
  reason: 'arrived' | 'cancelled' | 'abandoned',
  exit: GuideExit,
  extra?: { had_arrived?: boolean; remaining_m?: number },
) {
  if (!active) return;
  track.navigationEnded({
    guide_session_id: active.guide_session_id,
    reason,
    exit,
    had_arrived: extra?.had_arrived === true || active.had_arrived === true,
    mode: active.mode,
    duration_s: Math.max(0, Math.round((Date.now() - active.started_at_ms) / 1000)),
    distance_m: active.distance_m,
    remaining_m: extra?.remaining_m,
  });
}

/** 안내가 실제로 시작된 순간(onGuideStarted) 호출 — navi 화면이 부른다 */
export async function markGuideStarted(start: GuideStartEvent) {
  const epoch = ++guideEpoch;
  const payload = JSON.stringify({ ...start, started_at_ms: Date.now() } satisfies ActiveGuide);
  await AsyncStorage.setItem(GUIDE_ACTIVE_KEY, payload);
  // 종료 정산이 먼저 마커를 지운 뒤 이 쓰기가 끝나면, 방금 쓴 세션만 다시 지운다.
  if (epoch !== guideEpoch) {
    const current = await AsyncStorage.getItem(GUIDE_ACTIVE_KEY);
    if (current === payload) await AsyncStorage.removeItem(GUIDE_ACTIVE_KEY);
  }
}

// 300m 도착 콜백. 활성 마커를 다시 쓰지 않고 세션 id 만 남긴다.
async function rememberGuideArrival() {
  const epoch = guideEpoch;
  const raw = await AsyncStorage.getItem(GUIDE_ACTIVE_KEY);
  if (epoch !== guideEpoch || !raw) return;
  const active = parseActiveGuide(raw);
  if (!active) return;
  await AsyncStorage.setItem(GUIDE_ARRIVED_KEY, active.guide_session_id);
  if (epoch !== guideEpoch) {
    const stamped = await AsyncStorage.getItem(GUIDE_ARRIVED_KEY);
    const currentRaw = await AsyncStorage.getItem(GUIDE_ACTIVE_KEY);
    const currentId = currentRaw ? parseActiveGuide(currentRaw)?.guide_session_id : undefined;
    if (stamped === active.guide_session_id && currentId !== active.guide_session_id) {
      await AsyncStorage.removeItem(GUIDE_ARRIVED_KEY);
    }
  }
}

async function reconcileAbandonedGuide() {
  const active = await takeActiveGuide();
  trackGuideEnd(active, 'abandoned', 'process_end');
}

// 주행 중 연타로 여러 시트를 열거나 같은 위치를 중복 제보하지 않는다.
let reportingHazard: { goal: unknown; revision: number } | null = null;
async function reportHazard() {
  const goal = useGuideSession.getState().goal;
  const revision = useLocationPrivacyStore.getState().revision;
  if (!goal || !locationUseAllowed() ||
      (reportingHazard?.goal === goal && reportingHazard.revision === revision)) return;
  const request = { goal, revision };
  reportingHazard = request;
  const current = () => locationUseAllowed() && revision === useLocationPrivacyStore.getState().revision &&
    goal === useGuideSession.getState().goal;
  let locationTimer: ReturnType<typeof setTimeout> | undefined;
  const custom = supportsKakaoNaviFeature('guide_hazard_sheet');
  const notice = (message: string) => custom ? KakaoNavi.showGuideToast(message) : KakaoNavi.showGuideNotice(message);
  try {
    // 선택하는 동안 이동해도 버튼을 누른 순간의 위치로 제보한다.
    const location = withLocationUse('map', 'motomap', () => Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })).catch(() => null);
    // GPS 응답이 없어도 다음 제보를 영구히 잠그지 않는다. 늦은 좌표는 사용하지 않는다.
    const posPromise = Promise.race([location, new Promise<null>(resolve => {
      locationTimer = setTimeout(() => resolve(null), 10_000);
    })]);
    const picked = custom
      ? await KakaoNavi.showGuideHazardOptions(HAZARD_LIST.map(({ key, label }) => ({ key, label })))
      : await KakaoNavi.showGuideOptions('노면 위험 제보', HAZARD_LIST.map(h => h.label));
    if (!Number.isInteger(picked) || picked < 0 || picked >= HAZARD_LIST.length) return;
    const pos = await posPromise;
    if (!current()) return;
    if (!pos) { await notice('현재 위치를 찾지 못했어요. 다시 시도해 주세요.'); return; }
    await submitHazard({ type: HAZARD_LIST[picked].key, latitude: pos.coords.latitude, longitude: pos.coords.longitude, canSubmit: current });
    if (current()) await notice('제보했어요. 안전 운행하세요!').catch(() => {});
  } catch {
    if (current()) {
      await notice('제보하지 못했어요. 로그인 상태를 확인해주세요.').catch(() => {});
    }
  } finally {
    clearTimeout(locationTimer);
    if (reportingHazard === request) reportingHazard = null;
  }
}

// 근처 등록 장소로 목적지 변경
async function nearbyPlaces() {
  const { priority, changeGoal } = useGuideSession.getState();
  try {
    const pos = await withLocationUse('search','device',() => Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }));
    const here = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
    const places = (await fetchNearbyPlaces({ ...here, radiusMeters: 5000 }))
      .map((p) => ({ ...p, dist: haversine(here, p) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 5);
    if (places.length === 0) {
      void KakaoNavi.showGuideNotice('5km 안에 등록된 장소가 없어요.');
      return;
    }
    const picked = await KakaoNavi.showGuideOptions(
      '근처 라이더 장소로 안내',
      places.map((p) => `${p.name} | ${formatMeters(p.dist)}`),
    );
    if (picked < 0) return;
    const target = places[picked];
    await withLocationUse('navigation','kakao',() => KakaoNavi.changeGuideDestination(
      target.longitude,
      target.latitude,
      target.name,
      priority,
    ));
    changeGoal({
      latitude: target.latitude,
      longitude: target.longitude,
      name: target.name,
      address: target.address || undefined,
      placeId: target.id,
    });
    void KakaoNavi.showGuideNotice(`${target.name}(으)로 안내를 변경했어요.`);
  } catch {
    void KakaoNavi.showGuideNotice('목적지를 변경하지 못했어요.');
  }
}

type GuideGoal = NonNullable<ReturnType<typeof useGuideSession.getState>['goal']>;

// 종료 지점에서 목적지까지의 거리(m). 위치를 못 읽으면 null — 제안을 못 띄울 뿐
async function distanceToGoal(goal: GuideGoal): Promise<number | null> {
  try {
    const pos = await withLocationUse('map','device',async () =>
      (await Location.getLastKnownPositionAsync()) ??
      (await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      })));
    return haversine(
      { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
      goal,
    );
  } catch {
    return null;
  }
}

// 도착 리뷰 제안 — 안내 화면 닫힘 애니메이션이 끝난 뒤 지도 위에서 띄운다
function suggestReview(goal: GuideGoal) {
  setTimeout(() => {
    appAlert(`${goal.name} 도착!`, '리뷰를 남겨보세요.', [
      { text: '나중에', style: 'cancel' },
      {
        text: '리뷰 남기기',
        onPress: () => {
          if (goal.placeId) {
            focusPlaceOnMap(goal.placeId); // 장소 시트로 — 리뷰 작성이 그 안에 있다
          } else if (goal.generalPlaceId) {
            focusPointOnMap({
              name: goal.name,
              latitude: goal.latitude,
              longitude: goal.longitude,
              generalPlaceId: goal.generalPlaceId,
            });
          }
        },
      },
    ]);
  }, 500);
}

// 일반 목적지는 이미 이름·좌표를 알고 있고 주소는 역지오코딩할 수 있다.
// 도착 직후에는 카테고리만 고르면 되도록 제보 폼을 채운 상태로 연다.
async function suggestPlaceSubmission(goal: GuideGoal) {
  const address = await coordToAddress(goal.latitude, goal.longitude);
  setTimeout(() => {
    track.placeSubmissionPrompted({ has_address: !!address });
    appAlert(
      `${goal.name} 도착!`,
      '라이더에게 좋은 곳이라면 제보해 주세요.',
      [
        { text: '나중에', style: 'cancel' },
        {
          text: '장소 제보',
          onPress: () => {
            track.placeSubmissionOpened({ source: 'arrival' });
            router.navigate({
              pathname: '/submit',
              params: {
                prefillName: goal.name,
                ...(address ? { prefillAddress: address } : {}),
                prefillLat: String(goal.latitude),
                prefillLng: String(goal.longitude),
                prefillSource: 'arrival',
                prefillTs: String(Date.now()),
              },
            });
          },
        },
      ],
    );
  }, 500);
}

// 안내 종료 — 목적지 400m 이내면 도착으로 보고 리뷰를 제안한다.
// 안내 화면이 걷힐 때 밑에는 이미 지도가 있으므로 화면 전환은 필요 없다.
async function handleGuideEnd() {
  const { goal, viaPlaces, clear } = useGuideSession.getState();
  const active = await takeActiveGuide();
  clear();
  // 안내가 끝나도 라이더는 이동 중 — 지도가 내 위치를 따라간다.
  // 드래그하면 SDK 가 따라가기를 알아서 푼다.
  followMyLocationOnMap();
  if (!goal) {
    trackGuideEnd(active, 'cancelled', 'no_goal');
    return;
  }

  const dist = await distanceToGoal(goal);
  const confirmed = hasGuideArrived(goal);
  const near = confirmed || (dist !== null && dist < 400);
  trackGuideEnd(active, near ? 'arrived' : 'cancelled', 'user_end', {
    had_arrived: confirmed,
    remaining_m: dist === null ? undefined : Math.round(dist),
  });
  if (confirmed || (dist !== null && dist <= 300)) void recordGuideArrival(goal, viaPlaces);
  // 장소는 리뷰로, 일반 목적지는 이름·위치가 채워진 간편 제보로 잇는다.
  if (near && (goal.placeId || goal.generalPlaceId)) suggestReview(goal);
  else if (dist !== null && dist <= 300 && !goal.placeId && !goal.generalPlaceId && !goal.courseId) {
    void suggestPlaceSubmission(goal);
  }
}

let openingPoi: object | null = null;
async function openGuidePoi(point: { name: string; latitude: number; longitude: number }) {
  const original = useGuideSession.getState().goal;
  const revision = useLocationPrivacyStore.getState().revision;
  if (!original || openingPoi || !locationUseAllowed() ||
      !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
      Math.abs(point.latitude) > 90 || Math.abs(point.longitude) > 180) return;
  const request = {}; openingPoi = request;
  const current = () => original === useGuideSession.getState().goal &&
    revision === useLocationPrivacyStore.getState().revision && locationUseAllowed();
  try {
    const tappedName = point.name.trim().slice(0,200);
    let name = tappedName || '선택한 장소';
    // 시트를 띄운 뒤에도 엔진은 진행하므로 실제 경유지 상한은 snapshot으로 다시 확인한다.
    // 기본 POI 가 주유소면 시트를 먼저 띄우고 휘발유·고급휘발유 가격은 도착하는 대로 채운다(NAV-059).
    // 주유소 아이콘은 이름 없이 탭되므로 그때는 좌표의 카카오 주유소로 이름을 찾는다.
    let sheetOpen = true;
    const sheetLive = () => sheetOpen && openingPoi === request && current();
    if (supportsKakaoNaviFeature('guide_poi_sheet_update') && providerLocationAllowed('opinet')) void (async () => {
      const station = tappedName
        ? (looksLikeGasStation(tappedName) ? { name: tappedName, latitude: point.latitude, longitude: point.longitude } : null)
        : providerLocationAllowed('kakao') ? await findKakaoGasStationAt(point) : null;
      if (!station || !sheetLive()) return;
      if (!tappedName) { name = station.name; await KakaoNavi.updateGuidePoiOptions(station.name, null); }
      const summary = gasPriceSummary(await fetchGasPricesAt(station));
      if (summary && sheetLive()) await KakaoNavi.updateGuidePoiOptions(null, summary);
    })().catch(() => {});
    const picked = await KakaoNavi.showGuidePoiOptions(name, !original.courseId);
    sheetOpen = false;
    if ((picked !== 0 && picked !== 1) || !current()) return;
    await openProposedPreview(request, current, snapshot =>
      proposeGuidePoiPreview(snapshot,{ ...point,name },picked === 1,!!original.courseId || snapshot.vias.length > 3));
  } catch (error) {
    if (current()) await KakaoNavi.showGuideToast(error instanceof Error && error.message === 'via_limit'
      ? '경유지를 더 넣을 수 없어요. (최대 3개)'
      : '경로 미리보기를 열지 못했어요.').catch(() => {});
  } finally { if (openingPoi === request) openingPoi=null; }
}

// 안내를 보존한 채 바뀐 경로의 미리보기를 연다. 열지 못하면 안내로 되돌리고 오류를 넘긴다.
async function openProposedPreview(request: object, current: () => boolean, propose: (snapshot: GuidePreviewSnapshot) => GuidePreviewSnapshot) {
  let token: number | undefined;
  try {
    await withLocationUse('navigation','kakao',async () => {
      if (!current()) return;
      const snapshot = await (KakaoNavi.prepareGuidePreview?.() ?? KakaoNavi.openGuidePreview());
      token = snapshot.token;
      if (!current()) { await KakaoNavi.returnToGuide(token); token = undefined; return; }
      const proposed = propose(snapshot);
      useGuideSession.getState().setPreview({ snapshot: proposed, edit: null, returnPending: false });
      router.push({ pathname:'/navi', params:{ resume:String(token) } }); token=undefined;
      // 확인자료 후처리와 다음 편집 진입을 분리한다.
      if (openingPoi === request) openingPoi=null;
    });
  } catch (error) {
    if (token !== undefined) {
      useGuideSession.getState().setPreview(null);
      await KakaoNavi.returnToGuide(token).catch(() => false);
    }
    throw error;
  }
}

// 경유지 핀 — SDK 창 대신 장소 시트와 같은 모양으로 삭제만 묻는다(NAV-214).
async function openGuideVia(point: { name: string; latitude: number; longitude: number }) {
  const original = useGuideSession.getState().goal;
  const revision = useLocationPrivacyStore.getState().revision;
  // 코스의 경유지는 코스 모양을 잡는 점이라 하나만 뺄 수 없다.
  if (!original || original.courseId || openingPoi || !locationUseAllowed() ||
      !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) return;
  const request = {}; openingPoi = request;
  const current = () => original === useGuideSession.getState().goal &&
    revision === useLocationPrivacyStore.getState().revision && locationUseAllowed();
  try {
    let sheetOpen = true;
    if (providerLocationAllowed('kakao')) void coordToAddress(point.latitude, point.longitude).then(async address => {
      if (address && sheetOpen && openingPoi === request && current()) await KakaoNavi.updateGuidePoiOptions(null, address);
    }).catch(() => {});
    const picked = await KakaoNavi.showGuideViaOptions(
      guideViaName(point, useGuideSession.getState().viaNames).trim().slice(0,200) || '경유지');
    sheetOpen = false;
    if (picked !== 0 || !current()) return;
    await openProposedPreview(request, current, snapshot => removeGuideVia(snapshot, point));
  } catch (error) {
    if (current()) await KakaoNavi.showGuideToast((error as Error | undefined)?.message === 'via_passed'
      ? '이미 지난 경유지예요.'
      : '경로 미리보기를 열지 못했어요.').catch(() => {});
  } finally { if (openingPoi === request) openingPoi=null; }
}

let releaseGuideEvents: (() => void) | null = null;

/** 루트 레이아웃이 만들어질 때 등록. 반환값은 해제 함수. */
export function registerGuideEvents(): () => void {
  // 앱 시작 시점 = 직전 실행이 어떻게 끝났든 안내는 이미 없다 — 남은 마커를 정산.
  // Android가 안내 중 메인 화면만 다시 만든 것이면 안내가 아직 있다.
  if (!useGuideSession.getState().goal) void reconcileAbandonedGuide();
  releaseGuideEvents?.();
  const arrival = supportsKakaoNaviFeature('guide_arrival_record')
    ? KakaoNavi.addListener('onGuideArrival', event => {
        const { goal, viaPlaces } = useGuideSession.getState();
        if (goal && matchesGuideArrival(goal, event)) {
          void recordGuideArrival(goal, viaPlaces);
          void rememberGuideArrival();
        }
      }) : { remove: () => {} };
  const end = KakaoNavi.addListener('onGuideEnd', () => { void handleGuideEnd(); });
  const failed = KakaoNavi.addListener('onGuideFailed', ({ code, message, preserveActive }) => {
    if (!preserveActive) {
      useGuideSession.getState().clear();
      void takeActiveGuide().then((active) => trackGuideEnd(active, 'cancelled', 'start_failed'));
    }
    toast.error('길안내를 시작할 수 없습니다', friendlyRouteError(message, code));
  });
  const viaTap = GUIDE_ROUTE_EDITING_ENABLED && supportsKakaoNaviFeature('guide_route_editing') && supportsKakaoNaviFeature('guide_via_tap')
    ? KakaoNavi.addListener('onGuideViaTap', point => { void openGuideVia(point); })
    : { remove: () => {} };
  // 안내 지도의 POI 탭 — 네이버 지도처럼 "그 장소가 뭔지"에 답하되, 주행
  // 맥락에서 의미 있는 행동(목적지 변경)으로 바로 잇는다. 안내 화면은 네이티브
  // 풀스크린이라 RN 장소 시트를 얹을 수 없다 — 액션시트가 이 화면의 관용구다.
  const poiTap = GUIDE_ROUTE_EDITING_ENABLED && supportsKakaoNaviFeature('guide_route_editing') && supportsKakaoNaviFeature('guide_poi_tap')
    ? KakaoNavi.addListener('onGuidePoiTap', point => { void openGuidePoi(point); })
    : { remove: () => {} };

  let openingPreview: object | null = null;
  const menu = KakaoNavi.addListener('onGuideMenu', ({ id }) => {
    // native37(TestFlight 63)의 가격 말풍선(109)·자체 POI(110·111) 계층은 JS 응답 없이도 계속 요청을 보낸다.
    // 응답하지 않고 버려야 아래 '메뉴 사용 불가' 토스트로 새지 않는다(NAV-060).
    if (id === 109 || id === 110 || id === 111) return;
    const shortcut = guideShortcuts[id];
    if (GUIDE_ROUTE_EDITING_ENABLED && (shortcut || [103, 104, 105, 107].includes(id)) && supportsKakaoNaviFeature('guide_route_editing')) {
      const { goal, preview } = useGuideSession.getState();
      const revision = useLocationPrivacyStore.getState().revision;
      if (!goal || preview || openingPreview) return;
      const current = () => goal === useGuideSession.getState().goal &&
        revision === useLocationPrivacyStore.getState().revision && providerLocationAllowed('kakao');
      const request = {};
      openingPreview = request;
      void (async () => {
        try {
          await withLocationUse('navigation', 'kakao', async () => {
            if (!current()) return;
            const snapshot = await (KakaoNavi.prepareGuidePreview?.() ?? KakaoNavi.openGuidePreview());
            const session = useGuideSession.getState();
            if (!current()) { await KakaoNavi.returnToGuide(snapshot.token); return; }
            session.setPreview({ snapshot, edit: shortcut ? 'goal' : null, returnPending: false, shortcut });
            try {
              router.push({ pathname: '/navi', params: { resume: String(snapshot.token) } });
              openingPreview = null;
            }
            catch (error) { session.setPreview(null); await KakaoNavi.returnToGuide(snapshot.token); throw error; }
          });
        } catch (error) {
          if (current()) void KakaoNavi.showGuideNotice(`경로 미리보기를 열 수 없어요. ${friendlyRouteError(error)}`);
        } finally {
          if (openingPreview === request) openingPreview = null;
        }
      })();
      return;
    }
    // 구 바이너리의 버튼·늦은 이벤트도 제거한 기능으로 진입시키지 않는다.
    if (!GUIDE_MENU_ACTIONS_ENABLED) {
      void KakaoNavi.showGuideToast(GUIDE_MENU_UNAVAILABLE_MESSAGE).catch(() => {});
      return;
    }
    if ([106,108].includes(id) && supportsKakaoNaviFeature('guide_gas_stations')) {
      void import('@/lib/guideGasEvents').then(module => module.handleGuideGasMenu(id)).catch(() => {});
      return;
    }
    // 전용 위험 버튼 — 1차 시트를 건너뛰고 타입 선택으로 직행 (구빌드에는
    // 버튼이 없어 이 id 가 올 일도 없다)
    if (id === HAZARD_BUTTON_ID) {
      void reportHazard();
      return;
    }
    if (id !== MOTOMAP_MENU_ID) return;
    void (async () => {
      const picked = await KakaoNavi.showGuideOptions('모토맵', [
        '위험 제보',
        '근처 장소로 안내',
      ]);
      if (picked === 0) await reportHazard();
      else if (picked === 1) await nearbyPlaces();
    })();
  });
  const release = () => {
    arrival.remove();
    poiTap.remove();
    viaTap.remove();
    end.remove();
    failed.remove();
    menu.remove();
  };
  releaseGuideEvents = release;
  return () => {
    // 메인 화면 없이 안내만 이어지는 동안에도 도착과 종료를 받아야 한다. 화면이 다시 만들어지면 새 등록이 대신한다.
    if (useGuideSession.getState().goal) return;
    release();
    if (releaseGuideEvents === release) releaseGuideEvents = null;
  };
}
