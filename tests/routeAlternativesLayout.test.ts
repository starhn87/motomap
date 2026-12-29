import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

// 실제 카드의 onLayout/선택 handler를 실행해 화면 폭 변경 후에도 다음 카드가 보이는지 확인한다.
test('가로 스크롤 영역만 패딩을 벗어나고 양 끝 콘텐츠 여백은 유지한다', () => {
  const slots: any[] = [], effects: (() => void)[] = [], offsets: number[] = [], selected: number[] = [];
  let cursor = 0;
  const react = {
    useState(initial: any) { const index = cursor++; if (!(index in slots)) slots[index] = initial; return [slots[index], (value: any) => { slots[index] = value; }]; },
    useRef() { const [ref] = react.useState({ current: { scrollTo: ({ x }: { x: number }) => offsets.push(x) } }); return ref; },
    useEffect(fn: () => void) { effects.push(fn); },
  };
  const jsx = (type: any, props: any) => ({ type, props });
  const { default: Component } = loadModule<{ default: (props: any) => any }>('components/navi/RouteAlternatives.tsx', {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', ScrollView: 'ScrollView', Pressable: 'Pressable', Text: 'Text', ActivityIndicator: 'Spinner', StyleSheet: { create: (value: any) => value } },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/api/directions': { formatMeters: String, formatSeconds: String },
  });
  const nodes = (node: any): any[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
  let priority = 0;
  const render = () => {
    cursor = 0;
    const tree = Component({ options: [0, 1, 2, 3, 4].map(value => ({ value, label: String(value), loading: true })), priority,
      requestedViaCount: 0, horizontalInset: 20, disabled: false, onSelect: (value: number) => selected.push(value) });
    effects.splice(0).forEach(fn => fn());
    return tree;
  };
  let tree = render();
  for (const width of [280, 350, 390]) {
    tree.props.onLayout({ nativeEvent: { layout: { width } } }); tree = render();
    const cards = nodes(tree).filter(node => node.type === 'Pressable');
    const cardWidth = cards[0].props.style[1].width;
    const scroll = nodes(tree).find(node => node.type === 'ScrollView');
    assert.equal(scroll.props.horizontal, true);
    assert.equal(scroll.props.style[1].marginHorizontal, -20);
    assert.equal(scroll.props.contentContainerStyle[1].paddingHorizontal, 20);
    assert.equal(width - cardWidth * 2 - 16, 28);
    cards[2].props.onPress(); priority = 2; tree = render();
    assert.equal(offsets.at(-1), 2 * (cardWidth + 8));
    priority = 4; tree = render();
    assert.equal(offsets.at(-1), 5 * (cardWidth + 8) - 8 - width);
  }
  assert.deepEqual(selected, [2, 2, 2]);
});

test('경유지 결과·실패 안내는 유지하고 크기 예약용 값은 접근성에서 숨긴다', () => {
  const jsx = (type: any, props: any) => ({ type, props });
  const { default: Component } = loadModule<{ default: (props: any) => any }>('components/navi/RouteAlternatives.tsx', {
    react: { useState: () => [350, () => {}], useRef: () => ({ current: null }), useEffect: () => {} },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', ScrollView: 'ScrollView', Pressable: 'Pressable', Text: 'Text', ActivityIndicator: 'Spinner', StyleSheet: { create: (value: any) => value } },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/api/directions': { formatMeters: (v: number) => `${v}m`, formatSeconds: (v: number) => `${v}초` },
  });
  const nodes = (node: any): any[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
  const content = (node: any): string => Array.isArray(node) ? node.map(content).join('') : node?.props ? content(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
  const render = (option: any) => Component({ options: [{ value: 0, label: '추천', ...option }], priority: 0, requestedViaCount: 2, horizontalInset: 20, disabled: false, onSelect() {} });
  for (const option of [{ loading: true }, { loading: false, error: 'fixture' }, { loading: false }, { loading: false, route: { duration: 60, distance: 300 }, vias: [127, 37] }]) {
    const tree = render(option);
    const reserved = nodes(tree).filter(n => n.type === 'Text' && ['0분', '0km', '경유 0개'].includes(content(n)));
    assert.equal(reserved.length, 3);
    assert.ok(reserved.every(n => n.props.accessible === false && n.props.accessibilityElementsHidden && n.props.importantForAccessibility === 'no-hide-descendants'));
    if ('error' in option) {
      assert.ok(content(tree).includes('조회 실패'));
      assert.ok(!content(tree).includes('확인 중이에요'));
    }
    if ('route' in option) {
      assert.ok(content(tree).includes('60초'));
      assert.ok(content(tree).includes('300m'));
      assert.ok(nodes(tree).some(n => n.props.accessibilityLabel?.includes('60초, 300m')));
      assert.ok(content(tree).includes('경유 1개 (1개 제외)'));
      assert.ok(!content(tree).includes('·'));
      assert.ok(nodes(tree).some(n => n.props.accessibilityLabel?.includes('도로가 연결되지 않아 경유지 1개를 제외')));
    }
  }
});

test('자리가 부족하면 지도와 겹치는 경유지 줄만 접고 빠진 경유지는 계속 알린다', () => {
  const jsx = (type: any, props: any) => ({ type, props });
  const { default: Component } = loadModule<{ default: (props: any) => any }>('components/navi/RouteAlternatives.tsx', {
    react: { useState: () => [350, () => {}], useRef: () => ({ current: null }), useEffect: () => {} },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', ScrollView: 'ScrollView', Pressable: 'Pressable', Text: 'Text', ActivityIndicator: 'Spinner', StyleSheet: { create: (value: any) => value } },
    '@expo/vector-icons/Ionicons': { __esModule: true, default: 'Icon' },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/api/directions': { formatMeters: (v: number) => `${v}m`, formatSeconds: (v: number) => `${v}초` },
  });
  const content = (node: any): string => Array.isArray(node) ? node.map(content).join('') : node?.props ? content(node.props.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
  const render = (vias: number[], compact: boolean) => content(Component({ compact, requestedViaCount: 2, priority: 0, horizontalInset: 20, disabled: false, onSelect() {},
    options: [{ value: 0, label: '추천', loading: false, route: { duration: 60, distance: 300 }, vias }] }));
  const all = [127, 37, 127.1, 37.1];
  assert.ok(render(all, false).includes('경유 2개'));
  assert.ok(!render(all, true).includes('경유'));
  assert.ok(render(all, true).includes('60초') && render(all, true).includes('300m'));
  assert.ok(render([127, 37], true).includes('경유 1개 (1개 제외)'));
});

test('비교 표시는 옵션을 다 받은 뒤 같은 길과 최단 경로에만 붙는다', () => {
  const jsx = (type: any, props: any) => ({ type, props });
  const { default: Component } = loadModule<{ default: (props: any) => any }>('components/navi/RouteAlternatives.tsx', {
    react: { useState: () => [350, () => {}], useRef: () => ({ current: null }), useEffect: () => {} },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', ScrollView: 'ScrollView', Pressable: 'Pressable', Text: 'Text', ActivityIndicator: 'Spinner', StyleSheet: { create: (value: any) => value } },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/lib/api/directions': { formatMeters: (v: number) => `${v}m`, formatSeconds: (v: number) => `${Math.round(v / 60)}분` },
  });
  const nodes = (node: any): any[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];
  const tagsOf = (options: any[], extra = {}) => nodes(Component({ options, priority: 0, requestedViaCount: 0, horizontalInset: 12, disabled: false, onSelect() {}, ...extra }))
    .filter(n => n.type === 'Pressable')
    .map(card => nodes(card).map(n => n.props.children).filter(text => ['최단 시간', '최단 거리', '추천과 같음'].includes(text)));
  const option = (value: number, duration: number, distance: number, polyline: number[], extra = {}) =>
    ({ value, label: String(value), loading: false, vias: [], route: { duration, distance, polyline }, ...extra });
  const recommended = option(0, 600, 900, [127, 37, 127.1, 37.1]);
  // 차례로 조회하는 사이 시간이 몇 초 달라져도 같은 길이면 최단 대신 같은 길로 알린다.
  const same = option(1, 597, 900, [127, 37, 127.1, 37.1]);
  const shorter = option(2, 700, 800, [127, 37, 127.2, 37.1]);
  assert.deepEqual(tagsOf([recommended, same, shorter]), [['최단 시간'], ['추천과 같음'], ['최단 거리']]);
  assert.deepEqual(tagsOf([recommended, { value: 1, label: '1', loading: true }, shorter]), [[], [], []]);
  assert.deepEqual(tagsOf([recommended, { value: 1, label: '1', loading: false, error: '경로 없음' }]), [[], []]);
  assert.deepEqual(tagsOf([recommended, same, shorter], { compact: true }), [[], [], []]);
  // 경유지가 빠져 짧아진 경로는 최단으로 치지 않는다.
  const withVia = (o: any) => ({ ...o, vias: [127, 37] });
  assert.deepEqual(tagsOf([withVia(recommended), withVia(option(1, 660, 950, [127, 37, 127.3, 37.1])), shorter], { requestedViaCount: 1 }),
    [['최단 시간', '최단 거리'], [], []]);
});
