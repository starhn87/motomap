import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import * as headerSpacing from '../components/navigation/headerSpacing';
import { findPlaceAtMapSymbol } from '../lib/searchMatching';
import { sameSearchPlace } from '../lib/placeSearchResults';
import { cameraForNearestResult } from '../lib/resultCamera';
import { haversine } from '../lib/distance';
import { mapRenderWindowContains } from '../lib/mapWindow';
import * as mapHitAreas from '../lib/mapHitAreas';

function setup(overrides: Record<string, unknown> = {}, platform = 'android', { top = 0, left = 0, parentInsets = undefined as { top: number; left: number; bottom: number } | undefined } = {}) {
  const values: any[] = [], effects: any[] = [], scheduled: (() => void)[] = [];
  let cursor = 0, effectCursor = 0, dirty = false, tree: any;
  const addresses: { resolve: (address: string) => void }[] = [], picked: any[] = [];
  const react = {
    useState(initial: any) {
      const index = cursor++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], (next: any) => {
        const value = typeof next === 'function' ? next(values[index]) : next;
        if (!Object.is(values[index], value)) { values[index] = value; dirty = true; }
      }];
    },
    useRef(initial: any) { return react.useState(() => ({ current: initial }))[0]; },
    useMemo(run: any, deps: any[]) {
      const slot = react.useState(() => ({ deps: null as any[] | null, value: undefined as any }))[0];
      if (!slot.deps || deps.some((value, i) => !Object.is(value, slot.deps![i]))) { slot.deps = deps; slot.value = run(); }
      return slot.value;
    },
    useEffect(run: any, deps: any[]) {
      const index = effectCursor++, old = effects[index];
      if (old && deps.every((value, i) => Object.is(value, old.deps[i]))) return;
      scheduled.push(() => { old?.cleanup?.(); effects[index] = { deps, cleanup: run() }; });
    },
  };
  const jsx = (type: unknown, props: any) => ({ type, props });
  const favorites = {
    places: [{ id: 'favorite', name: '이름 몰랐던 카페', address: '주소', latitude: 37.5, longitude: 127, category: 'cafe' }],
    general: [{ id: 'fav-general', name: '바닷가 풀빌라', address: '바닷가 주소', latitude: 37.52, longitude: 127.02, generalPlaceId: 'general-saved' }],
  };
  // 등록 장소 조회 결과 — 즐겨찾기와 같은 장소는 별 마커만 남아야 한다.
  const registered = [favorites.places[0], { id: 'repair', name: '바이크 정비소', address: '정비소 주소', latitude: 37.5005, longitude: 127.0005, category: 'repair_shop' }];
  const placeQueries: any[] = [];
  const mod = loadModule<any>('components/map/MapPickerModal.tsx', {
    '@/components/navigation/headerSpacing': headerSpacing,
    '@/components/ui/GlassButton': { __esModule: true, default: 'GlassButton' },
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Pressable', Modal: 'Modal', ActivityIndicator: 'Spinner', useWindowDimensions: () => ({ width: 400, height: 900 }), Platform: { OS: platform }, StyleSheet: { create: (v: any) => v, absoluteFill: {} } },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@mj-studio/react-native-naver-map': { NaverMapView: 'Map', NaverMapMarkerOverlay: 'Marker' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => parentInsets ?? { top, left, bottom: 0 }, initialWindowMetrics: null,
      SafeAreaProvider: 'SafeAreaProvider', SafeAreaInsetsContext: { Consumer: 'InsetsConsumer' } },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/ui/CloseIcon': { __esModule: true, default: 'Close' }, '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/api/kakaoLocal': { coordToAddress: async () => new Promise(resolve => { addresses.push({ resolve }); }) },
    '@/constants/mapStyle': { DEFAULT_CENTER: [127,37], DEFAULT_ZOOM: 15 },
    '@/hooks/useFavorites': { useFavoritePlaces: () => ({ data: favorites }) },
    '@/constants/markerImages': { placeMarkerImage: (category: string, options: { favorite?: boolean }) => options.favorite ? 'favorite-pin' : `${category}-pin`, GENERAL_MARKER_FAV: 'general-favorite-pin', GENERAL_MARKER_CIRCLE: 'general-circle' },
    '@/lib/api/favorites': { findGeneralFavorite: (list: any[], place: any) => list.find(item => item.name === place.name) },
    '@/components/map/MapPickerLayer': { __esModule: true, default: 'MapPickerLayer' },
    '@/components/map/FavoritePlaceMarkers': { __esModule: true, default: 'Favorites' },
    '@/components/map/MarkerMotion': {
      MarkerMotionContext: { Provider: 'MarkerMotionProvider' },
      MarkerMotionHost: 'MarkerMotionHost',
      useMapMarkerMotion: (map: any) => ({
        controller: {
          hostName: 'picker',
          async project(point: any) {
            if (map.current?.projectForMotion) return map.current.projectForMotion(point);
            const screen = await map.current?.coordinateToScreen(point);
            return screen?.isValid ? { x: screen.screenX, y: screen.screenY } : null;
          },
        },
        cameraChanged() {}, cameraIdle() {}, layoutChanged() {},
      }),
    },
    '@/components/map/markerAppear': { MarkerAppearContext: { Provider: 'MarkerAppearProvider' }, useMarkerAppearScope: () => null },
    '@/components/map/PlaceMarkerTransition': { __esModule: true, default: 'Transition', SelectedPoiMarker: 'SelectedPoiMarker' },
    '@/assets/images/markers/general.png': 'pin',
    '@/hooks/usePlaces': { usePlaces: (_c: any, enabled: boolean) => { placeQueries.push({ enabled }); return { data: enabled ? registered : undefined }; }, isInMapRenderWindow: () => true },
    '@/hooks/usePlaceOperationalStatus': { usePlaceOperationalStatuses: () => ({ data: {} }) },
    '@/components/map/RegisteredPlaceMarkers': { __esModule: true, default: 'Registered', PLACE_MARKER_GLOBAL_Z_INDEX: 1, markerCaption: (name: string) => name, markerCaptionColors: () => ({}) },
    'react-native-gesture-handler': { GestureHandlerRootView: 'GestureRoot' },
    '@/components/map/PlaceBottomSheet': { __esModule: true, default: 'PlaceSheet' },
    '@/components/map/usePlaceSheetHandoff': { usePlaceSheetHandoff: () => react.useRef(null) },
    '@/components/map/TempPlaceSheet': { __esModule: true, default: 'TempSheet' },
    '@/lib/symbolPlace': { resolveSymbolPlace: async () => (prev: any) => ({ ...prev, generalPlaceId: 'general-resolved' }) },
    '@/lib/searchMatching': { findPlaceAtMapSymbol },
    '@/lib/placeSearchResults': { sameSearchPlace },
    '@/lib/resultCamera': { cameraForNearestResult }, '@/lib/distance': { haversine }, '@/lib/mapWindow': { mapRenderWindowContains }, '@/lib/mapHitAreas': mapHitAreas,
  });
  const props: Record<string, any> = { visible: true, initial: null, allowPlaces: true, confirmLabel: '경유지 추가', onClose() {}, onPick: (point: any) => { picked.push(point); }, ...overrides };
  const render = () => {
    for (let attempt = 0; attempt < 20; attempt++) {
      cursor = effectCursor = 0; dirty = false; tree = mod.default(props);
      while (scheduled.length) scheduled.shift()!();
      if (!dirty) return;
    }
    throw Error('렌더가 안정화되지 않음');
  };
  const all = (type: string, node = tree): any[] => !node || typeof node !== 'object' ? [] : Array.isArray(node)
    ? node.flatMap(child => all(type, child)) : [...(node.type === type ? [node] : []),
      ...all(type, node.type === 'InsetsConsumer' ? node.props.children({ top, left, bottom: 0 }) : node.props?.children ?? null)];
  const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); render(); };
  render();
  // 일반 장소 시트는 닫힌 채(place=null) 계속 붙어 있으므로 장소가 든 시트만 연 것으로 본다.
  const sheet = () => [...all('PlaceSheet'), ...all('TempSheet')].find(node => node.props.place);
  const tapFavorite = () => { all('Favorites')[0].props.onTapPlace(favorites.places[0]); render(); };
  return { stale: () => dirty, props, render, all, flush, addresses, picked, placeQueries, sheet, tapFavorite, favorites };
}

test('지도 선택 닫기는 iOS와 Android에서 44pt 원 안에 X를 놓고 기존 여백을 지킨다', () => {
  let closed = false;
  const insets = { top: 24, left: 16 };
  const android = setup({ onClose: () => { closed = true; } }, 'android', insets).all('GlassButton')[0].props;
  const ios = setup({}, 'ios', insets).all('GlassButton')[0].props;
  const androidStyle = Object.assign({}, ...android.style);
  const iosStyle = Object.assign({}, ...ios.style);

  assert.equal(androidStyle.top, 40);
  assert.equal(androidStyle.left, 32);
  assert.equal(iosStyle.top, 36);
  assert.equal(iosStyle.left, 16);
  for (const button of [android, ios]) {
    const surface = Object.assign({}, ...button.style);
    assert.equal(surface.width, 44);
    assert.equal(surface.height, 44);
    assert.equal(surface.borderRadius, 22);
    assert.equal(button.compact, true, '안쪽 버튼 최소 크기가 테두리 안의 영역보다 커지지 않는다');
    assert.equal(button.children.type, 'Close');
  }
  android.onPress();
  assert.equal(closed, true);
});

test('길안내 시트처럼 위 여백이 0인 곳에서 열어도 X는 상태 표시줄 아래에 놓인다', () => {
  for (const [platform, expected] of [['android', 75], ['ios', 71]] as const) {
    const button = setup({}, platform, { top: 59, parentInsets: { top: 0, left: 0, bottom: 0 } }).all('GlassButton')[0].props;
    assert.equal(Object.assign({}, ...button.style).top, expected);
  }
});

test('지도에서 즐겨찾기를 선택하면 ID를 보존하고 이전 역지오코딩이 덮지 않는다', async () => {
  const f = setup();
  f.all('Map')[0].props.onTapMap({ latitude: 37, longitude: 127 }); f.render();
  f.tapFavorite();
  f.addresses[0].resolve('이전 지도 탭 주소'); await f.flush();
  f.sheet().props.pickAction.onPress();
  assert.equal(f.picked[0].placeId, 'favorite'); assert.equal(f.picked[0].name, '이름 몰랐던 카페');
  assert.equal(f.picked[0].address, '주소');
});
test('지도 정지 후 즐겨찾기 터치 영역을 투영하고 이동 시 오래된 영역을 제거한다', async () => {
  const f = setup(), map = f.all('Map')[0];
  map.props.ref.current = { coordinateToScreen: async () => ({ isValid: true, screenX: 120, screenY: 200 }) };
  map.props.onInitialized(); await f.flush();
  let hit = f.all('Pressable').find(node => node.props.accessibilityLabel?.includes('즐겨찾기 선택'));
  assert.equal(hit.props.style.left, 98); assert.equal(hit.props.style.width, 44);
  map.props.onCameraChanged({ reason: 'Gesture' }); f.render();
  assert.equal(f.all('Pressable').filter(node => node.props.accessibilityLabel?.includes('즐겨찾기 선택')).length, 0);
  f.all('Map')[0].props.onCameraIdle({ latitude: 37.5, longitude: 127, zoom: 16 }); await f.flush();
  hit = f.all('Pressable').find(node => node.props.accessibilityLabel?.includes('즐겨찾기 선택'));
  hit.props.onPress({ nativeEvent: {} }); f.render();
  f.sheet().props.pickAction.onPress();
  assert.equal(f.picked[0].placeId, 'favorite');
});
test('지도에서 선택에도 메인 지도처럼 등록(바이크 특화) 장소 마커를 보여 주고 선택하면 ID를 보존한다', async () => {
  const f = setup(), map = f.all('Map')[0];
  map.props.ref.current = { coordinateToScreen: async () => ({ isValid: true, screenX: 120, screenY: 200 }) };
  map.props.onInitialized(); await f.flush();
  assert(f.placeQueries.some(q => q.enabled), '열자마자 등록 장소를 조회');
  const layer = f.all('Registered')[0];
  assert.deepEqual(layer.props.places.map((p: any) => p.id), ['repair']);
  assert(f.all('Pressable').some(node => node.props.accessibilityLabel === '바이크 정비소, 장소 선택'));
  layer.props.onTap(layer.props.places[0]); f.render();
  f.sheet().props.pickAction.onPress();
  assert.equal(f.picked[0].placeId, 'repair'); assert.equal(f.picked[0].address, '정비소 주소');
});

test('iOS 지도 피커는 터치 영역도 마커 모션과 같은 투영 경로에 한 점씩 요청한다', async () => {
  const f = setup({}, 'ios'), map = f.all('Map')[0];
  const pending: { name: string; resolve: (screen: { x: number; y: number }) => void }[] = [];
  map.props.ref.current = { projectForMotion: ({ name }: { name: string }) => new Promise(resolve => pending.push({ name, resolve })) };
  map.props.onInitialized();
  assert.deepEqual(pending.map(point => point.name), ['이름 몰랐던 카페']);
  pending[0].resolve({ x: 120, y: 200 });
  await f.flush();
  assert.deepEqual(pending.map(point => point.name), ['이름 몰랐던 카페', '바닷가 풀빌라']);
  map.props.onCameraChanged({ reason: 'Gesture' });
  pending[1].resolve({ x: 140, y: 220 });
  await f.flush();
  assert.equal(pending.length, 2);
  assert.equal(f.all('Pressable').filter(node => node.props.accessibilityLabel?.includes('즐겨찾기 선택')).length, 0);
});

test('장소를 고르면 상세 시트에 경유지 추가 버튼만 두고 하단 확인 바는 숨긴다', async () => {
  const f = setup();
  f.tapFavorite();
  assert.equal(f.sheet().type, 'PlaceSheet'); assert.equal(f.sheet().props.pickAction.label, '경유지 추가');
  assert.equal(f.all('Pressable').some(node => node.props.accessibilityLabel === '경유지 추가'), false);
  f.sheet().props.onClose(); f.render();
  assert.equal(f.sheet(), undefined);
  assert(f.all('Pressable').some(node => node.props.accessibilityLabel === '경유지 추가'));
});

test('일반 장소 심벌을 탭하면 일반 장소 상세로 고르고, 빈 지도 탭이 그 선택을 좌표 핀으로 덮지 않는다', async () => {
  const f = setup();
  assert.equal(f.all('TempSheet')[0].props.place, null, '일반 장소 시트는 닫힌 채 미리 붙어 있다');
  f.all('Map')[0].props.onTapSymbol({ latitude: 37.51, longitude: 127.01, caption: '동네 국밥' }); await f.flush();
  assert.equal(f.sheet().type, 'TempSheet'); assert.equal(f.sheet().props.place.name, '동네 국밥');
  assert.equal(f.all('TempSheet').length, 1, '장소가 들어오기 전부터 붙어 있던 같은 시트를 연다');
  assert.equal(f.sheet().props.place.generalPlaceId, 'general-resolved');
  f.sheet().props.pickAction.onPress();
  assert.equal(f.picked[0].name, '동네 국밥'); assert.equal(f.picked[0].generalPlaceId, 'general-resolved');
  const lookups = f.addresses.length;
  f.all('Map')[0].props.onTapMap({ latitude: 37, longitude: 127 }); f.render();
  assert.equal(f.sheet(), undefined); assert.equal(f.addresses.length, lookups, '시트를 닫는 탭은 새 지점을 찍지 않는다');
  assert.equal(f.all('Marker').filter(node => node.props.image === 'pin').length, 0);
});

test('길찾기 지점 선택은 핀 없이 열리고, 위험 제보 선택기는 초기 위치 핀을 유지한다', () => {
  const route = setup({ initial: { latitude: 37.5, longitude: 127 } });
  const confirm = route.all('Pressable').find(node => node.props.accessibilityLabel === '경유지 추가');
  assert.equal(confirm.props.disabled, true); assert.equal(route.addresses.length, 0);
  const hazard = setup({ initial: { latitude: 37.5, longitude: 127 }, allowPlaces: false, confirmLabel: undefined });
  assert.equal(hazard.all('Marker').length, 1); assert.equal(hazard.addresses.length, 1);
});


test('보이는 장소 선택은 그 마커 계층에서 전환하고 좌표 핀을 중복 표시하지 않는다', async () => {
  const f = setup();
  f.all('Map')[0].props.onTapMap({ latitude: 37, longitude: 127 }); f.render();
  assert.equal(f.all('Marker').filter(node => node.props.image === 'pin').length, 1, '빈 지도 탭은 좌표 핀');
  f.tapFavorite();
  assert.equal(f.all('Favorites')[0].props.selectedPlaceId, 'favorite');
  assert.equal(f.all('Marker').length, 0);
  f.sheet().props.onClose(); f.render();
  assert.equal(f.all('Favorites')[0].props.selectedPlaceId, null);
  assert.equal(f.all('Marker').length, 0);

  f.all('Favorites')[0].props.onTapGeneral(f.favorites.general[0]); f.render();
  assert.equal(f.all('Favorites')[0].props.selectedGeneralId, 'fav-general');
  assert.equal(f.all('SelectedPoiMarker')[0].props.marker, null);
  assert.equal(f.sheet().props.place.generalPlaceId, 'general-saved');

  f.sheet().props.onClose(); f.render();
  f.all('Map')[0].props.onTapSymbol({ latitude: 37.51, longitude: 127.01, caption: '동네 국밥' }); f.render();
  assert.equal(f.all('SelectedPoiMarker')[0].props.marker.image, 'pin');
  assert.equal(f.all('Marker').length, 0);
});

test('등록 장소와 즐겨찾기의 지도 심벌을 눌러도 보이던 마커로 선택한다', () => {
  const f = setup();
  const map = () => f.all('Map')[0].props;
  map().onCameraIdle({ latitude: 37.5, longitude: 127, zoom: 16 });
  f.render();

  map().onTapSymbol({ latitude: 37.5006, longitude: 127.0005, caption: '바이크 정비소' });
  f.render();
  assert.equal(f.sheet().type, 'PlaceSheet');
  assert.equal(f.sheet().props.place.id, 'repair');
  assert.equal(f.all('SelectedPoiMarker')[0].props.marker, null);

  map().onTapSymbol({ latitude: 37.5, longitude: 127, caption: '이름 몰랐던 카페' });
  f.render();
  assert.equal(f.all('Favorites')[0].props.selectedPlaceId, 'favorite');
  assert.equal(f.all('SelectedPoiMarker')[0].props.marker, null);

  map().onTapSymbol({ latitude: 37.5201, longitude: 127.02, caption: '바닷가 풀빌라' });
  f.render();
  assert.equal(f.sheet().props.place.generalPlaceId, 'general-saved');
  assert.equal(f.all('Favorites')[0].props.selectedGeneralId, 'fav-general');
  assert.equal(f.all('SelectedPoiMarker')[0].props.marker, null);
  assert.equal(f.addresses.length, 0);

  map().onTapSymbol({ latitude: 37.5201, longitude: 127.02, caption: '옆 가게' });
  f.render();
  assert.equal(f.sheet().props.place.name, '옆 가게');
  assert.equal(f.all('SelectedPoiMarker')[0].props.marker.image, 'pin');
});

const result = (placeName: string, latitude: number, longitude: number, extra = {}) => ({ kind: 'kakao' as const, k: {
  placeName, address: `${placeName} 지번`, roadAddress: `${placeName} 도로명`, latitude, longitude, phone: '02-000-0000', ...extra } });
const base = { latitude: 37.5, longitude: 127 };
const nearResult = result('스타벅스 가까운점', 37.501, 127.001, { providerId: 'near' });

function openWithResults(searchResults: any[]) {
  const f = setup({ initial: base, searchResults });
  const cameras: any[] = [];
  const map = f.all('Map')[0].props;
  map.ref.current = { animateCameraTo: (camera: any) => cameras.push(camera), coordinateToScreen: async () => ({ isValid: true, screenX: 120, screenY: 200 }) };
  map.onInitialized(); f.render();
  return { ...f, cameras };
}

test('검색 결과는 일반 장소 마커로 찍고, 즐겨찾기와 등록 장소로 이미 보이는 곳은 겹쳐 찍지 않는다', () => {
  const f = openWithResults([
    nearResult,
    result('바이크 정비소', 37.5005, 127.0005, { providerId: 'repair-kakao' }),
    result('바닷가 풀빌라', 37.52, 127.02),
    { kind: 'place', place: { id: 'repair', name: '바이크 정비소', latitude: 37.5005, longitude: 127.0005, category: 'repair_shop' } },
    { kind: 'place', place: { id: 'found', name: '검색한 등록 카페', latitude: 37.5, longitude: 127.002, category: 'cafe' } },
  ]);
  assert.deepEqual(f.all('Transition').map(node => node.props.circle.caption.text), ['스타벅스 가까운점']);
  assert.equal(f.all('Transition')[0].props.circle.image, 'general-circle');
  assert.deepEqual(Array.from(f.all('Registered')[0].props.places, (place: any) => place.id), ['repair', 'found']);
  assert.equal(f.all('Favorites')[0].props.general.length, 1);
});

test('결과 마커와 터치 영역, 같은 이름의 지도 심벌은 일반 장소 시트로 이어지고 원래 결과를 그대로 넘긴다', async () => {
  const taps = [
    (f: any) => f.all('Transition')[0].props.circle.onTap(),
    (f: any) => f.all('Pressable').find((node: any) => node.props.accessibilityLabel === '스타벅스 가까운점, 장소 선택').props.onPress({ nativeEvent: {} }),
    (f: any) => f.all('Map')[0].props.onTapSymbol({ latitude: 37.50101, longitude: 127.001, caption: '스타벅스 가까운점' }),
  ];
  for (const tap of taps) {
    const f = openWithResults([nearResult]); await f.flush(); await f.flush(); await f.flush();
    tap(f); f.render();
    assert.equal(f.sheet().type, 'TempSheet');
    assert.equal(f.sheet().props.place.providerId, 'near');
    assert.equal(f.all('Transition')[0].props.selected, true);
    assert.equal(f.all('SelectedPoiMarker')[0].props.marker, null, '선택 핀을 두 번 그리지 않는다');
    f.sheet().props.pickAction.onPress();
    assert.equal(f.picked[0].name, '스타벅스 가까운점');
    assert.equal(f.picked[0].address, '스타벅스 가까운점 도로명');
    assert.equal(f.picked[0].searchResult, nearResult.k);
  }
});

test('지도를 끄는 동안 비어 있는 터치 영역 때문에 다시 렌더하지 않는다', () => {
  const f = setup();
  const move = () => f.all('Map')[0].props.onCameraChanged({ reason: 'Gesture' });
  move(); f.render();
  move();
  assert.equal(f.stale(), false);
});

test('결과가 이미 보이면 지도를 두고, 하나도 안 보일 때만 가까운 결과로 한 번 옮긴다', () => {
  const outside = result('스타벅스 화면 밖', 37.53, 127), farther = result('스타벅스 먼곳', 37.6, 127);
  assert.equal(openWithResults([nearResult, farther]).cameras.length, 0);
  const f = openWithResults([farther, outside]);
  assert.equal(f.cameras.length, 1);
  assert(f.cameras[0].zoom < 16);
  assert(f.cameras[0].latitude > 37.5 && f.cameras[0].latitude < 37.53);
  f.props.searchResults = [farther]; f.render();
  assert.equal(f.cameras.length, 1);
});

test('늦게 온 결과도 보이게 맞추지만, 사용자가 지도를 움직였거나 지점을 찍었으면 옮기지 않는다', () => {
  const late = [result('스타벅스 화면 밖', 37.53, 127)];
  const waiting = openWithResults([]);
  waiting.props.searchResults = late; waiting.render();
  assert.equal(waiting.cameras.length, 1);
  const moved = openWithResults([]);
  moved.all('Map')[0].props.onCameraChanged({ reason: 'Gesture' });
  moved.props.searchResults = late; moved.render();
  assert.equal(moved.cameras.length, 0);
  const tapped = openWithResults([]);
  tapped.all('Map')[0].props.onTapMap(base); tapped.render();
  tapped.props.searchResults = late; tapped.render();
  assert.equal(tapped.cameras.length, 0);
});

test('먼 지역의 결과는 기준 위치까지 넓히지 않고 결과 쪽으로 옮긴다', () => {
  const view = { width: 400, height: 900, top: 80, bottom: 120 };
  const camera = cameraForNearestResult({ ...base, zoom: 16 }, view, [{ latitude: 35.16, longitude: 129.16 }])!;
  assert.equal(camera.zoom, 15);
  assert(Math.abs(camera.latitude - 35.16) < 0.01 && Math.abs(camera.longitude - 129.16) < 0.001);
  // 화면 안이어도 확인 바 뒤에 있으면 보이는 것으로 치지 않는다.
  assert(cameraForNearestResult({ ...base, zoom: 16 }, view, [{ latitude: 37.4945, longitude: 127 }]));
});

test('겹친 마커는 위에 깔린 터치 영역이 아니라 누른 자리에 보이는 마커를 연다', async () => {
  // 별은 (120, 200), 등록 장소는 오른쪽으로 10pt. 등록 장소의 터치 영역이 별 위에 놓인다.
  const open = async (touch: { x: number; y: number } | null) => {
    const f = setup(), map = f.all('Map')[0];
    map.props.ref.current = { coordinateToScreen: async ({ latitude }: any) => ({ isValid: true,
      screenX: latitude === 37.5 ? 120 : latitude === 37.5005 ? 130 : 300, screenY: 200 }) };
    map.props.onInitialized(); await f.flush(); await f.flush();
    const top = f.all('Pressable').find(node => node.props.accessibilityLabel === '바이크 정비소, 장소 선택');
    top.props.onPress({ nativeEvent: touch ? { locationX: touch.x - top.props.style.left, locationY: touch.y - top.props.style.top } : {} });
    f.render();
    return f.sheet().props.place.id;
  };
  assert.equal(await open({ x: 120, y: 200 }), 'favorite', '별 가운데');
  assert.equal(await open({ x: 130, y: 200 }), 'favorite', '별에 가려진 자리');
  assert.equal(await open({ x: 140, y: 200 }), 'repair', '별 밖으로 나온 등록 마커');
  assert.equal(await open({ x: 134, y: 200 }), 'repair', '별의 흰 테두리 바로 바깥');
  assert.equal(await open(null), 'repair', 'Android 화면 읽기는 고른 항목');
  const ios = setup({}, 'ios'), map = ios.all('Map')[0];
  map.props.ref.current = { coordinateToScreen: async () => ({ isValid: true, screenX: 120, screenY: 200 }) };
  map.props.onInitialized(); await ios.flush(); await ios.flush();
  ios.all('Pressable').find(node => node.props.accessibilityLabel === '바이크 정비소, 장소 선택').props.onAccessibilityTap(); ios.render();
  assert.equal(ios.sheet().props.place.id, 'repair', 'iOS 화면 읽기는 별에 가려져도 고른 항목');
});

test('아이콘 밖을 누르거나 같은 층의 마커가 겹치면 가까운 쪽을 고른다', () => {
  const a = { id: 'a', x: 100, y: 100, zIndex: 10 }, b = { id: 'b', x: 112, y: 100, zIndex: 10 }, star = { id: 'star', x: 140, y: 100, zIndex: 50 };
  assert.equal(mapHitAreas.hitAreaAt([a, b], { x: 103, y: 100 })?.id, 'a');
  assert.equal(mapHitAreas.hitAreaAt([a, b], { x: 110, y: 100 })?.id, 'b');
  assert.equal(mapHitAreas.hitAreaAt([a, star], { x: 119, y: 100 })?.id, 'a', '둘 다 아이콘 밖');
  assert.equal(mapHitAreas.hitAreaAt([a], { x: 200, y: 100 }), undefined);
});
