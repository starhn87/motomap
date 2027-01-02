import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { Script } from 'node:vm';
import { transformSync } from 'esbuild';
import ts from 'typescript';
import { HEADER_CONTROL_SIZE, IOS_SEARCH_BAR, SEARCH_BAR_SIDE } from '../components/navigation/headerSpacing';
import { loadModule } from './helpers/loadModule';

const require = createRequire(import.meta.url);
const babel = require('@babel/core');
const nativeFlattenSource = readFileSync(new URL('../node_modules/react-native/Libraries/StyleSheet/flattenStyle.js', import.meta.url), 'utf8');
const flattenedModule = { exports: {} as { default: (style: unknown) => any } };
new Script(babel.transformSync(nativeFlattenSource, {
  configFile: false, babelrc: false,
  plugins: ['flow-parser/babel-plugin', '@babel/plugin-transform-flow-strip-types', '@babel/plugin-transform-modules-commonjs'],
}).code).runInNewContext({ module: flattenedModule, exports: flattenedModule.exports });
const flattenStyle = flattenedModule.exports.default;
const utils = loadModule<any>('node_modules/react-native-reanimated/src/createAnimatedComponent/utils.ts', {});
const { PropsFilter } = loadModule<any>('node_modules/react-native-reanimated/src/createAnimatedComponent/PropsFilter.tsx', {
  '../animation': { initialUpdaterRun: (fn: () => unknown) => fn() },
  '../css/utils': { isCSSConfigProp: () => false, isPseudoSelectorValue: () => false },
  '../isSharedValue': { isSharedValue: () => false },
  '../WorkletEventHandler': { WorkletEventHandler: class {} },
  './InlinePropManager': { getInlineStyle: () => ({}), hasInlineStyles: () => false },
  './utils': utils,
  './platform': { svgHitTestResponder: undefined },
});

// 실제 MapHome의 가스 재검색 JSX와 위치 계산을 AST 경계로 실행한다.
const source = readFileSync(new URL('../components/map/MapHome.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('MapHome.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let expression: ts.Expression | undefined;
let markerList: ts.Expression | undefined;
let styles: ts.Expression | undefined;
let followStyle: ts.Expression | undefined;
function visit(node: ts.Node) {
  if (ts.isJsxExpression(node) && node.expression && ts.isCallExpression(node.expression)
    && node.expression.expression.getText(ast) === 'stations.map') markerList = node.expression;
  if (ts.isJsxExpression(node) && node.expression && ts.isBinaryExpression(node.expression)) {
    let first: ts.Expression = node.expression;
    while (ts.isBinaryExpression(first)) first = first.left;
    if (ts.isParenthesizedExpression(first) && ts.isBinaryExpression(first.expression)
      && first.expression.right.getText(ast) === 'showGasRefresh') expression = node.expression;
  }
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
    if (node.name.text === 'styles') styles = node.initializer;
    if (node.name.text === 'myLocationFollowStyle') followStyle = node.initializer;
  }
  ts.forEachChild(node, visit);
}
visit(ast);
assert.ok(expression && markerList && styles && followStyle);
const { code } = transformSync(`const styles = ${styles.getText(ast)};
const myLocationFollowStyle = ${followStyle.getText(ast)};
export default () => ({ tree: (${expression.getText(ast)}), markers: (${markerList.getText(ast)}), styles, myLocationFollowStyle });`, {
  loader: 'tsx', format: 'cjs', jsx: 'automatic',
});

type Element = { type: string; props: any };
function fixture(overrides: Record<string, unknown> = {}) {
  let retries = 0;
  let settings = 0;
  const module = { exports: {} as { default: () => any } };
  const jsx = (type: string, props: unknown, key?: string) => ({ type, props, key });
  new Script(code).runInNewContext({
    module, exports: module.exports, require: () => ({ jsx, jsxs: jsx }),
    StyleSheet: { create: (style: unknown) => style }, HEADER_CONTROL_SIZE, IOS_SEARCH_BAR, SEARCH_BAR_SIDE,
    Animated: { View: 'AnimatedView' }, AnimatedPressable: 'AnimatedPressable', Pressable: 'Pressable',
    View: 'View', Text: 'Text', ActivityIndicator: 'Spinner', Ionicons: 'Icon', GasStationMarker: 'GasStationMarker',
    FadeIn: { duration: () => ({}) }, useAnimatedStyle: (fn: () => unknown) => fn(),
    containerHeight: { value: 0 }, sheetPosition: { value: 999999 },
    tabOcclusion: 0, tabOcclusionSv: { value: 0 },
    showGasRefresh: true, gasLocationBlocked: false, selectedStation: null, placeDetailOpen: false, weatherOpen: false,
    gasFetching: false, gasError: null, stations: [], cheapestId: null,
    colors: { surfaceElevated: 'white', border: 'gray', text: 'black', tint: 'black' },
    refreshGasHere: () => retries++, openLocationSettings: () => settings++, ...overrides,
  });
  return { ...module.exports.default(), retries: () => retries, settings: () => settings };
}

test('주유소 선택은 같은 마커를 유지하고 새 가격은 비트맵을 다시 준비한다', () => {
  const station = { id: 'gas', brand: 'SK에너지', price: 1599 };
  const [idle] = fixture({ stations: [station], cheapestId: station.id }).markers;
  const [selected] = fixture({ stations: [station], cheapestId: station.id, selectedStation: station }).markers;
  const [newPrice] = fixture({ stations: [{ ...station, price: 1589 }], cheapestId: station.id }).markers;
  assert.equal(selected.key, idle.key);
  assert.ok(selected.props.isSelected && !idle.props.isSelected);
  assert.notEqual(newPrice.key, idle.key);
});

test('장소 상세를 연 채 주유소를 누르면 상세를 닫고 주유소 카드를 연다', () => {
  for (const placeDetailOpen of [true, false]) {
    const calls: string[] = [];
    const station = { id: 'gas', brand: 'SK에너지', price: 1599, latitude: 37.5, longitude: 127 };
    const [marker] = fixture({ stations: [station], placeDetailOpen, followingRef: { current: true }, mapRef: { current: null },
      handleBottomSheetClose: () => calls.push('close'), setSelectedStation: (next: { id: string }) => calls.push(next.id) }).markers;
    marker.props.onTap(station);
    assert.deepEqual(calls, placeDetailOpen ? ['close', 'gas'] : ['gas']);
  }
});

test('주유소 카드를 연 채 장소 상세가 열리면 카드를 닫는다', () => {
  const start = source.indexOf('  const stationOpen = ');
  const end = source.indexOf('[placeDetailOpen, stationOpen]);', start);
  assert.ok(start > 0 && end > start);
  const { code: effect } = transformSync(source.slice(start, end) + '[]);', { loader: 'ts' });
  for (const [placeDetailOpen, selectedStation, closed] of [[true, {}, 1], [true, null, 0], [false, {}, 0]] as const) {
    let calls = 0;
    new Script(effect).runInNewContext({ placeDetailOpen, selectedStation, useEffect: (run: () => void) => run(),
      setSelectedStation: (next: unknown) => { assert.equal(next, null); calls++; } });
    assert.equal(calls, closed);
  }
});

function nativeNodes(element: Element, pressed = false): any[] {
  if (!element?.props) return [];
  let props = element.props;
  if (element.type.startsWith('Animated')) props = new PropsFilter().filterNonAnimatedProps({ props, _isFirstRender: true });
  const pressable = element.type === 'Pressable' || element.type === 'AnimatedPressable';
  const style = flattenStyle(pressable && typeof props.style === 'function' ? props.style({ pressed }) : props.style);
  const children = Array.isArray(props.children) ? props.children : [props.children];
  return [{ type: element.type, props, style }, ...children.flatMap((child: Element) => nativeNodes(child, pressed))];
}

test('재검색은 Reanimated·Pressable 스타일 처리 후에도 지도 위 절대 배치를 유지한다', () => {
  for (const state of [{}, { gasFetching: true }, { gasError: new Error('fixture'), stations: [{}] }]) {
    const view = fixture(state);
    const nodes = nativeNodes(view.tree);
    const anchor = nodes.find(node => node.style?.position === 'absolute');
    assert.ok(anchor, '스타일 콜백이 소실되어 재검색이 지도 아래 일반 행이 되면 실패한다');
    assert.equal(anchor.style.alignSelf, 'center');
    assert.equal(anchor.style.bottom + anchor.style.height / 2,
      view.myLocationFollowStyle.bottom + view.styles.myLocationButton.height / 2);
    assert.equal(anchor.style.height, 44);
    assert.equal(anchor.style.maxWidth, '55%');
  }
});

test('재검색의 눌림·스피너·재시도와 시트 열림 숨김을 유지한다', () => {
  const idle = fixture();
  const pressed = nativeNodes(idle.tree, true).find(node => node.props.accessibilityRole === 'button');
  assert.equal(pressed.style.opacity, 0.7);
  pressed.props.onPress();
  assert.equal(idle.retries(), 1);
  const loading = nativeNodes(fixture({ gasFetching: true }).tree);
  assert.equal(loading.find(node => node.props.accessibilityRole === 'button').props.accessibilityState.busy, true);
  assert.equal(loading.filter(node => node.type === 'Spinner').length, 1);
  for (const state of [{ showGasRefresh: false }, { selectedStation: {} }, { placeDetailOpen: true }, { weatherOpen: true }]) {
    assert.equal(fixture(state).tree, false);
  }
});

test('내 위치는 기본 위치를 유지하며 시트가 펼쳐져도 따라 올라가거나 따로 사라지지 않는다', () => {
  const closed = fixture({ tabOcclusionSv: { value: 80 } }).myLocationFollowStyle;
  assert.equal(closed.bottom, 92);
  assert.equal(closed.display, undefined);
  const expanded = fixture({ tabOcclusionSv: { value: 80 }, containerHeight: { value: 800 }, sheetPosition: { value: 100 } }).myLocationFollowStyle;
  assert.equal(expanded.bottom, closed.bottom);
  assert.equal(expanded.display, undefined);
  assert.notEqual(expanded.opacity, 0);
});


test('오피넷 위치 동의가 없으면 유가 재조회 대신 위치 설정을 연다', () => {
  const view = fixture({ showGasRefresh: false, gasLocationBlocked: true, gasFetching: true });
  const nodes = nativeNodes(view.tree);
  const button = nodes.find(node => node.props.accessibilityRole === 'button');
  assert.equal(button.props.disabled, false);
  assert.equal(button.props.accessibilityLabel, '유가 조회 위치정보 설정');
  assert.equal(nodes.some(node => node.type === 'Spinner'), false);
  button.props.onPress();
  assert.equal(view.settings(), 1);
  assert.equal(view.retries(), 0);
});
