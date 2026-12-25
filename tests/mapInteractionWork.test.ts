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

test('홈은 위치를 확인 중일 때 기본 카메라로 네이티브 지도를 먼저 만들지 않는다', () => {
  const path = 'components/map/MapHome.tsx';
  const source = findSource(path, node => {
    if (!ts.isJsxElement(node) || node.openingElement.tagName.getText() !== 'NaverMapView') return;
    return ts.isParenthesizedExpression(node.parent) ? node.parent.parent : node.parent;
  });
  const ast = ts.createSourceFile('render.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const statement = ast.statements[0];
  assert.ok(ts.isExpressionStatement(statement));
  assert.ok(ts.isConditionalExpression(statement.expression), '네이티브 지도 마운트에 위치 준비 조건이 필요하다');
  const waiting = evaluate<boolean>(statement.expression.condition.getText(ast), { initialUserLocation: undefined, startupPlace: null, mapMounted: true });
  const waitingPlace = evaluate<boolean>(statement.expression.condition.getText(ast), { initialUserLocation: null, startupPlace: undefined, mapMounted: true });
  const position = { latitude: 35.1796, longitude: 129.0756 };
  const ready = evaluate<boolean>(statement.expression.condition.getText(ast), { initialUserLocation: position, startupPlace: null, mapMounted: true });
  const camera = findSource(path, node =>
    ts.isVariableDeclaration(node) && node.name.getText() === 'initialCamera' ? node.initializer : undefined);
  const resolveCamera = evaluate<typeof position>(camera, {
    targetCamera: null, mapCameraAtMount: null, initialUserLocation: position,
    DEFAULT_CENTER: [126.978, 37.5665], DEFAULT_ZOOM: 12,
  });
  assert.equal(waiting(), true);
  assert.equal(waitingPlace(), true, '장소 링크로 켠 앱은 좌표를 받을 때까지 기본 지도를 만들지 않는다');
  assert.equal(ready(), false);
  assert.equal(resolveCamera().latitude, position.latitude);
  assert.equal(resolveCamera().longitude, position.longitude);
});

test('위치 없이 둘러보거나 복원·목적지 카메라가 있으면 첫 위치를 기다리지 않는다', () => {
  const source = findSource('components/map/MapHome.tsx', node =>
    ts.isVariableDeclaration(node) && ts.isArrayBindingPattern(node.name)
    && node.name.elements[0]?.getText() === 'initialUserLocation'
    && node.initializer && ts.isCallExpression(node.initializer) ? node.initializer.arguments[0] : undefined);
  function initialLocation(overrides: Record<string, unknown>) {
    return evaluate<() => unknown>(source, {
      useMapStore: { getState: () => ({ userLocation: null }) },
      isAndroidHome: true, mapCameraAtMount: null, hasPlaceTarget: false, isMapFocused: true,
      rootNavigation: { isFocused: () => true },
      providerLocationAllowed: () => true,
      ...overrides,
    })()();
  }
  assert.equal(initialLocation({}), undefined);
  assert.equal(initialLocation({ providerLocationAllowed: () => false }), null);
  assert.equal(initialLocation({ hasPlaceTarget: true }), null);
  assert.equal(initialLocation({ isAndroidHome: false }), null);
  assert.equal(initialLocation({ rootNavigation: { isFocused: () => false } }), null);
  assert.equal(initialLocation({ mapCameraAtMount: { latitude: 35, longitude: 129 } }), null);
});

test('홈의 첫 위치 대기는 좌표가 준비되거나 750ms가 지나면 끝난다', () => {
  const path = 'components/map/MapHome.tsx';
  const source = findSource(path, node =>
    ts.isCallExpression(node) && node.expression.getText() === 'useEffect'
    && node.arguments[0]?.getText().includes('subscribe(acceptPosition)') ? node.arguments[0] : undefined);
  const deadline = findSource(path, node =>
    ts.isVariableDeclaration(node) && node.name.getText() === 'HOME_LOCATION_WAIT_MS' ? node.initializer : undefined);
  type Coordinates = { latitude: number; longitude: number };
  for (const coordinateArrivesFirst of [true, false]) {
    let initial: Coordinates | null | undefined;
    let receive: ((state: { userLocation: Coordinates }) => void) | undefined;
    let expire: (() => void) | undefined;
    const wait = evaluate<() => () => void>(source, {
      initialUserLocation: undefined, isMapFocused: true, hasPlaceTarget: false,
      rootNavigation: { isFocused: () => true }, providerLocationAllowed: () => true,
      useMapStore: {
        subscribe(listener: typeof receive) { receive = listener; return () => { receive = undefined; }; },
        getState: () => ({ userLocation: null }),
      },
      setInitialUserLocation: (update: (previous: typeof initial) => typeof initial) => { initial = update(initial); },
      releaseHomeStartup: () => { if (initial === undefined) initial = null; },
      HOME_LOCATION_WAIT_MS: evaluate<number>(deadline, {})(),
      setTimeout(callback: () => void, ms: number) { assert.equal(ms, 750); expire = callback; },
      clearTimeout() { expire = undefined; },
    });
    const cleanup = wait()();
    assert.equal(initial, undefined);
    const location = { latitude: 35.1796, longitude: 129.0756 };
    if (coordinateArrivesFirst) receive?.({ userLocation: location });
    expire?.();
    receive?.({ userLocation: location });
    assert.equal(initial, coordinateArrivesFirst ? location : null);
    cleanup();
    assert.equal(receive, undefined);
    assert.equal(expire, undefined);
  }
});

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
    KakaoNavi: { bridgeVersion: 55 },
    MAP_RENDER_EVENT_BRIDGE_VERSION: 55,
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
  scope.KakaoNavi.bridgeVersion = 54;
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

test('Android 홈은 나타남 이벤트가 오지 않아도 대기를 끝내고 이벤트가 먼저 오면 다시 열지 않는다', () => {
  const source = findSource('components/map/MapHome.tsx', node =>
    ts.isArrowFunction(node) && ts.isBlock(node.body) &&
    node.body.getText().includes('ROOT_APPEAR_FALLBACK_MS') ? node : undefined);
  let timer: (() => void) | undefined;
  let reveals = 0;
  const scope = {
    overlay: false,
    isMapFocused: true,
    Platform: { OS: 'android' },
    ROOT_APPEAR_FALLBACK_MS: 700,
    waitForRootAppearRef: { current: true },
    rootNavigation: { isFocused: () => true },
    cancelRevealFrames() {},
    setMapPresentationReady() {},
    revealMapAfterPaint() { reveals += 1; },
    setTimeout(cb: () => void) { timer = cb; return 1; },
    clearTimeout() { timer = undefined; },
  };
  const run = () => evaluate<() => (() => void) | undefined>(source, scope)()();

  run();
  assert.equal(reveals, 0);
  assert.ok(timer);
  timer();
  assert.equal(reveals, 1);
  assert.equal(scope.waitForRootAppearRef.current, false);

  // transitionEnd 가 먼저 대기를 풀었으면 늦은 타이머는 아무 일도 하지 않는다.
  scope.waitForRootAppearRef.current = true;
  const cancel = run();
  scope.waitForRootAppearRef.current = false;
  timer();
  assert.equal(reveals, 1);
  cancel?.();
  assert.equal(timer, undefined);

  // iOS 는 이벤트만 기다린다.
  scope.waitForRootAppearRef.current = true;
  scope.Platform.OS = 'ios';
  run();
  assert.equal(timer, undefined);
});

test('켜진 앱의 장소 링크는 다른 장소의 시트를 바로 치우고 같은 장소면 그대로 둔다', () => {
  const source = findSource('components/map/MapHome.tsx', node =>
    ts.isBinaryExpression(node) && node.left.getText() === 'openPlaceLinkRef.current' ? node.right : undefined);
  const open = (scope: Record<string, unknown>) => {
    const calls: string[] = [];
    evaluate<(id: string) => void>(source, {
      selectedPlace: null, tempPlace: null,
      setDroppingStale: () => {}, handleBottomSheetClose: () => calls.push('close'),
      focusPlaceOnMap: (id: string) => calls.push(`focus-${id}`), ...scope,
    })()('p-1');
    return calls;
  };
  assert.deepEqual(open({}), ['focus-p-1']);
  assert.deepEqual(open({ selectedPlace: { id: 'p-1' } }), ['focus-p-1']);
  assert.deepEqual(open({ selectedPlace: { id: 'p-2' } }), ['close', 'focus-p-1']);
  assert.deepEqual(open({ tempPlace: { name: '일반 장소' } }), ['close', 'focus-p-1']);
});

test('지도 심벌은 분류를 찾는 동안 추천 버튼의 자리를 만들지 않고, 끝내 모르면 이름으로 판정한다', () => {
  const source = findSource('components/map/TempPlaceSheet.tsx', node =>
    ts.isVariableDeclaration(node) && node.name.getText() === 'showCommunityShare' ? node.initializer : undefined);
  const shown = (place: object, sharedByMe = false) => evaluate<boolean>(source, {
    place, isGasStation: false, communityShare: { sharedByMe }, canRecommendToRiders: () => true,
  })();
  assert.equal(shown({ categoryPending: true }), false);
  assert.equal(shown({ categoryPending: false }), true);
  assert.equal(shown({}), true, '검색 결과처럼 찾을 필요가 없는 장소는 바로 보인다');
  assert.equal(shown({ categoryPending: true }, true), true, '이미 추천한 곳은 취소할 수 있게 둔다');
});
