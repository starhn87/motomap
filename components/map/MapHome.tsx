import { MarkerMotionContext, MarkerMotionHost, useMapMarkerMotion } from '@/components/map/MarkerMotion';
import KakaoNavi from '@/modules/kakao-navi';
import { useGuideSession } from '@/lib/guideSession';
import { withLocationUse, locationUseAllowed, providerLocationAllowed } from '@/stores/useLocationPrivacyStore';
import {
  AppState,
  Linking,
  Platform,
  StyleSheet,
  View,
  Pressable,
  Keyboard,
  ActivityIndicator,
  useWindowDimensions,
  type PressableStateCallbackType,
} from 'react-native';
import { Text } from '@/components/ui/AppText';
import { memo, startTransition, useEffect, useLayoutEffect, useState, useCallback, useRef, useMemo } from 'react';
import { NaverMapView, NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';
import type { NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import Animated, { FadeOut,
  useAnimatedStyle,
  useSharedValue,
  FadeIn, ReduceMotion,
} from 'react-native-reanimated';

import { ANDROID_TAB_SIDE_INSET, useTabOcclusion } from '@/components/navigation/tabOcclusion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { appAlert } from '@/lib/dialog';
import { DEFAULT_CENTER, DEFAULT_ZOOM } from '@/constants/mapStyle';
import { useMapStore } from '@/stores/useMapStore';
import { track } from '@/lib/analytics';
import { mapRenderWindowContains } from '@/lib/mapWindow';
import { usePlaces, type MapCenter } from '@/hooks/usePlaces';
import { useGasLayer } from '@/hooks/useGasLayer';
import { fetchPlaceById, usePlace } from '@/hooks/usePlace';
import { useWeather, weatherGridCoordinate } from '@/hooks/useWeather';
import { useMapDeepLinks } from '@/hooks/useMapDeepLinks';
import { focusPlaceOnMap, setMapFocusOverride } from '@/lib/mapFocus';
import { getHeldPlaceLink, setPlaceLinkHandler, takeHeldPlaceLink } from '@/lib/placeLinks';
import type { HomeStartup } from '@/hooks/useUserLocation';
import { withLocationAnswerLimit, type TrackingStatus } from '@/lib/userLocationTracking';
import { haversine } from '@/lib/distance';
import { getStartupNotificationPlaceId } from '@/lib/push';
import { queryClient } from '@/lib/queryClient';
import { queryKeys } from '@/lib/queryKeys';
import { useNearbyHazards } from '@/hooks/useHazards';
import { HAZARD_MIN_ZOOM } from '@/constants/hazards';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import CategoryFilter from '@/components/map/CategoryFilter';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  placeMarkerImage,
  GENERAL_MARKER_CIRCLE,
  GENERAL_MARKER_FAV,
} from '@/constants/markerImages';
import { findGeneralFavorite, type GeneralFavorite } from '@/lib/api/favorites';
import { useFavoritePlaces } from '@/hooks/useFavorites';
import { useProviderLocationAllowed } from '@/hooks/useProviderLocationAllowed';
import { useAuthStore } from '@/stores/useAuthStore';
import PlaceBottomSheet from '@/components/map/PlaceBottomSheet';
import type { NavTarget } from '@/lib/navigation';
import { IOS_NIGHT_COVER_MS, useFirstFrameCover } from '@/components/map/useFirstFrameCover';
import { usePlaceSheetHandoff } from '@/components/map/usePlaceSheetHandoff';
import MapOverlayLayer from '@/components/map/MapOverlayLayer';
import GasStationMarker from '@/components/map/GasStationMarker';
import GasStationCard from '@/components/map/GasStationCard';
import WeatherFab from '@/components/map/WeatherFab';
import MapControlButton from '@/components/map/MapControlButton';
import WeatherSheet from '@/components/map/WeatherSheet';
import * as Location from 'expo-location';

import TempPlaceSheet, { type TempPlace } from '@/components/map/TempPlaceSheet';
import { useGeneralPlace } from '@/hooks/useGeneralPlace';
import PlaceMarkerTransition, { SelectedPoiMarker } from '@/components/map/PlaceMarkerTransition';
import { MarkerAppearContext, useMarkerAppearScope } from '@/components/map/markerAppear';
import HazardMarker from '@/components/map/HazardMarker';
import HazardSheet from '@/components/map/HazardSheet';
import { coordToAddress } from '@/lib/api/kakaoLocal';
import { resolveSymbolPlace } from '@/lib/symbolPlace';
import { findPlaceAtMapSymbol, findRegisteredPlace } from '@/lib/searchMatching';
import SearchEntry from '@/components/search/SearchEntry';
import { ANDROID_TOP_CONTROL_GAP, HEADER_CONTROL_SIZE, IOS_SEARCH_BAR, SEARCH_BAR_SIDE } from '@/components/navigation/headerSpacing';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import type { Href } from 'expo-router';
import { useIsFocused, type ParamListBase } from 'expo-router/react-navigation';
import type { NativeStackNavigationProp } from 'expo-router';
import { MapLocationTracking, TrackedUserLocationMarker } from '@/components/map/TrackedUserLocationMarker';
import FavoritePlaceMarkers from '@/components/map/FavoritePlaceMarkers';
import RegisteredPlaceMarkers, {
  PLACE_MARKER_GLOBAL_Z_INDEX,
  markerCaption,
  markerCaptionColors,
} from '@/components/map/RegisteredPlaceMarkers';
import { toast } from '@/lib/toast';
import { useSharedGeneralPlaces } from '@/hooks/useCommunityPlaceSignals';
import { usePlaceOperationalStatuses } from '@/hooks/usePlaceOperationalStatus';
import type { Place, PlaceOperationalStatus, RoadHazard } from '@/types';
import GlassButton from '@/components/ui/GlassButton';
import {
  getLastMapCamera,
  setMainMapFocused,
  setLastMapCamera,
  type MapCameraSnapshot,
} from '@/lib/mapCamera';

const MAP_LOGO_MARGIN = { left: 8, right: 0, top: 0, bottom: 0 };
const HIDDEN_MAP_LOCATION_OVERLAY = { isVisible: false };
const EMPTY_MARKER_LIST: never[] = [];
const EMPTY_OPERATIONAL_STATUSES: Record<string, PlaceOperationalStatus> = {};
// 이 시간 안에 정확한 위치가 없으면 휴대폰이 기억하는 오래된 위치에서라도 시작한다.
const HOME_LOCATION_WAIT_MS = 750;
// 기억하는 위치도 없을 때의 상한. 더 기다리게 하면 앱이 멈춘 것처럼 보인다. 권한 거절·위치 꺼짐은 기다리지 않는다.
const HOME_LOCATION_LIMIT_MS = 3000;
// 첫 위치를 바로잡을 때 이만큼은 그대로 두고(오차), 화면을 벗어날 거리면 지나가는 모습 없이 바로 옮긴다.
const HOME_CENTER_TOLERANCE_M = 50;
const HOME_CENTER_GLIDE_M = 3000;
// 장소 링크·알림으로 앱을 켰을 때 그 자리에서 지도를 시작하려고 좌표를 기다리는 한도.
const STARTUP_PLACE_WAIT_MS = 1200;

const MAP_RENDER_EVENT_BRIDGE_VERSION = 55;
const MAP_RESTORE_FALLBACK_MS = 1800;
// Android 화면 전환(최대 약 0.4초)이 끝나고도 나타남 이벤트가 없을 때만 쓴다.
const ROOT_APPEAR_FALLBACK_MS = 700;
const MAP_RESTORE_FADE = FadeOut.duration(160).reduceMotion(ReduceMotion.System);

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// 장소 선택 시 상세 시트가 마커를 가리지 않도록 카메라 중심을 남쪽으로 내려
// 마커를 화면 중심보다 위에 둔다. 등록·일반 장소가 같은 보정을 사용하며,
// 웹 메르카토르 근사로 화면 높이 비율을 위도 차이로 바꾼다.
function sheetLatOffset(zoom: number, screenHeightDp: number, lat: number): number {
  const latSpan =
    (screenHeightDp / (256 * Math.pow(2, zoom))) * 360 * Math.cos((lat * Math.PI) / 180);
  return latSpan * 0.05;
}

// overlay: 스택 위에 오버레이로 떴을 때(place-preview) — 뒤로가기 버튼이 붙고,
// 닫으면 이전 화면(경로 미리보기 등)으로 돌아간다. 탭에서는 false.
export default function MapHome({ overlay = false, suspendMap = false, onDestination }: {
  overlay?: boolean;
  suspendMap?: boolean;
  onDestination?: (target: NavTarget) => void;
}) {
  // 초기 카메라용 좌표 — 딥링크 처리(useMapDeepLinks)와 별개로 첫 프레임에 필요
  const overlayParams = useLocalSearchParams<{
    lat?: string;
    lng?: string;
    kakaoLat?: string;
    kakaoLng?: string;
    focusPlaceId?: string;
    reportPlaceId?: string;
    focusTs?: string;
    detailExpanded?: string;
    kakaoName?: string;
  }>();
  const clearedFocusRef = useRef<string | null>(null);
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  // 마커와 시트는 같은 선택을 본다. 따로 두면 시트가 없는데 마커만 선택된 채 남는다.
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const selectedPlaceId = selectedPlace?.id ?? null;
  const previousSelectedPlaceId = useRef(selectedPlaceId);
  // 모프 이미지가 없는 등록 장소를 연속 선택할 때는 아이콘을 같은 렌더에서 교체한다.
  const swapFromPlaceId = Platform.OS === 'android' && selectedPlaceId !== null &&
    selectedPlaceId !== previousSelectedPlaceId.current ? previousSelectedPlaceId.current ?? undefined : undefined;
  useLayoutEffect(() => { previousSelectedPlaceId.current = selectedPlaceId; }, [selectedPlaceId]);
  const activeFilter = useMapStore((state) => state.activeFilter);
  const premiumGasOnly = useMapStore((state) => state.premiumGasOnly);
  const showRiderShares = useMapStore((state) => state.showRiderShares);
  const isMapFocused = useIsFocused();
  const rootNavigation = useNavigation<NativeStackNavigationProp<ParamListBase>>('/');

  useEffect(() => {
    if (overlay) return;
    setMainMapFocused(isMapFocused);
    return () => setMainMapFocused(false);
  }, [overlay, isMapFocused]);

  // 켜진 앱에서 받은 공유 링크는 이 지도에서 바로 연다.
  const openPlaceLinkRef = useRef<(placeId: string) => void>(() => {});
  useEffect(() => {
    if (overlay) return;
    setPlaceLinkHandler((placeId) => openPlaceLinkRef.current(placeId));
    return () => setPlaceLinkHandler(null);
  }, [overlay]);

  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [mapViewportHeight, setMapViewportHeight] = useState(screenHeight);
  const [mapCameraAtMount, setMapCameraAtMount] = useState<MapCameraSnapshot | null>(() =>
    overlay ? null : getLastMapCamera(),
  );
  // 콜드 스타트의 장소 링크·알림. undefined는 좌표 대기, null은 대상이 없거나 제때 받지 못한 상태다.
  const [startupPlaceId] = useState(() =>
    overlay || mapCameraAtMount ? null : overlayParams.focusPlaceId ?? getHeldPlaceLink() ?? getStartupNotificationPlaceId());
  const [startupPlace, setStartupPlace] = useState<Place | null | undefined>(() => startupPlaceId ? undefined : null);
  useEffect(() => {
    if (!startupPlaceId) return;
    const settle = (place: Place | null) => setStartupPlace((current) => current === undefined ? place : current);
    const timer = setTimeout(() => settle(null), STARTUP_PLACE_WAIT_MS);
    queryClient.ensureQueryData({
      queryKey: queryKeys.places.detail(startupPlaceId), queryFn: () => fetchPlaceById(startupPlaceId),
    }).then(settle, () => settle(null));
    return () => clearTimeout(timer);
  }, [startupPlaceId]);
  const hasPlaceTarget = !!(overlayParams.focusPlaceId || overlayParams.kakaoLat || startupPlaceId);
  const [initialUserLocation, setInitialUserLocation] = useState(() => {
    const location = useMapStore.getState().userLocation;
    if (location || overlay || mapCameraAtMount || hasPlaceTarget || !isMapFocused
      || !rootNavigation.isFocused() || !providerLocationAllowed('naver')) return location;
    // undefined는 첫 좌표 대기, null은 기본 카메라로 시작할 상태다.
    return undefined;
  });
  const startupFallbackRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const startupWaitedRef = useRef(false);
  const homeStartup = useMemo<HomeStartup>(() => {
    const release = () => setInitialUserLocation((initial) => initial === undefined ? startupFallbackRef.current : initial);
    return {
      release,
      fallback: (location) => {
        startupFallbackRef.current = location;
        if (startupWaitedRef.current) release();
      },
    };
  }, []);
  useEffect(() => {
    if (initialUserLocation !== undefined) return;
    if (!isMapFocused || hasPlaceTarget || !rootNavigation.isFocused()) {
      homeStartup.release();
      return;
    }
    const acceptPosition = ({ userLocation }: ReturnType<typeof useMapStore.getState>) => {
      if (!userLocation || !rootNavigation.isFocused() || !providerLocationAllowed('naver')) return;
      setInitialUserLocation((initial) => initial === undefined ? userLocation : initial);
    };
    const unsubscribe = useMapStore.subscribe(acceptPosition);
    acceptPosition(useMapStore.getState());
    const wait = setTimeout(() => {
      startupWaitedRef.current = true;
      if (startupFallbackRef.current) homeStartup.release();
    }, HOME_LOCATION_WAIT_MS);
    const limit = setTimeout(homeStartup.release, HOME_LOCATION_LIMIT_MS);
    return () => { unsubscribe(); clearTimeout(wait); clearTimeout(limit); };
  }, [initialUserLocation, isMapFocused, hasPlaceTarget, rootNavigation, homeStartup]);
  const [mapCenter, setMapCenter] = useState<MapCenter | null>(() => {
    const camera = mapCameraAtMount;
    return camera
      ? { latitude: camera.latitude, longitude: camera.longitude, zoom: camera.zoom }
      : null;
  });
  const mapRef = useRef<NaverMapViewRef>(null);
  const markerMotion = useMapMarkerMotion(mapRef);
  const markerAppear = useMarkerAppearScope(suspendMap);
  // 'once'는 끊긴 추적을 내 위치 버튼으로 되살렸을 때 새 위치로 한 번만 맞춘다.
  const followingRef = useRef<boolean | 'once'>(false);
  const trackingStatusRef = useRef<TrackingStatus>('starting');
  const handledFocusTransitionRef = useRef<string | null>(null);
  const isMapFocusedRef = useRef(isMapFocused);
  isMapFocusedRef.current = isMapFocused;
  const waitForRootAppearRef = useRef(!rootNavigation.isFocused());
  const firstRevealFrameRef = useRef<number | null>(null);
  const secondRevealFrameRef = useRef<number | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [restoringMap, setRestoringMap] = useState(false);
  // 홈은 앱을 켠 뒤 처음 한 번, 장소 미리보기 지도는 열 때마다 덮는다(Android, iOS는 야간만).
  const { mapMounted, cover } = useFirstFrameCover({
    mapReady, backgroundColor: colors.background, waitForTransition: overlay,
    iosCoverMs: colorScheme === 'dark' ? IOS_NIGHT_COVER_MS : 0,
    paused: initialUserLocation === undefined || startupPlace === undefined,
  });
  const [mapPresentationReady, setMapPresentationReady] = useState(false);
  // 지도가 없을 때 받아 맡아 둔 공유 링크를 지도가 나타난 뒤 연다.
  useEffect(() => {
    if (overlay || !mapPresentationReady) return;
    const placeId = takeHeldPlaceLink();
    if (placeId) focusPlaceOnMap(placeId, { source: 'share' });
  }, [overlay, mapPresentationReady]);
  const didCenterOnUserRef = useRef(false);
  const [locationRetry, setLocationRetry] = useState(0);
  useLayoutEffect(() => {
    if (!suspendMap) return;
    setMapReady(false);
    setRestoringMap(true);
    setMapCameraAtMount(getLastMapCamera());
  }, [suspendMap]);
  useEffect(() => {
    if (suspendMap || !restoringMap) return;
    // 타일 요청이 실패해도 지도의 조작을 가리지 않는다.
    const timeout = setTimeout(() => setRestoringMap(false), MAP_RESTORE_FALLBACK_MS);
    return () => clearTimeout(timeout);
  }, [suspendMap, restoringMap]);
  const pendingGuideReturn = useGuideSession((s) => s.preview?.returnPending ? s.preview.snapshot.token : null);
  const [guideReturnAttempt, setGuideReturnAttempt] = useState(0);
  const [guideReturnFailed, setGuideReturnFailed] = useState(false);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setGuideReturnAttempt((attempt) => attempt + 1);
    });
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (overlay || !isMapFocused || !mapPresentationReady || pendingGuideReturn == null) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const restore = async (attempt: number) => {
      if (cancelled || useGuideSession.getState().preview?.snapshot.token !== pendingGuideReturn) return;
      let restored = false;
      try { restored = await KakaoNavi.returnToGuide(pendingGuideReturn); } catch {}
      if (cancelled) return;
      if (restored) {
        setGuideReturnFailed(false);
        if (useGuideSession.getState().preview?.snapshot.token === pendingGuideReturn) useGuideSession.getState().setPreview(null);
      } else if (attempt < 4) retry = setTimeout(() => void restore(attempt + 1), 500);
      else setGuideReturnFailed(true);
    };
    void restore(0);
    return () => { cancelled = true; if (retry) clearTimeout(retry); };
  }, [overlay, isMapFocused, mapPresentationReady, pendingGuideReturn, guideReturnAttempt]);

  const cancelRevealFrames = useCallback(() => {
    if (firstRevealFrameRef.current !== null) {
      cancelAnimationFrame(firstRevealFrameRef.current);
      firstRevealFrameRef.current = null;
    }
    if (secondRevealFrameRef.current !== null) {
      cancelAnimationFrame(secondRevealFrameRef.current);
      secondRevealFrameRef.current = null;
    }
  }, []);

  const revealMapAfterPaint = useCallback(() => {
    cancelRevealFrames();
    firstRevealFrameRef.current = requestAnimationFrame(() => {
      firstRevealFrameRef.current = null;
      secondRevealFrameRef.current = requestAnimationFrame(() => {
        secondRevealFrameRef.current = null;
        // 전환 직후 다른 화면이 다시 올라왔으면 목적지 이동을 시작하지 않는다.
        if (rootNavigation.isFocused() && isMapFocusedRef.current) {
          setMapPresentationReady(true);
        }
      });
    });
  }, [cancelRevealFrames, rootNavigation]);

  useEffect(() => {
    if (overlay) return;

    // 루트 화면이 가려진 동안에도 살아 있는 리스너다. isFocused는 팝 전환
    // 시작부터 true가 되므로, 실제 화면 노출 완료는 transitionEnd로 판정한다.
    const unsubscribeBlur = rootNavigation.addListener('blur', () => {
      waitForRootAppearRef.current = true;
      cancelRevealFrames();
      setMapPresentationReady(false);
      homeStartup.release();
    });
    const unsubscribeTransitionEnd = rootNavigation.addListener('transitionEnd', (event) => {
      if (event.data.closing || !waitForRootAppearRef.current) return;
      waitForRootAppearRef.current = false;
      // onAppear 뒤에도 직전 지도 한 프레임이 실제 합성된 다음 이동한다.
      revealMapAfterPaint();
    });

    return () => {
      unsubscribeBlur();
      unsubscribeTransitionEnd();
      cancelRevealFrames();
    };
  }, [overlay, rootNavigation, cancelRevealFrames, revealMapAfterPaint, homeStartup]);

  useEffect(() => {
    if (overlay) return;
    if (!isMapFocused) {
      cancelRevealFrames();
      setMapPresentationReady(false);
      // 다른 탭으로 이동한 경우 루트 stack은 계속 보인다. 지도 탭 복귀에는
      // native-stack transitionEnd가 없으므로 focus 뒤 두 프레임만 기다린다.
      if (rootNavigation.isFocused()) waitForRootAppearRef.current = false;
      return;
    }
    if (!waitForRootAppearRef.current) {
      revealMapAfterPaint();
      return;
    }
    if (Platform.OS !== 'android') return;
    // 안내 화면이 덮은 채 미리보기를 올리면 지도에 사라짐 이벤트가 가지 않고, 그러면
    // react-native-screens 가 다음 나타남도 보내지 않아 transitionEnd 를 영영 못 받는다(NAV-190).
    const fallback = setTimeout(() => {
      if (!waitForRootAppearRef.current) return;
      waitForRootAppearRef.current = false;
      revealMapAfterPaint();
    }, ROOT_APPEAR_FALLBACK_MS);
    return () => clearTimeout(fallback);
  }, [overlay, isMapFocused, rootNavigation, cancelRevealFrames, revealMapAfterPaint]);

  useEffect(() => {
    const focusTs = overlayParams.focusTs;
    if (overlay || !isMapFocused || !focusTs) return;
    if (handledFocusTransitionRef.current === focusTs) return;
    handledFocusTransitionRef.current = focusTs;
    // 검색에서 돌아온 첫 effect에서 따라가기를 먼저 끈다. 등록 장소 조회가
    // 비동기로 끝나기 전 사용자 위치 effect가 카메라를 가로채는 것을 막는다.
    followingRef.current = false;
  }, [overlay, isMapFocused, overlayParams.focusTs]);

  const persistSettledCamera = useCallback(
    (camera: MapCameraSnapshot, region?: NonNullable<MapCenter['region']>) => {
      if (!overlay) {
        setLastMapCamera(camera);
      }
      // 카메라 정착 뒤 상세 첫 표시를 지도 범위 갱신보다 먼저 처리한다.
      startTransition(() => setMapCenter({
        latitude: camera.latitude,
        longitude: camera.longitude,
        zoom: camera.zoom,
        region,
      }));
      // 검색의 "지금 보는 지역" 기준점은 이동이 끝났을 때만 갱신한다.
      useMapStore.getState().setMapCenter({
        latitude: camera.latitude,
        longitude: camera.longitude,
      });
    },
    [overlay],
  );

  // 주유소 필터는 DB 대신 오피넷 실시간 유가 레이어를 켠다 — 상태 일체는 훅이 맡는다
  const gasMode = activeFilter === 'gas_station';
  const gasAllowed = useProviderLocationAllowed('opinet');
  const weatherAllowed = useProviderLocationAllowed('kma');
  const gasLocationBlocked = gasMode && !gasAllowed;
  const openLocationSettings = () => router.push('/location-privacy' as Href);
  const {
    stations,
    cheapestId,
    gasFetching,
    gasError,
    showGasRefresh,
    selectedStation,
    setSelectedStation,
    refreshHere: refreshGasHere,
  } = useGasLayer({ active: gasMode && gasAllowed, prod: premiumGasOnly ? 'B034' : 'B027', mapCenter, mapReady, screenWidth, screenHeight });

  const { data: supabasePlaces } = usePlaces(activeFilter, !gasMode && !showRiderShares);
  const { data: operationalStatuses = EMPTY_OPERATIONAL_STATUSES } = usePlaceOperationalStatuses(isMapFocused);
  const selectedPlaceClosed = !!selectedPlace && operationalStatuses[selectedPlace.id] === 'temporarily_closed';
  const { data: sharedGeneralPlaces = EMPTY_MARKER_LIST } = useSharedGeneralPlaces(
    mapCenter,
    showRiderShares,
  );
  const { data: hazards = EMPTY_MARKER_LIST } = useNearbyHazards(mapCenter);
  const [selectedHazard, setSelectedHazard] = useState<RoadHazard | null>(null);

  // 라이딩 날씨 — 내 위치 우선, 없으면 지도 중심 기준
  const weatherLat = useMapStore((state) => weatherGridCoordinate(state.userLocation?.latitude)) ?? mapCenter?.latitude;
  const weatherLng = useMapStore((state) => weatherGridCoordinate(state.userLocation?.longitude)) ?? mapCenter?.longitude;
  const { data: weatherData, isError: weatherFailed, isFetching: weatherFetching, refetch: refetchWeather } = useWeather(
    weatherAllowed ? weatherLat : null,
    weatherAllowed ? weatherLng : null,
  );
  const weather = weatherAllowed ? weatherData : undefined;
  const [weatherOpen, setWeatherOpen] = useState(false);

  // 시트를 여는 순간엔 캐시 신선도와 무관하게 서버에 재확인한다 — 발표분이 바뀌었으면
  // 즉시 반영되고, 같으면 EF 캐시가 같은 값을 돌려주므로 비용도 없다
  useEffect(() => {
    if (!weatherAllowed) setWeatherOpen(false);
    else if (weatherOpen) void refetchWeather();
  }, [weatherAllowed, weatherOpen, refetchWeather]);

  // 위치 갱신은 카메라 명령만 전달한다. 지도 본문은 날씨 격자가 바뀔 때만 갱신한다.
  useEffect(() => {
    if (!isMapFocused || !mapReady) return;
    const syncCameraToLocation = (userLocation: ReturnType<typeof useMapStore.getState>['userLocation']) => {
      if (!isMapFocusedRef.current || !userLocation) return;
      if (!overlay && !didCenterOnUserRef.current) {
        // 가려진 지도는 카메라 명령을 버린다. 화면에 나타난 뒤 맞춘다.
        if (!mapPresentationReady) return;
        // 복원 카메라와 콜드 스타트 딥링크가 최초 위치보다 우선한다.
        if (!mapCameraAtMount && !hasPlaceTarget) {
          const moved = initialUserLocation ? haversine(initialUserLocation, userLocation) : Infinity;
          // 첫 지도를 연 위치 그대로다. 정확한 위치가 오면 한 번 더 맞춘다.
          if (moved === 0) return;
          didCenterOnUserRef.current = true;
          if (moved > HOME_CENTER_TOLERANCE_M) {
            const glide = moved <= HOME_CENTER_GLIDE_M;
            mapRef.current?.animateCameraTo({
              ...userLocation, zoom: DEFAULT_ZOOM, duration: glide ? 320 : 0, easing: glide ? 'EaseOut' : undefined,
            });
          }
          return;
        }
        didCenterOnUserRef.current = true;
      }
      if (followingRef.current) {
        mapRef.current?.animateCameraTo({ ...userLocation, duration: 600 });
        // 다시 이어지기 전에 먼저 온 캐시 위치로는 끝내지 않는다.
        if (followingRef.current === 'once' && trackingStatusRef.current === 'live') followingRef.current = false;
      }
    };

    syncCameraToLocation(useMapStore.getState().userLocation);
    return useMapStore.subscribe((state, previous) => {
      if (state.userLocation !== previous.userLocation) syncCameraToLocation(state.userLocation);
    });
  }, [isMapFocused, mapReady, overlay, mapCameraAtMount, hasPlaceTarget, initialUserLocation, mapPresentationReady]);

  // 즐겨찾기 지도 표시 — 켜면 뷰포트·필터와 무관하게 즐겨찾기가 별 마커로 보인다.
  // 일반 장소보다 높은 우선순위의 개별 마커로 그려 탭·선택 강조를 유지한다.
  const favoritesSelected = useMapStore((s) => s.showFavorites);
  const toggleShowFavorites = useMapStore((s) => s.toggleShowFavorites);
  const user = useAuthStore((s) => s.user);
  const showFavorites = !!user && favoritesSelected === true;
  const { data: favoritePlaces } = useFavoritePlaces(showFavorites);
  const favIds = useMemo(
    () => new Set((favoritePlaces?.places ?? []).map((p) => p.id)),
    [favoritePlaces],
  );

  // 즐겨찾기는 이름 캡션과 함께 개별 마커로 항상 보인다(네이버 지도식).
  // 뷰포트 목록과 겹치면 일반 마커 쪽에서는 제외한다.
  const basePlaces = gasMode || showRiderShares ? EMPTY_MARKER_LIST : (supabasePlaces ?? EMPTY_MARKER_LIST);
  const places = useMemo(
    () => (showFavorites ? basePlaces.filter((p) => !favIds.has(p.id)) : basePlaces),
    [basePlaces, showFavorites, favIds],
  );
  const isInsideMarkerWindow = useMemo(() => mapRenderWindowContains(mapCenter), [mapCenter]);
  const windowedPlaces = useMemo(
    () => places.filter(isInsideMarkerWindow),
    [places, isInsideMarkerWindow],
  );
  const windowedFavoritePlaces = useMemo(
    () =>
      (favoritePlaces?.places ?? []).filter(isInsideMarkerWindow),
    [favoritePlaces, isInsideMarkerWindow],
  );
  const windowedGeneralFavorites = useMemo(
    () =>
      (favoritePlaces?.general ?? []).filter(isInsideMarkerWindow),
    [favoritePlaces, isInsideMarkerWindow],
  );
  const windowedSharedGeneralPlaces = useMemo(
    () =>
      sharedGeneralPlaces.filter(isInsideMarkerWindow),
    [sharedGeneralPlaces, isInsideMarkerWindow],
  );
  const windowedHazards = useMemo(
    () =>
      (mapCenter?.zoom ?? 0) >= HAZARD_MIN_ZOOM
        ? hazards.filter(isInsideMarkerWindow)
        : [],
    [hazards, mapCenter?.zoom, isInsideMarkerWindow],
  );

  const handleSearchSelect = useCallback(
    (place: Place) => {
      // 따라가기가 켜져 있으면 다음 위치 갱신이 카메라를 도로 내 위치로 끌고
      // 간다 — 장소를 보러 가는 순간 풀어야 한다(안내 종료 직후 검색에서 실증)
      followingRef.current = false;
      setSelectedPlace(place);
      mapRef.current?.animateCameraTo({
        latitude: place.latitude - sheetLatOffset(15, mapViewportHeight, place.latitude),
        longitude: place.longitude,
        zoom: 15,
        // 직전 지도에서 바로 팬·줌한다. Fly는 먼 거리에서 전국 단위까지
        // 축소하는 중간 프레임을 만들므로 검색 장소 포커스에는 사용하지 않는다.
        duration: 500,
        easing: 'EaseOut',
      });
    },
    [mapViewportHeight]
  );

  const handleSearchPointSelect = useCallback(
    (place: TempPlace) => {
      followingRef.current = false;
      mapRef.current?.animateCameraTo({
        latitude: place.latitude - sheetLatOffset(15, mapViewportHeight, place.latitude),
        longitude: place.longitude,
        zoom: 15,
        // 등록 장소와 같은 가시 영역 위치로 직접 팬·줌한다.
        duration: 500,
        easing: 'EaseOut',
      });
    },
    [mapViewportHeight],
  );

  const openInstantlyRef = useRef(false);
  // 라우트 파라미터(검색·푸시·내 리뷰·카카오 일반 장소) 진입 처리
  const {
    tempPlace,
    setTempPlace,
    highlightReview,
    setHighlightReview,
  } = useMapDeepLinks({
    mapReady,
    isMapFocused,
    isMapPresented: overlay || mapPresentationReady,
    onFollow: () => {
      if (!locationUseAllowed()) return;
      didCenterOnUserRef.current = true;
      followingRef.current = true;
      // 안내 중엔 위치 구독이 멈춰 스토어가 출발지에 얼어 있다 — 스토어를
      // 그대로 쓰면(handleMyLocation) 카메라가 출발지로 되돌아갔다가 구독
      // 재개 후에야 현재 위치로 끌려온다(실주행 증상). KNSDK 가 주행 내내
      // 갱신해 둔 시스템 캐시로 마커와 카메라를 한 번에 되돌린다.
      void withLocationUse('map','device',() => Location.getLastKnownPositionAsync()).then((pos) => {
        // 조회를 기다리는 사이 장소 포커스가 들어오면 따라가기가 해제된다.
        // 오래된 위치 응답이 목적지 이동을 다시 내 위치로 덮지 않게 한다.
        if (!pos || !followingRef.current) return;
        const coords = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        // 캐시 위치는 즉시 적용한다. 저장 과정에서 별도의 따라가기 애니메이션을 시작하지 않는다.
        followingRef.current = false;
        useMapStore.getState().setUserLocation(coords);
        followingRef.current = true;
        mapRef.current?.animateCameraTo({ ...coords, duration: 0 });
      }).catch(() => { followingRef.current = false; });
    },
    onSelectPlace: handleSearchSelect,
    onSelectPoint: handleSearchPointSelect,
    onInstantOpen: () => { openInstantlyRef.current = true; },
    clearSelection: () => {
      followingRef.current = false;
      setSelectedPlace(null);
      setSelectedStation(null);
    },
  });

  const handleMarkerPress = useCallback(
    (place: Place) => {
      didCenterOnUserRef.current = true;
      followingRef.current = false;
      track.placeViewed({ place_id: place.id, category: place.category, source: 'map_marker' });
      setHighlightReview(null);
      setTempPlace(null);
      setSelectedPlace(place);
    },
    [setHighlightReview, setTempPlace]
  );

  const selectedGeneralPlace = useGeneralPlace(tempPlace);
  const promotedPlace = usePlace(selectedGeneralPlace.data?.promotedPlaceId ?? null);
  useEffect(() => {
    if (isMapFocused && tempPlace) void selectedGeneralPlace.refetch();
  }, [isMapFocused, tempPlace, selectedGeneralPlace.refetch]);
  useEffect(() => {
    if (isMapFocused && tempPlace && highlightReview?.kind !== 'general' && promotedPlace.data && promotedPlace.data.id === selectedGeneralPlace.data?.promotedPlaceId) {
      setTempPlace(null);
      setSelectedPlace(promotedPlace.data);
    }
  }, [isMapFocused, tempPlace, highlightReview?.kind, promotedPlace.data, selectedGeneralPlace.data?.promotedPlaceId, setTempPlace]);

  const handleTempPlaceSelect = useCallback(
    (place: TempPlace) => {
      didCenterOnUserRef.current = true;
      followingRef.current = false;
      setSelectedPlace(null);
      setSelectedStation(null);
      setHighlightReview(null);
      setTempPlace(place);
    },
    [
      setSelectedStation,
      setHighlightReview,
      setTempPlace,
    ],
  );

  const handleGeneralFavoritePress = ({ name, address, latitude, longitude, phone, providerId, placeUrl, generalPlaceId }: GeneralFavorite) =>
    handleTempPlaceSelect({ name, address, latitude, longitude, phone, providerId, placeUrl, generalPlaceId });

  // 지금 고른 임시 장소가 즐겨찾기해 둔 일반 장소인지 — 마커를 핀으로 바꿀지 가른다
  const selectedGeneralFav = useMemo(
    () => (tempPlace ? findGeneralFavorite(favoritePlaces?.general ?? [], tempPlace) : undefined),
    [tempPlace, favoritePlaces],
  );
  const selectedRegisteredInLayer = !!selectedPlace && (
    windowedPlaces.some((place) => place.id === selectedPlace.id) ||
    (showFavorites && windowedFavoritePlaces.some((place) => place.id === selectedPlace.id))
  );
  const selectedFavoriteInLayer = showFavorites && !!selectedGeneralFav &&
    windowedGeneralFavorites.some((place) => place.id === selectedGeneralFav.id);
  const visibleSharedPlaces = useMemo(() => showRiderShares ? windowedSharedGeneralPlaces.filter((shared) =>
    !showFavorites || !findGeneralFavorite(favoritePlaces?.general ?? [], { ...shared, generalPlaceId: shared.id,
      providerId: shared.provider === 'kakao' ? shared.providerId : undefined }),
  ) : [], [showRiderShares, windowedSharedGeneralPlaces, showFavorites, favoritePlaces]);
  const selectedSharedId = tempPlace && !selectedFavoriteInLayer
    ? visibleSharedPlaces.find((shared) => Math.abs(shared.latitude - tempPlace.latitude) < 1e-5 &&
      Math.abs(shared.longitude - tempPlace.longitude) < 1e-5)?.id
    : undefined;

  const handleBottomSheetClose = useCallback(() => {
    setSelectedPlace(null);
    setTempPlace(null);
    setHighlightReview(null);
  }, [setTempPlace, setHighlightReview]);

  // 상세만 보러 연 화면은 시트가 다 내려간 뒤 이전 화면으로 돌아간다. 그 밖의 지도는 닫기를 누르면 핀부터 푼다.
  const detailOnly = overlay && overlayParams.detailExpanded === '1';
  const closePlaceDetail = detailOnly
    ? () => {
        handleBottomSheetClose();
        if (isMapFocused && router.canGoBack()) router.back();
      }
    : handleBottomSheetClose;

  const selectedPlaceQuery = usePlace(selectedPlace?.id ?? null);
  useEffect(() => {
    if (!selectedPlace || !selectedPlaceQuery.isSuccess) return;
    const latest = selectedPlaceQuery.data;
    if (latest === null) handleBottomSheetClose();
    else if (latest && latest.id === selectedPlace.id && latest !== selectedPlace) {
      setSelectedPlace(latest);
    }
  }, [selectedPlace, selectedPlaceQuery.data, selectedPlaceQuery.isSuccess, handleBottomSheetClose]);

  // 다른 화면에서 링크·검색·알림으로 새 장소를 열며 돌아오면, 전환을 기다리는 동안 이전 장소의 시트를 먼저 보이지 않는다.
  // 화면에 그려지기 전에 치우고, 같은 장소면 그대로 둔다(SHARE-004).
  const [droppingStale, setDroppingStale] = useState(false);
  useLayoutEffect(() => {
    const { focusTs, focusPlaceId, kakaoName, kakaoLat } = overlayParams;
    if (overlay || !isMapFocused || !focusTs || clearedFocusRef.current === focusTs) return;
    clearedFocusRef.current = focusTs;
    if (mapPresentationReady || (!focusPlaceId && !kakaoName)) return;
    const same = focusPlaceId ? selectedPlace?.id === focusPlaceId
      : tempPlace?.name === kakaoName && tempPlace?.latitude === Number(kakaoLat);
    if ((!selectedPlace && !tempPlace) || same) return;
    setDroppingStale(true);
    handleBottomSheetClose();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 새 요청이 온 순간의 선택만 본다
  }, [overlay, isMapFocused, overlayParams.focusTs]);
  // 링크는 지도가 보이는 중에도 받는 즉시 이전 장소를 치운다. 새 장소를 조회하고 시트를 바꾸는 동안 남아 보였다.
  openPlaceLinkRef.current = (placeId) => {
    if (tempPlace || (selectedPlace && selectedPlace.id !== placeId)) {
      setDroppingStale(true);
      handleBottomSheetClose();
    }
    focusPlaceOnMap(placeId, { source: 'share' });
  };
  const placeDetailOpen = selectedPlace !== null || tempPlace !== null;
  useEffect(() => { if (placeDetailOpen) setDroppingStale(false); }, [placeDetailOpen]);
  const sheetHandoff = usePlaceSheetHandoff(placeDetailOpen, openInstantlyRef);

  // 지도 위 바텀시트는 한 번에 하나만 연다. 장소가 외부 딥링크 등 어느 경로로
  // 선택되더라도 열려 있던 날씨가 닫혀, 장소를 닫을 때 다시 나타나지 않게 한다.
  useEffect(() => {
    if (placeDetailOpen && weatherOpen) setWeatherOpen(false);
  }, [placeDetailOpen, weatherOpen]);

  // 주유소 카드도 어느 경로로 장소가 열리든 닫는다. 두면 상세 뒤에 숨었다가 상세를 닫을 때 다시 나타난다.
  const stationOpen = selectedStation !== null;
  useEffect(() => {
    if (placeDetailOpen && stationOpen) setSelectedStation(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 선택 함수는 렌더마다 새로 만들어진다
  }, [placeDetailOpen, stationOpen]);

  const handleWeatherPress = () => {
    if (weatherOpen) {
      setWeatherOpen(false);
      return;
    }
    if (placeDetailOpen) handleBottomSheetClose();
    setWeatherOpen(true);
  };

  const handleMapTap = () => {
    Keyboard.dismiss();
    // 1단계: 열려 있는 카드·시트가 있으면 닫기만 한다 (지도 앱 관례)
    if (selectedPlace || selectedStation || tempPlace) {
      if (selectedPlace) handleBottomSheetClose();
      if (selectedStation) setSelectedStation(null);
      if (tempPlace) handleBottomSheetClose();
      return;
    }
    // 빈 지도를 탭하는 것으로는 아무것도 고르지 않는다. 예전엔 그 좌표를
    // 역지오코딩해 "선택한 위치" 카드를 띄웠는데, 도로에 붙지 않은 점이라
    // 길안내가 대개 실패한다(카카오가 `Not found origin link` 로 거절 — 실측).
    // 고르는 건 지도 심벌·등록 장소 마커·검색 결과에서만 일어난다.
  };

  // 네이버 지도가 그린 심벌(장소 아이콘·이름)을 탭 — 패치된 네이티브 이벤트라
  // 이름·좌표가 정확하다. 주소만 역지오코딩으로 뒤에서 채운다.
  const handleSymbolTap = ({
    latitude,
    longitude,
    caption,
  }: {
    latitude: number;
    longitude: number;
    caption: string;
  }) => {
    Keyboard.dismiss();
    // 주유소 모드에선 새 카드를 띄우지 않고 열려 있는 것만 닫는다
    if (gasMode) {
      if (selectedPlace) handleBottomSheetClose();
      if (selectedStation) setSelectedStation(null);
      if (tempPlace) handleBottomSheetClose();
      return;
    }
    const symbol = { latitude, longitude, caption };
    const registered = (showFavorites && findPlaceAtMapSymbol(symbol, windowedFavoritePlaces))
      || findPlaceAtMapSymbol(symbol, windowedPlaces)
      // 경로 미리보기에서 연 지도는 고른 곳이 도착지가 되므로 등록 장소를 일반 장소로 넘기지 않는다.
      || (overlay ? findRegisteredPlace({ ...symbol, name: caption }, windowedPlaces, 0) : undefined);
    if (registered) {
      handleMarkerPress(registered);
      return;
    }
    const favorite = showFavorites && findPlaceAtMapSymbol(symbol, windowedGeneralFavorites);
    if (favorite) {
      handleGeneralFavoritePress(favorite);
      return;
    }
    // 다른 카드·시트가 열려 있어도 닫기 없이 새 심벌로 바로 전환한다 (지도 앱 관례)
    if (selectedPlace) handleBottomSheetClose();
    if (selectedStation) setSelectedStation(null);
    handleTempPlaceSelect({ name: caption, address: '', latitude, longitude, categoryPending: true });
    void coordToAddress(latitude, longitude).then((address) => {
      if (!address) return;
      setTempPlace((prev) =>
        prev && prev.name === caption && prev.latitude === latitude
          ? { ...prev, address }
          : prev,
      );
    });
    void resolveSymbolPlace(caption, latitude, longitude).catch(() => null).then((apply) => {
      setTempPlace((prev) => (prev && prev.name === caption && prev.latitude === latitude
        ? { ...(apply ? apply(prev) : prev), categoryPending: false }
        : prev));
    });
  };

  // 미리보기의 X 가 "맨 지도로 나가기"를 눌렀다 — 남아 있던 시트·카드를 접는다.
  // 오버레이 인스턴스는 곧 언마운트되니 탭 인스턴스만 반응하면 된다.
  const mapResetTs = useMapStore((st) => st.mapResetTs);
  const didMountResetRef = useRef(false);
  useEffect(() => {
    if (!didMountResetRef.current) {
      didMountResetRef.current = true;
      return;
    }
    if (overlay) return;
    handleBottomSheetClose();
    setTempPlace(null);
    setSelectedStation(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapResetTs]);

  // 오버레이로 떠 있는 동안은 "지도에서 보기"류 이동(focusPlaceOnMap)을 탭
  // 전환 대신 이 라우트의 파라미터 갱신으로 돌린다 — 근처 장소를 눌러도
  // 미리보기 스택이 살아 있어야 뒤로 가기가 성립한다.
  useEffect(() => {
    if (!overlay) return;
    setMapFocusOverride((placeId, opts) => {
      router.setParams({
        focusPlaceId: placeId,
        focusTs: String(Date.now()),
        focusReviewId: opts?.reviewId ?? '',
        kakaoName: '',
        kakaoLat: '',
        kakaoLng: '',
      });
    });
    return () => setMapFocusOverride(null);
  }, [overlay]);

  // 떠 있는 탭이 레이아웃을 먹지 않으므로, 탭 위 버튼만 그 높이만큼 올린다.
  // 오버레이 지도에는 탭이 없다.
  const tabOcclusion = useTabOcclusion(!overlay);
  const insets = useSafeAreaInsets();
  const android = Platform.OS === 'android';
  const topControls = android ? insets.top + ANDROID_TOP_CONTROL_GAP : IOS_SEARCH_BAR.top;
  const tabOcclusionSv = useSharedValue(tabOcclusion);
  useEffect(() => { tabOcclusionSv.value = tabOcclusion; }, [tabOcclusion, tabOcclusionSv]);

  // 시트/카드는 내 위치 버튼과 탭 위를 덮는다. 버튼을 따라 올리지 않는다.
  const myLocationFollowStyle = useAnimatedStyle(() => {
    return {
      bottom: 12 + tabOcclusionSv.value,
    };
  });

  const handleMyLocation = async () => {
    if (!locationUseAllowed()) {
      toast.info('위치 이용과 전달에 동의해 주세요');
      router.push('/location-privacy' as Href);
      return;
    }
    const { userLocation } = useMapStore.getState();
    if (!userLocation) {
      try {
        if (!await withLocationAnswerLimit(Location.hasServicesEnabledAsync())) {
          toast.info('휴대폰 위치를 켜 주세요');
          return;
        }
        const permission = await withLocationAnswerLimit(Location.getForegroundPermissionsAsync());
        if (permission.status === 'denied') {
          appAlert('위치 권한을 허용해 주세요', undefined, [
            { text: '설정 열기', onPress: () => { void Linking.openSettings().catch(() => {}); } },
            { text: '취소', style: 'cancel' },
          ]);
          return;
        }
        if (!locationUseAllowed()) return;
        setLocationRetry(previous => previous + 1);
        toast.info('현재 위치를 확인 중이에요');
      } catch {
        toast.info('현재 위치를 찾지 못했어요');
      }
      return;
    }
    if (!mapRef.current) return;

    // 내 위치를 지도 중앙으로 이동(현재 줌 유지)
    didCenterOnUserRef.current = true;
    // 추적이 끊겨 있으면 옛 위치로만 가지 않게 다시 시작한다.
    if (trackingStatusRef.current === 'stalled') {
      if (!followingRef.current) followingRef.current = 'once';
      setLocationRetry(previous => previous + 1);
    }
    mapRef.current.animateCameraTo({
      latitude: userLocation.latitude,
      longitude: userLocation.longitude,
      zoom: mapCenter?.zoom ?? DEFAULT_ZOOM,
      duration: 600,
    });
  };

  // 오버레이는 딥링크 좌표를 이미 안다 — 기본 위치에서 800ms 카메라 이동을
  // 기다리지 말고 처음부터 그 자리에서 뜬다(전환 체감의 대부분이 이 이동이었다)
  const overlayLat = Number((overlayParams.lat ?? overlayParams.kakaoLat) || NaN);
  const overlayLng = Number((overlayParams.lng ?? overlayParams.kakaoLng) || NaN);
  // 콜드 스타트의 장소 링크·알림도 좌표를 제때 받으면 같은 방식으로 시작한다.
  const targetPoint = overlay && Number.isFinite(overlayLat) && Number.isFinite(overlayLng)
    ? { latitude: overlayLat, longitude: overlayLng }
    : startupPlace;
  const targetCamera = targetPoint
    ? {
        // 선택 시 카메라가 앉는 자리와 같은 좌표로 시작해 딥링크의
        // animateCameraTo 가 사실상 제자리걸음이 되게 한다. 등록 여부와
        // 무관하게 상세 시트를 제외한 같은 가시 영역 위치를 쓴다.
        latitude: targetPoint.latitude - sheetLatOffset(15, mapViewportHeight, targetPoint.latitude),
        longitude: targetPoint.longitude,
        zoom: 15,
        tilt: 0,
        bearing: 0,
      }
    : null;
  const initialCamera =
    mapCameraAtMount ??
    targetCamera ?? {
      latitude: initialUserLocation?.latitude ?? DEFAULT_CENTER[1],
      longitude: initialUserLocation?.longitude ?? DEFAULT_CENTER[0],
      zoom: DEFAULT_ZOOM,
      tilt: 0,
      bearing: 0,
    };

  // 검색이나 상세에서 돌아올 때 지도가 다시 그려지는 동안 떠나기 전 그림을 덮는다(Android).
  // 지도에 보이는 선택, 필터, 테마가 달라졌거나 다른 곳으로 이동해 돌아오면 덮지 않는다.
  const returnCoverKey = !android || overlay ? undefined : [
    colorScheme, activeFilter, premiumGasOnly, showRiderShares, showFavorites, selectedPlaceId, selectedStation?.id,
    tempPlace && `${tempPlace.latitude},${tempPlace.longitude}`, overlayParams.focusTs,
  ].join('|');

  // 이름은 줌 8부터 공간이 있을 때 표시한다.
  const PLACE_CAPTION_MIN_ZOOM = 8;

  const weatherAction = (!weatherAllowed || weather || weatherFailed || weatherFetching) && (
    <WeatherFab
      weather={weather}
      onLocationSettings={weatherAllowed ? undefined : openLocationSettings}
      failed={weatherFailed}
      refreshing={weatherFetching}
      onRetry={() => { void refetchWeather(); }}
      open={weatherOpen && !placeDetailOpen}
      onPress={handleWeatherPress}
      top={android ? 0 : undefined}
    />
  );
  // 저장값을 읽은 뒤에 보여, 꺼짐에서 켜짐으로 바뀌는 모습이 시작할 때 보이지 않게 한다.
  const favoritesAction = !!user && favoritesSelected !== null && (
    <MapControlButton homeMap
      accessibilityLabel={showFavorites ? '즐겨찾기 장소 숨기기' : '즐겨찾기 장소 보기'}
      accessibilityRole="button"
      onPress={toggleShowFavorites}
      containerStyle={[styles.favFabPosition, { top: android ? 4 : 162 }]}
      style={styles.favFab}>
      <Ionicons
        name={showFavorites ? 'star' : 'star-outline'}
        size={20}
        color={showFavorites ? '#FACC15' : colors.textSecondary}
      />
    </MapControlButton>
  );

  const mapContent =
    initialUserLocation === undefined || startupPlace === undefined || !mapMounted ? (
      <View style={[styles.map, styles.initialLocationWait, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="small" color={colors.tint} accessibilityLabel={startupPlace === undefined ? '장소 확인 중' : '현재 위치 확인 중'} />
      </View>
    ) : (
      <NaverMapView
        ref={mapRef}
        style={styles.map}
        accessibilityElementsHidden={restoringMap}
        onMapRendered={restoringMap && (KakaoNavi.bridgeVersion ?? 0) >= MAP_RENDER_EVENT_BRIDGE_VERSION
          ? () => setRestoringMap(false)
          : undefined}
        onInitialized={() => {
          setMapReady(true);
          // SDK가 정지된 초기 카메라에 changed 이벤트를 생략해도, 사용자가 본
          // 첫 지도부터 다음 검색의 출발점으로 쓸 수 있게 한다.
          if (!overlay && isMapFocused && !getLastMapCamera()) {
            setLastMapCamera({
              latitude: initialCamera.latitude,
              longitude: initialCamera.longitude,
              zoom: initialCamera.zoom ?? DEFAULT_ZOOM,
              tilt: initialCamera.tilt ?? 0,
              bearing: initialCamera.bearing ?? 0,
            });
          }
        }}
        returnCoverKeyAndroid={returnCoverKey}
        mapType="Basic"
        isNightModeEnabled={colorScheme === 'dark'}
        isShowLocationButton={false}
        logoAlign="BottomLeft"
        logoMargin={Platform.OS === 'android'
          ? { left: ANDROID_TAB_SIDE_INSET, bottom: Math.max(tabOcclusion, insets.bottom) + 8 }
          : { left: 8, right: 0, top: 0, bottom: 0 }}
        // SDK 자체 위치 오버레이 차단 — 커스텀 마커와 별개의 유령 마커가 뜬다.
        // 다른 지도 화면들과 같은 방어인데 여기만 빠져 있었다.
        locationOverlay={HIDDEN_MAP_LOCATION_OVERLAY}
        isShowCompass={false}
        isShowScaleBar={false}
        isShowZoomControls={false}
        initialCamera={initialCamera}
        locale="ko"
        isExtentBoundedInKorea
        onTapMap={handleMapTap}
        onTapSymbol={handleSymbolTap}
        onCameraChanged={(e) => {
          markerMotion.cameraChanged();
          // 드래그하면 따라가기 해제 (프로그램 이동 'Developer' 는 유지)
          if (e.reason === 'Gesture') {
            didCenterOnUserRef.current = true;
            followingRef.current = false;
          }
          // 검색 화면 아래에서 분리된 surface가 내는 카메라 이벤트는 사용자가
          // 마지막으로 본 프레임이 아니다. blur 순간의 스냅샷을 그대로 동결한다.
          if (!isMapFocused) return;
          const camera = {
            latitude: e.latitude,
            longitude: e.longitude,
            zoom: e.zoom ?? DEFAULT_ZOOM,
            tilt: e.tilt ?? 0,
            bearing: e.bearing ?? 0,
          };
          // 복원용 값은 프레임마다 즉시 기록하되 React 상태로 구독하지 않는다.
          // 그래야 검색 버튼을 빠르게 눌러도 마지막 실제 프레임을 잃지 않는다.
          if (!overlay) setLastMapCamera(camera);
        }}
        onCameraIdle={(e) => {
          markerMotion.cameraIdle();
          if (!isMapFocused) return;
          const camera = {
            latitude: e.latitude,
            longitude: e.longitude,
            zoom: e.zoom ?? DEFAULT_ZOOM,
            tilt: e.tilt ?? 0,
            bearing: e.bearing ?? 0,
          };
          persistSettledCamera(camera, e.region);
        }}>
        <TrackedUserLocationMarker isHome={!overlay} />

        {/* 등록 장소는 모든 줌에서 개별 원형 마커로 그린다. 아이콘은 숨기지 않고,
            겹치는 기본 심벌과 장소명 캡션만 SDK가 정리한다. */}
        <RegisteredPlaceMarkers
          places={windowedPlaces}
          selectedPlaceId={selectedPlaceId}
          swapFromPlaceId={swapFromPlaceId}
          morphOnMap
          operationalStatuses={operationalStatuses}
          dark={colorScheme === 'dark'}
          onTap={handleMarkerPress}
        />

        {/* 추천 장소 모드는 일반 추천 장소만 보인다. 카테고리 필터와 배타적이므로
            검증된 등록 장소와 같은 탐색 결과로 섞이지 않는다. */}
        {visibleSharedPlaces.map((shared) => {
          const coordinate = { latitude: shared.latitude, longitude: shared.longitude };
          const selected = selectedSharedId === shared.id;
          const providerId = shared.provider === 'kakao' ? shared.providerId : undefined;
          const favorite = !!findGeneralFavorite(favoritePlaces?.general ?? [], { ...shared, generalPlaceId: shared.id, providerId });
          const caption = { text: shared.name, textSize: 12, ...markerCaptionColors(colorScheme === 'dark') };
          return (
            <PlaceMarkerTransition
              key={`shared-general-${shared.id}`}
              appearId={`shared-general-${shared.id}`}
              selected={selected}
              circle={{ ...coordinate, image: GENERAL_MARKER_CIRCLE, width: 30, height: 30,
                anchor: { x: 0.5, y: 0.5 }, globalZIndex: PLACE_MARKER_GLOBAL_Z_INDEX - 1, zIndex: 5,
                isForceShowIcon: true, isHideCollidedSymbols: true, isHideCollidedCaptions: true,
                caption: { ...caption, minZoom: PLACE_CAPTION_MIN_ZOOM },
                onTap: () => {
                  track.generalSharedPlaceSelected({ share_count: shared.shareCount });
                  handleTempPlaceSelect({
                    name: shared.name,
                    address: shared.address,
                    ...coordinate,
                    phone: shared.phone,
                    providerId,
                    placeUrl: shared.placeUrl,
                    generalPlaceId: shared.id,
                  });
                },
              }}
              pin={favorite
                ? { ...coordinate, image: GENERAL_MARKER_FAV, width: 38, height: 44, zIndex: 100, caption: { ...caption, textSize: 13 } }
                : { ...coordinate, image: require('@/assets/images/markers/general.png'), width: 32, height: 37, zIndex: 90 }}
            />
          );
        })}

        {showFavorites && (
          <FavoritePlaceMarkers
            places={windowedFavoritePlaces}
            general={windowedGeneralFavorites}
            selectedPlaceId={selectedPlaceId}
            swapFromPlaceId={swapFromPlaceId}
            morphOnMap
            selectedGeneralId={selectedGeneralFav?.id ?? null}
            operationalStatuses={operationalStatuses}
            dark={colorScheme === 'dark'}
            onTapPlace={handleMarkerPress}
            onTapGeneral={handleGeneralFavoritePress}
          />
        )}

        {/* 링크나 검색으로 연 장소는 기존 지도 범위 목록에 없을 수 있다. */}
        {selectedPlace && !selectedRegisteredInLayer && (
          <NaverMapMarkerOverlay
            latitude={selectedPlace.latitude}
            longitude={selectedPlace.longitude}
            image={placeMarkerImage(selectedPlace.category, {
              pin: true,
              favorite: showFavorites && favIds.has(selectedPlace.id),
              temporarilyClosed: selectedPlaceClosed,
            })}
            width={38}
            height={44}
            anchor={{ x: 0.5, y: 1 }}
            globalZIndex={PLACE_MARKER_GLOBAL_Z_INDEX}
            zIndex={100}
            isForceShowIcon
            isHideCollidedSymbols
            // 선택 마커는 원래 마커를 대신 그리는 것이라 캡션도 함께 가져온다.
            // 겹쳐도 숨기지 않는다 — 지금 보고 있는 곳의 이름은 늘 보여야 한다.
            caption={{
              text: markerCaption(selectedPlace.name, selectedPlaceClosed),
              textSize: 12,
              ...markerCaptionColors(colorScheme === 'dark', selectedPlaceClosed),
            }}
          />
        )}

        {/* 유가 마커 — 캡처 내용(브랜드·가격·최저)이 바뀔 때만 key 로 재캡처.
            stations 는 가격순이라 index 가 곧 겹침 생존 우선순위다 */}
        {stations.map((station, index) => (
          <GasStationMarker
            key={`${station.id}-${station.brand}-${station.price}-${station.id === cheapestId}`}
            station={station}
            isCheapest={station.id === cheapestId}
            isSelected={station.id === selectedStation?.id}
            rank={index}
            onTap={(selected) => {
              followingRef.current = false;
              // 열린 장소 상세를 두면 카드가 그 뒤에 숨는다.
              if (placeDetailOpen) handleBottomSheetClose();
              setSelectedStation(selected);
              mapRef.current?.animateCameraTo({
                latitude: selected.latitude,
                longitude: selected.longitude,
                duration: 300,
              });
            }}
          />
        ))}

        <SelectedPoiMarker marker={tempPlace && !selectedFavoriteInLayer && !selectedSharedId ? {
          latitude: tempPlace.latitude,
          longitude: tempPlace.longitude,
          image: selectedGeneralFav ? GENERAL_MARKER_FAV : require('@/assets/images/markers/general.png'),
          width: selectedGeneralFav ? 38 : 32,
          height: selectedGeneralFav ? 44 : 37,
          zIndex: selectedGeneralFav ? 100 : 90,
          caption: selectedGeneralFav ? { text: tempPlace.name, textSize: 13,
            ...markerCaptionColors(colorScheme === 'dark') } : undefined,
        } : null} />

        {windowedHazards.map((h) => (
          <HazardMarker key={h.id} hazard={h} onTap={() => setSelectedHazard(h)} />
        ))}
      </NaverMapView>
    );

  return (
    <View
      style={[styles.container, Platform.OS === 'ios' && { backgroundColor: colors.background }]}
      onLayout={(e) => {
        const height = e.nativeEvent.layout.height;
        // 탭·가로 화면에서 달라지는 실제 지도 영역을 카메라 보정에도 쓴다.
        if (height > 0) setMapViewportHeight(height);
      }}>
      <MapLocationTracking
        enabled={!suspendMap && isMapFocused && (overlay || mapPresentationReady)}
        retry={locationRetry}
        homeStartup={overlay ? undefined : homeStartup}
        statusRef={trackingStatusRef}>
        <MarkerMotionContext.Provider value={Platform.OS === 'android' && !isMapFocused ? null : markerMotion.controller}>
          <MarkerAppearContext.Provider value={markerAppear}>
            {!suspendMap && mapContent}
          </MarkerAppearContext.Provider>
        </MarkerMotionContext.Provider>
      </MapLocationTracking>
      {!suspendMap && <MarkerMotionHost name={markerMotion.controller.hostName} onLayout={markerMotion.layoutChanged} />}
      {!suspendMap && cover}
      {!suspendMap && restoringMap && (
        <Animated.View
          accessible
          accessibilityLabel="지도를 불러오는 중"
          exiting={MAP_RESTORE_FADE}
          style={[styles.restoreCover, { backgroundColor: colors.background }]}>
          <ActivityIndicator color={colors.tint} />
        </Animated.View>
      )}

      {overlay ? (
        /* 오버레이는 "이 장소가 뭔지 보고 돌아오는" 화면 — 검색·필터·길찾기는
           지도 탭의 일이라 걷어내고 뒤로가기만 남긴다 */
        <GlassButton
          accessibilityLabel="지도 미리보기 닫기"
          accessibilityRole="button"
          onPress={() => router.back()}
          style={[
            styles.backButton,
            styles.backButtonOverlay,
            { top: topControls, borderRadius: 22 },
          ]}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </GlassButton>
      ) : (
        <Animated.View
          pointerEvents="box-none"
          style={[styles.searchAndFilter, { top: topControls, gap: android ? 6 : 4 }]}>
          <View style={styles.searchRow}>
            <SearchEntry />
            <MapControlButton
              homeMap
              glassEffectStyle="regular"
              accessibilityLabel="길찾기"
              accessibilityRole="button"
              onPress={() => router.push('/directions')}
              style={styles.directionsButton}>
              {/* 글리프의 세로 줄기가 왼쪽에 있어 시각 무게가 좌측으로 쏠린다 — 살짝 보정 */}
              <MaterialCommunityIcons
                name="arrow-right-top-bold"
                size={23}
                color={colors.tint}
                style={{ marginLeft: 2 }}
              />
            </MapControlButton>
          </View>
          <CategoryFilter actions={android ? <>{weatherAction}{favoritesAction}</> : undefined} />
        </Animated.View>
      )}

      {!overlay && !android && <>{weatherAction}{favoritesAction}</>}

      {(gasLocationBlocked || showGasRefresh) && !selectedStation && !placeDetailOpen && !weatherOpen && (
        <Animated.View entering={FadeIn.duration(200)} style={[styles.gasRefreshAnchor, { bottom: 14 + tabOcclusion }]}>
          <Pressable
            accessibilityLabel={gasLocationBlocked ? '유가 조회 위치정보 설정' : gasFetching ? '주유소 검색 중' : gasError
              ? stations.length ? '이전 유가가 표시되고 있어요. 이 지역 주유소 다시 검색' : '유가 조회 실패. 이 지역 주유소 다시 검색'
              : '이 지역 주유소 다시 검색'}
            accessibilityRole="button"
            accessibilityState={{ disabled: !gasLocationBlocked && gasFetching, busy: !gasLocationBlocked && gasFetching }}
            disabled={!gasLocationBlocked && gasFetching}
            onPress={gasLocationBlocked ? openLocationSettings : refreshGasHere}
            style={({ pressed }: PressableStateCallbackType) => [
              styles.gasRefreshButton,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
              pressed && styles.controlPressed,
            ]}>
            <View style={styles.gasRefreshIcon}>
              {!gasLocationBlocked && gasFetching
                ? <ActivityIndicator size="small" color={colors.tint} />
                : <Ionicons name={gasLocationBlocked ? "settings-outline" : "refresh"} size={18} color={colors.tint} />}
            </View>
            <Text numberOfLines={1} style={[styles.gasRefreshText, { color: colors.text }]}>
              {gasLocationBlocked ? '유가 위치 설정' : gasFetching ? '검색 중' : gasError
                ? stations.length ? '이전 유가 재시도' : '검색 실패 재시도'
                : '이 지역 재검색'}
            </Text>
          </Pressable>
        </Animated.View>
      )}

      <Animated.View
        style={[
          styles.myLocationButton,
          myLocationFollowStyle,
        ]}>
        <MapControlButton homeMap={!overlay} glassEffectStyle="regular" accessibilityLabel="내 위치로 이동" accessibilityRole="button" onPress={handleMyLocation}
          style={{ width: 48, height: 48, borderRadius: 24 }}>
        <View style={styles.myLocationIconContainer}>
          <View style={[styles.myLocationCrosshair, { borderColor: colors.tint }]}>
            <View style={[styles.myLocationCenter, { backgroundColor: colors.tint }]} />
          </View>
        </View>
        </MapControlButton>
      </Animated.View>

      {guideReturnFailed && pendingGuideReturn != null && (
        <Pressable accessibilityRole="button" accessibilityLabel="진행 중인 길안내 화면으로 복귀"
          onPress={() => { setGuideReturnFailed(false); setGuideReturnAttempt((attempt) => attempt + 1); }}
          style={{ position: 'absolute', top: 150, alignSelf: 'center', padding: 16, borderRadius: 12, backgroundColor: colors.background }}>
          <Text style={{ color: colors.text }}>길안내 화면으로 돌아가기</Text>
        </Pressable>
      )}

      <MapOverlayLayer focused={isMapFocused} inline={overlay}>
      <PlaceBottomSheet
        place={selectedPlace}
        handoff={sheetHandoff}
        replacing={tempPlace !== null || selectedStation !== null || weatherOpen || droppingStale}
        onClose={closePlaceDetail}
        onDeselect={detailOnly ? undefined : handleBottomSheetClose}
        onDestination={onDestination}
        openChangeReport={isMapFocused && !!selectedPlace && selectedPlace.id === overlayParams.reportPlaceId
          ? () => router.setParams({ reportPlaceId: undefined })
          : undefined}
        highlightReview={highlightReview?.kind === 'place' ? highlightReview : null}
        openExpanded={overlay && overlayParams.detailExpanded === '1'}
      />

      <TempPlaceSheet
        place={tempPlace}
        onDestination={onDestination}
        handoff={sheetHandoff}
        replacing={selectedPlace !== null || selectedStation !== null || weatherOpen || droppingStale}
        onClose={closePlaceDetail}
        onDeselect={detailOnly ? undefined : handleBottomSheetClose}
        highlightReview={highlightReview?.kind === 'general' ? highlightReview : null}
        openExpanded={overlay && overlayParams.detailExpanded === '1'}
      />

      {selectedStation && (
        <GasStationCard
          station={selectedStation}
          fuelCode={premiumGasOnly ? 'B034' : 'B027'}
          onClose={() => setSelectedStation(null)}
        />
      )}

      {weather && (
        <WeatherSheet
          open={weatherOpen && !placeDetailOpen}
          closeImmediately={placeDetailOpen}
          weather={weather}
          latitude={weatherLat}
          longitude={weatherLng}
          failed={weatherFailed}
          refreshing={weatherFetching}
          onRetry={() => { void refetchWeather(); }}
          onClose={() => setWeatherOpen(false)}
        />
      )}
      </MapOverlayLayer>
      <HazardSheet hazard={selectedHazard} onClose={() => setSelectedHazard(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    flex: 1,
  },
  initialLocationWait: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  restoreCover: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchAndFilter: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 5,
    elevation: 5,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IOS_SEARCH_BAR.gap,
    paddingHorizontal: SEARCH_BAR_SIDE,
  },
  backButton: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonOverlay: {
    position: 'absolute',
    left: 16,
    zIndex: 5,
    elevation: 5,
  },
  directionsButton: {
    width: HEADER_CONTROL_SIZE,
    height: HEADER_CONTROL_SIZE,
    borderRadius: HEADER_CONTROL_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  favFabPosition: {
    position: 'absolute',
    right: 16,
    zIndex: 5,
  },
  favFab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    // Glass가 가장자리를 그린다. 별도 테두리는 내부 최소44pt 버튼을 오른쪽으로 민다.
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  // 44pt 버튼의 중심을 내 위치 버튼(bottom 12 + 높이 48)의 중심과 맞춘다.
  gasRefreshAnchor: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 14,
    width: 192,
    maxWidth: '55%',
    height: 44,
  },
  gasRefreshButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 4,
  },
  gasRefreshIcon: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gasRefreshText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  controlPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.94 }],
  },
  myLocationButton: {
    position: 'absolute',
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  myLocationIconContainer: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  myLocationCrosshair: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  myLocationCenter: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
