import assert from 'node:assert/strict';
import test from 'node:test';
import { findFocusedNotification, getNotificationListDestination } from '../lib/notificationNavigation';
import { loadModule } from './helpers/loadModule';

type Element = { type: any; props: any; key?: string };
const jsx = (type: any, props: any, key?: string) => ({ type, props, key });
const exported = (value: any) => ({ __esModule: true, default: value });
const nodes = (node: any): Element[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node,
  ...nodes(node.props.children), ...nodes(node.props.ListHeaderComponent), ...nodes(node.props.ListEmptyComponent)] : [];
const colors = { text: 'black', tint: 'black', textSecondary: 'gray', background: 'white', surface: 'surface', surfaceElevated: 'white', border: 'gray', surfaceMuted: 'muted' };
const native = { View: 'View', Text: 'Text', FlatList: 'List', Pressable: 'Button', RefreshControl: 'Refresh', ActivityIndicator: 'Spinner', StyleSheet: { create: (s: any) => s, hairlineWidth: 0.5 } };

function assertScrollsToTop(list: Element, scrollRef: { current?: { scrollToTop(): void } }) {
  const calls: unknown[] = [];
  list.props.ref.current = { scrollToOffset: (options: { offset: number; animated: boolean }) => calls.push({ ...options }) };
  scrollRef.current?.scrollToTop();
  assert.deepEqual(calls, [{ offset: 0, animated: true }]);
}

function hooks() {
  let cursor = 0;
  const states: any[] = [], effectDeps: any[] = [], callbacks: any[] = [], refs: any[] = [];
  const effectCleanups: (() => void)[] = [];
  let queued: (() => any)[] = [];
  let deferred = false; const transitions: (() => void)[] = [];
  const equal = (a: any[], b: any[]) => a && b && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
  return {
    react: {
      memo: (component: any) => component,
      startTransition: (fn: () => void) => deferred ? transitions.push(fn) : fn(),
      useState: (initial: any) => { const i = cursor++; if (!(i in states)) states[i] = initial; return [states[i], (value: any) => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; },
      useRef: (initial: any) => { const i = cursor++; return refs[i] ??= { current: initial }; },
      useImperativeHandle: (ref: any, create: () => any) => { if (ref) ref.current = create(); },
      useMemo: (fn: () => any) => fn(),
      useCallback: (fn: any, deps: any[]) => { const i = cursor++; if (!equal(callbacks[i]?.deps, deps)) callbacks[i] = { fn, deps }; return callbacks[i].fn; },
      useEffect: (fn: () => any, deps: any[]) => {
        const i = cursor++;
        if (equal(effectDeps[i], deps)) return;
        queued.push(() => {
          effectCleanups[i]?.();
          effectCleanups[i] = fn();
        });
        effectDeps[i] = deps;
      },
    },
    deferTransitions() { deferred = true; },
    flushTransitions() { transitions.splice(0).forEach(fn => fn()); },
    render<T>(fn: () => T): T { cursor = 0; const tree = fn(); const effects = queued; queued = []; effects.forEach(effect => effect()); return tree; },
  };
}

for (const nativeEnabled of [false, true]) test(`활동은 로그인·방문·포커스 경계를 지킨다 (native=${nativeEnabled})`, () => {
  let user: any = null, focused = true;
  let activeScrollRef: { current: { scrollToTop(): void } | null } | undefined;
  const scrollActiveList = () => activeScrollRef?.current?.scrollToTop();
  const scrolledSections: string[] = [];
  const state = hooks();
  const animations: [number, number][] = [];
  const focusStore = createFocusStore();
  const module = loadModule<any>('components/activity/ActivityScreen.tsx', {
    'react-native-reanimated': {
      ...exported({ View: 'AnimatedView', Text: 'AnimatedText' }),
      useSharedValue: (initial: number) => state.react.useRef({ value: initial }).current,
      useAnimatedStyle: (fn: () => any) => fn(),
      withTiming: (value: number, options: { duration: number }) => { animations.push([value, options.duration]); return value; },
    },
    '@/hooks/usePullToRefresh': { usePullToRefresh: (refresh: any) => ({ refreshing: false, onRefresh: refresh }) },
    react: state.react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native,
    '@/components/navigation/headerScroll': { useTrackHeaderScroll: () => () => {} },
    '@/components/navigation/headerInset': { HeaderInsetContext: { Provider: 'HeaderInset' }, useContentHeaderInset: () => 52 },
    '@/components/ui/HeaderBackdrop': exported('Backdrop'),
    '@/lib/nativeUI': { nativeUI: nativeEnabled ? {} : null }, '@/components/ui/NativeChoiceControl': exported('NativeChoice'),
    './SwipeDeleteRow': exported('SwipeDelete'),
    '@/hooks/useActivityActions': { useActivityDismissals: () => ({ data: [], refetch() {} }), useDismissSubmission: () => ({ mutate() {} }), useDeleteActivityNotification: () => ({ mutate() {} }), useDeleteActivityReview: () => ({ mutate() {} }) },
    'expo-router': { useIsFocused: () => focused, useScrollToTop: (ref: typeof activeScrollRef) => { activeScrollRef = ref; } },
    '@/constants/Colors': exported({ light: colors }), '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/stores/useAuthStore': { useAuthStore: (select: any) => select({ user }) }, '@/hooks/useNotifications': { useUnreadCount: () => 2 },
    '@/stores/useNotificationFocusStore': { useNotificationFocusStore: focusStore },
    '@/components/auth/LoginPrompt': exported('Login'), './MySubmissionsList': { ...exported('Submissions'), SubmissionSkeletonList: 'SubmissionSkeleton' }, './MyReviewsList': { ...exported('Reviews'), ReviewSkeletonList: 'ReviewSkeleton' }, './NotificationsList': { ...exported('Notifications'), NotificationSkeletonList: 'NotificationSkeleton' },
  });
  assert.equal(module.default().type, 'Login');
  user = { id: 'actor-a' };
  const content = module.default(); assert.equal(content.key, 'actor-a');
  const render = () => state.render(() => content.type(content.props));
  let tree = render();
  const attachScrollHandle = (type: string) => {
    const list = nodes(tree).find(node => node.type === type)!;
    list.props.scrollRef.current = { scrollToTop: () => scrolledSections.push(type) };
  };
  assert.equal(nodes(tree).find(node => node.type === 'Notifications')?.props.active, true);
  assert.equal(nodes(tree).some(node => node.type === 'Submissions' || node.type === 'Reviews'), false);
  attachScrollHandle('Notifications');
  scrollActiveList();
  const segments = nativeEnabled
    ? nodes(tree).find(node => node.type === 'NativeChoice')?.props.options.map((option: any) => option.label)
    : nodes(tree).filter(node => node.props.accessibilityRole === 'tab').map(node => node.props.children.props.label);
  assert.deepEqual(Array.from(segments), ['알림 2', '내 제보', '리뷰']);
  if (nativeEnabled) {
    assert.equal(nodes(tree).find(node => node.type === 'NativeChoice')?.props.value, 'notifications');
  } else {
    const indicator = nodes(tree).find(node => node.type === 'AnimatedView');
    assert.equal(indicator?.props.style.at(-1).left, '0%');
    assert.equal(nodes(tree).find(node => node.props.accessibilityLabel?.startsWith('알림'))?.props.accessibilityState.selected, true);
  }
  const select = (label: string) => {
    if (nativeEnabled) {
      const control = nodes(tree).find(node => node.type === 'NativeChoice')!;
      const key = control.props.options.find((option: any) => option.label.startsWith(label)).value;
      control.props.onChange(key);
    } else nodes(tree).find(node => node.type === 'Button' && node.props.accessibilityLabel.startsWith(label))!.props.onPress();
  };
  state.deferTransitions();
  select('내 제보'); state.flushTransitions(); tree = render();
  assert.equal(nodes(tree).find(node => node.type === 'Submissions')?.props.active, true);
  assert.equal(nodes(tree).find(node => node.type === 'Notifications')?.props.active, false);
  attachScrollHandle('Submissions');
  scrollActiveList();
  select('리뷰'); tree = render();
  assert.equal(nodes(tree).some(node => node.type === 'ReviewSkeleton'), true, '첫 목록 준비보다 선택·스켈레톤을 먼저 반영한다');
  assert.equal(nodes(tree).some(node => node.type === 'Reviews'), false);
  assert.equal(activeScrollRef?.current, null, '목록 준비 중에는 이전 세그먼트의 스크롤을 유지한다');
  state.flushTransitions(); tree = render();
  assert.equal(nodes(tree).find(node => node.type === 'Submissions')?.props.active, false);
  assert.equal(nodes(tree).find(node => node.type === 'Reviews')?.props.active, true);
  attachScrollHandle('Reviews');
  scrollActiveList();
  select('알림'); state.flushTransitions(); tree = render();
  assert.equal(nodes(tree).find(node => node.type === 'Notifications')?.props.active, true);
  assert.equal(nodes(tree).find(node => node.type === 'Reviews')?.props.active, false);
  assert.equal(nodes(tree).filter(node => ['Submissions', 'Reviews', 'Notifications'].includes(node.type)).length, 3);
  scrollActiveList();
  assert.deepEqual(scrolledSections, ['Notifications', 'Submissions', 'Reviews', 'Notifications']);
  select('리뷰'); tree = render();
  assert.equal(nodes(tree).find(node => node.type === 'Reviews')?.props.active, false, '방문한 목록도 선택 표시 이후에 갱신한다');
  assert.equal(nodes(tree).find(node => node.type === 'Notifications')?.props.active, false);
  if (nativeEnabled) assert.equal(nodes(tree).find(node => node.type === 'NativeChoice')?.props.value, 'reviews');
  else {
    assert.deepEqual(animations.map(([index]) => index), [1, 2, 0, 2]);
    assert.ok(animations.every(([, duration]) => duration > 0));
    assert.equal(nodes(tree).filter(node => node.type === 'AnimatedView').length, 1);
    assert.ok(nodes(tree).find(node => node.props.accessibilityLabel === '리뷰')?.props.accessibilityState.selected);
  }
  state.flushTransitions(); tree = render();
  assert.equal(nodes(tree).find(node => node.type === 'Reviews')?.props.active, true);
  // 리뷰를 보던 중 푸시를 누르면 알림으로 바뀌고, 같은 알림을 다시 눌러도 다시 바뀐다.
  for (let tap = 0; tap < 2; tap++) {
    focusStore.getState().setRequest({ id: 'n1' });
    render(); state.flushTransitions(); tree = render();
    assert.equal(nodes(tree).find(node => node.type === 'Notifications')?.props.active, true);
    // 목록이 강조하기 전에 다른 활동을 고르면 요청을 버린다.
    select('리뷰'); state.flushTransitions(); tree = render();
    assert.equal(focusStore.getState().request, null);
    assert.equal(nodes(tree).find(node => node.type === 'Reviews')?.props.active, true);
  }
  focused = false; tree = render();
  assert.ok(nodes(tree).filter(node => ['Submissions', 'Reviews', 'Notifications'].includes(node.type)).every(node => !node.props.active));
  user = { id: 'actor-b' }; assert.equal(module.default().key, 'actor-b');
});

function createFocusStore() {
  let state: any;
  const set = (next: any) => { state = { ...state, ...(typeof next === 'function' ? next(state) : next) }; };
  const use = (select: any) => select(state);
  use.getState = () => state;
  loadModule('stores/useNotificationFocusStore.ts', { zustand: { create: (init: any) => { state = init(set); return use; } } });
  return use;
}

function notificationFixture() {
  const state = hooks();
  let focused = true, marks = 0, tokens = 0, queryEnabled: unknown;
  let user: any = { id: 'actor-a' };
  const selected: any[] = [], pushed: any[] = [], dismissed: unknown[] = [], messages: string[] = [];
  let fetchPlace = async (_id: string): Promise<unknown> => ({ latitude: 37.5, longitude: 127 });
  const router = { push: (route: unknown) => pushed.push(route), dismissTo: (route: unknown) => dismissed.push(route), navigate() {} };
  const map = loadModule<any>('lib/mapFocus.ts', {
    'expo-router': { router },
    '@/lib/analytics': { track: { placeViewed: (view: unknown) => selected.push(view) } },
    '@/lib/mapCamera': { isMainMapFocused: () => false },
    '@/lib/queryClient': { queryClient: { setQueryData() {} } },
    '@/lib/queryKeys': { queryKeys: { places: { detail: (id: string) => ['places', id] } } },
  });
  const query = { data: [{ id: 'n1', type: 'place_approved', title: '승인', body: '반영', createdAt: '2026-11-03T10:00:00Z', readAt: null }], isLoading: false, isError: false, refetch: async (): Promise<any> => ({ data: query.data }), isRefetching: false };
  const focusStore = createFocusStore();
  const markAllRead = () => marks++;
  const deleteNotification = () => {};
  const module = loadModule<any>('components/activity/NotificationsList.tsx', {
    '@/hooks/usePullToRefresh': { usePullToRefresh: (refresh: any) => ({ refreshing: false, onRefresh: refresh }) },
    react: state.react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native,
    '@/components/navigation/headerScroll': { useTrackHeaderScroll: () => () => {} },
    '@/components/navigation/headerInset': { HeaderInsetContext: { Provider: 'HeaderInset' }, useContentHeaderInset: () => 52 },
    '@/components/ui/HeaderBackdrop': exported('Backdrop'),
    '@/lib/nativeUI': { nativeUI: null }, '@/components/ui/NativeChoiceControl': exported('NativeChoice'),
    './SwipeDeleteRow': exported('SwipeDelete'),
    '@/hooks/useActivityActions': { useDeleteActivityNotification: () => ({ mutate: deleteNotification, isPending: false }) },
    '@expo/vector-icons/MaterialCommunityIcons': exported('Icon'), '@expo/vector-icons/Ionicons': exported('Icon'),
    'expo-router': { router },
    '@/constants/Colors': exported({ light: colors }), '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/mapFocus': map,
    '@/hooks/usePlace': { fetchPlaceById: (id: string) => fetchPlace(id) },
    '@/lib/queryClient': { queryClient: { fetchQuery: ({ queryFn }: { queryFn: () => Promise<unknown> }) => queryFn() } },
    '@/lib/queryKeys': { queryKeys: { places: { detail: (id: string) => ['places', id] } } },
    '@/lib/toast': { toast: { info: (message: string) => messages.push(message), error: (message: string) => messages.push(message) } },
    '@/lib/notificationNavigation': { findFocusedNotification, getNotificationListDestination },
    '@/stores/useNotificationFocusStore': { useNotificationFocusStore: focusStore },
    '@/hooks/useNotifications': { useNotifications: (enabled: boolean) => { queryEnabled = enabled; return query; }, useMarkAllRead: () => ({ mutate: markAllRead }) },
    '@/lib/push': { registerPushToken: () => { tokens++; } }, '@/components/ui/EmptyState': exported('Empty'), '@/components/ui/HighlightPulse': exported('Highlight'),
    '@/components/ui/Skeleton': { ...exported('Skeleton'), SkeletonContainer: 'SkeletonContainer' },
    '@/components/navigation/tabOcclusion': { useTabOcclusion: () => 80 }, '@/stores/useAuthStore': { useAuthStore: (select: any) => select({ user }) },
  });
  return { query, focusStore, selected, pushed, dismissed, messages, lookup(fn: typeof fetchPlace) { fetchPlace = fn; },
    focus(value: boolean) { focused = value; }, logout() { user = null; },
    render: (active: boolean, scrollRef?: object) => state.render(() => module.default({ active: active && focused, scrollRef })),
    counts: () => ({ marks, tokens, queryEnabled }) };
}

test('보지 않은 알림·백그라운드·로그아웃은 읽음 처리와 알림 권한 요청을 실행하지 않는다', () => {
  const app = notificationFixture();
  app.render(false); assert.deepEqual(app.counts(), { marks: 0, tokens: 0, queryEnabled: false });
  app.focus(false); app.render(true); assert.equal(app.counts().marks, 0); assert.equal(app.counts().tokens, 0);
  app.focus(true); app.render(true); app.render(true);
  assert.equal(app.counts().marks, 1); assert.equal(app.counts().tokens, 1);
  app.render(false); assert.equal(app.counts().marks, 1);
  app.logout(); app.render(true); assert.equal(app.counts().marks, 1); assert.equal(app.counts().queryEnabled, false);
});

test('다른 알림의 앱 내 링크 진입과 하단 여백을 유지한다', () => {
  const app = notificationFixture();
  const scrollRef = {};
  const list = nodes(app.render(true, scrollRef)).find(node => node.type === 'List')!;
  assertScrollsToTop(list, scrollRef);
  assert.equal(list.props.contentContainerStyle[1].paddingBottom, 96);
  const id = '10000000-0000-0000-0000-000000000001';
  for (const data of [{ courseId: id }, { guideId: id }, { url: '/settings' }]) {
    const element = list.props.renderItem({ item: { ...app.query.data[0], data } });
    const highlight = element.type(element.props);
    nodes(highlight.props.children(() => {})).find(node => node.type === 'Button')!.props.onPress();
  }
  assert.deepEqual(app.pushed, [`/course/${id}`, `/riding/${id}`, '/settings']);

  const report = { ...app.query.data[0], data: { placeChangeReportId: id } };
  const element = list.props.renderItem({ item: report });
  const row = element.type(element.props);
  let deletes = 0;
  const contents = nodes(row.props.children(() => deletes++));
  const card = contents.find(node => node.type === 'Button')!;
  assert.equal(card.props.onPress, undefined);
  assert.equal(card.props.accessibilityRole, undefined);
  assert.equal(contents.some(node => node.props.name === 'chevron-forward'), false);
  card.props.onAccessibilityAction({ nativeEvent: { actionName: 'delete' } });
  assert.equal(deletes, 1);
  app.query.isError = true; app.query.data = [];
  assert.equal(app.render(true).props.title, '알림을 불러오지 못했어요');
});

test('장소 반영 알림을 누르면 활동 목록 위에 해당 장소 상세를 연다', async () => {
  const app = notificationFixture();
  const id = '10000000-0000-0000-0000-000000000001';
  const getCard = () => {
    const list = nodes(app.render(true)).find(node => node.type === 'List')!;
    const element = list.props.renderItem({ item: { ...app.query.data[0], data: { placeId: id } } });
    const row = element.type(element.props);
    return nodes(row.props.children(() => {})).find(node => node.type === 'Button')!;
  };
  await getCard().props.onPress();
  assert.deepEqual(app.dismissed, []);
  assert.equal(app.pushed.length, 1);
  assert.equal(app.pushed[0].pathname, '/place-preview');
  assert.equal(app.pushed[0].params.focusPlaceId, id);
  assert.equal(app.pushed[0].params.detailExpanded, '1');
  assert.equal(app.selected[0].source, 'notification');

  app.lookup(async () => null);
  await getCard().props.onPress();
  assert.equal(app.pushed.length, 1);
  assert.deepEqual(app.messages, ['현재 지도에서 볼 수 없는 장소예요']);

  app.lookup(async () => { throw new Error('offline'); });
  await getCard().props.onPress();
  assert.equal(app.pushed.length, 1);
  assert.equal(app.messages.at(-1), '장소를 불러오지 못했어요');

  let finishLookup!: (place: unknown) => void;
  app.lookup(() => new Promise(resolve => { finishLookup = resolve; }));
  const pending = getCard().props.onPress();
  assert.equal(getCard().props.accessibilityState.busy, true);
  app.focus(false);
  app.render(true);
  finishLookup({ latitude: 37.5, longitude: 127 });
  await pending;
  assert.equal(app.pushed.length, 1);
});

test('푸시를 눌러 오면 목록을 새로 받은 뒤 그 알림으로 스크롤해 한 번 강조한다', async () => {
  const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  const row = (id: string, body = '반영', createdAt = '2026-11-03T10:00:00Z') =>
    ({ id, type: 'notice', title: '공지', body, createdAt, readAt: null });
  function start(fresh: any[], request: object) {
    const app = notificationFixture();
    app.query.data = [row('old')];
    let finish!: () => void;
    app.query.refetch = () => new Promise(resolve => { finish = () => { app.query.data = fresh; resolve({ data: fresh }); }; });
    app.focusStore.getState().setRequest(request);
    const scrolls: any[] = [];
    const draw = (active = true) => {
      const list = nodes(app.render(active)).find(node => node.type === 'List')!;
      list.props.ref.current = { scrollToIndex: (to: any) => scrolls.push(to), scrollToOffset() {} };
      return { list, pulses: app.query.data.filter(item => list.props.renderItem({ item }).props.pulseKey).map(item => item.id) };
    };
    draw();
    return { app, draw, scrolls, finish: () => finish(), pending: () => app.focusStore.getState().request };
  }

  const fresh = [row('other', '다른 공지'), row('new', '반영', '2026-11-05T10:00:00Z'), row('old')];
  for (const [request, id, index] of [[{ id: 'old' }, 'old', 2], [{ title: '공지', body: '반영' }, 'new', 1]] as const) {
    const t = start(fresh, request);
    assert.equal(t.app.counts().marks, 0, '새 목록을 받기 전에는 읽음 처리로 조회를 끊지 않는다');
    await wait(400);
    assert.equal(t.scrolls.length, 0, '예전 목록으로는 움직이지 않는다');
    t.finish(); await wait(400);
    assert.deepEqual(t.scrolls.map(to => to.index), [index]);
    assert.deepEqual(t.draw().pulses, [id]);
    assert.equal(t.pending(), null);
    t.draw(); assert.equal(t.app.counts().marks, 1);
    t.app.focusStore.getState().setRequest({ ...request });
    t.draw(); t.finish(); await wait(400);
    assert.equal(t.scrolls.length, 2, '같은 알림을 다시 눌러도 다시 강조한다');
  }

  const deleted = start(fresh, { id: 'deleted' });
  deleted.finish(); await wait(400);
  assert.equal(deleted.scrolls.length, 0); assert.equal(deleted.pending(), null);

  const dragged = start(fresh, { id: 'old' });
  dragged.draw().list.props.onScrollBeginDrag();
  dragged.finish(); await wait(400);
  assert.equal(dragged.scrolls.length, 0); assert.deepEqual(dragged.draw().pulses, []);

  const left = start(fresh, { id: 'old' });
  left.draw(false); left.finish(); await wait(400); left.draw();
  assert.equal(left.scrolls.length, 0); assert.equal(left.pending(), null);
});

test('활동에서 다른 탭으로 이동할 때 알림 카드 props는 그대로다', () => {
  const app = notificationFixture();
  const item = app.query.data[0];
  app.render(true);
  const renderRow = () => nodes(app.render(true)).find(node => node.type === 'List')!.props.renderItem({ item });
  const beforeBlur = renderRow();
  app.focus(false);
  const afterBlur = renderRow();
  assert.equal(afterBlur.type, beforeBlur.type);
  assert.deepEqual(afterBlur.props, beforeBlur.props);
  assert.equal(app.counts().queryEnabled, false);
});

test('리뷰 목록은 사용자별 키·페이지 연결을 유지하고 숨긴 동안 추가 페이지를 요청하지 않는다', () => {
  let user: any = { id: 'actor-a' }, config: any, fetches = 0;
  const module = loadModule<any>('components/activity/MyReviewsList.tsx', {
    react: hooks().react,
    '@/hooks/usePullToRefresh': { usePullToRefresh: (refresh: any) => ({ refreshing: false, onRefresh: refresh }) },
    'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native,
    '@/components/navigation/headerScroll': { useTrackHeaderScroll: () => () => {} },
    '@/components/navigation/headerInset': { HeaderInsetContext: { Provider: 'HeaderInset' }, useContentHeaderInset: () => 52 },
    '@/components/ui/HeaderBackdrop': exported('Backdrop'),
    '@/lib/nativeUI': { nativeUI: null }, '@/components/ui/NativeChoiceControl': exported('NativeChoice'),
    './SwipeDeleteRow': exported('SwipeDelete'),
    '@/hooks/useActivityActions': { useActivityDismissals: () => ({ data: [], refetch() {} }), useDismissSubmission: () => ({ mutate() {} }), useDeleteActivityNotification: () => ({ mutate() {} }), useDeleteActivityReview: () => ({ mutate() {} }) }, '@expo/vector-icons/Ionicons': exported('Icon'),
    '@tanstack/react-query': { useInfiniteQuery: (options: any) => { config = options; return { data: { pages: [[{ id: 'r1' }], [{ id: 'r2' }]] }, refetch() {}, fetchNextPage: () => fetches++, hasNextPage: true }; } },
    'expo-router': { router: { navigate() {} } }, '@/components/ui/EmptyState': exported('Empty'),
    '@/constants/Colors': exported({ light: colors }), '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/mapFocus': {}, '@/lib/api/mydata': { fetchMyReviews() {}, MY_REVIEWS_PAGE_SIZE: 20 },
    '@/stores/useAuthStore': { useAuthStore: (select: any) => select({ user }) },
    '@/components/ui/Skeleton': { ...exported('Skeleton'), SkeletonContainer: 'SkeletonContainer' },
    '@/components/review/StarRating': exported('Stars'), '@/components/map/PhotoStrip': exported('Photos'), '@/components/navigation/tabOcclusion': { useTabOcclusion: () => 80 },
  });
  const scrollRef = {};
  let tree = module.default({ active: false, scrollRef });
  assert.deepEqual(Array.from(config.queryKey), ['my-reviews', 'actor-a']); assert.equal(config.enabled, false);
  let list = nodes(tree).find(node => node.type === 'List')!;
  assertScrollsToTop(list, scrollRef);
  assert.equal(list.props.data.length, 2); list.props.onEndReached(); assert.equal(fetches, 0);
  tree = module.default({ active: true }); assert.equal(config.enabled, true);
  list = nodes(tree).find(node => node.type === 'List')!; list.props.onEndReached(); assert.equal(fetches, 1);
  assert.equal(config.getNextPageParam(new Array(20), [[], []]), 2);
  assert.equal(config.getNextPageParam([], [[], []]), undefined);
  user = null; module.default({ active: true }); assert.equal(config.enabled, false);
});

test('내 제보 전체는 최신순으로 합치고 드롭다운 분류·계정·숨김 조회 경계를 지킨다', () => {
  const state = hooks(); let configs: any[] = [];
  const fixtures: Record<string, any[]> = { 'my-submissions': [], 'my-feedback': [] };
  let hidden: any[] = [];
  const module = loadModule<any>('components/activity/MySubmissionsList.tsx', {
    '@/hooks/usePullToRefresh': { usePullToRefresh: (refresh: any) => ({ refreshing: false, onRefresh: refresh }) },
    react: state.react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native,
    '@/components/navigation/headerScroll': { useTrackHeaderScroll: () => () => {} },
    '@/components/navigation/headerInset': { HeaderInsetContext: { Provider: 'HeaderInset' }, useContentHeaderInset: () => 52 },
    '@/components/ui/HeaderBackdrop': exported('Backdrop'),
    '@/lib/nativeUI': { nativeUI: null }, '@/components/ui/NativeChoiceControl': exported('NativeChoice'),
    './SwipeDeleteRow': exported('SwipeDelete'),
    './SubmissionFilterMenu': exported('FilterMenu'),
    '@/hooks/useActivityActions': { useActivityDismissals: () => ({ data: hidden, refetch() {} }), useDismissSubmission: () => ({ mutate() {} }), useDeleteActivityNotification: () => ({ mutate() {} }), useDeleteActivityReview: () => ({ mutate() {} }) },
    '@expo/vector-icons/Ionicons': exported('Icon'), '@/components/ui/CategoryIcon': exported('Category'),
    '@tanstack/react-query': { useQuery: (options: any) => { configs.push(options); return { data: fixtures[options.queryKey[0]], refetch() {} }; } },
    'expo-router': { router: { navigate() {}, push() {} } }, '@/components/ui/EmptyState': exported('Empty'),
    '@/constants/Colors': { ...exported({ light: colors }), semantic: {} }, '@/constants/categories': { CATEGORIES: {} },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/api/mydata': { fetchMySubmissions() {} }, '@/lib/api/ridingGuideSubmissions': { fetchMyRidingGuideProposals() {} }, '@/lib/api/feedback': { fetchMyFeedback() {} },
    '@/lib/mapFocus': {}, '@/lib/toast': {}, '@/stores/useAuthStore': { useAuthStore: (select: any) => select({ user: { id: 'actor-a' } }) },
    '@/components/ui/Skeleton': { ...exported('Skeleton'), SkeletonContainer: 'SkeletonContainer' }, '@/components/navigation/tabOcclusion': { useTabOcclusion: () => 80 },
  });
  const scrollRef = {};
  const render = (active: boolean) => { configs = []; return state.render(() => module.default({ active, scrollRef })); };
  let tree = render(true);
  assert.deepEqual(configs.map(config => config.enabled), [true, true]);
  const list = nodes(tree).find(node => node.type === 'List')!;
  assertScrollsToTop(list, scrollRef);
  assert.ok(list.props.ListHeaderComponent, '분류 필터는 목록과 함께 스크롤되는 헤더다');
  assert.equal(list.props.stickyHeaderIndices, undefined);
  assert.equal(list.props.ListHeaderComponent.props.style.position, undefined);
  assert.ok(configs.every(config => config.queryKey[1] === 'actor-a'));
  assert.equal(nodes(tree).some(node => node.type === 'Button' && node.props.children?.props?.children === '라이딩'), false);
  const filter = () => nodes(tree).find(node => node.type === 'FilterMenu')!;
  assert.equal(filter().props.value, 'all');
  assert.equal(nodes(tree).find(node => node.type === 'Empty')?.props.title, '아직 제보한 내역이 없습니다');
  assert.equal(list.props.ListHeaderComponent.props.children[0].props.style.justifyContent, 'flex-end');
  fixtures['my-submissions'] = [{ id: 'shared-id', createdAt: '2026-11-01T12:00:00Z' }];
  fixtures['my-feedback'] = [{ id: 'shared-id', createdAt: '2026-11-02T12:00:00Z' }];
  tree = render(true);
  const combined = nodes(tree).find(node => node.type === 'List')!;
  assert.deepEqual(Array.from(combined.props.data, (row: any) => row.kind), ['feedback', 'place']);
  assert.equal(new Set(combined.props.data.map(combined.props.keyExtractor)).size, 2);
  hidden = [{ kind: 'place_submission', target_id: 'shared-id' }];
  tree = render(true);
  assert.deepEqual(Array.from(nodes(tree).find(node => node.type === 'List')!.props.data, (row: any) => row.kind), ['feedback']);
  filter().props.onChange('places'); tree = render(true);
  assert.deepEqual(configs.map(config => config.enabled), [true, false]);
  fixtures['my-feedback'] = [];
  filter().props.onChange('feedback'); tree = render(true);
  assert.deepEqual(configs.map(config => config.enabled), [false, true]);
  assert.equal(nodes(tree).find(node => node.type === 'Empty')?.props.title, '보낸 건의가 없습니다');
  render(false); assert.ok(configs.every(config => !config.enabled));
});

test('승인 제보·등록 장소 리뷰·일반 장소 리뷰는 활동 목록 위에 상세를 연다', () => {
  const pushed: any[] = [];
  const map = loadModule<any>('lib/mapFocus.ts', {
    'expo-router': { router: { push: (route: unknown) => pushed.push(route) } },
    '@/lib/analytics': { track: { placeViewed() {} } }, '@/lib/mapCamera': {},
    '@/lib/queryClient': {}, '@/lib/queryKeys': {},
  });
  map.focusPlaceOnMap('approved', { source: 'submission', preview: true });
  map.focusPlaceOnMap('registered', { reviewId: 'review-a', preview: true });
  map.focusPointOnMap({ name: '일반 장소', latitude: 37.5, longitude: 127, generalPlaceId: 'general' },
    { reviewId: 'review-b', preview: true });
  assert.deepEqual(pushed.map(route => route.pathname), ['/place-preview', '/place-preview', '/place-preview']);
  assert.ok(pushed.every(route => route.params.detailExpanded === '1'));
  assert.equal(pushed[0].params.focusPlaceId, 'approved');
  assert.equal(pushed[0].params.focusReviewId, undefined);
  assert.equal(pushed[1].params.focusPlaceId, 'registered');
  assert.equal(pushed[1].params.focusReviewId, 'review-a');
  assert.equal(pushed[2].params.generalPlaceId, 'general');
  assert.equal(pushed[2].params.focusReviewId, 'review-b');
});

test('리뷰 영역은 확장과 현재 요청의 레이아웃을 기다린 뒤 한 번만 스크롤한다', () => {
  const state = hooks();
  const frames = new Map<number, () => void>();
  let id = 0, key = 'first', expanded = false;
  const positions: number[] = [];
  const scrollRef = { current: { scrollTo: ({ y }: { y: number }) => positions.push(y) } };
  const module = loadModule<any>('hooks/usePlaceReviewFocus.ts', { react: state.react }, {
    requestAnimationFrame: (fn: () => void) => { frames.set(++id, fn); return id; },
    cancelAnimationFrame: (frame: number) => frames.delete(frame),
  });
  const render = () => state.render(() => module.usePlaceReviewFocus(key, expanded, 100, scrollRef));
  const layout = (y: number) => render()({ nativeEvent: { layout: { y } } });
  const flush = () => { frames.forEach(run => run()); frames.clear(); };
  layout(450); render(); flush();
  assert.deepEqual(positions, []);
  key = 'next'; expanded = true; render(); flush();
  assert.deepEqual(positions, [], '이전 장소의 레이아웃을 사용하지 않는다');
  layout(510); render(); flush();
  assert.deepEqual(positions, [402]);
  layout(540); render(); flush();
  assert.deepEqual(positions, [402], '늦게 표시된 정보가 스크롤을 다시 당기지 않는다');
});
