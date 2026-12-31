import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import { findPlaceAtMapSymbol, findRegisteredPlace } from '../lib/searchMatching';

// 실제 컴포넌트를 렌더해 지도 초기화·카드 실측 순서와 SDK 호출 계약을 검사한다.
function previewHarness(os = 'ios', data: { places?: any[]; detail?: any; detailLoading?: boolean; offscreen?: string; general?: any[] } = {}) {
  const slots: any[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  let frames: { id: number; fn: () => void }[] = [];
  let frameId = 0;
  let timers: { id: number; fn: () => void; delay: number }[] = [];
  const globals = {
    setTimeout: (fn: () => void, delay: number) => { timers.push({ id: ++frameId, fn, delay }); return frameId; },
    clearTimeout: (id: number) => { timers = timers.filter((timer) => timer.id !== id); },
    requestAnimationFrame: (fn: () => void) => { frames.push({ id: ++frameId, fn }); return frameId; },
    cancelAnimationFrame: (id: number) => { frames = frames.filter((frame) => frame.id !== id); },
  };
  const cleanups: any[] = [];
  const calls: any[] = [];
  const camera = { animateCameraWithTwoCoords: (value: unknown) => calls.push(value) };
  const react = {
    useRef: (initial: unknown) => {
      const index = cursor++;
      return slots[index] ??= { current: index === 0 ? camera : initial };
    },
    useState: (initial: any) => {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
      return [slots[index], (value: any) => { slots[index] = value; }];
    },
    useMemo: (fn: () => unknown) => fn(),
    useEffect: (fn: () => any, deps: any[]) => {
      const index = cursor++;
      const previous = slots[index];
      if (!previous || deps.some((dep, i) => dep !== previous[i])) {
        effects.push(() => { cleanups[index]?.(); cleanups[index] = fn(); });
      }
      slots[index] = deps;
    },
  };
  const jsx = (type: unknown, props: any) => ({ type, props });
  const noop = () => {};
  let transitionEnd = (_event: { data: { closing: boolean } }) => {};
  const navigation = { addListener: (_name: string, run: typeof transitionEnd) => { transitionEnd = run; return noop; } };
  const shared = {
      'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
      'react-native-reanimated': { __esModule: true, default: { View: 'cover' }, ReduceMotion: {},
        FadeOut: { duration: () => ({ reduceMotion: () => 'fade' }) } },
      'react-native': { Platform: { OS: os }, StyleSheet: { absoluteFill: {} }, useWindowDimensions: () => ({ width: 375, height: 900, fontScale: 1 }) },
      'expo-router': { useRouter: () => ({ push: noop }), useNavigation: () => navigation },
  };
  const { default: PreviewMap } = loadModule<{ default: (props: any) => any }>(
    'components/navi/PreviewMap.tsx', {
      react,
      ...shared,
      '@/components/map/useFirstFrameCover': loadModule<any>('components/map/useFirstFrameCover.tsx', { react, ...shared }, globals),
      '@tanstack/react-query': { useQueryClient: () => ({}) },
      '@mj-studio/react-native-naver-map': {
        NaverMapView: 'map', NaverMapPathOverlay: 'path',
        NaverMapMultiPathOverlay: 'multi-path', NaverMapMarkerOverlay: 'marker',
      },
      '@/lib/distance': { approxMeters: () => 100 },
      '@/lib/searchMatching': { findPlaceAtMapSymbol, findRegisteredPlace },
      '@/modules/kakao-navi': { latLngsFromFlat: (flat: number[]) => Array.from({ length: flat.length / 2 }, (_, i) => ({ longitude: flat[i * 2], latitude: flat[i * 2 + 1] })) },
      '@/components/map/markerAppear': { AppearingMarker: 'marker', MarkerAppearContext: { Provider: 'provider' }, useMarkerAppearScope: () => null },
      '@/components/map/TempPlaceMarker': { __esModule: true, default: 'general-pin' },
      '@/hooks/usePlaces': { usePlaces: () => ({ data: data.places }), isInMapRenderWindow: (place: any) => !data.offscreen || place.id !== data.offscreen },
      '@/hooks/usePlace': { usePlace: (id: string | null) => id ? { data: data.detail, isLoading: !!data.detailLoading } : {} },
      '@/hooks/useFavorites': { useFavorites: () => ({ data: data.general && { placeIds: [], general: data.general } }) },
      '@/constants/markerImages': { MARKER_IMAGES: { cafe: 'cafe-pin' }, MARKER_IMAGES_CIRCLE: { cafe: 'cafe-circle' }, GENERAL_MARKER_CIRCLE_FAV: 'general-circle', VIA_MARKERS: [1] },
      '@/constants/Colors': { __esModule: true, default: { light: { background: '#FFFFFF' } }, semantic: { success: '#22C55E', danger: '#EF4444' } },
      '@/components/useColorScheme': { useColorScheme: () => 'light' },
      '@/lib/analytics': { track: {} },
      '@/lib/queryKeys': { queryKeys: {} },
      '@/assets/images/origin-dot.png': 1,
    },
    globals,
  );
  const nextFrame = () => { const due = frames; frames = []; due.forEach((frame) => frame.fn()); };
  let covered = false;
  const commit = (props: any) => {
    cursor = 0;
    effects = [];
    const tree = PreviewMap(props);
    effects.forEach((fn) => fn());
    const [map, cover] = tree.props.children;
    covered = !!cover;
    return map ? map.props : null;
  };
  return {
    calls,
    commit,
    covered: () => covered,
    finishTransition: () => transitionEnd({ data: { closing: false } }),
    timers: () => timers,
    nextFrame,
    // 카메라는 두 프레임 뒤에 움직인다
    render: (props: any) => { const map = commit(props); nextFrame(); nextFrame(); return map; },
  };
}

test('세로 경로는 지도 초기화와 상하 카드 실측 뒤 가시 영역으로 맞추고 높이 변경을 반영한다', () => {
  const harness = previewHarness();
  const route = { polyline: [127, 34, 127.01, 36, 127, 38] };
  const props = {
    start: null, goal: { latitude: 38, longitude: 127 }, viaMarkers: [],
    route, trafficParts: undefined, topCardH: null, bottomCardH: null,
  };
  let map = harness.render(props);
  assert.equal(harness.calls.length, 0);
  map.onInitialized();
  harness.render(props);
  assert.equal(harness.calls.length, 0, '실측 전 임의 높이로 맞추지 않는다');
  map = harness.render({ ...props, topCardH: 220, bottomCardH: 320 });
  assert.equal(harness.calls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(map.mapPadding)), { top: 268, bottom: 352, left: 32, right: 32 });
  const fit = harness.calls[0];
  assert.equal(fit.coord1.latitude, 34);
  assert.equal(fit.coord2.latitude, 38);
  assert.equal(fit.coord2.longitude, 127.01, '경로 중간의 가장 바깥 지점도 포함한다');
  map = harness.render({ ...props, topCardH: 220, bottomCardH: 380 });
  assert.equal(map.mapPadding.bottom, 412);
  assert.equal(harness.calls.length, 2, '같은 경로라도 결과 카드 높이가 바뀌면 다시 맞춘다');
  harness.render({ ...props, topCardH: 220, bottomCardH: 380 });
  assert.equal(harness.calls.length, 2, '일반 재렌더가 사용자 카메라를 되돌리지 않는다');
});

test('카드 사이가 좁으면 핀 여유를 줄여 경로를 맞출 높이를 남긴다', () => {
  const h = previewHarness();
  const padding = (topCardH: number, bottomCardH: number) => h.render({
    start: [127, 37], goal: { latitude: 38, longitude: 128 }, viaMarkers: [],
    route: undefined, trafficParts: undefined, topCardH, bottomCardH,
  }).mapPadding;
  assert.equal(padding(220, 420).top, 268, '160 이상 남으면 여유를 그대로 둔다');
  for (const free of [120, 80, 40]) {
    const { top, bottom } = padding(220, 680 - free);
    assert.ok(Math.abs(900 - top - bottom - free / 2) < 0.01, `남은 높이 ${free} 의 절반은 경로에 쓴다`);
  }
  const { top, bottom } = padding(450, 450);
  assert.deepEqual([top, bottom], [450, 450], '남는 높이가 없어도 여유가 음수가 되지 않는다');
});

test('카드 사이가 좁으면 여백도 줄여 경로를 맞출 자리를 남긴다', () => {
  const harness = previewHarness();
  const map = harness.render({
    start: null, goal: { latitude: 38, longitude: 127 }, viaMarkers: [],
    route: { polyline: [127, 34, 127, 38] }, trafficParts: undefined, topCardH: 450, bottomCardH: 350,
  });
  // 카드 사이 100dp 에서 고정 여백(48+32)이면 20dp 만 남아 SDK 가 전국 단위로 멀어졌다
  const { top, bottom } = map.mapPadding;
  assert.ok(900 - top - bottom >= 50, `남은 높이 ${900 - top - bottom}`);
  assert.ok(top > 450 && bottom > 350, '핀이 카드 밑으로 들어가지 않게 여백은 남긴다');
});

function overlays(map: any) {
  return map.children.flat(Infinity).filter((node: any) => node && ['path', 'multi-path'].includes(node.type));
}

test('모든 유효 옵션을 그리고 비활성 경로는 회색·선택 경로는 더 높은 레이어로 유지한다', () => {
  const h = previewHarness();
  const route = { polyline: [127, 37, 128, 38] };
  const other = { polyline: [127, 37, 129, 38] };
  const props = {
    start: null, goal: { latitude: 38, longitude: 128 }, viaMarkers: [],
    route, trafficParts: undefined, priority: 0, topCardH: 150, bottomCardH: 250,
    alternatives: [{ value: 0, route }, { value: 1, route: other }, { value: 2, route: { polyline: [] } }],
  };
  h.render(props).onInitialized();
  let map = h.render(props);
  let paths = overlays(map);
  assert.equal(paths.length, 2, '빈 경로와 선택 경로의 중복 회색선을 제외한다');
  const inactive = paths.find((node: any) => node.props.color === '#9CA3AF');
  const active = paths.find((node: any) => node.props.color === '#22C55E');
  assert.equal(inactive.props.coords[1].longitude, 129);
  assert.equal(inactive.props.globalZIndex, active.props.globalZIndex);
  assert.ok(inactive.props.zIndex < active.props.zIndex);
  assert.ok(inactive.props.width < active.props.width);
  assert.equal(h.calls.length, 1);
  map = h.render({ ...props, alternatives: [...props.alternatives, { value: 4, route: other }] });
  assert.equal(overlays(map).length, 3);
  assert.equal(h.calls.length, 1, '배경 옵션 응답이 사용자 카메라를 되돌리지 않는다');
  paths = overlays(h.render({ ...props, priority: 1, route: other }));
  assert.equal(paths.find((node: any) => node.props.color === '#22C55E').props.coords[1].longitude, 129);
  assert.equal(paths.find((node: any) => node.props.color === '#9CA3AF').props.coords[1].longitude, 128);
});

test('교통정보 색은 선택 경로에만 유지하고 회색 비교 경로 아래에 묻히지 않는다', () => {
  const h = previewHarness();
  const route = { polyline: [127, 37, 128, 38] };
  const parts = [{ state: 2, coords: [{ latitude: 37, longitude: 127 }, { latitude: 38, longitude: 128 }] }];
  const paths = overlays(h.render({
    start: null, goal: { latitude: 38, longitude: 128 }, viaMarkers: [], route,
    priority: 0, alternatives: [{ value: 0, route }, { value: 1, route }],
    trafficParts: parts, topCardH: 150, bottomCardH: 250,
  }));
  const active = paths.find((node: any) => node.type === 'multi-path');
  const inactive = paths.find((node: any) => node.type === 'path');
  assert.equal(paths.length, 2);
  assert.equal(active.props.pathParts[0].color, '#EF4444');
  assert.equal(inactive.props.color, '#9CA3AF');
  assert.ok(active.props.zIndex > inactive.props.zIndex);
});

test('배경 조회로 카드 높이가 바뀌어도 사용자 카메라를 보존하고 경로 선택 시 다시 맞춘다', () => {
  const h = previewHarness();
  const route = { polyline: [127, 37, 128, 38] };
  const alternative = { polyline: [127, 37, 129, 38] };
  const props = {
    start: null, goal: { latitude: 38, longitude: 128 }, viaMarkers: [],
    route, priority: 0, trafficParts: undefined, alternatives: [{ value: 0, route }],
    topCardH: 150, bottomCardH: 250,
  };
  h.render(props).onInitialized();
  h.render(props).onCameraChanged({ reason: 'Gesture' });
  assert.equal(h.calls.length, 1);
  const completed = { ...props, bottomCardH: 290, alternatives: [...props.alternatives, { value: 1, route: alternative }] };
  h.render(completed);
  assert.equal(h.calls.length, 1, '조회 완료와 레이아웃 변경이 사용자 팬·줌을 덮지 않는다');
  h.render({ ...completed, priority: 1, route: alternative });
  assert.equal(h.calls.length, 2, '다른 경로 선택은 명시적인 카메라 맞춤이다');
  assert.equal(h.calls[1].coord2.longitude, 129);
});

test('도로에서 떨어진 출발·도착·경유지 핀도 맞춤 범위에 넣는다', () => {
  const h = previewHarness();
  const props = {
    start: [126.9, 37.2], goal: { latitude: 38.3, longitude: 128 },
    viaMarkers: [{ latitude: 37.5, longitude: 128.4 }],
    route: { polyline: [127, 37, 128, 38] }, priority: 0, trafficParts: undefined,
    topCardH: 150, bottomCardH: 250,
  };
  h.render(props).onInitialized();
  h.render(props);
  assert.deepEqual(JSON.parse(JSON.stringify(h.calls[0])), {
    coord1: { latitude: 37, longitude: 126.9 }, coord2: { latitude: 38.3, longitude: 128.4 }, duration: 700,
  });
  // 코스 출발지 기준 미리보기에서는 이어지지 않는 먼 현재 위치를 담지 않는다
  h.render({ ...props, start: [120, 30], fitStart: false });
  assert.equal(h.calls[1].coord1.longitude, 127);
  assert.equal(h.calls[1].coord1.latitude, 37);
});

test('경로를 기다리거나 못 불러오면 출발지와 도착지를 먼저 맞추고 경로가 오면 다시 맞춘다', () => {
  const h = previewHarness();
  const props = {
    start: null as [number, number] | null, goal: { latitude: 38, longitude: 128 }, viaMarkers: [],
    route: undefined as any, priority: 0, trafficParts: undefined, topCardH: 150, bottomCardH: 250,
  };
  h.render(props).onInitialized();
  h.render(props);
  assert.equal(h.calls.length, 0, '출발지를 모르면 도착지 중심을 유지한다');
  const located = { ...props, start: [127, 37] as [number, number] };
  h.render(located).onCameraChanged({ reason: 'Gesture' });
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].coord1.longitude, 127);
  h.render({ ...located, bottomCardH: 380 });
  assert.equal(h.calls.length, 1, '실패 안내로 카드가 커져도 사용자가 옮긴 지도는 유지한다');
  h.render({ ...located, route: { polyline: [127, 37, 129, 38] } });
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].coord2.longitude, 129);
});

test('교통 색 경로가 따로 도착하면 실제로 그리는 선에 맞추고 사용자가 옮긴 지도는 유지한다', () => {
  const props = {
    start: [127, 37] as [number, number], goal: { latitude: 38, longitude: 128 }, viaMarkers: [],
    route: { polyline: [127, 37, 128, 38] }, priority: 0, trafficParts: undefined as any,
    topCardH: 150, bottomCardH: 250,
  };
  const trafficParts = [{ state: 1, coords: [
    { latitude: 37, longitude: 127 }, { latitude: 36.8, longitude: 128.3 }, { latitude: 38, longitude: 128 },
  ] }];
  const h = previewHarness();
  h.render(props).onInitialized();
  h.render(props);
  h.render({ ...props, trafficParts });
  assert.equal(h.calls.length, 2);
  assert.equal(h.calls[1].coord1.latitude, 36.8);
  assert.equal(h.calls[1].coord2.longitude, 128.3);

  const moved = previewHarness();
  moved.render(props).onInitialized();
  moved.render(props).onCameraChanged({ reason: 'Gesture' });
  moved.render({ ...props, trafficParts });
  assert.equal(moved.calls.length, 1);
});

test('로고는 출발·도착 핀이 없는 아래쪽 모서리에 둔다', () => {
  const align = (start: [number, number] | null) => previewHarness().commit({
    start, goal: { latitude: 37.5, longitude: 127.5 }, viaMarkers: [],
    route: undefined, trafficParts: undefined, topCardH: 150, bottomCardH: 250,
  }).logoAlign;
  assert.equal(align([127, 37]), 'BottomRight');
  assert.equal(align([128, 38]), 'BottomRight');
  assert.equal(align([128, 37]), 'BottomLeft');
  assert.equal(align([127, 38]), 'BottomLeft');
  assert.equal(align(null), 'BottomLeft');
});

test('경유지 핀이 있는 모서리에는 로고를 두지 않는다', () => {
  const align = (start: [number, number], vias: [number, number][]) => previewHarness().commit({
    start, goal: { latitude: 38, longitude: 128 },
    viaMarkers: vias.map(([longitude, latitude]) => ({ longitude, latitude })),
    route: undefined, trafficParts: undefined, topCardH: 150, bottomCardH: 250,
  }).logoAlign;
  assert.equal(align([127, 37], [[127.3, 37.3], [127.6, 37.6]]), 'BottomRight', '가운데 경유지는 영향이 없다');
  assert.equal(align([127, 37], [[127.98, 37.02]]), 'TopLeft', '아래 두 모서리가 차면 위를 쓴다');
  assert.equal(align([127, 37], [[127.98, 37.02], [127.1, 37.9]]), 'TopLeft', '모두 차면 핀에서 가장 먼 곳');
});

test('경유지 핀이 출발 도트를 덮는 동안만 다른 핀과 카드를 피해 출발을 붙인다', () => {
  // 화면 375×900 에 경도 0.375도·위도 0.9도가 보이면 0.001도가 1pt 다.
  const label = (start: [number, number], via: [number, number], goal = [127.2, 37.8]) => {
    const h = previewHarness();
    const props = {
      start, goal: { latitude: goal[1], longitude: goal[0] },
      viaMarkers: [{ longitude: via[0], latitude: via[1] }],
      route: undefined, trafficParts: undefined, topCardH: 150, bottomCardH: 250,
    };
    const origin = (map: any) => [map.children].flat(3).find((child: any) => child?.props?.width === 18).props;
    const map = h.render(props);
    assert.equal(origin(map).caption.text, '', '보이는 범위를 알기 전에는 붙이지 않는다');
    map.onCameraIdle({
      latitude: 37.45, longitude: 127.1875, zoom: 10,
      region: { latitude: 37, longitude: 127, latitudeDelta: 0.9, longitudeDelta: 0.375 },
    });
    const marker = origin(h.render(props));
    assert.deepEqual([marker.longitude, marker.latitude], start, '출발 좌표는 옮기지 않는다');
    return marker.caption.text ? marker.caption.align : null;
  };
  assert.equal(label([127.2, 37.5], [127.23, 37.5]), null, '떨어져 있으면 그대로 둔다');
  assert.equal(label([127.2, 37.5], [127.2, 37.523]), null);
  assert.equal(label([127.2, 37.5], [127.215, 37.5]), 'Left');
  assert.equal(label([127.2, 37.5], [127.185, 37.5]), 'Right');
  assert.equal(label([127.2, 37.5], [127.185, 37.5], [127.23, 37.48]), 'Bottom', '도착 핀 옆에 붙여 헷갈리게 하지 않는다');
  assert.equal(label([127.03, 37.5], [127.04, 37.51]), 'Bottom', '왼쪽 끝이면 화면 밖으로 내지 않는다');
  assert.equal(label([127.2, 37.28], [127.2, 37.295]), 'Left', '아래 카드에 가리는 자리는 쓰지 않는다');
});

test('카메라는 새 여백이 네이티브에 적용된 뒤 움직이고 겹친 요청은 마지막 것만 보낸다', () => {
  const h = previewHarness();
  const props = {
    start: null, goal: { latitude: 38, longitude: 128 }, viaMarkers: [],
    route: { polyline: [127, 37, 128, 38] }, priority: 0, trafficParts: undefined,
    topCardH: 150, bottomCardH: 250,
  };
  h.commit(props).onInitialized();
  h.commit(props);
  assert.equal(h.calls.length, 0, 'prop 과 같은 커밋에서 명령을 보내지 않는다');
  h.nextFrame();
  assert.equal(h.calls.length, 0);
  h.commit({ ...props, bottomCardH: 400 });
  h.nextFrame();
  h.nextFrame();
  h.nextFrame();
  assert.equal(h.calls.length, 1);
});

test('Android는 지도가 그려질 때까지 배경으로 덮고, iOS는 덮지 않고 지도를 바로 붙인다', () => {
  const props = {
    start: null, goal: { latitude: 38, longitude: 127 }, viaMarkers: [],
    route: undefined, trafficParts: undefined, topCardH: null, bottomCardH: null,
  };
  const ios = previewHarness();
  assert.ok(ios.commit(props));
  assert.equal(ios.covered(), false);

  const android = previewHarness('android');
  assert.equal(android.commit(props), null, '화면 전환 중에 지도를 붙이지 않는다');
  android.finishTransition();
  const map = android.commit(props);
  assert.ok(android.timers()[0].delay <= 3000, '준비되지 않아도 덮개를 남기지 않는다');
  map.onInitialized();
  android.commit(props);
  assert.equal(android.covered(), true, '준비 직후에는 아직 첫 프레임이 없다');
  const [timer] = android.timers();
  assert.ok(timer.delay < 1000, '첫 프레임 이벤트가 없어 준비 뒤 짧게만 기다린다');
  timer.fn();
  android.commit(props);
  assert.equal(android.covered(), false);
});

test('도착지가 등록 장소면 어떤 경로로 골라도 등록 장소 핀만 보이고 일반 장소 핀은 없다', () => {
  const near = (meters: number) => ({ latitude: 38 + meters / 111_320, longitude: 127 });
  const place = { id: 'cafe-1', name: '라이더 카페', category: 'cafe', ...near(0) };
  const other = { id: 'cafe-2', name: '옆집', category: 'cafe', ...near(400) };
  const markers = (data: Parameters<typeof previewHarness>[1], goal: object) => {
    const harness = previewHarness('ios', data);
    const props = { start: null, viaMarkers: [], route: undefined, trafficParts: undefined, topCardH: 200, bottomCardH: 300, goal };
    harness.render(props);
    const children = [harness.render(props).children].flat(3).filter(Boolean);
    return children.map((node: any) => node.type === 'general-pin' ? 'general-pin' : node.props.image)
      .filter((image: unknown) => typeof image === 'string');
  };
  const byId = { name: '라이더 카페', placeId: 'cafe-1', ...near(0) };
  assert.deepEqual(markers({ places: [place, other] }, byId), ['cafe-pin', 'cafe-circle'], '마커를 눌러 고름');
  assert.deepEqual(markers({ detail: place }, byId), ['cafe-pin'], '주변 조회 실패');
  assert.deepEqual(markers({ places: [other], detail: place }, byId), ['cafe-circle', 'cafe-pin'], '주변 목록에 없음');
  assert.deepEqual(markers({ places: [place, other], offscreen: 'cafe-1' }, byId), ['cafe-circle', 'cafe-pin'], '조회했지만 카메라가 가기 전이라 화면 창 밖');
  assert.deepEqual(markers({ places: [other], detailLoading: true }, byId), ['cafe-circle'], '찾는 동안 일반 핀을 보이지 않음');
  assert.deepEqual(markers({ places: [place] }, { name: '라이더카페', ...near(100) }), ['cafe-pin'], 'ID 없이 좌표가 다름');
  assert.deepEqual(markers({ places: [place], general: [{ id: 'g', name: '라이더카페', ...near(60) }] }, byId), ['cafe-pin'], '일반 즐겨찾기와 겹침');
  assert.deepEqual(markers({ places: [other], detail: null }, byId), ['cafe-circle', 'general-pin'], '공개 목록에서 빠짐');
  assert.deepEqual(markers({ places: [other] }, { name: '일반 장소', ...near(0) }), ['cafe-circle', 'general-pin'], '등록 장소가 아님');
});
