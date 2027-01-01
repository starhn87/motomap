import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import * as previewHelpers from '@/lib/guidePreview';
import * as naviParams from '@/lib/naviParams';
import * as tracking from '@/lib/userLocationTracking';

type Element = { type: any; props: any };
// 목적지 시간표·확인창 — 기본은 시간표 없음(확인창 없이 시작)
let arrivalHours: any = {};
const dialogs: { title: string; message?: string; buttons: any[] }[] = [];
const arrivals: number[] = [];
// 경로 조회 실패 화면 — 기본은 실패 없음
let windowHeight = 900;
let routeFailure: { alternatives: any[] } | null = null;
// 기기 위치 상태 — 기본은 권한 있음, 위치 켜짐, GPS 실패
let device = { permission: 'granted', services: true, gps: false };
let mapShot: string | null = null;
let awaitingPresentation = false;
let trackedLocation: { latitude: number; longitude: number } | null = null;
let appStateListeners: ((state: string) => void)[] = [];
const opened: string[] = [];
const goal = { name: '기존 목적지', latitude: 37.5, longitude: 127.1, placeId: 'original' };
const nextGoal: { name: string; latitude: number; longitude: number; placeId: string; address?: string } = { name: '새 목적지', latitude: 37.6, longitude: 127.2, placeId: 'new' };

function setup(noGPS = false, edit: 'goal' | 'vias' | null = null, routesLoading = false, previousPriority = 2, enabled = true, os = 'ios', androidGuidance = false, liveIOS = false) {
  let dirty = false, cursor = 0;
  let slots: any[] = [];
  const rootSlots: any[] = [], contentSlots: any[] = [];
  const tasks: (() => void)[] = [];
  const effects: { deps: any[]; cleanup?: () => void }[] = [];
  let ec = 0;
  const react: any = {
    useState(initial: any) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      const owner = slots; return [owner[i], (v: any) => { const next = typeof v === 'function' ? v(owner[i]) : v; if (!Object.is(next, owner[i])) { owner[i] = next; dirty = true; } }]; },
    useRef(initial: any) { return react.useState(() => ({ current: initial }))[0]; },
    useMemo(fn: any) { return fn(); }, useCallback(fn: any) { return fn; },
    useEffect(fn: any, deps: any[]) { const i = ec++; const previous = effects[i]; if (previous && deps.every((v, n) => Object.is(v, previous.deps[n]))) return;
      tasks.push(() => { previous?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; }); },
  };
  react.useLayoutEffect = react.useEffect;
  const calls = { order: [] as string[], addresses: [] as (string | undefined)[], resumed: [] as any[], started: 0, androidStarted: [] as any[], tracked: 0, marker: 0, replace: [] as string[], dismissTo: [] as string[], errors: [] as string[], blocked: false, backed: 0, gpsAttempts: 0 };
  let selectedPriority = 0;
  const params: Record<string, string> = (os === 'android' && !edit) || liveIOS ? {} : { resume: '7' };
  let kakaoAllowed = true;
  let holdFailedAudit = false;
  let guideReturns = true, coverGuide = () => {};
  const listeners: Record<string, () => void> = {};
  let resolveResume!: (value: any) => void, rejectResume!: (error: Error) => void, rejectStart!: (error: Error) => void, finishAudit!: () => void;
  const native = {
    addListener(event: string, fn: any) { listeners[event] = fn; return { remove() { delete listeners[event]; } }; },
    resumeGuide(...args: any[]) { calls.order.push('resume'); calls.resumed.push(args); return new Promise((resolve, reject) => { resolveResume = resolve; rejectResume = reject; }); },
    async presentGuidePreview(token: number) { calls.order.push(`present-${token}`); return true; },
    async returnToGuide(token: number) { calls.order.push(`return-${token}`); return guideReturns; },
    startGuide() { calls.order.push('start'); calls.started++; return new Promise<void>((_, reject) => { rejectStart = reject; }); },
  };
  const store: any = { goal, priority: previousPriority, viaPlaces: [], preview: { snapshot: { token: 7, start: noGPS ? null : { latitude: 37.4, longitude: 127 }, goal, vias: [], passedVias: [], priority: previousPriority, awaitingPresentation }, edit, returnPending: false },
    start(g: any, p: any, vias: any) { store.goal = g; store.priority = p; store.viaPlaces = vias; },
    setPreview(preview: any) { store.preview = preview; },
    requestGuideReturn(token: number) { if (store.preview?.snapshot.token === token) store.preview.returnPending = true; },
  };
  const useSession = Object.assign((select: any) => select(store), { getState: () => store });
  const router = {
    replace(path: string) { calls.replace.push(path); },
    dismissTo(path: string) { calls.dismissTo.push(path); },
    back() { calls.backed++; }, dismissAll() {} };
  const navigation = { setOptions() {}, addListener(event: string, fn: any) { listeners[event] = () => fn({ data: { closing: false } }); return () => { delete listeners[event]; }; } };
  const jsx = (type: any, props: any) => ({ type, props });
  const chain: any = new Proxy({}, { get: () => () => chain });
  const defaultExport = (value: any) => ({ __esModule: true, default: value });
  const deps: Record<string, any> = {
    '@/components/ui/GlassButton': defaultExport('GlassButton'),
    '@/lib/guideMenuPolicy': { GUIDE_ROUTE_EDITING_ENABLED: enabled, GUIDE_MENU_UNAVAILABLE_MESSAGE: '안내 종료 후 다시 설정해 주세요.' },
    '@/stores/useMyPlacesStore': { useMyPlacesStore: (select: any) => select({ places: {}, load() {} }) },
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { AppState: { addEventListener(_: string, fn: any) { appStateListeners.push(fn); return { remove() { appStateListeners = appStateListeners.filter(x => x !== fn); } }; } },
      Linking: { openSettings: async () => { opened.push('app'); }, sendIntent: async (action: string) => { opened.push(action); } },
      useWindowDimensions: () => ({ height: windowHeight, fontScale: 1 }), Platform: { OS: os }, Image: 'Image', View: 'View', Text: 'Text', Pressable: 'Pressable', ActivityIndicator: 'Spinner', StyleSheet: { create: (x: any) => x, absoluteFill: {} } },
    'expo-router': { useLocalSearchParams: () => params, useRouter: () => router, useNavigation: () => navigation },
    'expo-router/react-navigation': { useIsFocused: () => true, usePreventRemove(blocked: boolean) { calls.blocked = blocked; } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    'react-native-gesture-handler': { Gesture: { Pan: () => chain } },
    'react-native-reanimated': { runOnJS: (fn: any) => fn, useSharedValue: (value: any) => react.useRef({ value }).current },
    'expo-location': { requestForegroundPermissionsAsync: async () => ({ status: 'granted' }), getForegroundPermissionsAsync: async () => ({ status: device.permission }), hasServicesEnabledAsync: async () => device.services,
      getCurrentPositionAsync: async () => { calls.gpsAttempts++; if (device.gps) return { coords: { longitude: 127, latitude: 37.4 } }; throw Error('GPS unavailable'); }, Accuracy: { Balanced: 3 } },
    '@/stores/useLocationPrivacyStore': { providerLocationAllowed: () => kakaoAllowed, useLocationPrivacyStore: (s: any) => s({ revision: 0 }),
      async withLocationUse(_purpose: any, _provider: any, work: any) {
        let result: any;
        const waitForAudit = () => new Promise<void>((resolve) => { finishAudit = resolve; });
        try {
          result = await work();
        } catch (error) {
          if (holdFailedAudit) await waitForAudit();
          throw error;
        }
        if (_provider === 'device') return result;
        await waitForAudit();
      } },
    '@/lib/guideCovered': { waitForGuideCover: () => new Promise<void>((resolve) => { coverGuide = resolve; }) },
    '@/lib/guideSession': { useGuideSession: useSession }, '@/lib/guidePreview': previewHelpers,
    '@/lib/naviParams': { ...naviParams, parseNaviParams() { return { goal, start: noGPS ? null : [127, 37.4], startName: null, userVias: [], courseVias: [] }; } },
    '@/lib/navigation': { MODAL_CLOSE_MS: 0 },
    '@/hooks/useLaunchCheck': { useLaunchCheck: () => ({ checked: true, ready() {} }) },
    '@/lib/previewMapShot': { capturePreviewMap: async () => { calls.order.push('shot'); return mapShot; }, releasePreviewMapShot() {} },
    '@/lib/mapFocus': { hasMapOverlayInStack: () => false, trackNaviScreen: () => () => {} },
    '@/stores/useMapStore': { useMapStore: Object.assign((s: any) => s({ userLocation: trackedLocation, requestMapReset() {} }), { getState: () => ({ userLocation: trackedLocation, requestMapReset() {} }) }) },
    '@/hooks/useUserLocation': { useUserLocation() {} },
    '@/lib/userLocationTracking': { ...tracking, getOrRequestLocationPermission: async () => {
      if (device.permission === 'silent') throw new tracking.LocationAnswerTimeout(Promise.resolve());
      return { status: device.permission };
    } },
    '@/hooks/useBikeRoutes': { useBikeRoutes: () => ({ priority: selectedPriority, setPriority(value: number) { selectedPriority = value; dirty = true; }, route: routesLoading ? undefined : { distance: 1200, duration: 600 }, alternatives: [], mapRoutes: [], trafficParts: [], loading: routesLoading, courseOnly: false, flatVias: [], effVias: [], resetRoutes() {},
      ...(routeFailure && { route: undefined, routeError: '경로 없음', canRetryRoute: true, retryRoute() {}, ...routeFailure }) }) },
    '@/hooks/useRecentTargets': { useRecentTargets: () => ({ recents: [], removal: {}, show() {}, reload: async () => {} }) },
    '@/lib/guideEvents': { markGuideStarted() { calls.marker++; } },
    '@/lib/kakaoNaviInit': { ensureKakaoNaviReady: async () => {},
      async findGuideGoalAddress() { return null; },
      async passGuideGoalAddress(target: any) { calls.order.push('address'); calls.addresses.push(target.address); },
      async startAndroidGuide(...args: any[]) { calls.androidStarted.push(args); } },
    '@/lib/analytics': { createAnalyticsId: () => 'new', track: { navigationStarted() { calls.tracked++; } } },
    '@/lib/distance': { haversine: () => 0 },
    '@/hooks/useArrivalHours': { useArrivalHours: () => arrivalHours },
    '@/lib/hours': { describeArrivalClosure: (place: any, arrival: Date) => (arrivals.push(arrival.getTime()), place.statusLabel) ? { title: `${place.statusLabel} 중이에요` } : null },
    '@/lib/dialog': { appAlert(title: string, message: string, buttons: any[]) { dialogs.push({ title, message, buttons }); } },
    '@/lib/toast': { toast: { error: (message: string) => calls.errors.push(message) } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/constants/Colors': defaultExport({ light: {} }),
    '@/modules/kakao-navi': { ...defaultExport(native), friendlyRouteError: String, supportsKakaoNaviFeature: (feature: string) => feature !== 'android_live_guidance' || androidGuidance, pairsFromFlat: () => [] },
    '@/components/navi/RouteFieldRow': { ...defaultExport('RouteFieldRow'), ROW_H: 48, nearestSlot: () => 0 },
  };
  for (const path of ['@expo/vector-icons/Ionicons', '@expo/vector-icons/MaterialCommunityIcons', '@/components/ui/CloseIcon', '@/components/search/PointSearchModal', '@/components/navi/PreviewMap', '@/components/navi/RouteAlternatives']) deps[path] = defaultExport(path);
  const screen = loadModule<{ default: () => Element }>('app/navi.tsx', deps, {
    requestAnimationFrame: (fn: () => void) => { fn(); return 0; }, cancelAnimationFrame() {},
  });
  let tree: Element;
  function render() {
    for (let i = 0; i < 20; i++) {
      dirty = false; ec = cursor = 0; slots = rootSlots;
      const root = screen.default();
      slots = contentSlots; cursor = 0; tree = root.type(root.props);
      while (tasks.length) tasks.shift()!();
      if (!dirty) return;
    }
    throw Error('render loop');
  }
  const nodes = (node: any): Element[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
  const start = () => nodes(tree).find((node) => node.type === 'Pressable' && node.props.disabled !== undefined)!.props.onPress();
  const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
  const flush = async () => { await settle(); render(); };
  const selectGoal = () => { const goalField = nodes(tree).filter((n) => n.type === 'RouteFieldRow').at(-1)!; goalField.props.onPress(); render(); nodes(tree).find((n) => n.type === '@/components/search/PointSearchModal')!.props.onSelect(nextGoal); render(); };
  render();
  return { calls, store, start, render, settle, flush, selectGoal, params, listeners, nodes: () => nodes(tree), cancel: () => nodes(tree).find(n => n.type === '@/components/search/PointSearchModal')!.props.onClose(),
    applied: () => resolveResume({ vias: [], passedVias: [] }),
    failed: () => rejectResume(new Error('no route')), startRejected: () => rejectStart(new Error('no route')), finishAudit: () => finishAudit?.(),
    holdFailedAudit: () => { holdFailedAudit = true; },
    guideCovers: () => coverGuide(), guideWontReturn: () => { guideReturns = false; },
    revokeKakao: () => { kakaoAllowed = false; },
    unmount: () => effects.forEach((effect) => effect?.cleanup?.()) };
}

test('iOS 실주행은 미리보기 지도를 렌더에서 뗀 뒤 한 번만 시작하고 실패하면 같은 경로를 다시 그린다', async () => {
  const f = setup(false, null, false, 2, true, 'ios', false, true);
  const preview = () => f.nodes().find(node => node.type === '@/components/navi/PreviewMap');
  const before = preview()?.props;
  assert.ok(before);
  f.start(); f.start();
  await f.settle();
  assert.equal(f.calls.started, 0, '미리보기 지도가 아직 붙어 있으면 SDK를 시작하지 않는다');

  await f.flush(); f.render();
  assert.equal(preview(), undefined);
  await f.settle();
  assert.equal(f.calls.started, 1);
  f.listeners.onGuideFailed();
  f.render();
  assert.deepEqual(preview()?.props.route, before.route);
  assert.deepEqual(preview()?.props.goal, before.goal);

  f.start(); f.render(); await f.flush(); await f.settle();
  assert.equal(f.calls.started, 2);
  f.startRejected(); await f.flush();
  assert.ok(preview());
  assert.equal(f.calls.errors.length, 1);

  f.start(); f.render(); await f.flush(); await f.settle();
  f.listeners.onGuideStarted(); f.render();
  assert.equal(preview(), undefined);
  assert.deepEqual(f.calls.replace, ['/']);
  f.unmount();
});

test('Android 실주행과 iOS 안내 중 경로 편집은 시작 확인까지 미리보기 지도를 유지한다', async () => {
  const android = setup(false, null, false, 2, true, 'android', true);
  const iosEdit = setup();
  for (const f of [android, iosEdit]) {
    f.start(); f.render(); await f.settle();
    assert.ok(f.nodes().some(node => node.type === '@/components/navi/PreviewMap'));
    f.unmount();
  }
  assert.equal(android.calls.androidStarted.length, 1);
  assert.equal(android.calls.started, 0);
  assert.equal(iosEdit.calls.resumed.length, 1);
});

test('iOS 미리보기를 닫으면 아직 SDK에 전달하지 않은 안내 시작을 취소한다', async () => {
  const f = setup(false, null, false, 2, true, 'ios', false, true);
  f.start(); f.render();
  f.unmount();
  await f.settle();
  assert.equal(f.calls.started, 0);
  assert.equal(f.calls.errors.length, 0);
});

test('재안내 ack 즉시 목적지를 갱신하고 감사 RPC가 끝나기 전에 복원한다. 새 라이딩 시작을 중복 기록하지 않는다', async () => {
  const f = setup(); f.selectGoal(); f.start(); f.render(); await f.settle();
  assert.equal(f.calls.blocked, true);
  assert.equal(f.calls.resumed.length, 1);
  assert.deepEqual(f.calls.order, ['address', 'resume']);
  f.applied(); await f.flush();
  assert.equal(f.store.goal.placeId, 'new');
  assert.equal(f.store.preview.returnPending, true);
  assert.deepEqual(f.calls.replace, ['/']);
  assert.equal(f.calls.tracked + f.calls.marker + f.calls.started, 0);
  f.finishAudit(); await f.flush();
});

test('미리보기 지도에서 도착지를 선택하면 원래 화면의 목적지와 안내 대상이 갱신된다', async () => {
  const f = setup();
  const preview = () => f.nodes().find(node => node.type === '@/components/navi/PreviewMap')!;
  const originalStart = preview().props.start;
  assert.deepEqual(preview().props.goal, goal);

  const target = { ...nextGoal, placeId: '487cecfe-1417-4a5d-9f85-06d209ac77bd' };
  let action: any;
  const overlay = loadModule<{ default: () => Element }>('app/place-preview.tsx', {
    react: { useEffect() {} },
    'react/jsx-runtime': { jsx: (type: any, props: any) => ({ type, props }) },
    'expo-router': {
      useLocalSearchParams: () => ({ editRouteDestination: '1' }),
      useNavigation: () => ({
        isFocused: () => true,
        getState: () => ({ index: 1, routes: [{ name: 'navi' }, { name: 'place-preview' }] }),
        dispatch: (value: unknown) => { action = value; },
      }),
    },
    'expo-router/react-navigation': { StackActions: { popTo: (...args: unknown[]) => args } },
    '@/components/map/MapHome': { __esModule: true, default: 'MapHome' },
    '@/lib/mapFocus': {},
    '@/lib/navigation': {},
  }).default();
  overlay.props.onDestination(target);
  assert.equal(action[0], 'navi');
  assert.equal(action[2].merge, true);
  Object.assign(f.params, action[1]);
  f.render();

  assert.deepEqual(preview().props.goal, target);
  assert.deepEqual(preview().props.start, originalStart);
  assert.equal(f.params.resume, '7');
  f.start(); await f.settle();
  assert.equal(f.calls.resumed[0][3], target.name);
  f.unmount();
});

test('미리보기 뒤로는 기존 안내 복원만 요청하고 라이딩을 다시 시작하지 않는다', () => {
  const f = setup(); f.unmount();
  assert.equal(f.store.preview.returnPending, true);
  assert.equal(f.calls.resumed.length, 0);
  assert.equal(f.store.goal.placeId, 'original');
});

test('경로 변경 실패는 기존 세션을 보존하고 다시 선택할 수 있게 한다', async () => {
  const f = setup(); f.start(); f.render(); await f.settle(); f.failed(); await f.flush();
  assert.equal(f.store.goal.placeId, 'original');
  assert.equal(f.store.preview.returnPending, false);
  assert.equal(f.calls.blocked, false);
  assert.equal(f.calls.errors.length, 1);
});

test('경로 변경 실패는 위치 확인자료 후처리 중에도 재시도할 수 있고, 늦은 실패는 재시도를 해제하지 않는다', async () => {
  const f = setup();
  f.holdFailedAudit();
  f.start(); f.render(); await f.settle();
  f.failed(); await f.flush();
  assert.equal(f.store.goal.placeId, 'original');
  assert.equal(f.calls.blocked, false);
  assert.equal(f.calls.errors.length, 1);

  f.start(); f.render(); await f.settle();
  assert.equal(f.calls.resumed.length, 2);
  f.finishAudit(); await f.flush();
  assert.equal(f.calls.blocked, true);
  assert.equal(f.calls.errors.length, 1);
  f.unmount();
});

test('위치 철회/종료 뒤 늦은 ack로 세션을 되살리지 않는다', async () => {
  const f = setup(); f.start(); await f.settle(); f.store.goal = null; f.store.preview = null; f.applied(); await f.flush();
  assert.equal(f.store.goal, null);
  assert.equal(f.calls.replace.length, 0);
});


test('같은 프레임에 연속 시작해도 native 변경 요청은 한 번만 보낸다', async () => {
  const f = setup(); f.start(); f.start(); await f.settle();
  assert.equal(f.calls.resumed.length, 1);
});

test('새 안내 실패 이벤트는 적용 중인 경로 변경을 다시 시작할 수 있게 풀지 않는다', async () => {
  const f = setup();
  f.selectGoal();
  f.start(); f.render(); await f.settle();
  f.listeners.onGuideFailed();
  f.render();
  f.start(); await f.settle();
  assert.equal(f.calls.resumed.length, 1);
  assert.equal(f.calls.blocked, true);

  f.failed(); await f.flush();
  assert.equal(f.store.goal.placeId, 'original');
  assert.equal(f.calls.blocked, false);
  f.start(); await f.settle();
  assert.equal(f.calls.resumed.length, 2);
  f.applied(); await f.flush();
  assert.equal(f.store.goal.placeId, 'new');
  f.finishAudit(); await f.flush();
  f.unmount();
});


test('GPS 재확인 실패해도 안내 편집을 닫지 않고 목적지 편집과 위치 재시도를 제공한다', async () => {
  const f = setup(true); await f.flush();
  assert.equal(f.calls.backed, 0);
  f.selectGoal();
  const retry = f.nodes().find(n => n.type === 'Pressable' && n.props.children?.props?.children === '다시 확인');
  assert.ok(retry);
  retry.props.onPress(); f.render(); await f.flush();
  assert.equal(f.calls.backed, 0);
  assert.equal(f.calls.gpsAttempts, 2);
  f.unmount();
});


test('길안내 메뉴에서 바로 연 목적지 검색을 취소하면 기존 안내로 바로 복귀한다', () => {
  const f = setup(false, 'goal');
  f.cancel(); f.render();
  assert.equal(f.store.preview.returnPending, true);
  assert.equal(f.calls.backed, 1);
  assert.equal(f.calls.resumed.length, 0);
  assert.equal(f.store.goal.placeId, 'original');
  f.unmount();
});

test('목적지를 고른 뒤 미리보기에서 다시 연 검색 취소는 편집 초안을 보존한다', async () => {
  const f = setup(false, 'goal'); f.selectGoal();
  f.nodes().filter(n => n.type === 'RouteFieldRow').at(-1)!.props.onPress(); f.render();
  f.cancel(); f.render();
  assert.equal(f.calls.backed, 0);
  assert.equal(f.store.preview.returnPending, false);
  f.start(); await f.settle();
  assert.equal(f.calls.resumed[0][3], nextGoal.name);
  f.unmount();
});


test('경로 카드가 로딩 중이어도 안내 시작 위에 별도 대기 스피너를 만들지 않는다', () => {
  const f = setup(false, null, true);
  assert.equal(f.nodes().filter(node => node.type === 'Spinner').length, 0);
  f.unmount();
});

test('위치 문제는 원인에 맞는 제목과 버튼을 보이고 설정에서 켜고 돌아오면 바로 다시 확인한다', async () => {
  const cases = [
    { os: 'ios', permission: 'denied', services: true, title: '위치 권한을 허용해 주세요', action: '설정 열기', opens: 'app' },
    { os: 'android', permission: 'denied', services: true, title: '위치 권한을 허용해 주세요', action: '설정 열기', opens: 'app' },
    { os: 'ios', permission: 'denied', services: false, title: '휴대폰 위치를 켜 주세요', action: '다시 확인', opens: null },
    { os: 'android', permission: 'granted', services: false, title: '휴대폰 위치를 켜 주세요', action: '설정 열기', opens: 'android.settings.LOCATION_SOURCE_SETTINGS' },
    { os: 'ios', permission: 'granted', services: true, title: '현재 위치를 찾지 못했어요', action: '다시 확인', opens: null },
    // 위치 서비스가 답하지 않은 것은 권한 거부도 위치 꺼짐도 아니다
    { os: 'ios', permission: 'silent', services: false, title: '현재 위치를 찾지 못했어요', action: '다시 확인', opens: null },
  ];
  try {
    for (const c of cases) {
      device = { permission: c.permission, services: c.services, gps: false }; opened.length = 0;
      const f = setup(true, null, false, 2, true, c.os, true, c.os === 'ios');
      await f.flush();
      const has = (text: string) => f.nodes().some(n => n.props.children === text);
      const button = () => f.nodes().find(n => n.type === 'Pressable' && n.props.children?.props?.children === c.action);
      assert.ok(has(c.title), c.title);
      assert.ok(button());
      assert.equal(has('안내 시작'), false);
      assert.equal(f.nodes().some(n => n.type === '@/components/navi/RouteAlternatives'), false);
      if (c.opens) { button()!.props.onPress(); assert.deepEqual(opened, [c.opens]); }

      // 켜지 않고 돌아오면 다시 확인하지 않는다(시스템 확인창 반복 방지).
      const attempts = f.calls.gpsAttempts;
      const back = async () => { appStateListeners.forEach(fn => fn('active')); await f.flush(); await f.flush(); };
      await back();
      assert.equal(f.calls.gpsAttempts, attempts);
      assert.ok(has(c.title));

      device = { permission: 'granted', services: true, gps: true };
      if (c.title === '현재 위치를 찾지 못했어요') {
        button()!.props.onPress(); f.render();
        assert.ok(has(c.title), '다시 확인하는 동안에도 화면을 유지한다');
        assert.ok(has('확인 중'));
        await f.flush();
      } else await back();
      assert.equal(f.calls.gpsAttempts, attempts + 1);
      assert.equal(has(c.title), false);
      assert.ok(has('안내 시작'));
      assert.equal(appStateListeners.length, 0);
      f.unmount();
    }
  } finally { device = { permission: 'granted', services: true, gps: false }; appStateListeners = []; }
});

test('첫 위치 확인이 실패해도 화면의 위치 구독이 위치를 받으면 버튼 없이 이어 간다', async () => {
  device = { permission: 'granted', services: true, gps: false };
  try {
    const f = setup(true, null, false, 2, true, 'ios', true, true);
    await f.flush();
    const has = (text: string) => f.nodes().some(n => n.props.children === text);
    assert.ok(has('현재 위치를 찾지 못했어요'));
    const attempts = f.calls.gpsAttempts;
    trackedLocation = { latitude: 37.4, longitude: 127 };
    f.render(); await f.flush();
    assert.equal(has('현재 위치를 찾지 못했어요'), false);
    assert.ok(has('안내 시작'));
    assert.equal(f.calls.gpsAttempts, attempts);
    f.unmount();
  } finally { trackedLocation = null; appStateListeners = []; }
});

test('좁은 화면에서 조회가 실패하면 시작 버튼을 빼고 경로 비교는 갈아탈 경로가 있을 때만 남긴다', () => {
  const view = (height: number, alternatives: any[]) => {
    windowHeight = height; routeFailure = { alternatives };
    const f = setup(false, null, false, 2, true, 'ios', false, true);
    for (const node of f.nodes()) node.props.onLayout?.({ nativeEvent: { layout: { y: 0, height: 250 } } });
    f.render();
    const has = (match: (node: Element) => boolean) => f.nodes().some(match);
    const shown = {
      options: has(n => n.type === '@/components/navi/RouteAlternatives'),
      start: has(n => n.props.children === '안내 시작'),
      retry: has(n => n.props.children === '다시 시도'),
      reason: has(n => n.props.children === '경로 없음'),
    };
    f.unmount();
    return shown;
  };
  try {
    const failed = [{ value: 0, error: '경로 없음' }, { value: 1 }];
    assert.deepEqual(view(900, failed), { options: true, start: true, retry: true, reason: true });
    assert.deepEqual(view(600, failed), { options: false, start: false, retry: true, reason: true });
    assert.deepEqual(view(600, [{ value: 0, route: {} }, { value: 1, error: '경로 없음' }]),
      { options: true, start: false, retry: true, reason: true });
  } finally { windowHeight = 900; routeFailure = null; }
});

for (const edit of [null, 'goal', 'vias'] as const) {
  test(`기존 큰길 안내에서 ${edit ?? '다른 경로'} 미리보기는 추천을 먼저 선택하고 사용자 선택은 유지한다`, async () => {
    const f = setup(false, edit, false, 4);
    const options = () => f.nodes().find(n => n.type === '@/components/navi/RouteAlternatives')!;
    assert.equal(options().props.priority, 0);
    options().props.onSelect(1); f.render();
    assert.equal(options().props.priority, 1);
    f.start(); await f.settle();
    assert.equal(f.calls.resumed[0][5], 1);
    f.unmount();
  });
}

test('제거된 기능의 기존 미리보기에서도 native 재안내를 호출하지 않는다',()=>{
  const f=setup(false,null,false,2,false); f.start(); f.render();
  assert.equal(f.calls.resumed.length,0); assert.equal(f.calls.started,0);
  assert.equal(f.store.goal.placeId,'original'); assert.equal(f.calls.errors.length,1);
});


test('도착 때 문 닫은 목적지는 확인창을 띄우고 확인해야 재안내한다', async () => {
  arrivalHours = { statusLabel: '임시 휴업' }; dialogs.length = 0;
  try {
    const f = setup(); arrivals.length = 0; const pressed = Date.now(); f.start(); f.render(); await f.settle();
    assert.equal(f.calls.resumed.length, 0);
    // 도착 예정 = 누른 시각 + 선택한 경로의 소요 시간(초)
    assert.ok(Math.abs(arrivals[0] - pressed - 600_000) < 1000);
    assert.equal(dialogs.length, 1);
    assert.equal(dialogs[0].title, '임시 휴업 중이에요');
    dialogs[0].buttons.find(b => b.text === '안내 시작').onPress(); f.render(); await f.settle();
    assert.equal(f.calls.resumed.length, 1);
    assert.equal(dialogs.length, 1);
    f.unmount();
  } finally { arrivalHours = {}; }
});

test('확인창을 취소하면 안내를 바꾸지 않고 다시 시작할 수 있다', () => {
  arrivalHours = { statusLabel: '임시 휴업' }; dialogs.length = 0;
  try {
    const f = setup(); f.start(); f.render();
    assert.equal(dialogs[0].buttons.find(b => b.style === 'cancel').onPress, undefined);
    assert.equal(f.calls.resumed.length, 0);
    f.start(); f.render();
    assert.equal(dialogs.length, 2);
    f.unmount();
  } finally { arrivalHours = {}; }
});


test('Android 구버전은 경로 미리보기를 계속 지원한다', () => {
  const f = setup(false, null, false, 2, true, 'android');
  assert.ok(f.nodes().some(node => node.type === '@/components/navi/PreviewMap'));
  assert.ok(f.nodes().some(node => node.props.children === '앱 내 주행 안내를 지원하는 새 버전이 필요해요.'));
  assert.ok(!f.nodes().some(node => node.props.children === '안내 시작'));
  assert.equal(f.calls.started, 0);
  f.unmount();
});

test('Android 안내 시작은 선택 경로를 네이티브에 보내고 실제 시작 신호에서 세션을 연다', async () => {
  const f = setup(false, null, false, 2, true, 'android', true);
  f.nodes().find(n => n.type === '@/components/navi/RouteAlternatives')!.props.onSelect(4);
  f.render();
  f.start();
  f.start();
  f.render();
  assert.equal(f.calls.blocked, true);
  assert.deepEqual(f.calls.androidStarted, [[[127, 37.4], goal, [], 4]]);
  assert.equal(f.calls.started + f.calls.tracked, 0);
  f.listeners.onGuideStarted();
  await f.flush();
  assert.equal(f.calls.blocked, false);
  assert.equal(f.calls.tracked, 1);
  assert.deepEqual(f.calls.dismissTo, ['/']);
  assert.deepEqual(f.calls.replace, []);
  f.unmount();
});

test('Android에서 경로를 바꿔 다시 시작하면 안내 화면이 덮은 뒤에만 미리보기를 떠난다', async () => {
  const f = setup(false, 'goal', false, 2, true, 'android', true);
  f.selectGoal();
  f.start(); f.render(); await f.flush();
  f.applied(); await f.flush();
  assert.equal(f.calls.order.at(-1), 'return-7');
  assert.deepEqual(f.calls.dismissTo, [], '덮이기 전에 떠나면 홈이 보인다');
  assert.ok(f.nodes().some(node => node.type === '@/components/navi/PreviewMap'));
  f.guideCovers(); await f.flush();
  assert.deepEqual(f.calls.dismissTo, ['/']);
  assert.equal(f.store.preview, null);
  f.unmount();

  const retry = setup(false, 'goal', false, 2, true, 'android', true);
  retry.guideWontReturn();
  retry.selectGoal();
  retry.start(); retry.render(); await retry.flush();
  retry.applied(); await retry.flush();
  assert.equal(retry.store.preview.returnPending, true, '바로 돌아가지 못하면 홈이 다시 시도한다');
  assert.deepEqual(retry.calls.dismissTo, ['/']);
  retry.unmount();
});

test('카카오 위치 동의 철회 뒤 도착한 Android 시작 신호로 세션을 만들지 않는다', async () => {
  const f = setup(false, null, false, 2, true, 'android', true);
  f.start();
  f.revokeKakao();
  f.listeners.onGuideStarted();
  await f.flush();
  assert.equal(f.calls.tracked + f.calls.marker, 0);
  assert.deepEqual(f.calls.replace, []);
  assert.deepEqual(f.calls.dismissTo, []);
  f.unmount();
});


test('새 경로에서 GPS 확인 실패 뒤 닫지 않고 지정 출발지로 이어 간다', async () => {
  for (const os of ['ios', 'android']) {
    const f = setup(true, null, false, 2, true, os, true, os === 'ios');
    await f.flush();
    assert.equal(f.calls.backed, 0);
    assert.equal(f.calls.gpsAttempts, 1);
    const manualStart = f.nodes().find(n => n.type === 'Pressable' && n.props.children?.props?.children === '출발지 선택');
    assert.ok(manualStart);
    manualStart.props.onPress();
    f.render();
    const pointSearch = f.nodes().find(n => n.type === '@/components/search/PointSearchModal')!;
    assert.equal(pointSearch.props.visible, true);
    pointSearch.props.onSelect({ ...nextGoal, name: '지정 출발지' });
    f.render();
    const nodes = f.nodes();
    const fields = nodes.filter(n => n.type === 'RouteFieldRow');
    assert.equal(JSON.stringify(fields[0]).includes('지정 출발지'), true);
    assert.equal(JSON.stringify(fields.at(-1)).includes(goal.name), true);
    assert.equal(nodes.some(n => n.props.children === '다시 확인'), false);
    f.unmount();
  }
});

test('주소는 안내를 시작하거나 바꾸기 직전에 넘기고 새 목적지의 주소를 세션에 남긴다', async () => {
  const ios = setup(false, null, false, 2, true, 'ios', false, true);
  ios.start(); ios.render(); await ios.flush(); await ios.settle();
  assert.deepEqual(ios.calls.order, ['shot', 'address', 'start']);
  ios.unmount();

  nextGoal.address = '서울시 강남구';
  try {
    const edit = setup();
    edit.selectGoal(); edit.start(); edit.render(); await edit.settle();
    assert.deepEqual(edit.calls.order, ['address', 'resume']);
    assert.deepEqual(edit.calls.addresses, ['서울시 강남구']);
    edit.applied(); await edit.flush();
    assert.equal(edit.store.goal.address, '서울시 강남구');
    edit.finishAudit(); await edit.flush();
    edit.unmount();
  } finally { delete nextGoal.address; }
});

test('안내 시작을 누르면 보던 지도를 그림으로 남긴 뒤에만 지도를 내린다', async () => {
  mapShot = 'file:///map.jpg';
  try {
    const f = setup(false, null, false, 2, true, 'ios', false, true);
    const preview = () => f.nodes().find(node => node.type === '@/components/navi/PreviewMap');
    const shot = () => f.nodes().find(node => node.type === 'Image');
    f.start(); f.render(); await f.flush();
    assert.equal(shot()!.props.source.uri, mapShot);
    assert.ok(preview(), '그림이 화면에 그려지기 전에는 지도를 남긴다');
    assert.equal(f.calls.started, 0);
    shot()!.props.onLoad(); f.render(); await f.settle();
    assert.equal(preview(), undefined);
    assert.ok(shot(), '길안내가 덮을 때까지 그림이 자리를 채운다');
    assert.equal(f.calls.started, 1);
    f.listeners.onGuideFailed(); f.render();
    assert.ok(preview());
    assert.ok(shot(), '다시 붙인 지도가 그려질 동안 그림을 남긴다');
    // 그림이 남은 채 다시 눌러도 덜 그려진 지도를 새로 찍지 않고 바로 시작한다.
    f.start(); f.render(); await f.flush(); await f.settle();
    assert.equal(preview(), undefined);
    assert.equal(f.calls.started, 2);
    assert.equal(f.calls.order.filter(step => step === 'shot').length, 1);
    f.listeners.onGuideFailed(); f.render();
    await new Promise(resolve => setTimeout(resolve, 1300)); f.render();
    assert.equal(shot(), undefined, '지도가 돌아온 뒤에는 그림을 치운다');
    assert.ok(preview());
    f.unmount();
  } finally { mapShot = null; }
});

test('길안내 위에서 연 미리보기는 화면 교체가 끝난 뒤에만 안내 화면을 내린다', async () => {
  try {
    awaitingPresentation = true;
    const f = setup();
    f.nodes()[0].props.onLayout(); f.render(); await f.settle();
    assert.deepEqual(f.calls.order, [], '레이아웃만 끝났을 때 내리면 홈 화면이 드러난다');
    f.listeners.transitionEnd(); f.render(); await f.settle();
    assert.deepEqual(f.calls.order, ['present-7']);
    f.unmount();
  } finally { awaitingPresentation = false; }
});

test('하단 영역은 목적지 이름을 되풀이하지 않는다', () => {
  const f = setup(false, null, false, 2, true, 'ios', false, true);
  assert.equal(f.nodes().filter(n => n.type === 'Text' && n.props.children === f.store.goal.name).length, 0);
  f.unmount();
});
