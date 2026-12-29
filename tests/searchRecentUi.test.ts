import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as headerSpacing from '../components/navigation/headerSpacing';
import { loadModule } from './helpers/loadModule';

const external = { type: 'kakao', name: '테스트 카페', address: '테스트 주소', latitude: 37, longitude: 127 };
const registered = { id: 'place-1', name: external.name, latitude: 37, longitude: 127, category: 'cafe' };
const geumgwangResult = { placeName: '금광리치아노오피스텔', address: '테스트 주소', latitude: 37, longitude: 127 };

type Element = { type: string | ((props: Record<string, any>) => Element); props: Record<string, any> };
type AlertButton = { text: string; onPress?: () => void };
type TransitionListener = (event: { data: { closing: boolean } }) => void;
type SearchStatus = 'pending' | 'debouncing' | 'refetching' | 'settled';

const { IOS_SEARCH_BAR } = headerSpacing;

function setup(platform: 'ios' | 'android', stored: unknown[] = [external], recommendedLoading = false) {
  const timers: (() => void)[] = [];
  const state: any[] = [];
  const effects: (() => void)[] = [];
  const alerts: AlertButton[][] = [];
  const writes: unknown[] = [];
  const pushes: unknown[] = [];
  let cursor = 0;
  let mounted = false;
  let listening = false;
  let searchStatus: SearchStatus = 'settled';
  let focusEffect: (() => void | (() => void)) | undefined;
  let transitionListener: TransitionListener | undefined;
  const frames = new Map<number, () => void>();
  let nextFrame = 0;
  let resolvePromotion!: (value: { places: typeof registered[] }) => void;
  const promotion = new Promise<{ places: typeof registered[] }>(resolve => { resolvePromotion = resolve; });
  const react = {
    useState(initial: any) {
      const index = cursor++;
      if (!(index in state)) state[index] = initial;
      return [state[index], (next: any) => { state[index] = typeof next === 'function' ? next(state[index]) : next; }];
    },
    useRef(initial: unknown) { return react.useState({ current: initial })[0]; },
    useEffect(effect: () => void) { if (!mounted) effects.push(effect); },
    useCallback<T>(fn: T) { return fn; },
    useMemo<T>(fn: () => T) { return fn(); },
  };
  const jsx = (type: string, props: Element['props']): Element => ({ type, props });
  const module = loadModule<{ default: () => Element }>('app/search.tsx', {
    ...Object.fromEntries([
      '@/components/search/PointSearchModal', '@/components/search/SearchPlaceIcon', '@/components/search/PlaceShortcuts',
      '@/components/ui/CloseIcon', '@/components/ui/Collapsible', '@/components/ui/Skeleton', '@/components/ui/GlassSurface',
      '@/components/ui/GlassButton', '@/components/ui/BackIcon',
      '@expo/vector-icons/MaterialCommunityIcons', '@expo/vector-icons/Ionicons',
    ].map(name => [name, { __esModule: true, default: name.split('/').at(-1) }])),
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'react-native': {
      Platform: { OS: platform }, StyleSheet: { create: <T>(value: T) => value },
      View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ScrollView: 'ScrollView', FlatList: 'FlatList',
      Keyboard: { dismiss() {} },
      InteractionManager: { runAfterInteractions(run: () => void) { run(); return { cancel() {} }; } },
      Alert: { alert(_title: string, _message: string, buttons: AlertButton[]) { alerts.push(buttons); } },
    },
    'expo-router': {
      router: { back() {}, push: (route: unknown) => pushes.push(route) },
      useFocusEffect(effect: typeof focusEffect) { focusEffect = effect; },
      useNavigation: () => ({ addListener(_event: string, listener: TransitionListener) {
        transitionListener = listener;
        return () => { transitionListener = undefined; };
      } }),
    },
    'react-native-reanimated': {
      __esModule: true, default: { ScrollView: 'ScrollView' }, measure: () => null, scrollTo() {},
      useAnimatedReaction() {}, useAnimatedRef: () => react.useRef(null),
      useSharedValue: (value: unknown) => react.useState({ value })[0],
    },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0 }) },
    '@/components/search/AndroidSearchBar': { __esModule: true, default: 'AndroidSearchBar' },
    '@/components/navigation/headerSpacing': headerSpacing,
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/constants/categories': {}, '@/constants/course': {},
    '@/hooks/useSearchAnchor': { useSearchAnchor: () => ({}) },
    '@/hooks/useFavorites': { useFavoritePlaces: () => ({}) },
    '@/hooks/usePlaces': { useRecommendedPlaces: () => ({ isLoading: recommendedLoading }) },
    '@/hooks/useVoiceSearch': { useVoiceSearch: () => ({ listening }) },
    '@/hooks/useUnifiedPlaceSearch': { useUnifiedPlaceSearch: ({ query }: { query: string }) => {
      const isDebouncing = searchStatus === 'debouncing';
      const debouncedQuery = isDebouncing ? '금광' : query;
      return {
        debouncedQuery,
        isDebouncing,
        isSearching: searchStatus !== 'settled',
        data: debouncedQuery === '금광' && searchStatus !== 'pending'
          ? { places: [], kakaoOnly: [geumgwangResult], ridingGuides: [] }
          : undefined,
      };
    } },
    '@/stores/useAuthStore': { useAuthStore: () => null },
    '@/stores/useMapStore': { useMapStore: () => null },
    '@/stores/useMyPlacesStore': { useMyPlacesStore: (select: (value: object) => unknown) => select({ load() {} }) },
    '@/stores/useThemeStore': { useThemeStore: { getState: () => ({ mode: 'system' }) } },
    '@/lib/api/search': { searchAll: () => promotion, isSamePlace: () => true },
    '@/lib/exactPlaceSearch': { compactPlaceName: (name: string) => name },
    '@/stores/useLocationPrivacyStore': { providerLocationAllowed: () => true },
    '@/lib/api/externalPlaces': {}, '@/lib/navigation': {}, '@/lib/mapFocus': {}, '@/lib/toast': {},
    '@/lib/distance': {},
    '@/lib/analytics': { createAnalyticsId: () => 'search-1', track: { searchSubmitted() {} } },
    '@/lib/favoriteMatching': {
      favoriteMatcher: () => () => false, isFavoritePoint: () => false,
      favoritesFirst: (items: unknown[]) => items, mergeFavoriteCandidates: (results: unknown) => results,
    },
    '@/lib/recentSearches': {
      loadRecentSearches: async () => stored,
      saveRecentSearches: async (list: unknown) => { writes.push(list); },
      clearRecentSearches: async () => { writes.push('clear'); },
      recentKey: (entry: typeof external) => entry.name,
    },
  }, {
    setTimeout(run: () => void) { timers.push(run); return timers.length; },
    clearTimeout() {},
    requestAnimationFrame(run: () => void) { frames.set(++nextFrame, run); return nextFrame; },
    cancelAnimationFrame(frame: number) { frames.delete(frame); },
  });
  const nodes = (node: any): Element[] => Array.isArray(node) ? node.flatMap(nodes)
    : node?.props ? [node, ...nodes(node.props.children)] : [];
  const render = () => {
    cursor = 0;
    const tree = module.default();
    mounted = true;
    effects.splice(0).forEach(effect => effect());
    return nodes(tree);
  };
  render();
  return {
    render, nodes, alerts, writes, pushes, resolvePromotion, startListening: () => { listening = true; },
    setSearchStatus: (next: SearchStatus) => { searchStatus = next; },
    focusScreen: () => focusEffect?.(),
    endTransition: (closing: boolean) => transitionListener?.({ data: { closing } }),
    elapse() { timers.splice(0).forEach(run => run()); },
    paint() { const queued = [...frames.values()]; frames.clear(); queued.forEach(run => run()); },
  };
}

test('일반 장소만 검색되면 해당 장소를 보여 주고 입력한 검색어로 결과 지도를 연다', () => {
  const app = setup('ios');
  app.render().find(node => node.type === 'TextInput')!.props.onChangeText('금광');
  const list = app.render().find(node => node.type === 'FlatList')!;
  const item = list.props.data.find((result: { type: string }) => result.type === 'kakao');
  assert.equal(item.data, geumgwangResult);
  assert.ok(app.nodes(list.props.renderItem({ item, index: 1 }))
    .some(node => node.props.children === geumgwangResult.placeName));
  assert.ok(!app.nodes(list.props.ListHeaderComponent).some(node => node.props.children === '이 지역 둘러보기'));

  app.render().find(node => node.type === 'TextInput')!.props.onSubmitEditing();
  assert.deepEqual(JSON.parse(JSON.stringify(app.pushes)), [{
    pathname: '/search-results', params: { query: '금광', searchId: 'search-1', source: 'search_screen' },
  }]);
});

for (const platform of ['ios', 'android'] as const) {
  test(`${platform} 새 검색어를 조회할 때만 결과 스켈레톤을 보여 준다`, () => {
    const app = setup(platform);
    const input = () => app.render().find(node => node.type === 'TextInput')!;
    const loading = () => {
      const node = app.render().find(node => typeof node.type === 'function' && node.type.name === 'SearchResultSkeleton');
      assert.ok(node && typeof node.type === 'function');
      const placeholder = node.type(node.props);
      assert.equal(placeholder.props.accessibilityState.busy, true);
      assert.ok(app.nodes(placeholder).some(child => child.type === 'Skeleton'));
    };

    app.setSearchStatus('pending');
    input().props.onChangeText('금광');
    loading();

    app.setSearchStatus('refetching');
    const list = app.render().find(node => node.type === 'FlatList')!;
    assert.ok(list.props.data.some((item: { data: unknown }) => item.data === geumgwangResult));

    app.setSearchStatus('debouncing');
    input().props.onChangeText('금광역');
    loading();
  });

  test(`${platform} 검색 입력은 열린 화면에 포커스하고 이탈 시 예약된 작업을 취소한다`, () => {
    const app = setup(platform);
    const input = app.render().find(node => node.type === 'TextInput')!;
    let focuses = 0;
    input.props.ref.current = { focus: () => { focuses++; } };
    const blur = app.focusScreen();
    app.endTransition(true);
    app.paint();
    assert.equal(focuses, 0);
    app.endTransition(false);
    app.paint();
    assert.equal(focuses, 1);
    blur?.();

    const leave = app.focusScreen();
    app.endTransition(false);
    leave?.();
    app.paint();
    assert.equal(focuses, 1);
  });

  test(`${platform} 최근 검색 삭제 후 늦게 끝난 장소 승격이 목록을 복원하지 않는다`, async () => {
    const app = setup(platform);
    await Promise.resolve();
    const before = app.render();
    const input = before.find(node => node.type === 'TextInput')!;
    const clear = before.find(node => node.type === 'Pressable' && node.props.children?.props?.children === '전체 지우기')!;
    assert.ok(!before.some(node => node.props.children === '최근 검색'), '목록 위에 제목을 두지 않는다');
    assert.equal(input.props.clearButtonMode, platform === 'ios' ? 'while-editing' : 'never');
    assert.equal(before.some(node => node.type === 'AndroidSearchBar'), platform === 'android');
    clear.props.onPress();
    if (platform === 'ios') {
      assert.deepEqual(app.writes, []);
      app.alerts[0].find(button => button.text === '지우기')!.onPress!();
    } else {
      assert.equal(app.alerts.length, 0);
    }
    app.resolvePromotion({ places: [registered] });
    await new Promise<void>(resolve => setImmediate(resolve));
    app.startListening();
    const after = app.render();
    assert.equal(after.find(node => node.type === 'TextInput')?.props.clearButtonMode, 'never');
    assert.ok(!after.some(node => node.type === 'Text' && node.props.children === external.name));
    assert.deepEqual(app.writes, ['clear']);
  });

  test(`${platform} 최근 검색을 하나 지우면 접히는 동안 다음 항목이 들어오고 저장은 바로 한다`, async () => {
    const list = Array.from({ length: 7 }, (_, i) => ({ ...external, name: `장소 ${i}` }));
    const app = setup(platform, list);
    await Promise.resolve();
    const rows = () => app.render().filter(node => node.type === 'Collapsible' && node.props.onClosed);
    const names = (collapsibles: Element[]) => collapsibles.map(row =>
      app.nodes(row).find(node => /^장소 \d$/.test(node.props.children))!.props.children);
    const remove = (row: Element) => app.nodes(row).filter(node => node.type === 'Pressable').at(-1)!.props.onPress();

    const first = rows();
    assert.deepEqual(names(first), ['장소 0', '장소 1', '장소 2', '장소 3', '장소 4']);
    remove(first[1]);
    const closing = rows();
    assert.deepEqual(names(closing), ['장소 0', '장소 1', '장소 2', '장소 3', '장소 4', '장소 5']);
    assert.deepEqual(closing.map(row => row.props.open), [true, false, true, true, true, true]);
    assert.equal(closing[5].props.animateIn, true);
    remove(closing[2]);
    assert.deepEqual((app.writes.at(-1) as { name: string }[]).map(item => item.name), ['장소 0', '장소 3', '장소 4', '장소 5', '장소 6']);

    closing[1].props.onClosed();
    rows().find(row => !row.props.open)!.props.onClosed();
    const settled = rows();
    assert.deepEqual(names(settled), ['장소 0', '장소 3', '장소 4', '장소 5', '장소 6']);
    assert.ok(settled.every(row => row.props.open));
  });

  test(`${platform} 최근 검색은 한 묶음으로 펼쳐지고, 다 접힌 뒤에 화면에서 빠진다`, async () => {
    const app = setup(platform, Array.from({ length: 8 }, (_, i) => ({ ...external, name: `장소 ${i}` })));
    await Promise.resolve();
    const names = () => app.render().map(node => node.props.children).filter(child => /^장소 \d$/.test(child));
    const group = () => app.render().find(node => node.type === 'Collapsible' && node.props.onClosed && Array.isArray(node.props.children));
    const toggle = () => app.render().find(node => node.props.accessibilityState && 'expanded' in node.props.accessibilityState)!.props.onPress();
    const all = Array.from({ length: 8 }, (_, i) => `장소 ${i}`);

    assert.equal(group(), undefined);
    toggle();
    assert.deepEqual(names(), all);
    assert.equal(group()!.props.children.length, 3);
    assert.equal(group()!.props.open, true);
    assert.equal(group()!.props.progress.value, 0, '접힌 높이에서 펼쳐진다');

    toggle();
    assert.equal(group()!.props.open, false);
    assert.deepEqual(names(), all, '접히는 동안에는 남아 있다');
    const closing = group()!;
    toggle();
    closing.props.onClosed();
    assert.deepEqual(names(), all, '접히던 중 다시 펼치면 늦은 완료가 목록을 없애지 않는다');
    toggle();
    group()!.props.onClosed();
    assert.deepEqual(names(), all.slice(0, 5));
  });

  test(`${platform} 지우는 도중 접어도 줄이 묶음 사이를 옮겨 다니지 않는다`, async () => {
    const app = setup(platform, Array.from({ length: 8 }, (_, i) => ({ ...external, name: `장소 ${i}` })));
    await Promise.resolve();
    const names = (nodes: Element[]) => nodes.map(node => node.props.children).filter(child => /^장소 \d$/.test(child));
    const group = () => app.render().find(node => node.type === 'Collapsible' && node.props.progress);
    const inGroup = () => names(app.nodes(group()!.props.children));
    const row = (name: string) => app.render().find(node => node.type === 'Collapsible' && !node.props.progress
      && node.props.onClosed && names(app.nodes(node.props.children)).includes(name))!;
    const remove = (name: string) => app.nodes(row(name).props.children).filter(node => node.type === 'Pressable').at(-1)!.props.onPress();
    const toggle = () => app.render().find(node => node.props.accessibilityState && 'expanded' in node.props.accessibilityState)!.props.onPress();

    toggle();
    remove('장소 1');
    remove('장소 6');
    toggle();
    // 위에 남을 6번째 줄은 접기 시작할 때 한 번만 옮기고, 이미 보이던 줄이라 다시 펼치지 않는다.
    assert.deepEqual(inGroup(), ['장소 6', '장소 7']);
    assert.equal(row('장소 5').props.animateIn, false);
    row('장소 1').props.onClosed();
    assert.deepEqual(inGroup(), ['장소 6', '장소 7']);

    // 접히는 도중에 앞쪽을 지우면 빈자리는 다 접힌 뒤에 채운다.
    remove('장소 0');
    row('장소 0').props.onClosed();
    assert.deepEqual(inGroup(), ['장소 6', '장소 7']);
    group()!.props.onClosed();
    assert.equal(group(), undefined);
    assert.equal(row('장소 7').props.animateIn, true);
    row('장소 6').props.onClosed();
    assert.deepEqual(names(app.render()), ['장소 2', '장소 3', '장소 4', '장소 5', '장소 7']);
  });
}

// 펼쳐지는 항목은 높이 0에서 시작한다. hidden이면 Yoga가 내용을 부모 높이로 재서 끝까지 0이다.
test('접히는 칸은 줄어든 높이와 상관없이 내용의 원래 높이를 잰다', () => {
  const source = readFileSync('components/ui/Collapsible.tsx', 'utf8');
  assert.match(source, /clip: \{ overflow: 'scroll' \}/);
});

test('추천 장소 응답이 끝내 오지 않아도 잠시 뒤 최근 검색을 보여 준다', async () => {
  const app = setup('ios', [external], true);
  await Promise.resolve();
  const skeleton = () => app.render().some(node => typeof node.type === 'function' && node.type.name === 'SearchLandingSkeleton');
  assert.ok(skeleton());
  app.elapse();
  assert.ok(!skeleton());
  assert.ok(app.render().some(node => node.props.children === external.name));
});

test('iPhone 검색 화면의 검색 바는 지도 화면과 같은 자리와 폭을 쓴다', () => {
  const flat = (style: any) => Object.assign({}, ...[style].flat(3).filter(Boolean));
  const ios = setup('ios').render();
  assert.equal(flat(ios[0].props.style).paddingTop, IOS_SEARCH_BAR.top);
  const row = flat(ios.find(node => flat(node.props.style).paddingHorizontal === IOS_SEARCH_BAR.side)!.props.style);
  assert.equal(row.paddingTop, 0);
  assert.equal(row.gap, IOS_SEARCH_BAR.gap);
  const close = flat(ios.find(node => node.props.accessibilityLabel === '검색 닫기')!.props.style);
  assert.equal(close.width, headerSpacing.HEADER_CONTROL_SIZE);
  assert.equal(close.height, headerSpacing.HEADER_CONTROL_SIZE);
  const map = readFileSync('components/map/MapHome.tsx', 'utf8');
  assert.match(map, /: IOS_SEARCH_BAR\.top;/);
  // 안쪽을 44pt로 고정하면 유리 테두리 두께만큼 바가 지도보다 높아져 X 버튼과 글자가 내려간다.
  const search = readFileSync(new URL('../app/search.tsx', import.meta.url), 'utf8');
  assert.match(search, /iosInput: \{\s*alignSelf: 'stretch',\s*paddingVertical: 8,\s*\}/);
  assert.match(search, /iosInputAction: \{ height: 'auto', alignSelf: 'stretch' \}/);
  assert.match(map, /directionsButton: \{\s+width: HEADER_CONTROL_SIZE,\s+height: HEADER_CONTROL_SIZE,/);
  assert.match(map, /paddingHorizontal: SEARCH_BAR_SIDE/);
});

test('Android 검색 화면의 검색 바는 지도 화면과 높이와 자리가 같고, 지점 검색의 바와 전체 높이도 같다', () => {
  assert.equal(setup('android').render().find(node => node.type === 'AndroidSearchBar')!.props.matchMap, true);
  const jsx = (type: any, props: any) => ({ type, props });
  const { default: Bar } = loadModule<{ default: (props: object) => Element }>('components/search/AndroidSearchBar.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { I18nManager: {}, Pressable: 'Pressable', View: 'View', StyleSheet: { create: <T>(value: T) => value } },
    '@expo/vector-icons/MaterialIcons': 'Icon',
    '@/constants/Colors': { __esModule: true, default: { light: {}, dark: {} }, androidLightControl: {} },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/components/navigation/headerSpacing': headerSpacing,
  });
  const style = (matchMap: boolean) => Object.assign({}, ...(Bar({ matchMap }).props as any).style.filter(Boolean));
  const map = style(true);
  assert.equal(map.height, headerSpacing.HEADER_CONTROL_SIZE);
  assert.equal(map.marginVertical, headerSpacing.ANDROID_TOP_CONTROL_GAP);
  assert.equal(map.marginHorizontal, headerSpacing.SEARCH_BAR_SIDE);
  const point = style(false);
  assert.equal(map.height + map.marginVertical * 2, point.minHeight + point.marginVertical * 2);
});
