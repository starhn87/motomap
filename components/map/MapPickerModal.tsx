import { MarkerMotionContext, MarkerMotionHost, useMapMarkerMotion } from '@/components/map/MarkerMotion';
import { MarkerAppearContext, useMarkerAppearScope } from '@/components/map/markerAppear';
import { View, Pressable, Modal, StyleSheet, ActivityIndicator, Platform, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { useEffect, useMemo, useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { NaverMapView, NaverMapMarkerOverlay, type NaverMapViewRef } from '@mj-studio/react-native-naver-map';
import { initialWindowMetrics, SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import Colors from '@/constants/Colors';
import { HEADER_CONTROL_SIZE } from '@/components/navigation/headerSpacing';
import CloseIcon from '@/components/ui/CloseIcon';
import GlassButton from '@/components/ui/GlassButton';
import { useColorScheme } from '@/components/useColorScheme';
import { coordToAddress, type KakaoLocalResult } from '@/lib/api/kakaoLocal';
import { DEFAULT_CENTER, DEFAULT_ZOOM } from '@/constants/mapStyle';
import { useFavoritePlaces } from '@/hooks/useFavorites';
import { GENERAL_MARKER_CIRCLE, GENERAL_MARKER_FAV, placeMarkerImage } from '@/constants/markerImages';
import { findGeneralFavorite } from '@/lib/api/favorites';
import { isInMapRenderWindow, usePlaces, type MapCenter } from '@/hooks/usePlaces';
import { haversine } from '@/lib/distance';
import { hitAreaAt, MAP_HIT_SIZE } from '@/lib/mapHitAreas';
import { mapRenderWindowContains } from '@/lib/mapWindow';
import { usePlaceOperationalStatuses } from '@/hooks/usePlaceOperationalStatus';
import RegisteredPlaceMarkers, {
  PLACE_MARKER_GLOBAL_Z_INDEX,
  markerCaption,
  markerCaptionColors,
} from '@/components/map/RegisteredPlaceMarkers';
import MapPickerLayer from '@/components/map/MapPickerLayer';
import FavoritePlaceMarkers from '@/components/map/FavoritePlaceMarkers';
import PlaceMarkerTransition, { SelectedPoiMarker } from '@/components/map/PlaceMarkerTransition';
import PlaceBottomSheet from '@/components/map/PlaceBottomSheet';
import { usePlaceSheetHandoff } from '@/components/map/usePlaceSheetHandoff';
import TempPlaceSheet, { type TempPlace } from '@/components/map/TempPlaceSheet';
import { resolveSymbolPlace } from '@/lib/symbolPlace';
import { findPlaceAtMapSymbol } from '@/lib/searchMatching';
import { sameSearchPlace } from '@/lib/placeSearchResults';
import { cameraForNearestResult } from '@/lib/resultCamera';
import type { NavTarget } from '@/lib/navigation';
import type { Place } from '@/types';
import type { GeneralFavorite } from '@/lib/api/favorites';

export type PickerSearchResult = { kind: 'place'; place: Place } | { kind: 'kakao'; k: KakaoLocalResult };

interface Props {
  visible: boolean;
  supportedOrientations?: React.ComponentProps<typeof Modal>['supportedOrientations'];
  initial?: { latitude: number; longitude: number } | null;
  /** 즐겨찾기와 등록(바이크 특화) 장소 마커를 메인 지도처럼 보여 주고 선택하게 한다. */
  allowPlaces?: boolean;
  /** 지점 검색에서 보던 결과. 등록 장소는 등록 마커, 나머지는 일반 장소 마커로 함께 보여 준다. */
  searchResults?: PickerSearchResult[];
  /** 확인 버튼 문구. 길찾기 지점은 '경유지 추가'처럼 지금 하는 일을 쓴다. */
  confirmLabel?: string;
  onClose: () => void;
  /** iOS: 모달이 완전히 내려간 뒤 호출된다. 고른 뒤 다른 화면으로 넘어가는 일은 여기서 한다. */
  /** 이미 열린 모달 안에서 층으로 띄운다. onDismiss는 부르지 않는다 */
  layer?: boolean;
  onDismiss?: () => void;
  onPick: (coord: { latitude: number; longitude: number; address: string | null; name?: string; placeId?: string; generalPlaceId?: string;
    /** 검색 결과 마커로 골랐을 때의 원래 결과. 목록에서 고른 것과 같게 처리한다. */
    searchResult?: KakaoLocalResult }) => void;
}

// 지도를 탭해 지점을 찍는 선택기. 중앙 고정 핀 방식은 지도를 움직일 때마다
// 역지오코딩을 부르는데, 지도는 훑어보려고 움직이는 경우가 대부분이라 헛호출이 많다.
// 탭한 순간에만 핀을 옮기고 그때 한 번 주소를 조회한다.
// 투영 터치 영역은 화면 안의 장소만, 너무 많으면 가운데에 가까운 곳만 만든다(정지 때마다 좌표 변환).
const MAX_HIT_AREAS = 80;
const CLOSE_MARGIN = 16;
// 아래 확인 바의 높이(안전 영역 제외). 결과가 이 뒤에 있으면 보이는 것으로 치지 않는다.
const FOOTER_HEIGHT = 120;
const NO_RESULTS: PickerSearchResult[] = [];
// 이미 비어 있으면 같은 배열을 넣어 다시 렌더하지 않는다. 지도를 끄는 동안 카메라 이벤트마다 비운다.
const NO_HIT_AREAS: { key: string; name: string; favorite: boolean; zIndex: number; open: () => void; x: number; y: number }[] = [];
const isAndroid = Platform.OS === 'android';

// 장소를 탭하면 메인 지도와 같은 상세 시트를 띄우고, 그 안의 확인 버튼으로 고른다.
type PlaceDetail = { kind: 'registered'; place: Place } | { kind: 'general'; place: TempPlace; searchResult?: KakaoLocalResult };

export default function MapPickerModal({ visible, layer = false, supportedOrientations, initial, allowPlaces = false, searchResults = NO_RESULTS, confirmLabel = '이 위치로 선택', onClose, onDismiss, onPick }: Props) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const parentInsets = useSafeAreaInsets();
  // 결과에 맞춰 카메라를 옮길 때 쓰는, 지도가 실제로 놓인 창의 여백.
  const pickerInsets = useRef(parentInsets);
  const window = useWindowDimensions();

  const [marker, setMarker] = useState<{ latitude: number; longitude: number } | null>(null);
  const { data: favorites } = useFavoritePlaces(visible && allowPlaces);
  const [mapCenter, setMapCenter] = useState<MapCenter | null>(null);
  const { data: registered } = usePlaces(null, visible && allowPlaces);
  const { data: operationalStatuses = {} } = usePlaceOperationalStatuses(visible && allowPlaces);
  // 즐겨찾기는 별 마커로 따로 그리므로 등록 장소 목록에서는 뺀다(메인 지도와 같은 규칙).
  const windowedPlaces = useMemo(() => {
    const favoriteIds = new Set((favorites?.places ?? []).map(place => place.id));
    const ids = new Set((registered ?? []).map(place => place.id));
    // 등록 장소인 검색 결과는 조회가 늦거나 빠져도 등록 마커로 한 번만 그린다.
    const found = searchResults.flatMap(item => item.kind === 'place' && !ids.has(item.place.id) ? [item.place] : []);
    return (registered ?? []).concat(found).filter(place => !favoriteIds.has(place.id) && isInMapRenderWindow(place, mapCenter));
  }, [registered, favorites, mapCenter, searchResults]);
  // 즐겨찾기나 등록 장소로 이미 그린 곳은 일반 장소 마커를 겹쳐 찍지 않는다.
  const generalResults = useMemo(() => {
    const drawn = [...(favorites?.places ?? []), ...(registered ?? []),
      ...searchResults.flatMap(item => item.kind === 'place' ? [item.place] : [])];
    return searchResults.flatMap(item => item.kind === 'kakao' && isInMapRenderWindow(item.k, mapCenter) &&
      !findGeneralFavorite(favorites?.general ?? [], searchResultPlace(item.k)) &&
      !drawn.some(place => sameSearchPlace(place, item.k)) ? [item.k] : []);
  }, [searchResults, registered, favorites, mapCenter]);
  const generation = useRef(0);
  const mapRef = useRef<NaverMapViewRef>(null);
  const markerMotion = useMapMarkerMotion(mapRef);
  const markerAppear = useMarkerAppearScope();
  const mapReady = useRef(false);
  const projection = useRef(0);
  // 결과 쪽으로 카메라를 옮기는 일은 열 때마다 한 번뿐이고, 사용자가 지도를 만지면 하지 않는다.
  const resultFitPending = useRef(false);
  const [hitAreas, setHitAreas] = useState(NO_HIT_AREAS);
  const [selectedPlace, setSelectedPlace] = useState<NavTarget | null>(null);
  const [detail, setDetail] = useState<PlaceDetail | null>(null);
  const sheetHandoff = usePlaceSheetHandoff(detail !== null);
  const [address, setAddress] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  // 고른 장소는 원형 마커를 빼고 핀으로 다시 그린다(메인 지도와 같은 규칙).
  const favoriteIds = new Set((favorites?.places ?? []).map(place => place.id));
  const selectedRegistered = detail?.kind === 'registered' ? detail.place : null;
  const selectedClosed = !!selectedRegistered && operationalStatuses[selectedRegistered.id] === 'temporarily_closed';
  const selectedGeneralFavorite = detail?.kind === 'general' ? findGeneralFavorite(favorites?.general ?? [], detail.place) : undefined;
  const visibleFavoritePlaces = (favorites?.places ?? []).filter(place => isInMapRenderWindow(place, mapCenter));
  const visibleGeneralFavorites = (favorites?.general ?? []).filter(place => isInMapRenderWindow(place, mapCenter));
  const selectedRegisteredInLayer = !!selectedRegistered && (
    windowedPlaces.some(place => place.id === selectedRegistered.id) ||
    visibleFavoritePlaces.some(place => place.id === selectedRegistered.id)
  );
  const selectedFavoriteInLayer = !!selectedGeneralFavorite &&
    visibleGeneralFavorites.some(place => place.id === selectedGeneralFavorite.id);
  const selectedResult = detail?.kind === 'general' ? detail.searchResult : undefined;
  const selectedResultInLayer = !!selectedResult && generalResults.includes(selectedResult);
  const dark = colorScheme === 'dark';
  const captionColors = { color: dark ? '#F9FAFB' : '#111827', haloColor: dark ? '#111827' : '#FFFFFF' };

  // 위험 제보처럼 지점만 찍는 화면은 초기 위치(현재 위치 등)에 핀을 놓고 시작한다.
  // 길찾기 지점은 고르지 않은 곳이 경유지로 들어가지 않도록 빈 상태로 연다.
  useEffect(() => {
    if (!visible) { generation.current += 1; projection.current += 1; mapReady.current=false; setHitAreas(NO_HIT_AREAS); return; }
    generation.current += 1;
    resultFitPending.current = true;
    setSelectedPlace(null);
    setDetail(null);
    setResolving(false);
    const startPin = allowPlaces ? null : initial ?? null;
    setMarker(startPin);
    setMapCenter(initial ? { ...initial, zoom: 16 } : { latitude: DEFAULT_CENTER[1], longitude: DEFAULT_CENTER[0], zoom: DEFAULT_ZOOM });
    setAddress(null);
    if (startPin) void resolveAddress(startPin.latitude, startPin.longitude);
    return () => { generation.current += 1; projection.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => { void projectPlaces(); }, [visible, favorites, allowPlaces, windowedPlaces, generalResults]);
  useEffect(() => { showNearestResult(); }, [visible, searchResults]);

  // 첫 화면에 결과가 하나도 없으면 가장 가까운 결과가 보이게 옮긴다. 이미 보이면 그대로 둔다.
  function showNearestResult() {
    if (!visible || !mapReady.current || !mapCenter || !resultFitPending.current || !searchResults.length) return;
    resultFitPending.current = false;
    const camera = cameraForNearestResult(mapCenter, {
      width: window.width, height: window.height,
      top: pickerInsets.current.top + CLOSE_MARGIN + HEADER_CONTROL_SIZE, bottom: pickerInsets.current.bottom + FOOTER_HEIGHT,
    }, searchResults.map(item => item.kind === 'place' ? item.place : item.k));
    if (camera) mapRef.current?.animateCameraTo({ ...camera, duration: 500, easing: 'Fly' });
  }

  async function projectPlaces() {
    const map=mapRef.current, request=++projection.current;
    if (!visible || !allowPlaces || !mapReady.current || !map) { setHitAreas(NO_HIT_AREAS); return; }
    const inView = mapRenderWindowContains(mapCenter, 1);
    const fromCenter = (place: Place) => mapCenter ? haversine(mapCenter, place) : 0;
    // zIndex는 각 마커 레이어의 원형 마커와 같게 둔다.
    const points = [
      ...(favorites?.places ?? []).map(place => ({ key: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude, favorite: true, zIndex: 50, open: () => openRegistered(place) })),
      ...(favorites?.general ?? []).map(place => ({ key: `general-${place.id}`, name: place.name, latitude: place.latitude, longitude: place.longitude, favorite: true, zIndex: 50, open: () => openGeneral(generalFavoritePlace(place)) })),
      ...generalResults.map(k => ({ key: searchResultKey(k), name: k.placeName, latitude: k.latitude, longitude: k.longitude, favorite: false, zIndex: 20, open: () => openSearchResult(k) })),
      ...windowedPlaces.filter(inView).sort((a, b) => fromCenter(a) - fromCenter(b)).map(place => ({ key: place.id, name: place.name, latitude: place.latitude, longitude: place.longitude, favorite: false, zIndex: 10, open: () => openRegistered(place) })),
    ].slice(0, MAX_HIT_AREAS);
    const projected: typeof hitAreas = [];
    for (const point of points) {
      if (request !== projection.current) return;
      try {
        const screen = await markerMotion.controller.project(point);
        if (screen) projected.push({ ...point, ...screen });
      } catch {}
    }
    if (request === projection.current) setHitAreas(projected);
  }

  // 터치 영역끼리 겹치면 맨 위 영역이 아니라 누른 자리에 보이는 마커를 연다. 화면 읽기로 고른 항목은 그대로 연다. iOS는 onAccessibilityTap, Android는 좌표 없는 onPress로 온다.
  const pressHitArea = (point: (typeof hitAreas)[number], { nativeEvent }: GestureResponderEvent) => {
    const { locationX, locationY } = nativeEvent;
    const touched = Number.isFinite(locationX) && Number.isFinite(locationY)
      ? hitAreaAt(hitAreas, { x: point.x - MAP_HIT_SIZE / 2 + locationX, y: point.y - MAP_HIT_SIZE / 2 + locationY }) : undefined;
    (touched ?? point).open();
  };

  const resolveAddress = async (latitude: number, longitude: number) => {
    const request = ++generation.current;
    setResolving(true);
    try {
      const value = await coordToAddress(latitude, longitude);
      if (request === generation.current) setAddress(value);
    } catch {
      if (request === generation.current) setAddress(null);
    } finally {
      if (request === generation.current) setResolving(false);
    }
  };

  const handleTap = ({ latitude, longitude }: { latitude: number; longitude: number }) => {
    resultFitPending.current = false;
    // 상세 시트가 열려 있으면 빈 지도 탭은 시트만 닫는다(메인 지도와 같은 관례).
    if (detail) { closeDetail(); return; }
    setSelectedPlace(null);
    setMarker({ latitude, longitude });
    setAddress(null);
    void resolveAddress(latitude, longitude);
  };

  const choosePlace = (point: NavTarget, address: string) => {
    generation.current += 1;
    resultFitPending.current = false;
    setSelectedPlace(point); setMarker(point); setAddress(address); setResolving(false);
  };

  const openRegistered = (place: Place) => {
    choosePlace({ name: place.name, latitude: place.latitude, longitude: place.longitude, placeId: place.id }, place.address ?? '');
    setDetail({ kind: 'registered', place });
  };

  const openGeneral = (place: TempPlace, searchResult?: KakaoLocalResult) => {
    choosePlace({ name: place.name, latitude: place.latitude, longitude: place.longitude, generalPlaceId: place.generalPlaceId }, place.address);
    setDetail({ kind: 'general', place, searchResult });
  };

  const openSearchResult = (k: KakaoLocalResult) => openGeneral(searchResultPlace(k), k);

  const closeDetail = () => {
    generation.current += 1;
    setDetail(null); setSelectedPlace(null); setMarker(null); setAddress(null); setResolving(false);
  };

  // 네이버 지도 기본 심벌(일반 장소). 패치된 네이티브는 이름 있는 심벌 탭을 소비하므로
  // 이 핸들러가 없으면 일반 장소를 눌러도 아무 일도 일어나지 않는다.
  const handleSymbolTap = ({ latitude, longitude, caption }: { latitude: number; longitude: number; caption: string }) => {
    const symbol = { latitude, longitude, caption };
    const registered = findPlaceAtMapSymbol(symbol, visibleFavoritePlaces) ?? findPlaceAtMapSymbol(symbol, windowedPlaces);
    if (registered) { openRegistered(registered); return; }
    const favorite = findPlaceAtMapSymbol(symbol, visibleGeneralFavorites);
    if (favorite) { openGeneral(generalFavoritePlace(favorite)); return; }
    const result = findPlaceAtMapSymbol(symbol, generalResults.map(k => ({ ...searchResultPlace(k), k })));
    if (result) { openSearchResult(result.k); return; }
    openGeneral({ name: caption, address: '', latitude, longitude, categoryPending: true });
    const same = (place: TempPlace) => place.name === caption && place.latitude === latitude;
    const update = (apply: (place: TempPlace) => TempPlace) =>
      setDetail(prev => (prev?.kind === 'general' && same(prev.place) ? { kind: 'general', place: apply(prev.place) } : prev));
    void coordToAddress(latitude, longitude).then(found => { if (found) update(place => ({ ...place, address: found })); }).catch(() => {});
    void resolveSymbolPlace(caption, latitude, longitude).catch(() => null)
      .then(apply => update(place => ({ ...(apply ? apply(place) : place), categoryPending: false })));
  };

  const confirmDetail = () => {
    if (!detail) return;
    const { place } = detail;
    onPick(detail.kind === 'registered'
      ? { latitude: place.latitude, longitude: place.longitude, name: place.name, placeId: detail.place.id, address: place.address ?? null }
      : { latitude: place.latitude, longitude: place.longitude, name: place.name, generalPlaceId: detail.place.generalPlaceId, address: place.address || null, searchResult: detail.searchResult });
  };

  const renderContent = (insets: EdgeInsets) => {
    pickerInsets.current = insets;
    return (
    <>
      {/* 모달 안은 앱 루트의 제스처 영역 밖이라 상세 시트 드래그를 위해 따로 감싼다. */}
      <GestureHandlerRootView style={[styles.root, { backgroundColor: colors.background }]}>
        <MarkerMotionContext.Provider value={markerMotion.controller}>
        <MarkerAppearContext.Provider value={markerAppear}>
        <NaverMapView
          ref={mapRef}
          onInitialized={() => { mapReady.current=true; markerMotion.cameraIdle(); void projectPlaces(); showNearestResult(); }}
          onCameraChanged={({ reason }) => { if (reason === 'Gesture') resultFitPending.current = false; markerMotion.cameraChanged(); projection.current += 1; setHitAreas(NO_HIT_AREAS); }}
          onCameraIdle={(e) => {
            markerMotion.cameraIdle();
            // 마커를 그리는 범위는 메인 지도처럼 카메라가 멈췄을 때만 갱신한다.
            setMapCenter({ latitude: e.latitude, longitude: e.longitude, zoom: e.zoom ?? DEFAULT_ZOOM, region: e.region });
            void projectPlaces();
          }}
          locationOverlay={{ isVisible: false }}
          style={StyleSheet.absoluteFill}
          mapType="Basic"
          isNightModeEnabled={colorScheme === 'dark'}
          isShowLocationButton={false}
          isShowCompass={false}
          isShowScaleBar={false}
          isShowZoomControls={false}
          locale="ko"
          initialCamera={{
            latitude: initial?.latitude ?? DEFAULT_CENTER[1],
            longitude: initial?.longitude ?? DEFAULT_CENTER[0],
            zoom: initial ? 16 : DEFAULT_ZOOM,
          }}
          onTapMap={handleTap}
          onTapSymbol={allowPlaces ? handleSymbolTap : undefined}>
          {allowPlaces && (
            <RegisteredPlaceMarkers places={windowedPlaces}
              selectedPlaceId={detail?.kind === 'registered' ? detail.place.id : null}
              operationalStatuses={operationalStatuses} dark={dark}
              onTap={openRegistered} />
          )}
          {allowPlaces && (
            <FavoritePlaceMarkers
              places={visibleFavoritePlaces}
              general={visibleGeneralFavorites}
              selectedPlaceId={selectedRegistered?.id ?? null}
              selectedGeneralId={selectedGeneralFavorite?.id ?? null}
              operationalStatuses={operationalStatuses} dark={dark}
              onTapPlace={openRegistered}
              onTapGeneral={place => openGeneral(generalFavoritePlace(place))} />
          )}
          {allowPlaces && generalResults.map(k => {
            const common = { latitude: k.latitude, longitude: k.longitude, globalZIndex: PLACE_MARKER_GLOBAL_Z_INDEX,
              isForceShowIcon: true, isHideCollidedSymbols: true };
            const caption = { text: k.placeName, textSize: 12, ...captionColors };
            return <PlaceMarkerTransition key={searchResultKey(k)} selected={k === selectedResult}
              circle={{ ...common, image: GENERAL_MARKER_CIRCLE, width: 30, height: 30, anchor: { x: 0.5, y: 0.5 }, zIndex: 20,
                isHideCollidedCaptions: true, caption: { ...caption, minZoom: 8 }, onTap: () => openSearchResult(k) }}
              pin={{ ...common, image: require('@/assets/images/markers/general.png'), width: 32, height: 37, zIndex: 100, caption }} />;
          })}
          {/* 화면 범위 밖에서 선택된 장소도 핀을 유지한다. */}
          {selectedRegistered && !selectedRegisteredInLayer && (
            <NaverMapMarkerOverlay
              latitude={selectedRegistered.latitude}
              longitude={selectedRegistered.longitude}
              image={placeMarkerImage(selectedRegistered.category, {
                pin: true, favorite: favoriteIds.has(selectedRegistered.id), temporarilyClosed: selectedClosed,
              })}
              width={38}
              height={44}
              anchor={{ x: 0.5, y: 1 }}
              globalZIndex={PLACE_MARKER_GLOBAL_Z_INDEX}
              zIndex={100}
              isForceShowIcon
              isHideCollidedSymbols
              caption={{ text: markerCaption(selectedRegistered.name, selectedClosed), textSize: 12, ...markerCaptionColors(dark, selectedClosed) }} />
          )}
          <SelectedPoiMarker marker={detail?.kind === 'general' && !selectedFavoriteInLayer && !selectedResultInLayer ? {
            latitude: detail.place.latitude,
            longitude: detail.place.longitude,
            image: selectedGeneralFavorite ? GENERAL_MARKER_FAV : require('@/assets/images/markers/general.png'),
            width: selectedGeneralFavorite ? 38 : 32,
            height: selectedGeneralFavorite ? 44 : 37,
            zIndex: selectedGeneralFavorite ? 100 : 90,
            caption: selectedGeneralFavorite ? { text: detail.place.name, textSize: 13, ...captionColors } : undefined,
          } : null} />
          {/* 빈 지도를 탭해 찍은 지점. 장소를 고르면 위의 장소 핀이 대신한다. */}
          {marker && !detail && (
            <NaverMapMarkerOverlay
              latitude={marker.latitude}
              longitude={marker.longitude}
              image={require('@/assets/images/markers/general.png')}
              width={38}
              height={44}
              anchor={{ x: 0.5, y: 1 }}
            />
          )}
        </NaverMapView>
        </MarkerAppearContext.Provider>
        </MarkerMotionContext.Provider>
        <MarkerMotionHost name={markerMotion.controller.hostName} onLayout={() => {
          markerMotion.layoutChanged();
          if (Platform.OS === 'ios') void projectPlaces();
        }} />

        {/* SDK 마커 탭이 누락돼도 정지한 지도 위의 실제 터치 영역으로 선택한다. */}
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          {hitAreas.map(point => (
            <Pressable key={point.key}
              accessibilityRole="button" accessibilityLabel={`${point.name}, ${point.favorite ? '즐겨찾기' : '장소'} 선택`}
              onPress={event => pressHitArea(point, event)}
              onAccessibilityTap={point.open}
              style={{ position: 'absolute', left: point.x - MAP_HIT_SIZE / 2, top: point.y - MAP_HIT_SIZE / 2, width: MAP_HIT_SIZE, height: MAP_HIT_SIZE }} />
          ))}
        </View>

        <GlassButton
          accessibilityLabel="위치 선택 닫기"
          accessibilityRole="button"
          onPress={onClose}
          compact
          style={[
            styles.close,
            isAndroid
              ? { top: insets.top + CLOSE_MARGIN, left: insets.left + CLOSE_MARGIN }
              : { top: insets.top + 12 },
          ]}>
          <CloseIcon size={20} color={colors.text} />
        </GlassButton>

        {/* 상세는 닫힌 상태부터 마운트해 첫 스냅과 닫힘 애니메이션을 보존한다. */}
        {allowPlaces && (
          <>
            <PlaceBottomSheet
              place={selectedRegistered}
              handoff={sheetHandoff}
              replacing={detail?.kind === 'general'}
              onClose={closeDetail}
              pickAction={{ label: confirmLabel, onPress: confirmDetail }}
            />
            <TempPlaceSheet
              place={detail?.kind === 'general' ? detail.place : null}
              handoff={sheetHandoff}
              replacing={detail?.kind === 'registered'}
              onClose={closeDetail}
              pickAction={{ label: confirmLabel, onPress: confirmDetail }}
            />
          </>
        )}

        {!detail && <View
          style={[
            styles.footer,
            {
              paddingBottom: insets.bottom + 16,
              backgroundColor: colors.background,
              borderTopColor: colors.border,
            },
          ]}>
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={16} color={colors.textSecondary} />
            <Text style={[styles.address, { color: colors.text }]} numberOfLines={2}>
              {!marker
                ? '지도를 눌러 위치를 찍어주세요.'
                : resolving
                  ? '위치 확인 중…'
                  : (selectedPlace?.name ?? address ?? '주소를 찾을 수 없는 지점')}
            </Text>
          </View>
          <Pressable
            accessibilityLabel={confirmLabel}
            accessibilityRole="button"
            accessibilityState={{ disabled: !marker || resolving, busy: resolving }}
            onPress={() => marker && onPick({ ...marker, ...selectedPlace, address })}
            disabled={!marker || resolving}
            style={({ pressed }) => [
              styles.confirm,
              {
                backgroundColor: colors.tint,
                opacity: !marker || resolving ? 0.4 : pressed ? 0.7 : 1,
              },
            ]}>
            {resolving ? (
              <ActivityIndicator size="small" color={colors.background} />
            ) : (
              <Text style={[styles.confirmText, { color: colors.background }]}>{confirmLabel}</Text>
            )}
          </Pressable>
        </View>}
      </GestureHandlerRootView>
    </>
    );
  };
  if (layer) return <MapPickerLayer visible={visible} height={window.height}>{renderContent(parentInsets)}</MapPickerLayer>;
  // 길안내의 검색 시트는 상태 표시줄 아래에서 시작해 위 여백이 0이다. 화면 전체를 덮는 이 창은 여백을 직접 잰다.
  return (
    <Modal visible={visible} animationType="slide" supportedOrientations={supportedOrientations}
      onRequestClose={onClose} onDismiss={onDismiss}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <SafeAreaInsetsContext.Consumer>{insets => renderContent(insets ?? parentInsets)}</SafeAreaInsetsContext.Consumer>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  close: {
    position: 'absolute',
    left: CLOSE_MARGIN,
    width: HEADER_CONTROL_SIZE,
    height: HEADER_CONTROL_SIZE,
    borderRadius: HEADER_CONTROL_SIZE / 2,
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    gap: 14,
  },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  address: { flex: 1, fontSize: 15, fontWeight: '600' },
  confirm: { borderRadius: 12, paddingVertical: 15, alignItems: 'center' },
  confirmText: { fontSize: 15, fontWeight: '700' },
});

function generalFavoritePlace({ name, address, latitude, longitude, phone, providerId, placeUrl, generalPlaceId }: GeneralFavorite): TempPlace {
  return { name, address, latitude, longitude, phone, providerId, placeUrl, generalPlaceId };
}

function searchResultPlace(k: KakaoLocalResult): TempPlace {
  return { name: k.placeName, address: k.roadAddress || k.address, latitude: k.latitude, longitude: k.longitude,
    phone: k.phone || undefined, providerId: k.providerId, placeUrl: k.placeUrl, generalPlaceId: k.generalPlaceId,
    categoryGroupCode: k.categoryGroupCode, categoryName: k.categoryName };
}

const searchResultKey = (k: KakaoLocalResult) =>
  `result-${k.generalPlaceId ?? k.providerId ?? `${k.latitude}:${k.longitude}:${k.placeName}`}`;
