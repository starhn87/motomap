import assert from 'node:assert/strict';
import test from 'node:test';
import * as favoriteMatching from '../lib/favoriteMatching';
import * as distance from '../lib/distance';
import type { KakaoLocalResult } from '../lib/api/kakaoLocal';
import { loadModule } from './helpers/loadModule';

type Node = { type: unknown; props: Record<string, any> };

// 실제 모달의 입력·effect·요청 취소를 실행한다. 네이티브 UI와 검색 API만 대역이다.
function setup(platform = 'ios', fuelStations: KakaoLocalResult[] = []) {
  const values: any[] = [];
  const effects: { deps: unknown[]; cleanup?: () => void }[] = [];
  const scheduled: (() => void)[] = [];
  const timers = new Map<number, () => void>();
  const requests: { query: string; signal: AbortSignal; resolve: (value: unknown) => void; reject: (error: Error) => void }[] = [];
  const fuelRequests: { query: string; center: unknown }[] = [];
  let stateIndex = 0, effectIndex = 0, timerId = 0, dirty = false;
  let listening = false;
  let closeCount = 0;
  const jsx = (type: unknown, props: Record<string, any>): Node => ({ type, props });
  const react = {
    useState(initial: any) {
      const index = stateIndex++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], (next: any) => {
        const value = typeof next === 'function' ? next(values[index]) : next;
        if (!Object.is(value, values[index])) { values[index] = value; dirty = true; }
      }];
    },
    useRef(initial: any) { return react.useState(() => ({ current: initial }))[0]; },
    useMemo(fn: () => any) { return fn(); },
    useEffect(run: () => (() => void) | undefined, deps: unknown[]) {
      const index = effectIndex++;
      const previous = effects[index];
      if (previous && deps.every((dep, i) => Object.is(dep, previous.deps[i]))) return;
      scheduled.push(() => { previous?.cleanup?.(); effects[index] = { deps, cleanup: run() }; });
    },
  };
  const module = loadModule<{ __esModule: true, default: (props: any) => Node }>('components/search/PointSearchModal.tsx', {
    react,
    '@/components/search/AndroidSearchBar': { __esModule: true, default: 'AndroidSearchBar' },
    '@/components/search/SearchPlaceIcon': { __esModule: true, default: 'SearchPlaceIcon', RoutePointIcon: 'RoutePointIcon' },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24 }) },
    'react-native': {
      ActivityIndicator: 'ActivityIndicator', FlatList: 'FlatList', Modal: 'Modal',
      Pressable: 'Pressable', Text: 'Text', TextInput: 'TextInput', View: 'View',
      Keyboard: { dismiss() {} }, StyleSheet: { create: (value: unknown) => value }, Platform: { OS: platform },
    },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Ionicons' },
    '@/components/ui/GlassButton': { __esModule: true, default: 'GlassButton' },
    '@/components/ui/CloseIcon': { __esModule: true, default: 'CloseIcon' },
    '@/components/ui/Collapsible': { __esModule: true, default: 'Collapsible' },
    '@/components/ui/GlassSurface': { __esModule: true, default: 'GlassSurface' },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/components/map/MapPickerModal': { __esModule: true, default: 'MapPickerModal' },
    '@/components/navigation/GuideLookupSheet': { __esModule: true, default: 'GuideLookupSheet', GUIDE_LOOKUP_ORIENTATIONS: ['portrait', 'landscape-left', 'landscape-right'] },
    '@/lib/recentSearches': { addRecentSearch: async () => [] },
    '@/lib/favoriteMatching': favoriteMatching,
    '@/components/ui/CategoryIcon': { __esModule: true, default: 'CategoryIcon' },
    '@/constants/categories': { CATEGORIES: {} },
    '@/stores/useMyPlacesStore': { useMyPlacesStore: (select: any) => select({ places: {} }) },
    '@/components/ui/DialogHost': { DialogCard: 'DialogCard' },
    '@/lib/myPlaceConfirmation': { createMyPlaceConfirmation() {} },
    '@/stores/useAuthStore': { useAuthStore: (select: any) => select({ user: null }) },
    '@/hooks/useFavorites': { useFavoritePlaces: () => ({}) },
    '@/lib/api/externalPlaces': { externalPlaceAttribution: () => '', externalPlaceCounts: () => ({}), externalPlaceSource: () => 'kakao' },
    '@/hooks/useSearchAnchor': { getSearchAnchor: () => ({ near: { latitude: 37, longitude: 127 } }) },
    '@/lib/api/kakaoLocal': { searchKakaoLocal: async (query: string, center: unknown) => {
      fuelRequests.push({ query, center });
      return fuelStations;
    } },
    '@/lib/distance': distance,
    '@/lib/api/directions': { formatMeters: (meters: number) => `${Math.round(meters)}m` },
    '@/stores/useLocationPrivacyStore': { providerLocationAllowed: () => true },
    '@/lib/api/search': { searchUnifiedPlaces: (query: string, _near: unknown, options: { signal: AbortSignal }) =>
      new Promise((resolve, reject) => requests.push({ query, signal: options.signal, resolve, reject })) },
    '@/hooks/useVoiceSearch': { useVoiceSearch: () => ({
      listening,
      async toggle() { listening = !listening; },
      stop() { listening = false; },
    }) },
    'posthog-react-native': { PostHogMaskView: 'PostHogMaskView' },
    '@/lib/analytics': { createAnalyticsId: () => 'test-search', track: { searchResultsViewed() {}, searchNoResults() {}, searchResultSelected() {} } },
    '@/lib/api/generalPlaces': { ensureGeneralPlace() {} },
  }, {
    AbortController,
    setTimeout: (callback: () => void) => { const id = ++timerId; timers.set(id, callback); return id; },
    clearTimeout: (id: number) => timers.delete(id),
  });
  const selections: any[] = [];
  const props: Record<string, any> = {
    visible: true, allowCurrent: true, allowSaved: true, draftKey: 'start',
    onClose() { closeCount++; },
    onSelect(point: any, _address?: string, via?: boolean) {
      selections.push(via === undefined ? point : { point, via });
    },
  };
  let tree: Node;
  const render = () => {
    for (let attempts = 0; attempts < 20; attempts++) {
      dirty = false; stateIndex = effectIndex = 0;
      tree = module.default(props);
      while (scheduled.length) scheduled.shift()!();
      if (!dirty) return;
    }
    throw Error('모달 상태 갱신이 끝나지 않음');
  };
  const find = (type: string, node: any = tree): Node | undefined => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const child of node) { const match = find(type, child); if (match) return match; } return; }
    if (node.type === type) return node;
    return node.props?.children == null ? undefined : find(type, node.props.children);
  };
  const type = (text: string) => { find('TextInput')!.props.onChangeText(text); render(); };
  const flush = async () => {
    const pending = [...timers.values()]; timers.clear(); pending.forEach((fn) => fn());
    for (let i = 0; i < 8; i++) await Promise.resolve();
    render();
  };
  render();
  return { props, render, find, type, flush, requests, fuelRequests, selections, getCloseCount: () => closeCount };
}

test('길안내 주유소는 위치를 기다린 뒤 가까운 주유소만 보여준다', async () => {
  const station = { placeName: '모토 주유소', latitude: 37.01, longitude: 127, address: '', roadAddress: '', phone: '' };
  const f = setup('ios', [station, { ...station, placeName: 'LPG 충전소' }, { ...station, latitude: 38 }]);
  f.props.guideShortcut = 'fuel';
  f.props.guideSearchCenter = null;
  f.render(); await f.flush();
  assert.equal(f.fuelRequests.length, 0);
  const center = { latitude: 37, longitude: 127 };
  f.props.guideSearchCenter = center;
  f.render(); await f.flush();
  assert.deepEqual(f.fuelRequests, [{ query: '주유소', center }]);
  assert.equal(f.requests.length, 0);
  assert.deepEqual(f.find('FlatList')!.props.data.map((item: any) => item.k), [station]);
  assert.equal(f.find('TextInput')!.props.autoFocus, false);
});

test('길안내 음성 바로가기는 모달이 열린 뒤 키보드 없이 음성 인식을 시작한다', () => {
  const f = setup('android');
  f.props.guideShortcut = 'voice'; f.render();
  assert.equal(f.find('AndroidSearchBar')!.props.listening, false);
  f.find('Modal')!.props.onShow(); f.render();
  assert.equal(f.find('AndroidSearchBar')!.props.listening, true);
  f.props.visible = false; f.render();
  assert.equal(f.find('AndroidSearchBar')!.props.listening, false);
});

test('Android 가로 길안내 검색은 키보드 전체 화면 입력 모드로 전환하지 않는다', () => {
  const f = setup('android');
  f.props.guideShortcut = 'search';
  f.props.guideLandscape = true;
  f.render();
  const sheet = f.find('GuideLookupSheet')!;
  assert.equal(sheet.props.landscape, true);
  let focused = false;
  f.find('TextInput')!.props.ref.current = { focus() { focused = true; } };
  assert.equal(focused, false);
  sheet.props.onShow();
  assert.equal(focused, true);
  assert.equal(f.find('TextInput')!.props.disableFullscreenUI, true);
  assert.equal(f.find('TextInput')!.props.returnKeyType, 'search');
});

test('길안내 검색 결과를 누르면 경유지와 도착지 선택을 기다린다', async () => {
  const selected = { placeName: '확인할 장소', latitude: 37.5, longitude: 127,
    address: '서울', roadAddress: '', phone: '' };
  for (const via of [true, false]) {
    const f = setup();
    f.props.guideShortcut = 'search';
    f.props.guideLandscape = false;
    f.props.guideCanAddVia = true;
    f.type('확인할 장소');
    await f.flush();
    f.requests[0].resolve({ places: [], kakaoOnly: [selected], failedSources: [] });
    await f.flush();
    const list = f.find('FlatList')!;
    await list.props.renderItem({ item: list.props.data[0], index: 0 }).props.onPress();
    f.render();
    assert.equal(f.selections.length, 0);
    const { dialog, onPress } = f.find('DialogCard')!.props;
    assert.deepEqual(Array.from(dialog.buttons, (button: { text: string }) => button.text), ['경유지로', '도착지로', '취소']);
    onPress(dialog.buttons[via ? 0 : 1]);
    assert.equal(f.selections[0].via, via);
    assert.equal(f.selections[0].point.name, selected.placeName);
  }
});

test('iOS 지점 검색은 44pt Glass X로 닫고 검색어 지우기와 구분한다', () => {
  const f = setup();
  f.type('남산');
  const close = f.find('GlassButton')!;
  assert.equal(close.props.accessibilityLabel, '지점 검색 닫기');
  assert.equal(close.props.children.type, 'CloseIcon');
  assert.equal(close.props.style.width, 44);
  assert.equal(close.props.style.height, 44);
  close.props.onPress();
  assert.equal(f.getCloseCount(), 1);
  assert.equal(f.find('TextInput')!.props.value, '남산');
});

test('Android 지점 검색은 공용 바에서 취소·음성·검색어 지우기와 입력 초안을 연결한다', async () => {
  const f = setup('android');
  const bar = () => f.find('AndroidSearchBar')!.props;
  f.props.title = '출발지'; f.render();
  assert.equal(f.find('TextInput')!.props.accessibilityLabel, '출발지: 장소, 주소 검색');
  const input = f.find('TextInput')!;
  assert.equal(input.props.autoFocus, false);
  let focused = false;
  input.props.ref.current = { focus() { focused = true; } };
  f.find('Modal')!.props.onShow();
  await f.flush();
  assert.equal(focused, true);
  assert.equal(bar().onClear, undefined);
  f.type('남산'); await f.flush();
  bar().onVoice(); f.render();
  assert.equal(bar().listening, true);
  assert.equal(bar().onClear, undefined);
  bar().onVoice(); f.render();
  bar().onBack();
  assert.equal(f.getCloseCount(), 1);
  f.props.visible = false; f.render();
  assert.equal(f.requests[0].signal.aborted, true);
  f.props.visible = true; f.render();
  assert.equal(f.find('TextInput')!.props.value, '남산');
  bar().onClear(); f.render();
  assert.equal(f.find('TextInput')!.props.value, '');
  assert.equal(bar().onClear, undefined);
});

test('Android 지점 검색은 안전 영역을 따르고 바로가기 없는 빈 행을 만들지 않는다', () => {
  const f = setup('android');
  const modal = f.find('Modal')!;
  assert.equal(modal.props.statusBarTranslucent, true);
  assert.equal(modal.props.children.props.style[1].paddingTop, 24);
  const quickRow = () => f.find('FlatList')!.props.ListHeaderComponent.props.children
    .find((child: Node | false | undefined) => child && child.type === 'View');
  assert.ok(quickRow());
  f.props.allowCurrent = false;
  f.render();
  assert.equal(quickRow(), undefined);
});

test('출발·도착 초안을 섞지 않고 재진입 시 해당 입력으로 결과를 새로 조회한다', async () => {
  const f = setup();
  f.type('서울역'); await f.flush();
  f.props.visible = false; f.props.draftKey = undefined; f.render();
  assert.equal(f.requests[0].signal.aborted, true);
  f.props.visible = true; f.props.draftKey = 'goal'; f.render();
  assert.equal(f.find('TextInput')!.props.value, '');
  f.type('부산역'); await f.flush();
  f.props.visible = false; f.props.draftKey = undefined; f.render();
  f.props.visible = true; f.props.draftKey = 'start'; f.render();
  assert.equal(f.find('TextInput')!.props.value, '서울역');
  assert.equal(f.find('FlatList')!.props.data.length, 0);
  await f.flush();
  assert.deepEqual(f.requests.map((request) => request.query), ['서울역', '부산역', '서울역']);
  f.requests[0].resolve({ places: [], kakaoOnly: [{ placeName: '이전 응답' }] });
  await f.flush();
  assert.equal(f.find('FlatList')!.props.data.length, 0);
});

test('초안 기능을 쓰지 않는 모달과 집·회사 설정은 닫으면 입력을 지운다', () => {
  for (const saved of [true, false]) {
    const f = setup();
    f.props.allowSaved = saved;
    if (saved) f.props.draftKey = undefined;
    else f.props.confirmSlot = 'home';
    f.render();
    f.type('민감 주소');
    f.props.visible = false; f.render();
    f.props.visible = true; f.render();
    assert.equal(f.find('TextInput')!.props.value, '');
  }
});


test('출발·도착·경유 편집에서 지도 선택은 장소 ID를 보존하고 다시 검색하지 않는다', async () => {
  for (const draftKey of ['start', 'goal', 'via-1']) {
    const f = setup(); f.props.draftKey = draftKey; f.render();
    const point = { name: '즐겨찾기 카페', latitude: 37.5, longitude: 127, placeId: 'favorite-place', address: '주소' };
    openMap(f);
    const picker = () => f.find('MapPickerModal')!.props;
    // iOS는 검색 창 안의 층으로 띄운다. 모달이 하나라 함께 닫혀도 검은 화면이 남지 않는다.
    assert.equal(picker().layer, true);
    picker().onPick(point); picker().onPick(point); await f.flush();
    assert.equal(f.selections.length, 1, '연달아 눌러도 한 번만 고른다');
    assert.equal(picker().visible, true, '고른 뒤 검색 목록이 다시 보이지 않게 지도를 그대로 둔다');
    f.props.visible = false; f.render();
    assert.equal(picker().visible, true, '창이 내려가는 동안에도 지도를 유지한다');
    f.props.visible = true; f.render();
    assert.equal(picker().visible, false, '다시 열면 검색부터 시작한다');
    assert.equal(f.selections[0].placeId, 'favorite-place');
    assert.equal(f.selections[0].name, '즐겨찾기 카페');
    assert.equal(f.requests.length, 0);
  }
});

test('길안내 위 검색은 지도 모달이 다 내려간 뒤 한 번만 고른다', async () => {
  const point = { name: '카페', latitude: 37.5, longitude: 127, address: '주소' };
  const f = setup(); f.props.guideLandscape = false; f.render();
  const picker = () => f.find('MapPickerModal')!.props;
  assert.equal(picker().layer, false);
  picker().onPick(point); f.render();
  assert.equal(f.selections.length, 0, '지도 모달이 내려가기 전에는 고르지 않는다');
  assert.equal(picker().visible, false);
  picker().onDismiss(); await f.flush();
  assert.equal(f.selections.length, 1, '받침 타이머가 돌아도 한 번만 고른다');
  // onDismiss가 오지 않아도 받침 타이머로 고른다.
  const late = setup(); late.props.guideLandscape = false; late.render();
  late.find('MapPickerModal')!.props.onPick(point); await late.flush();
  assert.equal(late.selections.length, 1);
});


test('지점 검색 실패 뒤 검색어를 그대로 다시 조회한다', async () => {
  for (const platform of ['ios', 'android']) {
    const f = setup(platform);
    f.type('남산');
    await f.flush();
    f.requests[0].reject(new Error('offline'));
    await f.flush();
    const list = f.find('FlatList')!;
    const retry = f.find('Pressable', list.props.ListHeaderComponent)!;
    assert.equal(retry.props.children.props.children, '다시 시도');
    assert.equal(f.find('TextInput')!.props.value, '남산');
    retry.props.onPress();
    await f.flush();
    assert.deepEqual(f.requests.map(request => request.query), ['남산', '남산']);
    f.requests[1].resolve({ places: [], kakaoOnly: [] });
    await f.flush();
    assert.equal(f.find('FlatList')!.props.ListHeaderComponent, null);
  }
});

const starbucks = { placeName: '스타벅스', latitude: 37.5, longitude: 127, address: '지번', roadAddress: '도로명', phone: '', providerId: 'sb' };
const openMap = (f: ReturnType<typeof setup>) => {
  const press = (node: any): boolean => {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(press);
    if (node.type === 'Pressable' && JSON.stringify(node.props.children)?.includes('지도에서 선택')) { node.props.onPress(); return true; }
    return press(node.props?.children);
  };
  assert(press((f.find('Modal') ?? f.find('GuideLookupSheet'))!.props.children)); f.render();
};

test('지도에서 선택은 보던 검색 결과를 넘기고, 닫고 돌아와도 검색어와 목록을 유지한다', async () => {
  const f = setup();
  f.type('스타벅스'); await f.flush();
  f.requests[0].resolve({ places: [], kakaoOnly: [starbucks] }); await f.flush();
  openMap(f);
  const picker = () => f.find('MapPickerModal')!.props;
  assert.equal(picker().visible, true);
  assert.deepEqual(Array.from(picker().searchResults, (item: any) => item.k.providerId), ['sb']);
  picker().onClose(); f.render();
  assert.equal(f.find('TextInput')!.props.value, '스타벅스');
  assert.equal(f.find('FlatList')!.props.data.length, 1);
  assert.equal(f.requests.length, 1);
});

test('입력 직후 지도를 열면 이전 검색어의 결과는 빼고 새 결과가 오는 대로 넘긴다', async () => {
  const f = setup();
  f.type('투썸'); await f.flush();
  f.requests[0].resolve({ places: [], kakaoOnly: [{ ...starbucks, placeName: '투썸', providerId: 'old' }] }); await f.flush();
  f.type('스타벅스');
  openMap(f);
  const shown = () => f.find('MapPickerModal')!.props.searchResults;
  assert.equal(shown(), undefined, '이전 검색어의 결과는 찍지 않는다');
  await f.flush();
  assert.equal(f.requests[1].query, '스타벅스');
  assert.equal(f.requests[1].signal.aborted, false);
  f.requests[1].resolve({ places: [], kakaoOnly: [starbucks] }); await f.flush();
  assert.deepEqual(Array.from(shown(), (item: any) => item.k.providerId), ['sb']);
});

test('검색어가 없으면 지도에 결과를 넘기지 않고, 지도에서 고른 결과는 목록에서 고른 것과 같게 넘긴다', async () => {
  const empty = setup(); openMap(empty);
  assert.equal(empty.find('MapPickerModal')!.props.searchResults, undefined);

  const pick = async (fromMap: boolean) => {
    const f = setup('android');
    f.type('스타벅스'); await f.flush();
    f.requests[0].resolve({ places: [], kakaoOnly: [{ ...starbucks, generalPlaceId: 'general-sb' }] }); await f.flush();
    const list = f.find('FlatList')!.props;
    if (fromMap) {
      openMap(f);
      f.find('MapPickerModal')!.props.onPick({ name: '스타벅스', latitude: 37.5, longitude: 127, address: '도로명', searchResult: list.data[0].k });
    } else list.renderItem({ item: list.data[0], index: 0 }).props.onPress();
    await f.flush();
    return f.selections;
  };
  const fromMap = await pick(true);
  assert.equal(fromMap.length, 1);
  assert.equal(fromMap[0].generalPlaceId, 'general-sb'); assert.equal(fromMap[0].address, '도로명');
  assert.equal(JSON.stringify(fromMap), JSON.stringify(await pick(false)));
});

test('지점 검색의 최근 목록은 제목 없이 X로 접으며 지우고, 지우기를 주지 않은 화면에는 X가 없다', () => {
  const f = setup();
  const [first, second] = [{ name: '가', latitude: 37, longitude: 127 }, { name: '나', latitude: 37.1, longitude: 127 }];
  const removed: unknown[] = [], dropped: unknown[] = [];
  const all = (node: any): Node[] => Array.isArray(node) ? node.flatMap(all) : node?.props ? [node, ...all(node.props.children)] : [];
  const header = () => all(f.find('FlatList')!.props.ListHeaderComponent);
  f.props.recents = [first, second]; f.render();
  assert.ok(!header().some(node => node.props.accessibilityLabel === '가 삭제'));
  f.props.recentRemoval = { isRemoving: (row: unknown) => removed.includes(row), remove: (row: unknown) => removed.push(row), drop: (row: unknown) => dropped.push(row) };
  f.props.guideLandscape = false; f.render();
  assert.ok(!header().some(node => node.props.children === '최근 검색'));
  header().find(node => node.props.accessibilityLabel === '가 삭제')!.props.onPress(); f.render();
  const rows = header().filter(node => node.type === 'Collapsible');
  assert.deepEqual(rows.map(row => row.props.open), [false, true]);
  assert.equal(f.selections.length, 0);
  rows[0].props.onClosed();
  assert.deepEqual(dropped, [first]);
});

test('안내 중 검색은 지점을 고르는 중일 때만 도착해도 남긴다고 알린다', () => {
  const f = setup();
  const choosing = { current: false };
  Object.assign(f.props, { draftKey: undefined, allowCurrent: false, guideShortcut: 'search', guideLandscape: false,
    guideCanAddVia: true, guideChoosing: choosing });
  f.render();
  assert.equal(choosing.current, false, '빈 창');
  f.type('  ');
  assert.equal(choosing.current, false, '빈칸만 적은 창');
  f.type('강남');
  assert.equal(choosing.current, true, '검색어를 적은 창');
  f.type('');
  assert.equal(choosing.current, false);
  openMap(f);
  assert.equal(choosing.current, true, '지도를 연 창');
  f.find('MapPickerModal')!.props.onPick({ name: '고른 곳', latitude: 37.5, longitude: 127 });
  f.render();
  assert.equal(choosing.current, true, '지도에서 고른 지점을 넘기는 중이거나 경유지·도착지를 묻는 중');
  f.find('DialogCard')?.props.onDismiss();
});
