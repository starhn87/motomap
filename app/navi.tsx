import { GUIDE_ROUTE_EDITING_ENABLED, GUIDE_MENU_UNAVAILABLE_MESSAGE } from '@/lib/guideMenuPolicy';
import { useMyPlacesStore } from '@/stores/useMyPlacesStore';
import { withLocationUse, providerLocationAllowed, useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';
import { useLocalSearchParams, useNavigation, useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Linking, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused, usePreventRemove } from 'expo-router/react-navigation';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useSharedValue } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';

import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import CloseIcon from '@/components/ui/CloseIcon';

import KakaoNavi, {
  friendlyRouteError,
  supportsKakaoNaviFeature,
  pairsFromFlat,
} from '@/modules/kakao-navi';
import { MODAL_CLOSE_MS, type NavTarget } from '@/lib/navigation';
import { hasMapOverlayInStack, trackNaviScreen } from '@/lib/mapFocus';
import PointSearchModal, { type Point } from '@/components/search/PointSearchModal';
import { useRecentTargets } from '@/hooks/useRecentTargets';

import { useMapStore } from '@/stores/useMapStore';
import { haversine } from '@/lib/distance';
import PreviewMap from '@/components/navi/PreviewMap';
import { capturePreviewMap, releasePreviewMapShot } from '@/lib/previewMapShot';
import RouteAlternatives from '@/components/navi/RouteAlternatives';
import RouteFieldRow, { ROW_H, nearestSlot } from '@/components/navi/RouteFieldRow';
import { useBikeRoutes } from '@/hooks/useBikeRoutes';
import { useArrivalHours } from '@/hooks/useArrivalHours';
import { useLaunchCheck } from '@/hooks/useLaunchCheck';
import { describeArrivalClosure } from '@/lib/hours';
import { appAlert } from '@/lib/dialog';
import { useUserLocation } from '@/hooks/useUserLocation';
import { getOrRequestLocationPermission, LocationAnswerTimeout, withLocationAnswerLimit } from '@/lib/userLocationTracking';
import Colors, { androidLightControl } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { toast } from '@/lib/toast';
import { waitForGuideCover } from '@/lib/guideCovered';
import { useGuideSession, type GuidePreviewContext } from '@/lib/guideSession';
import { guidePreviewInitial, continuedViaPlaces, continuedGoal } from '@/lib/guidePreview';
import { markGuideStarted } from '@/lib/guideEvents';
import { ensureKakaoNaviReady, findGuideGoalAddress, passGuideGoalAddress, startAndroidGuide } from '@/lib/kakaoNaviInit';
import { createAnalyticsId, track } from '@/lib/analytics';
import {
  parseNaviParams,
  parsePreviewDestination,
  type NaviRouteParams,
  type ParsedNaviParams,
} from '@/lib/naviParams';

// 길찾기 경유지 상한 — 직접 고르는 지점이라 코스 샘플링(20개)과 별개다
const MAX_USER_VIAS = 3;
const BOTTOM_AREA_PADDING = 12;
/** 핀과 경로를 알아볼 수 있는 최소 지도 높이 — 이보다 좁으면 하단 카드를 줄인다 */
const MIN_MAP_H = 160;
/** 화면이 나타났다는 신호를 기다리는 최대 시간 */
const SHOWN_FALLBACK_MS = 1000;
/** Android에서 나타남 신호 뒤 화면이 실제로 그려질 때까지의 여유 */
const ANDROID_DRAWN_MS = 150;
/** 지도 그림을 기다리는 최대 시간 — 넘기면 그림 없이 안내를 시작한다 */
const MAP_SHOT_TIMEOUT_MS = 800;
/** 시작에 실패해 지도를 다시 붙일 때, 새 지도가 그려질 동안 그림을 남겨 두는 시간 */
const MAP_SHOT_LINGER_MS = 1200;

// 정한 출발지가 이보다 멀면 실주행이 아니라 경로 미리보기로 본다.
// 걸어서 갈 만한 거리면 곧 그 자리에 서게 되므로 실주행이 맞다.
const GUIDE_START_MAX_DISTANCE_METERS = 300;

// 검색 모달이 어느 필드를 채우는 중인지 — 숫자는 경유지 인덱스
type EditingField = 'start' | 'goal' | number;

// 길안내 진입 화면 — 경로 미리보기와 옵션 선택을 겸한다.
// 옵션별 경로를 지도에 그려 보여주고, 고르면 그 옵션으로 KNSDK 안내를 시작한다.
// iOS 미리보기는 KNSDK, Android 미리보기는 카카오 REST 경로를 사용한다.
// 코스 안내가 아니면 상단 카드에서 출발지·경유지·도착지를 바로 바꿀 수 있다
// (코스 경유지는 지오메트리 좌표 수십 개라 편집 대상이 아니다).
export default function NaviScreen() {
  const params = useLocalSearchParams<NaviRouteParams>();
  const resume = (params as NaviRouteParams & { resume?: string }).resume;
  const context = useGuideSession((s) => s.preview);
  const goal = useGuideSession((s) => s.goal);
  const viaPlaces = useGuideSession((s) => s.viaPlaces);
  const viaNames = useGuideSession((s) => s.viaNames);
  const [continuation] = useState(() => typeof resume === 'string' && context?.snapshot.token === Number(resume) ? context : null);
  const [initial] = useState(() => resume ? (continuation && goal ? guidePreviewInitial(continuation.snapshot, goal, viaPlaces, viaNames) : null) : parseNaviParams(params));
  return initial ? <NaviContent initial={initial} continuation={continuation} previewDestination={params.previewDestination}
    launchCheck={params.check} covered={!!params.covered} /> : <InvalidNaviParams />;
}

function InvalidNaviParams() {
  const router = useRouter();
  useEffect(() => {
    toast.error('길안내 정보를 확인할 수 없습니다');
    router.replace('/');
  }, [router]);
  return null;
}

function NaviContent({ initial, continuation, previewDestination, launchCheck, covered }: {
  initial: ParsedNaviParams;
  continuation: GuidePreviewContext | null;
  previewDestination: NaviRouteParams['previewDestination'];
  launchCheck: NaviRouteParams['check'];
  covered: boolean;
}) {
  const loadMyPlaces = useMyPlacesStore(state => state.load);
  useEffect(() => { void loadMyPlaces(); }, [loadMyPlaces]);
  useEffect(trackNaviScreen, []);
  const continuationRef = useRef(continuation);
  const resumedRef = useRef(false);
  const returningRef = useRef(false);
  const privacyRevision = useLocationPrivacyStore((s) => s.revision);
  const locationBlocked = !providerLocationAllowed('kakao');
  const previewOnly = Platform.OS === 'android' && !supportsKakaoNaviFeature('android_live_guidance');
  const router = useRouter();
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const pendingPresentation = continuation?.snapshot.awaitingPresentation ? continuation.snapshot.token : undefined;
  const [previewLaidOut, setPreviewLaidOut] = useState(false);
  const presentationRequested = useRef(false);
  const startGuideSession = useGuideSession((st) => st.start);
  const userLocation = useMapStore((st) => st.userLocation);
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const closeSurface = Platform.OS === 'android' && colorScheme !== 'dark' ? androidLightControl : undefined;
  const { courseVias, courseId } = initial;

  // 도착지 — 파라미터는 초기값일 뿐, 상단 카드에서 바꿀 수 있다.
  // 바꾸면 placeId(도착 후 리뷰 연결)는 원래 장소 것이라 함께 버린다.
  const [goal, setGoal] = useState<NavTarget>(initial.goal);
  // 안내 시작 때 쓸 목적지 시간표 — 미리보기 동안 미리 받아 둔다
  const arrivalHours = useArrivalHours(goal);
  // 도착 표시에 쓸 주소도 없으면 미리 찾아 둔다
  useEffect(() => {
    if (!previewOnly) void findGuideGoalAddress(goal);
  }, [goal, previewOnly]);
  const [start, setStart] = useState<[number, number] | null>(initial.start); // [lng, lat]
  const [locationError, setLocationError] = useState<'permission' | 'services' | 'unavailable' | null>(null);
  const [locationChecking, setLocationChecking] = useState(false);
  const [locationAttempt, setLocationAttempt] = useState(0);
  // 지정 출발지의 이름 — null 이면 현재 위치 출발
  const [startName, setStartName] = useState<string | null>(initial.startName);
  const [startAddress, setStartAddress] = useState(initial.startAddress);
  // 직접 출발지를 지정한 Android 미리보기는 기기 위치 구독이 필요 없다.
  // 출발지를 지정해 열면 현재 위치를 따로 조회하지 않으므로 구독의 실패로 시작 버튼을 알린다.
  const [trackingFailed, setTrackingFailed] = useState(false);
  useUserLocation(isFocused && (!previewOnly || !startName), false, 0, undefined, setTrackingFailed);
  // 길찾기 경유지(편집 가능) — 코스 경유지(vias 파라미터)와 별개.
  // null 은 + 로 만든 빈 줄: 탭해서 채우기 전까지 경로에는 안 들어간다.
  const [userVias, setUserVias] = useState<(NavTarget | null)[]>(
    initial.userVias,
  );
  const [editing, setEditing] = useState<EditingField | null>(continuation?.edit === 'goal' ? 'goal' : null);
  const initialGoalEditPending = useRef(continuation?.edit === 'goal');
  const shortcut = initialGoalEditPending.current ? continuation?.shortcut : undefined;
  const canStopForFuel = shortcut === 'fuel' && !courseId && userVias.length < MAX_USER_VIAS;
  const searchCenter = start ? { latitude: start[1], longitude: start[0] } : null;
  // 검색 초안은 행의 위치가 아니라 행 자체를 따른다. 순서 변경·삭제 때 같이 옮긴다.
  const [fieldDraftKeys, setFieldDraftKeys] = useState<string[]>([
    'start', ...initial.userVias.map((_, index) => `via-${index}`), 'goal',
  ]);
  const nextDraftId = useRef(initial.userVias.length);
  const viaCountRef = useRef(userVias.length);
  viaCountRef.current = userVias.length;
  // 지점 검색 모달의 최근 검색 제안 — 검색·길찾기 화면과 같은 저장소를 공유한다
  const { recents, removal: recentRemoval, reload: reloadRecents } = useRecentTargets();
  // 드래그 중인 행(논리 인덱스: 출발 0, 경유지 1.., 도착 마지막)과 이동량
  const dragIndex = useSharedValue(-1);
  const dragY = useSharedValue(0);
  // 안내가 시작되면 미리보기 지도를 렌더에서 내린다 — 화면 replace 만으로는
  // 네이티브 마커(출발 도트)가 재활용 과정에서 지도 탭에 남을 수 있다(실기기
  // 보고). 안내 화면이 위를 덮은 뒤라 사용자에게는 보이지 않는 전환이다.
  const [guideStarted, setGuideStarted] = useState(false);
  const [starting, setStarting] = useState(false);
  const startingRef = useRef(false);
  const pendingLiveStart = useRef<((isCancelled: () => boolean) => void) | null>(null);
  // 지도를 내려도 자리가 비지 않게 방금 보던 지도를 그림으로 남긴다(NAV-209).
  const previewMapRef = useRef<View>(null);
  const [mapShot, setMapShot] = useState<string | null>(null);
  const [mapReleased, setMapReleased] = useState(false);
  const releasePreviewBeforeStart = Platform.OS === 'ios' && !continuation && starting && mapReleased;
  // 시작 계측 속성 — 탭 시점에 담아 두고 onGuideStarted 리스너가 찍는다
  const startTrackRef = useRef<Parameters<typeof track.navigationStarted>[0] | null>(null);

  const isCourseMode = (!continuation && !!courseId) || courseVias.length > 0;


  // 화면 교체가 실제로 끝났는지. 레이아웃만 끝났을 때 위를 덮은 창을 닫으면 iOS는 교체를 그 뒤로 미루고,
  // 그동안 이전 화면이 드러난다(NAV-209).
  const [shown, setShown] = useState(false);
  useEffect(() => navigation.addListener('transitionEnd' as never, ((event: { data?: { closing?: boolean } }) => {
    if (event.data?.closing) return;
    setShown(true);
    // 모달 아래에서 전환 없이 열렸어도 닫을 때는 평소처럼 사라진다.
    if (covered) navigation.setOptions({ animation: 'fade' });
  }) as never), [covered, navigation]);
  // 출발 전 날씨·위험 확인은 화면이 다 나타난 뒤 이 위에서 잇는다. 취소하면 앞 화면으로 돌아간다(NAV-209).
  // 덮고 있던 검색 창은 이 화면이 나타난 뒤에 내려가기 시작한다.
  const [uncovered, setUncovered] = useState(!covered);
  useEffect(() => {
    if (!shown || uncovered) return;
    const timer = setTimeout(() => setUncovered(true), MODAL_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [shown, uncovered]);
  const [startQueued, setStartQueued] = useState(false);
  const { checked: launchChecked, ready: launchReady } = useLaunchCheck(
    launchCheck, shown && uncovered && isFocused, editing !== null, () => router.back());
  // 그려지기만 했을 때 검색 창을 닫으면 iOS가 화면 교체를 창이 다 내려간 뒤로 미룬다. 나타난 뒤에 알린다.
  // Android는 나타남 신호 뒤에도 화면이 그려지기까지 0.1~0.2초 걸린다. 그 전에 창을 닫으면 앞 화면이 오래 드러난다.
  useEffect(() => {
    if (!shown) return;
    if (Platform.OS !== 'android') { launchReady(); return; }
    const timer = setTimeout(launchReady, ANDROID_DRAWN_MS);
    return () => clearTimeout(timer);
  }, [shown, launchReady]);
  // 나타남 신호를 놓쳐도 안내 화면에 묶이지 않게 한다.
  // Android 길안내는 따로 떠 있는 화면이라 그 아래에서는 이 신호를 기다리지 않는다.
  const [shownOverdue, setShownOverdue] = useState(Platform.OS !== 'ios');
  useEffect(() => {
    if (pendingPresentation === undefined || shown || shownOverdue || !previewLaidOut) return;
    const timer = setTimeout(() => setShownOverdue(true), SHOWN_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [pendingPresentation, previewLaidOut, shown, shownOverdue]);

  useEffect(() => {
    if (pendingPresentation === undefined || !isFocused || !previewLaidOut || (!shown && !shownOverdue) || presentationRequested.current) return;
    let active = true;
    // 미리보기가 홈 자리에 실제로 붙을 때까지 진행 중인 안내가 홈 화면을 덮는다.
    const frame = requestAnimationFrame(() => {
      const session = useGuideSession.getState();
      if (session.preview?.snapshot.token !== pendingPresentation || session.preview.returnPending) return;
      presentationRequested.current = true;
      void (async () => {
        const presented = !locationBlocked && await KakaoNavi.presentGuidePreview?.(pendingPresentation).catch(() => false);
        if (presented || !active) return;
        await KakaoNavi.returnToGuide(pendingPresentation).catch(() => false);
        if (!active || useGuideSession.getState().preview?.snapshot.token !== pendingPresentation) return;
        resumedRef.current = true;
        useGuideSession.getState().setPreview(null);
        router.back();
        await (KakaoNavi.showGuideToast?.('경로 미리보기를 열지 못했어요.') ??
          KakaoNavi.showGuideNotice('경로 미리보기를 열지 못했어요.')).catch(() => {});
      })();
    });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [isFocused, locationBlocked, pendingPresentation, previewLaidOut, shown, shownOverdue, router]);

  useEffect(() => () => {
    const context = continuationRef.current;
    if (context && !resumedRef.current) useGuideSession.getState().requestGuideReturn(context.snapshot.token);
  }, []);

  const takesMapShot = Platform.OS === 'ios' && !continuation && starting;
  useEffect(() => {
    if (!takesMapShot) return;
    // 실패 직후 다시 누르면 아직 덮고 있는 그림을 그대로 쓴다. 그 아래 지도는 덜 그려졌을 수 있다.
    if (mapShot) {
      setMapReleased(true);
      return () => setMapReleased(false);
    }
    let active = true;
    // 그림을 못 만들어도 안내는 시작한다. 그림이 있으면 화면에 그려진 뒤(onLoad) 지도를 내린다.
    const fallback = setTimeout(() => setMapReleased(true), MAP_SHOT_TIMEOUT_MS);
    void capturePreviewMap(previewMapRef).then((uri) => {
      if (!active) { if (uri) releasePreviewMapShot(uri); return; }
      if (uri) setMapShot(uri);
      else setMapReleased(true);
    });
    return () => {
      active = false;
      clearTimeout(fallback);
      setMapReleased(false);
    };
    // 시작할 때 있던 그림만 본다. 이번에 만든 그림으로 다시 실행하지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takesMapShot]);
  useEffect(() => {
    if (!mapShot || takesMapShot) return;
    const timer = setTimeout(() => setMapShot(null), MAP_SHOT_LINGER_MS);
    return () => clearTimeout(timer);
  }, [mapShot, takesMapShot]);
  useEffect(() => () => { if (mapShot) releasePreviewMapShot(mapShot); }, [mapShot]);

  // 미리보기 지도를 뗀 커밋에서만 iOS 안내 지도를 열기 시작한다.
  useEffect(() => {
    if (!releasePreviewBeforeStart) return;
    const startLiveGuide = pendingLiveStart.current;
    pendingLiveStart.current = null;
    if (!startLiveGuide) return;
    let cancelled = false;
    startLiveGuide(() => cancelled);
    return () => { cancelled = true; };
  }, [releasePreviewBeforeStart]);

  // 지점 → 경로: 옵션별 캐시·경유지 축소 사다리·코스 폴백은 훅이 맡는다
  const {
    priority,
    setPriority,
    route,
    alternatives,
    mapRoutes,
    trafficParts,
    loading,
    routeError,
    retryRoute,
    canRetryRoute,
    courseOnly,
    activeVias,
    effVias,
    flatVias,
    resetRoutes,
  } = useBikeRoutes({ start, startName, goal, userVias, courseVias, isCourseMode,
    preserveVias: !!continuation,
    enabled: isFocused && !starting && !guideStarted });

  const appliedPreviewDestination = useRef<NaviRouteParams['previewDestination']>(undefined);
  useLayoutEffect(() => {
    if (isCourseMode || startingRef.current || appliedPreviewDestination.current === previewDestination) return;
    appliedPreviewDestination.current = previewDestination;
    const target = parsePreviewDestination(previewDestination);
    if (!target) return;
    initialGoalEditPending.current = false;
    setEditing(null);
    setGoal(target);
    resetRoutes();
  }, [isCourseMode, previewDestination, resetRoutes]);

  useEffect(() => {
    // 편집 미리보기는 일반 진입과 같이 추천부터 비교한다. 기존 안내의 옵션은 취소 복귀 때 유지된다.
    // 경유지 편집은 기존 행을 보여주고, 없을 때만 빈 행을 만든다.
    if (continuationRef.current?.edit === 'vias' && !initial.userVias.length && !isCourseMode) {
      setUserVias([null]); setFieldDraftKeys(['start', 'via-0', 'goal']); nextDraftId.current = 1;
    }
  }, []);

  useEffect(() => {
    if (isCourseMode) return; // 편집 카드가 없으니 모달도 안 뜬다
    void reloadRecents();
  }, [isCourseMode, reloadRecents]);
  const handleFieldSelect = (point: Point) => {
    if (startingRef.current) return;
    const field = editing;
    setEditing(null);
    if (field === null) return;
    if (field === 'start') {
      if (point === 'current') {
        // 출발지를 현재 위치로 되돌린다 — null 로 두면 아래 effect 가 다시 픽스한다
        setStartName(null);
        setStartAddress(undefined);
        setStart(null);
      } else {
        setStartName(point.name);
        setStartAddress(point.address);
        setStart([point.longitude, point.latitude]);
      }
    } else if (point === 'current') {
      return; // 도착지·경유지에 '현재 위치'는 모달에서 막지만 한 번 더 거른다
    } else if (field === 'goal') {
      if (shortcut && !initialGoalEditPending.current) return;
      initialGoalEditPending.current = false;
      if (canStopForFuel) {
        const key = `via-${nextDraftId.current++}`;
        setUserVias((prev) => [point, ...prev]);
        setFieldDraftKeys(([first, ...rest]) => [first, key, ...rest]);
        resetRoutes();
        return;
      }
      if (shortcut && courseId) {
        setUserVias([]);
        setFieldDraftKeys(['start', 'goal']);
      }
      // 등록 장소면 placeId 가 실려 와 도착 후 리뷰 연결이 이어진다
      setGoal({
        name: point.name,
        latitude: point.latitude,
        longitude: point.longitude,
        address: point.address,
        placeId: point.placeId,
        generalPlaceId: point.generalPlaceId,
      });
    } else {
      setUserVias((prev) => prev.map((v, i) => (i === field ? point : v)));
    }
    resetRoutes();
  };

  // + 줄 — 빈 경유지 줄만 만든다. 채우기 전엔 경로에 영향이 없다.
  const addEmptyVia = () => {
    if (startingRef.current || viaCountRef.current >= MAX_USER_VIAS) return;
    viaCountRef.current += 1;
    const key = `via-${nextDraftId.current++}`;
    setUserVias((prev) => [...prev, null]);
    setFieldDraftKeys((prev) => [...prev.slice(0, -1), key, prev[prev.length - 1]]);
  };

  const removeVia = (index: number) => {
    if (startingRef.current) return;
    const wasEmpty = !userVias[index];
    setUserVias((prev) => prev.filter((_, i) => i !== index));
    setFieldDraftKeys((prev) => prev.filter((_, i) => i !== index + 1));
    if (!wasEmpty) resetRoutes();
  };

  const swapEnds = () => {
    if (continuation || startingRef.current || !start) return; // 현재 위치를 아직 확보 중이면 바꿀 게 없다
    const prevGoal = goal;
    setGoal({ name: startName ?? '현재 위치', latitude: start[1], longitude: start[0], address: startAddress });
    setStartName(prevGoal.name);
    setStartAddress(prevGoal.address);
    setStart([prevGoal.longitude, prevGoal.latitude]);
    setUserVias((prev) => [...prev].reverse()); // 왕복 반전이니 들르는 순서도 뒤집는다
    setFieldDraftKeys((prev) => [...prev].reverse());
    resetRoutes();
  };

  // 드래그 재정렬 — 행 전체(출발·경유지·도착)를 하나의 목록으로 본다.
  // 첫 행이 출발지, 마지막 행이 도착지가 되도록 state 를 다시 나눈다.
  const reorderRows = (from: number, to: number) => {
    // 재배열이 무산되는 경로에서만 여기서 드래그 오프셋을 푼다.
    // 성공 경로는 새 순서가 커밋된 직후(useLayoutEffect)에 푼다 — 커밋 전에
    // 풀면 옛 레이아웃 위에서 행들이 한 번 더 미끄러진다(실기기 보고).
    const resetDrag = () => {
      dragIndex.value = -1;
      dragY.value = 0;
    };
    if (startingRef.current || from === to || !start || (continuation && (from === 0 || to === 0))) return resetDrag();
    type Row =
      | { kind: 'start' }
      | { kind: 'goal' }
      | { kind: 'via'; via: NavTarget | null };
    const rows: Row[] = [
      { kind: 'start' },
      ...userVias.map((v) => ({ kind: 'via' as const, via: v })),
      { kind: 'goal' },
    ];
    const [moved] = rows.splice(from, 1);
    rows.splice(to, 0, moved);
    const first = rows[0];
    const last = rows[rows.length - 1];
    // 빈 경유지 줄은 출발·도착이 될 수 없다
    if ((first.kind === 'via' && !first.via) || (last.kind === 'via' && !last.via))
      return resetDrag();

    setFieldDraftKeys((prev) => {
      const next = [...prev];
      const [key] = next.splice(from, 1);
      next.splice(to, 0, key);
      return next;
    });

    const asTarget = (row: Row): NavTarget =>
      row.kind === 'start'
        ? { name: startName ?? '현재 위치', latitude: start[1], longitude: start[0], address: startAddress }
        : row.kind === 'goal'
          ? goal
          : row.via!;

    if (first.kind !== 'start') {
      const t = asTarget(first);
      setStartName(t.name);
      setStartAddress(t.address);
      setStart([t.longitude, t.latitude]);
    }
    if (last.kind !== 'goal') {
      // 도착지가 다른 지점으로 바뀌므로 등록 장소 정보(마커, 리뷰 연결)도 새 지점 것을 쓴다
      const t = asTarget(last);
      setGoal({ name: t.name, latitude: t.latitude, longitude: t.longitude, address: t.address,
        placeId: t.placeId, generalPlaceId: t.generalPlaceId });
    }
    setUserVias(rows.slice(1, -1).map((r) => (r.kind === 'via' ? r.via : asTarget(r))));
    resetRoutes();
  };
  // 제스처 콜백은 attach 시점의 클로저를 물 수 있어(리프레시·리렌더 타이밍에
  // 낡은 reorderRows 가 불리는 걸 실측) ref 를 거쳐 항상 최신 본문을 태운다.
  const reorderRef = useRef(reorderRows);
  reorderRef.current = reorderRows;
  const dispatchReorder = useCallback(
    (from: number, to: number) => reorderRef.current(from, to),
    [],
  );

  // 행 수도 같은 이유로 shared value 로 미러링해 worklet 이 늘 최신을 본다
  const rowCountSv = useSharedValue(userVias.length + 2);
  useEffect(() => {
    rowCountSv.value = userVias.length + 2;
  }, [userVias.length, rowCountSv]);

  // 드롭 확정 — 재배열된 목록이 커밋된 직후(페인트 전) 드래그 오프셋을 풀어
  // 새 레이아웃과 한 프레임에 맞물리게 한다. 드롭한 자리가 그대로 유지된다.
  useLayoutEffect(() => {
    dragIndex.value = -1;
    dragY.value = 0;
  }, [userVias, dragIndex, dragY]);

  // 행 왼쪽 핸들의 팬 제스처 — 행 높이 격자로 드롭 슬롯을 정한다.
  // 빈 경유지 줄(enabled=false)은 옮길 내용이 없으니 드래그를 막는다.
  const makeRowPan = (index: number, enabled = true) =>
    Gesture.Pan()
      .enabled(enabled && !starting && !(continuation && index === 0))
      .onStart(() => {
        dragIndex.value = index;
        dragY.value = 0;
      })
      .onUpdate((e) => {
        dragY.value = e.translationY;
      })
      .onEnd(() => {
        runOnJS(dispatchReorder)(
          index,
          nearestSlot(index * ROW_H + dragY.value, rowCountSv.value),
        );
      })
      .onFinalize((_e, success) => {
        // 정상 드롭의 해제는 reorderRows·커밋 훅이 맡는다 — 취소·실패만 즉시 원복
        if (!success) {
          dragIndex.value = -1;
          dragY.value = 0;
        }
      });

  // 안내 시작 신호 — 안내 화면이 덮인 동안 밑 화면을 지도로 바꿔 둔다.
  // 닫힘 주도권이 SDK 쪽에도 있어(도착 자동 종료 등) 닫힘 타이밍은 잡을 수 없다.
  // 밑이 항상 지도면 어떤 경로로 걷히든 지도가 드러난다. 종료·메뉴 이벤트
  // 처리는 이 화면이 언마운트된 뒤에도 살아 있도록 전역(lib/guideEvents)이 맡는다.
  useEffect(() => {
    const started = KakaoNavi.addListener('onGuideStarted', () => {
      if (continuationRef.current || !providerLocationAllowed('kakao')) return;
      if (startTrackRef.current) {
        const startTrack = startTrackRef.current;
        startTrackRef.current = null;
        track.navigationStarted(startTrack);
        // 비정상 종료 정산용 마커 — 정상 종료(guideEvents)가 지운다
        void markGuideStarted(startTrack);
      }
      startGuideSession(
        {
          latitude: goal.latitude,
          longitude: goal.longitude,
          name: goal.name,
          address: goal.address,
          placeId: goal.placeId,
          generalPlaceId: goal.generalPlaceId,
          courseId,
        },
        priority,
        // 등록 장소 경유지 — 도착하면 경유지에도 라이딩 1회를 센다
        userVias.flatMap((v) =>
          v?.placeId
            ? [{
                placeId: v.placeId,
                latitude: v.latitude,
                longitude: v.longitude,
              }]
            : [],
        ),
        userVias,
      );
      // 오버레이(출발 도트·경로선)를 먼저 정상 해제시키고 화면을 뗀다
      setGuideStarted(true);
      navigation.setOptions({ animation: 'none' });
      // navigate 는 이 화면을 스택에 남긴다 — 미리보기 지도(출발지 도트)가
      // 살아남아 안내 종료 후 지도 위에 비쳤다(실측). replace 로 스택에서 뗀다.
      if (Platform.OS !== 'android') router.replace('/');
    });
    // 경로 편집의 잠금은 해당 resumeGuide 요청이 끝날 때만 푼다.
    const failed = KakaoNavi.addListener('onGuideFailed', () => {
      if (continuationRef.current) return;
      startingRef.current = false;
      setStarting(false);
    });
    return () => {
      started.remove();
      failed.remove();
    };
  }, [router, navigation, courseId, goal, priority, userVias]);

  // 지정 출발지가 멀면 경로 비교만 제공한다. 실주행은 실제 GPS에서 시작한다.
  const hasExplicitStart = !continuation && !!startName && !!start;
  const waitingForStartLocation = hasExplicitStart && !userLocation;
  const distantStart =
    hasExplicitStart && start && userLocation
      ? haversine(userLocation, { latitude: start[1], longitude: start[0] }) > GUIDE_START_MAX_DISTANCE_METERS
      : false;

  // 출발지 확보 — 지정돼 있으면 그대로(초기값), 아니면 현재 위치.
  // 화면의 위치 구독과 지도에서 가져온 캐시로 대개는 즉시 시작하고,
  // 없을 때만(권한 전 딥링크 등) 새 픽스를 기다린다. 상단 카드에서 출발지를
  // '현재 위치'로 되돌리면 start 가 null 이 되어 여기가 다시 돈다.
  useEffect(() => {
    if (locationBlocked && !startName) setStart(null);
  },[locationBlocked,startName]);
  const editingStart = editing === 'start';
  useEffect(() => {
    if (start || locationBlocked || editingStart) return;
    const cached = useMapStore.getState().userLocation;
    if (cached && !continuation) {
      setLocationError(null);
      setStart([cached.longitude, cached.latitude]);
      return;
    }
    let cancelled = false;
    let permissionDenied = false;
    // 다시 확인하는 동안에도 오류 화면을 남겨 카드와 지도가 출렁이지 않게 한다(NAV-201).
    setLocationChecking(true);
    withLocationUse('route','device',async () => {
      const { status } = await getOrRequestLocationPermission(
        Location.getForegroundPermissionsAsync, Location.requestForegroundPermissionsAsync,
      );
      if (status !== 'granted') {
        permissionDenied = true;
        throw new Error('위치 권한을 허용해 주세요.');
      }
      return Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
    }).then((current) => {
      if (!cancelled) {
        setLocationError(null);
        setLocationChecking(false);
        setStart([current.coords.longitude, current.coords.latitude]);
      }
    }).catch(async (error) => {
      // iOS는 기기의 위치 서비스가 꺼져 있어도 권한 거부로 알려 주므로 먼저 가린다.
      // 위치 서비스가 답하지 않은 것이면 다시 물어도 같으므로 바로 알린다.
      const servicesOn = error instanceof LocationAnswerTimeout
        || await withLocationAnswerLimit(Location.hasServicesEnabledAsync()).catch(() => true);
      if (!cancelled) {
        setLocationError(!servicesOn ? 'services' : permissionDenied ? 'permission' : 'unavailable');
        setLocationChecking(false);
      }
    });
    return () => {
      cancelled = true;
      setLocationChecking(false);
    };
  }, [start, locationBlocked, privacyRevision, locationAttempt, continuation, editingStart]);

  // 설정에서 켜고 돌아오면 바로 다시 확인한다. 둘 다 켜졌을 때만 확인해야
  // 시스템 확인창을 닫을 때마다 다시 묻는 반복이 생기지 않는다(NAV-201).
  const awaitsSettings = !start && !locationBlocked
    && (locationError === 'permission' || locationError === 'services');
  useEffect(() => {
    if (!awaitsSettings) return;
    let active = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void withLocationAnswerLimit(Promise.all([Location.hasServicesEnabledAsync(), Location.getForegroundPermissionsAsync()]))
        .then(([servicesOn, permission]) => {
          if (active && servicesOn && permission.status === 'granted') setLocationAttempt((value) => value + 1);
        })
        .catch(() => {});
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [awaitsSettings]);

  // 위치를 막 켠 직후의 첫 확인은 실패할 수 있다. 화면의 위치 구독이 나중에 위치를 받으면 이어 간다.
  const recoversLocation = !!userLocation && !!locationError && !start && !locationBlocked && !continuation;
  useEffect(() => {
    if (recoversLocation) setLocationAttempt((value) => value + 1);
  }, [recoversLocation]);

  // Android는 홈으로 먼저 돌아가면 안내 화면이 뜰 때까지 홈이 보인다. 미리보기를 둔 채 안내 화면을 부르고 덮인 뒤에 떠난다(NAV-209).
  const coverThenLeave = async (token: number) => {
    const covered = waitForGuideCover();
    const restored = await KakaoNavi.returnToGuide(token).catch(() => false);
    const session = useGuideSession.getState();
    if (restored) {
      if (session.preview?.snapshot.token === token) session.setPreview(null);
      await covered;
    } else session.requestGuideReturn(token); // 홈이 다시 시도한다
    setGuideStarted(true);
  };

  const startGuide = (closureConfirmed = false) => {
    if (continuationRef.current && (!GUIDE_ROUTE_EDITING_ENABLED || !supportsKakaoNaviFeature('guide_route_editing'))) {
      toast.error('안내 중 경로 변경은 이번 버전에서 지원하지 않습니다', GUIDE_MENU_UNAVAILABLE_MESSAGE);
      return;
    }
    if (previewOnly || !start || !route || locationBlocked || startingRef.current || returningRef.current || courseOnly) return;
    // 영업 확인창에서 늦게 누른 경우에도 현재 위치로 출발 가능 여부를 다시 확인한다.
    if (hasExplicitStart) {
      const location = useMapStore.getState().userLocation;
      if (!location || haversine(location, { latitude: start[1], longitude: start[0] }) > GUIDE_START_MAX_DISTANCE_METERS) return;
    }
    // 도착 예정 시각에 목적지가 문을 닫았으면 한 번 묻는다. 시간표를 아직 못 받았으면
    // 기다리지 않고 그냥 시작한다.
    const closure = !closureConfirmed && route.duration
      ? describeArrivalClosure(arrivalHours, new Date(Date.now() + route.duration * 1000))
      : null;
    if (closure) {
      appAlert(closure.title, closure.message, [
        { text: '취소', style: 'cancel' },
        { text: '안내 시작', onPress: () => startGuide(true) },
      ]);
      return;
    }
    // 날씨·위험 확인이 끝나기 전에 누르면 기다렸다가 이어서 시작한다. 경고를 건너뛰지 않는다(NAV-209).
    if (!launchChecked) {
      setStartQueued(true);
      return;
    }
    startingRef.current = true;
    setStarting(true);
    const context = continuationRef.current;
    if (context) {
      const usedVias = activeVias ?? flatVias;
      const previous = useGuideSession.getState();
      let failed = false;
      const handleResumeFailure = (error: unknown) => {
        if (failed || resumedRef.current) return;
        failed = true;
        startingRef.current = false;
        setStarting(false);
        const current = useGuideSession.getState();
        if (current.goal && current.preview?.snapshot.token === context.snapshot.token && !current.preview.returnPending) {
          toast.error('경로를 변경할 수 없습니다', friendlyRouteError(error));
        }
      };
      void withLocationUse('navigation', 'kakao', async () => {
        await passGuideGoalAddress(goal);
        const applied = await KakaoNavi.resumeGuide(
          context.snapshot.token, goal.longitude, goal.latitude, goal.name, usedVias, priority,
        ).catch((error) => {
          // 실패도 확인자료의 결과 갱신을 기다리지 않고 편집 화면에 반영한다.
          handleResumeFailure(error);
          throw error;
        });
        const current = useGuideSession.getState();
        if (!current.goal || current.preview?.snapshot.token !== context.snapshot.token) { startingRef.current = false; setStarting(false); return; }
        // 위치 이용 감사 RPC의 후처리를 기다리지 않고 엔진 적용 ack 즉시 맥락을 맞춘다.
        const committedSnapshot = { ...context.snapshot, passedVias: applied.passedVias };
        startGuideSession(continuedGoal(context.snapshot, previous.goal!, goal, applied.vias, applied.passedVias), priority,
          continuedViaPlaces(committedSnapshot, previous.viaPlaces, userVias, applied.vias), userVias);
        resumedRef.current = true;
        if (Platform.OS === 'android') { void coverThenLeave(context.snapshot.token); return; }
        setGuideStarted(true);
        current.requestGuideReturn(context.snapshot.token);
      }).catch(handleResumeFailure);
      return;
    }
    // 계측은 실제 시작 신호(onGuideStarted)에서 찍는다 — 여기서 찍으면 경로
    // 탐색 실패까지 "시작"으로 세어 완주율 분모가 부푼다. 리스너 useEffect 와
    // 렌더 시점이 달라 속성은 ref 로 넘긴다.
    startTrackRef.current = {
      guide_session_id: createAnalyticsId('guide'),
      mode: 'live',
      priority,
      via_count: pairsFromFlat(activeVias ?? flatVias).length,
      distance_m: route?.distance,
    };
    const vias = activeVias ?? flatVias;
    const startError = (err: unknown) => {
      startingRef.current = false; setStarting(false);
      if ((err as { code?: string } | null)?.code !== 'GUIDE_CANCELLED') {
        toast.error('길안내를 시작할 수 없습니다', friendlyRouteError(err));
      }
    };
    if (Platform.OS === 'android') {
      void startAndroidGuide(start, goal, vias, priority).catch(startError);
      return;
    }
    pendingLiveStart.current = (isCancelled) => {
      void ensureKakaoNaviReady().then(() => {
        if (isCancelled()) return;
        return withLocationUse('navigation', 'kakao', async () => {
          await passGuideGoalAddress(goal);
          if (isCancelled()) throw new Error('길안내 시작을 취소했어요.');
          return KakaoNavi.startGuide(start[0], start[1], goal.longitude, goal.latitude, goal.name, vias, priority, false);
        });
      }).catch((err) => { if (!isCancelled()) startError(err); });
    };
  };

  useEffect(() => {
    if (!launchChecked || !startQueued) return;
    setStartQueued(false);
    startGuide(true);
    // 확인이 끝난 순간 한 번만, 그때 화면의 지점과 경로로 시작한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchChecked, startQueued]);

  usePreventRemove((!!continuation || Platform.OS === 'android') && starting && !guideStarted, () => {});
  useEffect(() => {
    if (!guideStarted) return;
    if (Platform.OS === 'android') {
      // 기존 홈과 지도를 재사용하면서 경로 미리보기를 스택에서 제거한다.
      router.dismissTo('/');
    } else if (continuation) {
      router.replace('/');
    }
  }, [continuation, guideStarted, router]);
  useEffect(() => {
    if (continuation) navigation.setOptions({ gestureEnabled: !starting });
  }, [continuation, navigation, starting]);

  // 위아래 카드가 지도를 덮는 픽셀 — PreviewMap 의 카메라 핏이 이 값만큼
  // 경로를 밀어 넣는다. onLayout 으로 실측해 채운다.
  const [topCardH, setTopCardH] = useState<number | null>(null);
  const [bottomCardH, setBottomCardH] = useState<number | null>(null);

  // 작은 화면·큰 글자에서는 두 카드가 지도를 거의 다 덮는다. 다 펼친 하단 카드가
  // 지도 자리를 MIN_MAP_H 보다 좁히면 지도·상단 카드에 이미 있는 줄을 접는다(NAV-191).
  // 접은 뒤의 실측으로 판단하면 펼침·접힘을 오가므로 펼친 높이를 글자 배율로 계산한다.
  const { height: windowH, fontScale } = useWindowDimensions();
  // 오류 상자도 하단 카드를 키우므로 함께 센다(NAV-193).
  const locationProblem = locationBlocked || (!!locationError && !start);
  const showsErrorBox = locationProblem || (!!routeError && !loading);
  // 옵션 카드의 글자는 1.5배까지만 커진다(RouteAlternatives).
  const cardFontScale = Math.min(fontScale, 1.5);
  const fullBottomCardH =
    115 + 88 * cardFontScale + (effVias.length > 0 ? 2 + 18 * cardFontScale : 0)
    + (showsErrorBox ? 26 + 62 * fontScale : 0) + insets.bottom;
  const compactCard = topCardH !== null && windowH - topCardH - fullBottomCardH < MIN_MAP_H;
  // 접어도 모자란 오류 화면은 누를 수 없는 시작 버튼을 뺀다. 경로 비교는 갈아탈 경로가 없을 때만 뺀다(NAV-199).
  // 위치가 없으면 화면 크기와 상관없이 둘 다 쓸 수 없으므로 뺀다(NAV-201).
  const hidesStart = locationProblem || (compactCard && showsErrorBox && !isCourseMode);
  const hidesAlternatives = locationProblem || (hidesStart && !alternatives.some((option) => option.route));

  // 위치 문제는 원인마다 할 일 한 줄과 해결 버튼으로 알린다(NAV-201).
  const recheckLocation = () => setLocationAttempt((value) => value + 1);
  const locationIssue: { title: string; message?: string; action: string; onPress: () => void } = locationBlocked
    ? { title: '위치 이용과 전달에 동의해 주세요', action: '위치정보 설정', onPress: () => router.push('/location-privacy' as Href) }
    : locationError === 'permission'
      ? { title: '위치 권한을 허용해 주세요', action: '설정 열기', onPress: () => { void Linking.openSettings().catch(() => {}); } }
      : locationError === 'services'
        ? Platform.OS === 'android'
          ? { title: '휴대폰 위치를 켜 주세요', action: '설정 열기',
              onPress: () => { void Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS').catch(() => {}); } }
          // iOS는 위치 서비스 화면을 바로 열 수 없어 이때만 경로를 한 줄 더 알린다.
          : { title: '휴대폰 위치를 켜 주세요', message: '설정 > 개인정보 보호 및 보안', action: '다시 확인', onPress: recheckLocation }
        : { title: '현재 위치를 찾지 못했어요', action: '다시 확인', onPress: recheckLocation };

  const noticeSurface = { backgroundColor: colors.background, borderColor: colors.border };

  // 지도에 표시할 경유지 — 실제로 요청에 쓰인 것만 그린다. 20412(도로와 안 이어짐)
  // 폴백으로 줄어든 경우 빠진 지점은 들르지 않으므로 마커도 없어야 한다.
  // 코스 모드의 경유지는 코스 경로선 자체라 점을 찍으면 오히려 어지럽다.
  const viaMarkers = useMemo(() => {
    if (isCourseMode) return [];
    const flat = activeVias ?? effVias;
    const out: { latitude: number; longitude: number }[] = [];
    for (let i = 0; i + 1 < flat.length; i += 2) {
      out.push({ longitude: flat[i], latitude: flat[i + 1] });
    }
    return out;
  }, [isCourseMode, activeVias, effVias]);

  const returnToMap = () => {
    if (continuation && (startingRef.current || returningRef.current)) return;
    const leavePreview = () => {
      useMapStore.getState().requestMapReset();
      if (hasMapOverlayInStack()) router.dismissAll();
      else router.back();
    };
    if (pendingPresentation === undefined || resumedRef.current) {
      leavePreview();
      return;
    }
    returningRef.current = true;
    const covered = Platform.OS === 'android' ? waitForGuideCover() : undefined;
    void KakaoNavi.returnToGuide(pendingPresentation).catch(() => false).then(async restored => {
      const session = useGuideSession.getState();
      if (session.preview?.snapshot.token !== pendingPresentation) return;
      if (restored) {
        resumedRef.current = true;
        session.setPreview(null);
        if (covered) await covered;
      } else session.requestGuideReturn(pendingPresentation);
      leavePreview();
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}
      onLayout={pendingPresentation === undefined ? undefined : () => setPreviewLaidOut(true)}>
      {!guideStarted && !releasePreviewBeforeStart && (
        <View ref={previewMapRef} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <PreviewMap
          start={locationBlocked ? null : start}
          fitStart={!courseOnly}
          goal={goal}
          viaMarkers={viaMarkers}
          route={locationBlocked ? undefined : route}
          alternatives={mapRoutes}
          priority={priority}
          trafficParts={locationBlocked ? undefined : trafficParts}
          topCardH={topCardH}
          bottomCardH={bottomCardH}
          canEditDestination={!isCourseMode}
        />
        </View>
      )}
      {mapShot && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={{ uri: mapShot }} fadeDuration={0} accessible={false} style={StyleSheet.absoluteFill}
            onLoad={() => setMapReleased(true)} onError={() => setMapReleased(true)} />
        </View>
      )}

      {isCourseMode ? (
        /* 코스 안내 — 편집할 지점이 없으니 닫기 버튼만 */
        <Pressable
          onLayout={(e) => setTopCardH(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
          accessibilityRole="button"
          accessibilityLabel="경로 미리보기 닫기"
          onPress={pendingPresentation === undefined ? () => router.back() : returnToMap}
          hitSlop={8}
          style={({ pressed }) => [
            styles.closeButton,
            { top: insets.top + 8, backgroundColor: colors.background, opacity: pressed ? 0.7 : 1 },
            closeSurface,
          ]}>
          <CloseIcon size={22} color={colors.text} />
        </Pressable>
      ) : (
        !guideStarted && (
          /* 경로 편집 카드 — 필드를 탭하면 그 지점을 바꾸고 경로를 다시 그린다 */
          <View
            onLayout={(e) => {
              setTopCardH(e.nativeEvent.layout.y + e.nativeEvent.layout.height);
            }}
            style={[
              styles.routeCard,
              {
                top: insets.top + 8,
                backgroundColor: colors.background,
                borderColor: colors.border,
              },
            ]}>
            <View style={styles.routeFields}>
              <RouteFieldRow
                icon="radiobox-marked"
                point={start ? { name: startName ?? '현재 위치', longitude: start[0], latitude: start[1] } : null}
                value={startName ?? '현재 위치'}
                onPress={() => !starting && !continuation && setEditing('start')}
                index={0}
                rowCountSv={rowCountSv}
                dragIndex={dragIndex}
                dragY={dragY}
                pan={makeRowPan(0)}
                dragDisabled={!!continuation || starting}
              />
              {userVias.map((via, i) => (
                <View key={fieldDraftKeys[i + 1]}>
                  <View style={[styles.routeDivider, { backgroundColor: colors.border }]} />
                  <RouteFieldRow
                    icon="circle-medium"
                    point={via}
                    value={via?.name ?? ''}
                    placeholder="경유지 입력"
                    onPress={() => !starting && setEditing(i)}
                    onRemove={() => removeVia(i)}
                    index={i + 1}
                    rowCountSv={rowCountSv}
                    dragIndex={dragIndex}
                    dragY={dragY}
                    pan={makeRowPan(i + 1, via !== null)}
                    dragDisabled={via === null}
                  />
                </View>
              ))}
              {/* 경유지가 없을 때만 사이에 + 를 띄운다(줄 미차지). 경유지가 생기면
                  ⊖ 와의 세로 근접을 피해 + 는 도착지 행 오른쪽 끝으로 옮겨 단다. */}
              <View style={styles.routeDividerWrap}>
                <View style={[styles.routeDivider, { backgroundColor: colors.border }]} />
                {userVias.length === 0 && (
                  <Pressable
                    onPress={addEmptyVia}
                    hitSlop={8}
                    style={[
                      styles.routeInsertButton,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}>
                    <MaterialCommunityIcons name="plus" size={14} color={colors.textSecondary} />
                  </Pressable>
                )}
              </View>
              <RouteFieldRow
                icon="map-marker"
                point={goal}
                value={goal.name}
                onPress={() => !starting && setEditing('goal')}
                onAdd={
                  userVias.length > 0 && userVias.length < MAX_USER_VIAS
                    ? addEmptyVia
                    : undefined
                }
                index={userVias.length + 1}
                rowCountSv={rowCountSv}
                dragIndex={dragIndex}
                dragY={dragY}
                pan={makeRowPan(userVias.length + 1)}
              />
            </View>
            {/* 오른쪽 열 — 닫기는 상단, 스왑은 최하단(닫기와 오터치 안 나게 멀리) */}
            <View style={styles.routeSide}>
              <Pressable accessibilityRole="button" accessibilityLabel="경로 미리보기 닫기"
                onPress={returnToMap}
                hitSlop={8}
                style={({ pressed }) => [styles.routeClose, closeSurface, { opacity: pressed ? 0.7 : 1 }]}>
                <CloseIcon size={20} color={colors.text} />
              </Pressable>
              {!continuation && <Pressable
                onPress={swapEnds}
                hitSlop={6}
                style={[styles.routeActionButton, { borderColor: colors.border }]}>
                <MaterialCommunityIcons
                  name="swap-vertical"
                  size={17}
                  color={colors.textSecondary}
                />
              </Pressable>}
            </View>
          </View>
        )
      )}

      {/* 하단: 옵션 카드, 안내, 시작 버튼을 한 판으로 묶지 않고 지도 위에 따로 띄운다(NAV-217) */}
      <View
        pointerEvents="box-none"
        onLayout={(e) => {
          setBottomCardH(e.nativeEvent.layout.height);
        }}
        style={[styles.bottomArea, { paddingBottom: insets.bottom + 12 }]}>
        {courseOnly && (
          <View style={[styles.notice, noticeSurface]}>
            <Text style={[styles.startName, { color: colors.textSecondary }]} numberOfLines={2}>
              코스 출발지 기준 미리보기: 현재 위치에서 이어지는 도로가 없어요
            </Text>
          </View>
        )}
        {!hidesAlternatives && (
          <RouteAlternatives
            options={alternatives}
            priority={priority}
            requestedViaCount={pairsFromFlat(effVias).length}
            horizontalInset={BOTTOM_AREA_PADDING}
            compact={compactCard}
            disabled={starting || locationBlocked}
            onSelect={setPriority}
          />
        )}

        {locationProblem ? (
          <View style={[styles.notice, noticeSurface, styles.locationIssue]}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.locationIssueTitle, { color: colors.text }]}>{locationIssue.title}</Text>
            {locationIssue.message && (
              <Text style={[styles.locationIssueMessage, { color: colors.textSecondary }]}>{locationIssue.message}</Text>
            )}
            <View style={styles.locationIssueActions}>
              {!locationBlocked && !continuation && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setEditing('start')}
                  style={({ pressed }) => [styles.locationIssueButton, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.locationIssueLabel, { color: colors.text }]}>출발지 선택</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={!locationBlocked && locationChecking}
                onPress={locationIssue.onPress}
                style={({ pressed }) => [
                  styles.locationIssueButton,
                  { borderColor: colors.tint, backgroundColor: colors.tint, opacity: !locationBlocked && locationChecking ? 0.5 : pressed ? 0.7 : 1 },
                ]}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.locationIssueLabel, { color: colors.background }]}>
                  {!locationBlocked && locationChecking ? '확인 중' : locationIssue.action}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : routeError && !loading ? (
          // 이유 한 줄과 다시 시도만 남긴다. 지도로 돌아가기는 상단 닫기와 같다(NAV-202).
          <View style={[styles.notice, noticeSurface, styles.routeError]}>
            <Text style={[styles.routeErrorMessage, { color: colors.text }]}>{routeError}</Text>
            {canRetryRoute && (
              <Pressable onPress={retryRoute} accessibilityRole="button" hitSlop={12}>
                <Text style={[styles.routeErrorAction, { color: colors.tint }]}>다시 시도</Text>
              </Pressable>
            )}
          </View>
        ) : null}

        {previewOnly ? (
          <View style={[styles.notice, noticeSurface]}>
            <Text style={[styles.previewOnly, { color: colors.textSecondary }]}>
              앱 내 주행 안내를 지원하는 새 버전이 필요해요.
            </Text>
          </View>
        ) : hidesStart ? null : (
          // 흐려진 버튼에 지도가 비치지 않도록 불투명한 받침을 둔다.
          <View style={[styles.startSurface, { backgroundColor: colors.background }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => startGuide()}
              disabled={locationBlocked || !start || !route || starting || startQueued || courseOnly || waitingForStartLocation || distantStart}
              style={({ pressed }) => [
                styles.startButton,
                {
                  backgroundColor: colors.tint,
                  opacity: locationBlocked || !start || !route || starting || startQueued || courseOnly || waitingForStartLocation || distantStart ? 0.5 : pressed ? 0.7 : 1,
                },
              ]}>
              {starting || startQueued ? (
                <ActivityIndicator size="small" color={colors.background} />
              ) : (
                <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.startLabel, { color: colors.background }]}>
                  {courseOnly
                    ? '코스 근처에서 시작할 수 있어요'
                    : waitingForStartLocation
                      ? locationError || trackingFailed ? '위치를 확인해야 시작할 수 있어요' : '현재 위치 확인 중'
                      : distantStart
                        ? '출발지 근처에서 시작할 수 있어요'
                        : '안내 시작'}
                </Text>
              )}
            </Pressable>
          </View>
        )}
      </View>

      <PointSearchModal
        visible={editing !== null}
        guideShortcut={shortcut}
        guideSearchCenter={shortcut ? searchCenter : undefined}
        draftKey={editing === null ? undefined : fieldDraftKeys[
          editing === 'start' ? 0 : editing === 'goal' ? fieldDraftKeys.length - 1 : editing + 1
        ]}
        allowCurrent={editing === 'start'}
        allowSaved
        recents={recents}
        recentRemoval={recentRemoval}
        title={
          shortcut === 'fuel'
            ? canStopForFuel ? '경유할 주유소 선택' : '주유소를 목적지로 선택'
            : editing === 'start'
            ? '출발지 변경'
            : editing === 'goal'
              ? '도착지 변경'
              : typeof editing === 'number' && !userVias[editing]
                ? '경유지 추가'
                : '경유지 변경'
        }
        onClose={() => {
          if (initialGoalEditPending.current && continuation) {
            initialGoalEditPending.current = false;
            useGuideSession.getState().requestGuideReturn(continuation.snapshot.token);
            returnToMap();
            return;
          }
          setEditing(null);
        }}
        onSelect={handleFieldSelect}
      />

    </View>
  );
}


const styles = StyleSheet.create({
  container: { flex: 1 },
  closeButton: {
    position: 'absolute',
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  routeCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 4,
    paddingLeft: 10,
    paddingRight: 8,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  // 닫기(상단)·스왑(중앙)·스페이서가 세로로 늘어선 오른쪽 열.
  // 닫기를 드래그 핸들(왼쪽)과 떨어뜨려 오작을 막는다.
  routeSide: {
    alignSelf: 'stretch',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginLeft: 6,
    paddingTop: 2,
    paddingBottom: 12,
  },
  routeClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeFields: {
    flex: 1,
  },
  routeDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 26,
  },
  // divider 를 흐름에 그대로 두고 + 버튼만 그 위에 띄운다 — 줄 높이 0
  routeDividerWrap: {
    justifyContent: 'center',
    zIndex: 5,
  },
  routeInsertButton: {
    position: 'absolute',
    right: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routeActionButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomArea: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: BOTTOM_AREA_PADDING,
    gap: 10,
  },
  notice: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  startName: {
    fontSize: 13,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 24,
  },
  infoRowCentered: {
    justifyContent: 'center',
  },
  routeError: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16, rowGap: 8 },
  routeErrorMessage: { flexShrink: 1, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  routeErrorAction: { fontSize: 14, lineHeight: 20, fontWeight: '700', textDecorationLine: 'underline' },
  locationIssue: { gap: 4 },
  locationIssueTitle: { fontSize: 16, fontWeight: '700' },
  locationIssueMessage: { fontSize: 13, lineHeight: 19 },
  locationIssueActions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  locationIssueButton: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  locationIssueLabel: { fontSize: 15, fontWeight: '700' },
  previewOnly: { textAlign: 'center', fontSize: 13 },
  startSurface: {
    borderRadius: 14,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  startButton: {
    height: 50,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
});
