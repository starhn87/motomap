import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import ts from 'typescript';
import { loadModule } from './helpers/loadModule';

const jsx = (type: any, props: any) => ({ type, props });
const nodes = (node: any): any[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props
  ? [node, ...nodes(node.props.children)] : [];
const exported = (value: any) => ({ __esModule: true, default: value });
const colors = {
  light: { text: '#18181B', background: '#FFFFFF', border: '#E4E4E7' },
  dark: { text: '#FAFAFA', background: '#0A0A0A', border: '#27272A' },
};
const flat = (style: any): any => Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style || {};
function contrast(a: string, b: string) {
  const luminance = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
function base(scheme: 'light' | 'dark') {
  return {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    react: { useEffect: (run: () => void) => run() },
    'react-native': { Platform: { OS: 'ios' }, View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text',
      StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 0.5 } },
    'react-native-reanimated': { ...exported({ createAnimatedComponent: (value: unknown) => value, View: 'AnimatedView' }),
      useAnimatedStyle: (style: () => unknown) => style(),
      useSharedValue: (value: number) => ({ value }), withSpring: (value: number) => value, withTiming: (value: number) => value },
    '@expo/vector-icons/Ionicons': 'Icon', '@/constants/Colors': exported(colors),
    '@/components/useColorScheme': { useColorScheme: () => scheme },
    '@/hooks/useMapControlPress': { useMapControlPress: () => ({ animatedStyle: {} }) },
  };
}

test('선택한 카테고리는 주간·야간 모두 색을 채우고 체크를 보이며 글자 대비가 4.5:1 이상이다', () => {
  const list = Object.entries({ cafe: '카페', restaurant: '맛집', rest_stop: '휴게소', gas_station: '주유소', repair_shop: '바이크사',
    viewpoint: '뷰포인트', gear_shop: '용품점', camping: '캠핑', car_wash: '세차' }).map(([key, label]) => ({ key, label, color: '#22C55E' }));
  for (const scheme of ['light', 'dark'] as const) for (const active of [...list.map(item => item.key), 'shares']) {
    const state = { activeFilter: active === 'shares' ? null : active, showRiderShares: active === 'shares', premiumGasOnly: true };
    const module = loadModule<any>('components/map/CategoryFilter.tsx', { ...base(scheme),
      '@/components/ui/CategoryIcon': 'CategoryIcon', '@/constants/categories': { CATEGORY_LIST: list },
      '@/stores/useMapStore': { useMapStore: (select: (value: typeof state) => unknown) => select(state) }, '@/lib/analytics': { track: {} }, '@/lib/typographySizing': {} });
    const chips = nodes(module.default({})).filter(node => typeof node.type === 'function').map(node => node.type(node.props));
    assert.equal(chips.length, 10);
    for (const chip of chips) {
      const selected = chip.props.accessibilityState.selected;
      const style = flat(chip.props.style);
      const label = nodes(chip).find(node => node.type === 'Text');
      assert.ok(contrast(style.backgroundColor, flat(label.props.style).color) >= 4.5, `${scheme} ${active} ${label.props.children}`);
      assert.equal(nodes(chip).some(node => node.type === 'Icon' && node.props.name === 'checkmark-circle'), selected);
      // 다른 색 테두리를 두르면 채운 색이 둥근 모서리 밖으로 비친다.
      if (selected) assert.equal(style.borderColor, style.backgroundColor);
    }
    assert.equal(chips.filter(chip => chip.props.accessibilityState.selected).length, 1);
  }
});

test('즐겨찾기 버튼은 기본 지도 버튼에 회색 외곽선 별과 노란 별만 쓰고, 저장값을 읽기 전에는 보이지 않는다', () => {
  const path = 'components/map/MapHome.tsx';
  const ast = ts.createSourceFile(path, readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const find = (node: ts.Node): string | undefined => ts.isVariableDeclaration(node) && node.name.getText() === 'favoritesAction'
    ? node.initializer!.getText() : ts.forEachChild(node, find);
  const { outputText } = ts.transpileModule(`result = (${find(ast)});`, { compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } });
  const render = (scope: object) => {
    const context: any = { result: undefined, user: {}, favoritesSelected: true, showFavorites: true, android: true, toggleShowFavorites() {},
      styles: { favFabPosition: {}, favFab: {} }, colors: { textSecondary: 'gray' }, MapControlButton: 'MapControlButton', Ionicons: 'Icon',
      React: { createElement: (type: any, props: any, ...children: any[]) => ({ type, props: { ...props, children } }) }, ...scope };
    new Script(outputText).runInNewContext(context);
    return context.result;
  };
  const star = (scope: object) => { const { name, size, color } = nodes(render(scope))[1].props; return [name, size, color]; };
  assert.deepEqual(star({}), ['star', 20, '#FACC15']);
  assert.deepEqual(star({ showFavorites: false }), ['star-outline', 20, 'gray']);
  assert.equal(render({}).props.homeMap, true);
  assert.equal(flat(render({}).props.containerStyle).top, 4);
  assert.equal(flat(render({ android: false }).props.containerStyle).top, 162);
  assert.equal(render({ favoritesSelected: null }), false);
  assert.equal(render({ user: null }), false);
});
