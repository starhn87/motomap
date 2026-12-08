import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { RIDER_FACTS } from '../constants/riderFacts';
import { loadModule } from './helpers/loadModule';

const exported = (value: unknown) => ({ __esModule: true, default: value });
const jsx = (type: unknown, props: any) => ({ type, props });

test('라이더 정보 항목은 실제 확인 수에만 공간을 쓰고 좌우 패딩이 같다', () => {
  const { default: RiderPlaceFacts } = loadModule<any>('components/place/RiderPlaceFacts.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Pressable: 'Pressable', StyleSheet: { create: (styles: unknown) => styles }, Text: 'Text', View: 'View' },
    '@expo/vector-icons/Ionicons': exported('Icon'),
    '@expo/vector-icons/MaterialIcons': exported('Icon'),
    '@/constants/Colors': exported({ light: {} }),
    '@/constants/riderFacts': { RIDER_FACTS },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/hooks/useRiderInsights': {
      usePlaceRiderFacts: () => ({ data: [{ code: 'easy_parking', confirmations: 0 }, { code: 'group_friendly', confirmations: 123 }] }),
      useTogglePlaceRiderFact: () => ({ isPending: false }),
    },
    '@/hooks/usePlaceRides': { usePlaceRideSummary: () => ({ total: 0 }) },
    '@/stores/useAuthStore': { useAuthStore: () => null },
    '@/lib/analytics': {}, '@/lib/toast': {},
  });
  const section = RiderPlaceFacts({ placeId: 'example', showRideSummary: false, onReportPlaceChange() {} });
  const chips = section.props.children[1].props.children;
  const [zero, missing, confirmed] = chips;
  const childNodes = (chip: any) => chip.props.children.filter(Boolean);
  assert.equal(childNodes(zero).length, 2);
  assert.equal(childNodes(missing).length, 2);
  const count = childNodes(confirmed)[2];
  assert.equal(count.props.children, 123);
  assert.equal(count.props.style[0].width, undefined);
  assert.equal(confirmed.props.accessibilityLabel, '여럿이 가기 좋아요, 123명 확인');
  const [style] = confirmed.props.style({ pressed: false });
  assert.equal(style.paddingHorizontal, 10);
  assert.equal(style.paddingRight, undefined);
});

for (const name of ['PlaceBottomSheet', 'TempPlaceSheet']) {
  test(`${name}: 시트 이동은 본문 마스크의 높이나 여백을 바꾸지 않는다`, () => {
    const path = `components/map/${name}.tsx`;
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let attributes: ts.JsxAttributes | undefined;
    function visit(node: ts.Node) {
      if (ts.isJsxOpeningElement(node) && node.tagName.getText(ast) === 'BottomSheet') attributes = node.attributes;
      ts.forEachChild(node, visit);
    }
    visit(ast);
    assert.ok(attributes);
    const sheetAttributes = attributes;
    const enabled = (key: string) => {
      const attr = sheetAttributes.properties.find(p => ts.isJsxAttribute(p) && p.name.getText(ast) === key) as ts.JsxAttribute | undefined;
      return attr ? !attr.initializer || attr.initializer.getText(ast) === '{true}' : undefined;
    };

    let position = 450;
    let keyboardShown = false;
    const shared = (get: () => unknown) => ({ get });
    const context = {
      enableDynamicSizing: false,
      enableContentPanningGesture: true,
      overDragResistanceFactor: 2.5,
      animatedPosition: shared(() => position),
      animatedLayoutState: shared(() => ({ containerHeight: 844, handleHeight: 16, contentHeight: 1600 })),
      animatedDetentsState: shared(() => ({ highestDetentPosition: 0 })),
      animatedSheetHeight: shared(() => 844),
      animatedKeyboardState: shared(() => ({ status: keyboardShown ? 1 : 0, heightWithinContainer: keyboardShown ? 300 : 0 })),
      isInTemporaryPosition: shared(() => false),
    };
    // 설치된 라이브러리의 실제 본문 마스크 스타일을 카메라·API 없이 재생한다.
    const { BottomSheetContent } = loadModule<{ BottomSheetContent: (props: any) => any }>(
      'node_modules/@gorhom/bottom-sheet/src/components/bottomSheet/BottomSheetContent.tsx',
      {
        react: { ...exported({}), memo: (c: unknown) => c, useMemo: (fn: () => unknown) => fn() },
        'react/jsx-runtime': { jsx, jsxs: jsx },
        'react-native-reanimated': {
          ...exported({ View: 'View' }),
          useDerivedValue: (fn: () => unknown) => shared(fn),
          useAnimatedStyle: (fn: () => unknown) => ({ current: fn }),
        },
        '../../hooks': { useBottomSheetInternal: () => context },
        '../../constants': {
          INITIAL_LAYOUT_VALUE: -999,
          KEYBOARD_BEHAVIOR: { extend: 'extend', fillParent: 'fillParent', interactive: 'interactive' },
          KEYBOARD_STATUS: { SHOWN: 1 },
        },
        '../../utilities': { animate: ({ point }: { point: number }) => point },
        '../bottomSheetDraggableView': exported('DraggableView'),
      },
    );
    const tree = BottomSheetContent({ detached: enabled('detached'), keyboardBehavior: 'extend' });
    const style = tree.props.style[1].current;
    const original = style();
    // 축소→확장→축소→닫기. 본문 크기는 유지하고 바깥 시트만 이동해야 한다.
    for (position of [400, 300, 200, 100, 0, 100, 250, 450, 600, 844]) {
      assert.deepEqual(style(), original);
    }
    assert.equal(original.height - original.paddingBottom, 828);
    keyboardShown = true;
    assert.equal(style().height - style().paddingBottom, 528);
    keyboardShown = false;
    assert.deepEqual(style(), original);
    assert.equal(enabled('enableOverDrag'), false, '고정 본문은 끝점을 넘겨 화면 아래 틈을 만들지 않는다');
  });
}

test('부가 콘텐츠는 첫 스냅 이후 표시하고 닫힘과 같은 높이의 장소 전환을 처리한다', () => {
  let settledKey: string | null = null;
  let index = -1;
  let selection: string | null = '공원';
  let pending: (() => void) | undefined;
  let previous: unknown[] = [];
  const position = { get: () => index };
  const { usePlaceSheetFirstSnap } = loadModule<{
    usePlaceSheetFirstSnap: (key: string | null, animatedIndex: typeof position) => {
      contentReady: boolean; onSnap: (index: number) => void;
    };
  }>('components/map/usePlaceSheetFirstSnap.ts', {
    react: {
      useState: () => [settledKey, (key: string | null) => { settledKey = key; }],
      useLayoutEffect(effect: () => void, deps: unknown[]) {
        if (deps.some((value, i) => value !== previous[i])) pending = effect;
        previous = deps;
      },
    },
  });
  const render = (key = selection) => {
    selection = key;
    usePlaceSheetFirstSnap(key, position);
    pending?.();
    pending = undefined;
    return usePlaceSheetFirstSnap(key, position);
  };

  assert.equal(render().contentReady, false);
  index = 0.65;
  assert.equal(render().contentReady, false);
  index = 1;
  render().onSnap(1);
  assert.equal(render().contentReady, true);
  index = 0;
  assert.equal(render('카페').contentReady, true);
  assert.equal(render(null).contentReady, true);
  index = -1;
  render().onSnap(-1);
  assert.equal(render().contentReady, false);
  assert.equal(render('카페').contentReady, false);
});

test('장소가 사라져도 시트 인스턴스는 유지하고 빈 면과 터치를 차단한다', () => {
  const child = { type: 'BottomSheet', props: { animatedIndex: 1 } };
  const provider = { Provider: 'HeaderProvider' };
  const absoluteFill = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 };
  const { PlaceSheetHeaderProvider } = loadModule<{ PlaceSheetHeaderProvider: (props: any) => any }>(
    'components/map/PlaceSheetHeader.tsx',
    {
      react: { createContext: () => provider, useState: () => [false, () => {}] },
      'react/jsx-runtime': { jsx, jsxs: jsx },
      'react-native': {
        View: 'View',
        StyleSheet: { absoluteFill, create: (styles: unknown) => styles },
      },
      '@gorhom/bottom-sheet': {},
      'react-native-reanimated': { useAnimatedReaction: () => {} },
      '@/components/ui/AppText': {},
      '@/components/ui/BackIcon': {},
      '@/components/ui/GlassButton': {},
      '@/components/useColorScheme': {},
      '@/constants/Colors': {},
      './PlaceSheetCollapseHandle': {},
    },
  );
  const header = { top: 56, onClose() {}, actions: null };
  for (const selected of [null, header, null, header]) {
    // 네이티브 시트가 여전히 중간 위치인 상태로 장소 선택만 바뀌는 상황이다.
    const layer = PlaceSheetHeaderProvider({ animatedIndex: { value: 1 }, header: selected, children: child }).props.children;
    assert.equal(layer.props.children, child);
    assert.equal(layer.props.pointerEvents, selected ? 'box-none' : 'none');
    assert.equal(layer.props.accessibilityElementsHidden, !selected);
    assert.equal(layer.props.importantForAccessibility, selected ? 'auto' : 'no-hide-descendants');
    const [bounds, , visibility] = layer.props.style;
    for (const [key, value] of Object.entries(absoluteFill)) assert.equal(bounds[key], value);
    assert.equal(visibility?.opacity === 0, !selected);
  }
});
