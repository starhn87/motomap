import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import ts from 'typescript';

function findSource<T extends ts.Node>(path: string, find: (node: ts.Node) => T | undefined) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function scan(node: ts.Node): T | undefined {
    return find(node) ?? ts.forEachChild(node, scan);
  }
  const match = scan(ast);
  assert.ok(match);
  return match.getText(ast);
}

function evaluate<T = unknown>(source: string, scope: Record<string, unknown>): () => T {
  const { outputText } = ts.transpileModule(`result = () => (${source});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React },
  });
  const context: { result?: () => T } = { ...scope };
  new Script(outputText).runInNewContext(context);
  assert.ok(context.result);
  return context.result;
}

test('같은 날씨 격자의 GPS 좌표들은 지도 화면 구독값을 바꾸지 않는다', () => {
  const source = findSource('components/map/MapHome.tsx', node =>
    ts.isVariableDeclaration(node) && node.name.getText() === 'weatherLat' ? node.initializer : undefined);
  const location = { latitude: 37.501, longitude: 127.001 };
  const latitude = evaluate(source, {
    userLocation: location,
    useMapStore: (selector: (state: { userLocation: typeof location }) => number) =>
      selector({ userLocation: location }),
    weatherGridCoordinate: (n: number) => Number(n.toFixed(2)),
  });
  const before = latitude();
  location.latitude = 37.504;
  assert.equal(latitude(), before);
  location.latitude = 37.506;
  assert.notEqual(latitude(), before);
});

test('확장 중 제목 옆 버튼은 자리를 유지하고 터치와 접근성만 비활성화된다', () => {
  const row = findSource('components/map/PlaceSheetHeader.tsx', node =>
    ts.isJsxElement(node) && node.openingElement.attributes.properties.some(p =>
      ts.isJsxAttribute(p) && p.name.getText() === 'style' && p.initializer?.getText() === '{styles.nameRow}')
      ? node : undefined);
  const actions = { type: 'actions' };
  for (const expanded of [false, true, false]) {
    type Slot = { children: unknown[]; props: { pointerEvents: string; accessibilityElementsHidden: boolean } };
    const render = evaluate<{ children: Slot[] }>(row, {
      React: { createElement: (type: unknown, props: unknown, ...children: unknown[]) => ({ type, props, children }) },
      View: 'View', Pressable: 'Pressable', Animated: { View: 'AnimatedView' }, StyleSheet: {},
      Text: 'Text', styles: {}, colors: {}, expanded, children: actions, visibility: {}, onPress() {}, name: '장소',
    });
    const slot = render().children[2];
    assert.equal(slot.children[0], actions);
    assert.equal(slot.props.pointerEvents, expanded ? 'none' : 'auto');
    assert.equal(slot.props.accessibilityElementsHidden, expanded);
  }
});

test('홈 지도 복귀 가림은 네이티브 렌더 완료로 닫히고 지원이 없으면 대기가 끝난다', () => {
  const path = 'components/map/MapHome.tsx';
  const cover = findSource(path, node =>
    ts.isJsxExpression(node) && node.getText().includes('accessibilityLabel="지도를 불러오는 중"')
      ? node.expression : undefined);
  const onMapRendered = findSource(path, node =>
    ts.isJsxAttribute(node) && node.name.getText() === 'onMapRendered' &&
    node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined);
  const restoreEffect = findSource(path, node =>
    ts.isArrowFunction(node) && ts.isBlock(node.body) &&
    node.body.getText().includes('setTimeout(() => setRestoringMap(false), MAP_RESTORE_FALLBACK_MS)') &&
    node.body.statements.length === 3 ? node : undefined);

  let timer: (() => void) | undefined;
  const scope = {
    suspendMap: false,
    restoringMap: true,
    KakaoNavi: { bridgeVersion: 45 },
    MAP_RENDER_EVENT_BRIDGE_VERSION: 45,
    MAP_RESTORE_FALLBACK_MS: 1800,
    MAP_RESTORE_FADE: {},
    React: { createElement: (type: unknown, props: unknown) => ({ type, props }) },
    Animated: { View: 'Cover' },
    ActivityIndicator: 'Spinner',
    colors: {},
    styles: {},
    setRestoringMap(value: boolean) { scope.restoringMap = value; },
    setTimeout(cb: () => void, delay: number) {
      assert.equal(delay, 1800);
      timer = cb;
      return 1;
    },
    clearTimeout(id: number) {
      assert.equal(id, 1);
      timer = undefined;
    },
  };

  assert.ok(evaluate(cover, scope)());
  const nativeReady = evaluate<(() => void) | undefined>(onMapRendered, scope)();
  assert.ok(nativeReady);
  nativeReady();
  assert.equal(evaluate(cover, scope)(), false);

  scope.restoringMap = true;
  scope.KakaoNavi.bridgeVersion = 44;
  assert.equal(evaluate(onMapRendered, scope)(), undefined);
  const wait = evaluate<() => (() => void) | undefined>(restoreEffect, scope)();
  const cancel = wait();
  assert.ok(timer);
  timer();
  assert.equal(evaluate(cover, scope)(), false);
  cancel?.();
  assert.equal(timer, undefined);

  scope.suspendMap = true;
  scope.restoringMap = true;
  assert.equal(evaluate(cover, scope)(), false);
  assert.equal(evaluate<() => unknown>(restoreEffect, scope)()(), undefined);
  assert.equal(timer, undefined);
});
