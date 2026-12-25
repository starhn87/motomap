import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useNavigation, useRouter, type NativeStackNavigationProp } from 'expo-router';
import type { ParamListBase } from 'expo-router/react-navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  NaverMapView,
  NaverMapPathOverlay,
  NaverMapMultiPathOverlay,
  NaverMapMarkerOverlay,
  type NaverMapViewRef,
} from '@mj-studio/react-native-naver-map';

import { approxMeters } from '@/lib/distance';
import { findPlaceAtMapSymbol } from '@/lib/searchMatching';
import { latLngsFromFlat, type BikeRoute, type RoutePriority } from '@/modules/kakao-navi';
import type { NavTarget } from '@/lib/navigation';
import type { TrafficPart } from '@/lib/api/directions';
import TempPlaceMarker from '@/components/map/TempPlaceMarker';
import { isInMapRenderWindow, usePlaces, type MapCenter } from '@/hooks/usePlaces';
import { useFavorites } from '@/hooks/useFavorites';
import {
  VIA_MARKERS,
  MARKER_IMAGES,
  MARKER_IMAGES_FAV,
  MARKER_IMAGES_CIRCLE,
  MARKER_IMAGES_CIRCLE_FAV,
  GENERAL_MARKER_FAV,
  GENERAL_MARKER_CIRCLE_FAV,
} from '@/constants/markerImages';
import Colors, { semantic } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { track } from '@/lib/analytics';
import type { Place } from '@/types';
import type { GeneralFavorite } from '@/lib/api/favorites';
import { queryKeys } from '@/lib/queryKeys';

// 혼잡도별 경로선 색 — 막힐수록 붉게. 원활은 기존 경로색, 정보 없음은 회색.
// 서행은 semantic.warning(amber-600)보다 밝은 amber-500 — 지도 위 가시성 우선.
const TRAFFIC_COLORS: Record<number, string> = {
  4: semantic.success, // 원활
  3: '#F59E0B', // 서행
  2: semantic.danger, // 지체
  1: '#B91C1C', // 정체
  0: '#9CA3AF', // 정보 없음
};

const PLACE_MARKER_GLOBAL_Z_INDEX = 200_000;
const ROUTE_MARKER_GLOBAL_Z_INDEX = 250_000;
const ROUTE_PATH_GLOBAL_Z_INDEX = -100_000;
// 출발 도트(지름 18)와 경유지 핀(지름 26)의 가장자리가 닿는 중심 간격
const ORIGIN_VIA_TOUCH = 22;
// '출발' 글자를 놓을 수 있는 자리 — 도트 중심에서 글자 중심까지의 거리(pt)
const ORIGIN_LABEL_SPOTS = [
  { align: 'Left', x: -28, y: 0 },
  { align: 'Right', x: 28, y: 0 },
  { align: 'Bottom', x: 0, y: 26 },
  { align: 'Top', x: 0, y: -26 },
] as const;
// Android 지도는 첫 프레임 전까지 검은 화면이고 iOS 는 빈 바탕이다. 지도가 그려질 때까지 배경색으로 덮는다(NAV-210).
const COVER_FADE = FadeOut.duration(180).reduceMotion(ReduceMotion.System);
const COVER_LIMIT_MS = 2500;
// Android 에는 첫 프레임을 알리는 이벤트가 없다. 지도 준비가 끝난 뒤 첫 프레임이 나오기까지의 여유다.
const ANDROID_FIRST_FRAME_MS = 300;
// 화면 전환이 끝났다는 이벤트를 받지 못해도 지도를 붙인다.
const ANDROID_MOUNT_FALLBACK_MS = 500;
const NO_ALTERNATIVES: { value: RoutePriority; route: BikeRoute }[] = [];

function matchesGoal(
  goal: NavTarget,
  latitude: number,
  longitude: number,
  placeId?: string,
) {
  return (
    (!!placeId && placeId === goal.placeId) ||
    approxMeters({ latitude, longitude }, goal) < 10
  );
}

// 미리보기 지도 — 경로선(혼잡색), 출발 도트, 경유지 번호, 경로 주변의 등록
// 장소·즐겨찾기 마커까지 이 안에서 그린다. 화면(NaviScreen)은 지점과 경로만
// 넘기고, 뷰포트 필터링·마커 탭 라우팅·카메라 핏은 지도의 일이다.
export default function PreviewMap({
  start,
  fitStart = true,
  goal,
  viaMarkers,
  route,
  alternatives = NO_ALTERNATIVES,
  priority = 0,
  trafficParts,
  topCardH,
  bottomCardH,
  canEditDestination,
}: {
  /** [lng, lat] — 출발 도트를 찍을 자리. null 이면 아직 확보 전 */
  start: [number, number] | null;
  /** 경로가 출발지와 이어지지 않으면 false — 먼 출발지까지 담느라 경로가 작아지지 않게 */
  fitStart?: boolean;
  goal: NavTarget;
  /** 실제 요청에 쓰인 경유지만 — 20412 폴백으로 빠진 지점은 안 그린다 */
  viaMarkers: { latitude: number; longitude: number }[];
  route: BikeRoute | undefined;
  alternatives?: { value: RoutePriority; route: BikeRoute }[];
  priority?: RoutePriority;
  trafficParts: TrafficPart[] | undefined;
  /** 위아래 카드가 지도를 덮는 픽셀 — 카메라 핏이 이 값만큼 경로를 밀어 넣는다 */
  topCardH: number | null;
  bottomCardH: number | null;
  canEditDestination: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const editRouteDestination = canEditDestination ? '1' : undefined;
  const colorScheme = useColorScheme();
  const mapRef = useRef<NaverMapViewRef>(null);
  const { width: windowW, height: windowH } = useWindowDimensions();
  // 카드 사이에 실제로 보이는 지도 높이. 좁으면 여백도 함께 줄인다 — 고정 여백이
  // 이 높이를 다 쓰면 SDK 가 배율을 못 구해 전국 단위로 멀어진다(NAV-187, NAV-191).
  const mapRoom = Math.max(0, windowH - (topCardH ?? 0) - (bottomCardH ?? 0));
  const userMovedCamera = useRef(false);
  const lastFit = useRef<{
    route: BikeRoute | undefined; priority: RoutePriority; pinsKey: string;
  } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [covered, setCovered] = useState(true);
  // Android 지도는 화면이 서서히 나타나는 동안 붙으면 그 자리가 검게 비친다. 전환이 끝난 뒤 덮개 아래에서 붙인다.
  const [mapMounted, setMapMounted] = useState(Platform.OS !== 'android');
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  useEffect(() => {
    if (mapMounted) return;
    const unsubscribe = navigation.addListener('transitionEnd', ({ data }) => { if (!data.closing) setMapMounted(true); });
    const timer = setTimeout(() => setMapMounted(true), ANDROID_MOUNT_FALLBACK_MS);
    return () => { unsubscribe(); clearTimeout(timer); };
  }, [mapMounted, navigation]);
  useEffect(() => {
    // 타일을 못 받거나 이벤트가 빠져도 덮개가 남지 않는다.
    const delay = Platform.OS === 'android' && mapReady ? ANDROID_FIRST_FRAME_MS : COVER_LIMIT_MS;
    const timer = setTimeout(() => setCovered(false), delay);
    return () => clearTimeout(timer);
  }, [mapReady]);

  // 경로 주변의 등록 장소·즐겨찾기 — "가는 길에 들를 곳"을 미리보기에서 보여준다.
  // 첫 프레임도 목적지 주변만 조회하고, 카메라가 멈추면 실제 화면 창으로 갱신한다.
  const [mapCenter, setMapCenter] = useState<MapCenter>(() => ({
    latitude: goal.latitude,
    longitude: goal.longitude,
    zoom: 12,
  }));
  const { data: nearbyPlaces } = usePlaces(null, mapCenter, true);
  const { data: favorites } = useFavorites();

  // 폴리라인은 수천 좌표라 리렌더마다 새로 만들면 네이티브 브리지로 통째로
  // 재전송된다 — 경로가 바뀔 때만 변환하고, 혼잡도 색 경로가 있으면 단색용
  // coords 는 아예 만들지 않는다.
  const coords = useMemo(
    () =>
      route && route.polyline.length >= 4 && !trafficParts
        ? latLngsFromFlat(route.polyline)
        : null,
    [route, trafficParts],
  );
  const pathParts = useMemo(
    () =>
      trafficParts?.map((p) => ({
        coords: p.coords,
        color: TRAFFIC_COLORS[p.state] ?? semantic.success,
        outlineColor: '#FFFFFF',
      })),
    [trafficParts],
  );
  const inactivePaths = useMemo(() => alternatives
    .filter((option) => option.value !== priority && option.route.polyline.length >= 4)
    .map((option) => ({ value: option.value, coords: latLngsFromFlat(option.route.polyline) })),
  [alternatives, priority]);

  // 화면에 보이는 장소·즐겨찾기만 그린다 — 전량을 뿌리면 전국 뷰에서 마커가
  // 수백 개가 되고, 뷰포트 기준이면 카메라가 멈출 때만 다시 거른다.
  const visibleOnMap = useMemo(() => {
    // 등록 장소·즐겨찾기는 경로 지점(출발·경유·도착)이어도 저 자신의 마커로
    // 보인다 — 정체성은 이 레이어가, 역할은 위에 겹치는 출발 도트·경유지
    // 번호(중앙 앵커라 핀 발치에 얹힌다)가 맡는다. 예전엔 겹침을 피해 뺐는데,
    // 그러면 도착지가 즐겨찾기한 카페여도 중립 핀으로만 보였다(실사용 피드백).
    const places = (nearbyPlaces ?? []).filter((place) =>
      isInMapRenderWindow(place, mapCenter),
    );
    const favs = (favorites?.general ?? []).filter((favorite) =>
      isInMapRenderWindow(favorite, mapCenter),
    );
    return { places, favs };
  }, [nearbyPlaces, favorites, mapCenter]);
  const favoriteIds = useMemo(() => new Set(favorites?.placeIds ?? []), [favorites]);

  // 도착지 자리에 등록 장소·즐겨찾기 마커가 이미 있으면 슬레이트 핀은 접는다 —
  // 하단 앵커 핀 두 장이 같은 좌표에 겹치면 위 것만 보여 그리는 의미가 없고,
  // 그 장소의 진짜 마커가 정체성을 더 잘 말해 준다. 10m: 같은 DB 좌표만 매칭
  // (더 넓히면 옆 가게 핀을 도착지로 오독할 수 있다).
  const goalCovered = useMemo(() => {
    return (
      visibleOnMap.places.some((pl) =>
        matchesGoal(goal, pl.latitude, pl.longitude, pl.id),
      ) ||
      visibleOnMap.favs.some((f) => matchesGoal(goal, f.latitude, f.longitude))
    );
  }, [visibleOnMap, goal]);

  // 핀은 도로 위가 아니라 실제 지점에 찍히므로 경로선만 맞추면 도로에서 떨어진
  // 출발·도착지가 카드 밑으로 들어간다. 그려지는 지점을 모두 범위에 넣는다.
  const pins = [
    ...(start && fitStart ? [{ longitude: start[0], latitude: start[1] }] : []),
    ...viaMarkers,
    goal,
  ];
  const pinsKey = pins.map((pin) => `${pin.longitude},${pin.latitude}`).join('|');

  // SDK의 콘텐츠 여백으로 카드 밖 가시 영역에 맞춘다. 실측과 지도 초기화가
  // 끝난 뒤 실행하고, 로딩 후 카드 높이가 달라져도 다시 전체 경로를 보여준다.
  // 경로를 기다리거나 못 불러온 동안에도 출발지를 알면 지점끼리 먼저 맞춘다.
  useEffect(() => {
    if (!mapReady || topCardH === null || bottomCardH === null) return;
    // iOS 의 교통 색 경로는 안내 SDK 경로와 따로 받아 길이 다를 수 있다. 실제로 그리는 선에 맞춘다.
    const line = route && route.polyline.length >= 4 ? route.polyline : [];
    if (!trafficParts && line.length === 0 && pins.length < 2) return;
    // 배경 옵션이 완료되며 카드 높이가 바뀌어도 사용자가 옮긴 지도는 유지한다.
    // 다른 경로를 고르거나 지점·경로가 바뀌었을 때만 다시 맞춘다.
    if (userMovedCamera.current && lastFit.current?.route === route &&
        lastFit.current?.priority === priority && lastFit.current?.pinsKey === pinsKey) return;
    userMovedCamera.current = false;
    lastFit.current = { route, priority, pinsKey };
    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    const include = (lng: number, lat: number) => {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    };
    if (trafficParts) {
      for (const part of trafficParts) for (const point of part.coords) include(point.longitude, point.latitude);
    } else {
      for (let i = 0; i + 1 < line.length; i += 2) include(line[i], line[i + 1]);
    }
    for (const pin of pins) include(pin.longitude, pin.latitude);
    // Android 는 같은 커밋의 뷰 명령을 prop 보다 먼저 실행한다. 새 mapPadding 이
    // 적용되기 전에 맞추면 옛 카드 높이의 배율로 남으므로 두 프레임 뒤에 보낸다.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        mapRef.current?.animateCameraWithTwoCoords({
          coord1: { latitude: minLat, longitude: minLng },
          coord2: { latitude: maxLat, longitude: maxLng },
          duration: 700,
        });
      });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pins 는 값 비교용 pinsKey 로 본다
  }, [route, trafficParts, priority, pinsKey, mapReady, topCardH, bottomCardH]);

  // 탭하면 그 장소가 선택된 지도 화면을 통째로 오버레이한다(/place-preview).
  // 뒤로 가면 이 미리보기가 경로·옵션 그대로 남아 있다 — 스택이 지켜 준다.
  const handleSymbolTap = ({
    latitude,
    longitude,
    caption,
  }: {
    latitude: number;
    longitude: number;
    caption: string;
  }) => {
    const symbol = { latitude, longitude, caption };
    const registered = findPlaceAtMapSymbol(symbol, visibleOnMap.places);
    if (registered) { handlePlaceMarkerTap(registered); return; }
    const favorite = findPlaceAtMapSymbol(symbol, visibleOnMap.favs);
    if (favorite) { handleFavoriteMarkerTap(favorite); return; }
    router.push({
      pathname: '/place-preview',
      params: {
        editRouteDestination,
        kakaoName: caption,
        kakaoLat: String(latitude),
        kakaoLng: String(longitude),
        focusTs: String(Date.now()),
      },
    });
  };

  const handlePlaceMarkerTap = (place: Place) => {
    track.placeViewed({
      place_id: place.id,
      category: place.category,
      source: 'route_preview',
    });
    // 오버레이가 fetch 없이 바로 시트를 열도록 usePlace 캐시를 미리 채운다
    queryClient.setQueryData(queryKeys.places.detail(place.id), place);
    // lat/lng 는 오버레이 초기 카메라용 — 장소 fetch 전 첫 프레임에 쓴다
    router.push({
      pathname: '/place-preview',
      params: {
        editRouteDestination,
        focusPlaceId: place.id,
        focusTs: String(Date.now()),
        lat: String(place.latitude),
        lng: String(place.longitude),
      },
    });
  };

  const handleFavoriteMarkerTap = (favorite: GeneralFavorite) => {
    router.push({
      pathname: '/place-preview',
      params: {
        editRouteDestination,
        kakaoName: favorite.name,
        kakaoAddress: favorite.address,
        kakaoLat: String(favorite.latitude),
        kakaoLng: String(favorite.longitude),
        kakaoPhone: favorite.phone ?? '',
        kakaoId: favorite.providerId ?? '',
        kakaoUrl: favorite.placeUrl ?? '',
        generalPlaceId: favorite.generalPlaceId ?? '',
        focusTs: String(Date.now()),
      },
    });
  };

  // 로고는 맞춤 영역의 모서리에 놓인다. 핀이 가까이 없는 첫 모서리에 두되 아래쪽을 먼저 쓰고,
  // 네 곳 모두 핀이 가까우면 가장 먼 곳을 고른다(NAV-195).
  const lngs = pins.map((pin) => pin.longitude);
  const lats = pins.map((pin) => pin.latitude);
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const corners = ([
    ['BottomLeft', west, south], ['BottomRight', east, south],
    ['TopLeft', west, north], ['TopRight', east, north],
  ] as const).map(([align, lng, lat]) => ({
    align,
    gap: Math.min(...pins.map((pin) => Math.hypot(pin.longitude - lng, pin.latitude - lat))),
  }));
  const clearGap = Math.hypot(east - west, north - south) * 0.25;
  const logoAlign = (corners.find((corner) => corner.gap >= clearGap)
    ?? corners.reduce((best, corner) => (corner.gap > best.gap ? corner : best))).align;

  // 멀리 보면 가까운 경유지 핀이 출발 도트를 덮는다. 번호는 가리지 않고, 겹친 동안만 도트 옆에
  // '출발'을 붙인다. 화면·카드에 잘리지 않는 쪽 가운데 다른 핀에서 가장 먼 곳을 쓴다(NAV-197).
  const region = mapCenter.region;
  let originAlign: (typeof ORIGIN_LABEL_SPOTS)[number]['align'] | null = null;
  if (start && region) {
    const toScreen = (longitude: number, latitude: number) => ({
      x: (longitude - region.longitude) / region.longitudeDelta * windowW,
      y: (1 - (latitude - region.latitude) / region.latitudeDelta) * windowH,
    });
    const origin = toScreen(start[0], start[1]);
    const vias = viaMarkers.map((via) => toScreen(via.longitude, via.latitude));
    if (vias.some((via) => Math.hypot(via.x - origin.x, via.y - origin.y) < ORIGIN_VIA_TOUCH)) {
      const flag = toScreen(goal.longitude, goal.latitude);
      // 도착 핀은 꼬리 끝이 좌표라 몸통이 그 위에 있다
      const others = [...vias, { x: flag.x, y: flag.y - 20 }];
      let best = -Infinity;
      for (const spot of ORIGIN_LABEL_SPOTS) {
        const x = origin.x + spot.x;
        const y = origin.y + spot.y;
        const fits = x >= 16 && x <= windowW - 16 &&
          y >= (topCardH ?? 0) + 10 && y <= windowH - (bottomCardH ?? 0) - 10;
        const gap = Math.min(...others.map((pin) => Math.hypot(pin.x - x, pin.y - y)));
        const score = fits ? gap : gap - windowH;
        if (score > best) { best = score; originAlign = spot.align; }
      }
    }
  }

  return (<>
    {mapMounted && <NaverMapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      mapType="Basic"
      // 핀 높이와 경로선 두께까지 카드 경계에서 여유를 둔다.
      mapPadding={{
        top: (topCardH ?? 0) + Math.min(48, mapRoom * 0.35),
        bottom: (bottomCardH ?? 0) + Math.min(32, mapRoom * 0.15),
        left: 32,
        right: 32,
      }}
      logoAlign={logoAlign}
      onInitialized={() => setMapReady(true)}
      onMapRendered={covered ? () => setCovered(false) : undefined}
      isNightModeEnabled={colorScheme === 'dark'}
      isShowLocationButton={false}
      isShowCompass={false}
      isShowScaleBar={false}
      isShowZoomControls={false}
      locale="ko"
      // 위치 오버레이를 강제로 끈다 — 재활용된 지도 뷰가 지도 탭의 오버레이
      // 상태를 물려받아 고아 위치 마커가 화면에 남았다(실기기 영상으로 확정)
      locationOverlay={{ isVisible: false }}
      // 미리보기라고 지도를 잠글 이유가 없다 — 확대해서 경로 주변을 살피는 화면이다
      isZoomGesturesEnabled
      isScrollGesturesEnabled
      isRotateGesturesEnabled
      isTiltGesturesEnabled
      onCameraChanged={(event) => {
        if (event.reason === 'Gesture') userMovedCamera.current = true;
      }}
      onCameraIdle={(e) =>
        setMapCenter({
          latitude: e.latitude,
          longitude: e.longitude,
          zoom: e.zoom ?? 12,
          region: e.region,
        })
      }
      onTapSymbol={handleSymbolTap}
      initialCamera={{ latitude: goal.latitude, longitude: goal.longitude, zoom: 12 }}>
      {start && (
        // 출발점 도트 — children 커스텀 뷰는 캡처용 네이티브 뷰가 화면에
        // 고아로 남는 문제가 있어(실기기: 좌표에 안 붙고 떠다니는 잔상)
        // 정적 이미지로 그린다.
        <NaverMapMarkerOverlay
          latitude={start[1]}
          longitude={start[0]}
          width={18}
          height={18}
          anchor={{ x: 0.5, y: 0.5 }}
          globalZIndex={ROUTE_MARKER_GLOBAL_Z_INDEX}
          image={require('@/assets/images/origin-dot.png')}
          isHideCollidedSymbols={!!originAlign}
          isHideCollidedCaptions={!!originAlign}
          caption={{
            text: originAlign ? '출발' : '',
            textSize: 13,
            align: originAlign ?? 'Bottom',
            offset: 4,
            color: colorScheme === 'dark' ? '#F9FAFB' : '#111827',
            haloColor: colorScheme === 'dark' ? '#111827' : '#FFFFFF',
          }}
        />
      )}
      {/* 비교 경로는 선택 경로보다 아래에 그린다. 경유지 마커와 카메라는 선택 경로 기준을 유지한다. */}
      {inactivePaths.map((path) => (
        <NaverMapPathOverlay
          key={`alternative-${path.value}`}
          coords={path.coords}
          width={4}
          color="#9CA3AF"
          outlineWidth={1}
          outlineColor={colorScheme === 'dark' ? '#374151' : '#F3F4F6'}
          globalZIndex={ROUTE_PATH_GLOBAL_Z_INDEX}
          zIndex={0}
        />
      ))}
      {pathParts ? (
        // 혼잡도 색 경로 — 선형도 색과 같은 REST 응답 것을 쓴다(색·선 불일치 방지)
        <NaverMapMultiPathOverlay pathParts={pathParts} width={6} outlineWidth={2}
          globalZIndex={ROUTE_PATH_GLOBAL_Z_INDEX} zIndex={10} />
      ) : coords ? (
        <NaverMapPathOverlay
          coords={coords}
          width={6}
          color={semantic.success}
          outlineWidth={2}
          outlineColor="#FFFFFF"
          globalZIndex={ROUTE_PATH_GLOBAL_Z_INDEX}
          zIndex={10}
        />
      ) : null}
      {/* 미리보기에서도 등록 장소를 합치지 않는다. 경로 주변 장소는 원형,
          현재 목적지만 선택 핀으로 표시해 메인 지도와 의미를 맞춘다. */}
      {visibleOnMap.places.map((place) => {
        const isGoal = matchesGoal(goal, place.latitude, place.longitude, place.id);
        const isFavorite = favoriteIds.has(place.id);
        return (
          <NaverMapMarkerOverlay
            key={`place:${place.id}`}
            latitude={place.latitude}
            longitude={place.longitude}
            image={
              isGoal
                ? isFavorite
                  ? MARKER_IMAGES_FAV[place.category]
                  : MARKER_IMAGES[place.category]
                : isFavorite
                  ? MARKER_IMAGES_CIRCLE_FAV[place.category]
                  : MARKER_IMAGES_CIRCLE[place.category]
            }
            width={isGoal ? 38 : 30}
            height={isGoal ? 44 : 30}
            anchor={isGoal ? { x: 0.5, y: 1 } : { x: 0.5, y: 0.5 }}
            globalZIndex={PLACE_MARKER_GLOBAL_Z_INDEX}
            zIndex={isGoal ? 100 : isFavorite ? 50 : 10}
            isForceShowIcon
            isHideCollidedSymbols
            isHideCollidedCaptions={!isGoal}
            caption={{
              text: place.name,
              textSize: isFavorite ? 13 : 12,
              minZoom: 8,
              color: colorScheme === 'dark' ? '#F9FAFB' : '#111827',
              haloColor: colorScheme === 'dark' ? '#111827' : '#FFFFFF',
            }}
            onTap={() => handlePlaceMarkerTap(place)}
          />
        );
      })}
      {visibleOnMap.favs.map((favorite) => {
        const isGoal = matchesGoal(goal, favorite.latitude, favorite.longitude);
        return (
          <NaverMapMarkerOverlay
            key={`fav:${favorite.id}`}
            latitude={favorite.latitude}
            longitude={favorite.longitude}
            image={isGoal ? GENERAL_MARKER_FAV : GENERAL_MARKER_CIRCLE_FAV}
            width={isGoal ? 38 : 30}
            height={isGoal ? 44 : 30}
            anchor={isGoal ? { x: 0.5, y: 1 } : { x: 0.5, y: 0.5 }}
            globalZIndex={PLACE_MARKER_GLOBAL_Z_INDEX}
            zIndex={isGoal ? 100 : 50}
            isForceShowIcon
            isHideCollidedSymbols
            isHideCollidedCaptions={!isGoal}
            caption={{
              text: favorite.name,
              textSize: 13,
              minZoom: 8,
              color: colorScheme === 'dark' ? '#F9FAFB' : '#111827',
              haloColor: colorScheme === 'dark' ? '#111827' : '#FFFFFF',
            }}
            onTap={() => handleFavoriteMarkerTap(favorite)}
          />
        );
      })}
      {viaMarkers.map((v, i) => (
        <NaverMapMarkerOverlay
          key={`via-${i}-${v.latitude}-${v.longitude}`}
          latitude={v.latitude}
          longitude={v.longitude}
          width={26}
          height={26}
          anchor={{ x: 0.5, y: 0.5 }}
          globalZIndex={ROUTE_MARKER_GLOBAL_Z_INDEX}
          zIndex={80}
          image={VIA_MARKERS[Math.min(i, VIA_MARKERS.length - 1)]}
        />
      ))}
      {!goalCovered && (
        <TempPlaceMarker latitude={goal.latitude} longitude={goal.longitude} />
      )}
    </NaverMapView>}
    {covered && <Animated.View pointerEvents="none" exiting={COVER_FADE}
      style={[StyleSheet.absoluteFill, { backgroundColor: Colors[colorScheme ?? 'light'].background }]} />}
  </>);
}
