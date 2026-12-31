import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

function setup({ reduceMotion = false, project = true, platform = 'android', hideSymbols = true, bridgeVersion = 135,
  frameUri = (image: number) => `drawable_${image}` } = {}) {
  const jsx = (type: string, props: Record<string, unknown>) => ({ type, props });
  const changes: (() => void)[] = [];
  const values: unknown[] = [];
  const watchers = new Set<() => void>();
  const timer = new Map<number, () => void>();
  const animation = new Map<number, (time: number) => void>();
  let cursor = 0;
  let dirty = false;
  const effects = new Map<number, { dependencies: unknown[]; cleanup?: () => void }>();
  let frameId = 0;
  let projectionCount = 0;
  let completeProjection: (point: { x: number; y: number } | null) => void;
  const controller = {
    hostName: 'map',
    watchCamera(stop: () => void) {
      watchers.add(stop);
      return () => watchers.delete(stop);
    },
    project() {
      projectionCount++;
      return new Promise(resolve => { completeProjection = resolve; });
    },
  };

  const { default: render, SelectedPoiMarker } = loadModule<{
    default: (props: unknown) => any;
    SelectedPoiMarker: (props: unknown) => any;
  }>('components/map/PlaceMarkerTransition.tsx', {
    react: {
      useContext: () => project ? controller : null,
      useCallback<T>(callback: T) {
        const index = cursor++;
        if (!(index in values)) values[index] = callback;
        return values[index] as T;
      },
      useRef<T>(value: T) {
        const index = cursor++;
        if (!(index in values)) values[index] = { current: value };
        return values[index];
      },
      useState<T>(initial: T) {
        const index = cursor++;
        if (!(index in values)) values[index] = initial;
        return [values[index], (next: T) => {
          if (Object.is(values[index], next)) return;
          values[index] = next;
          dirty = true;
        }];
      },
      useLayoutEffect(effect: () => (() => void) | undefined, next: unknown[]) {
        const index = cursor++;
        const previous = effects.get(index);
        if (previous?.dependencies.every((value, index) => value === next[index])) return;
        changes.push(() => {
          previous?.cleanup?.();
          effects.set(index, { dependencies: next, cleanup: effect() });
        });
      },
    },
    'react-native': { Platform: { OS: platform }, Image: { resolveAssetSource: (image: number) => ({ uri: frameUri(image) }) } },
    '@/modules/kakao-navi': { getKakaoNaviCapabilities: () => ({ bridgeVersion }) },
    '@mj-studio/react-native-naver-map': { NaverMapMarkerOverlay: 'Marker' },
    '@/assets/images/markers/blank.png': 3,
    'react-native-reanimated': { useReducedMotion: () => reduceMotion },
    '@/constants/markerMorphImages': { MARKER_MORPH_IMAGES: { '1:2:38': { mapFrames: [4, 5, 6] } } },
    './markerAppear': { useMarkerAppear: () => undefined },
    './MarkerMotion': {
      MARKER_TRANSITION_MS: 140,
      MarkerMotionContext: {},
      markerGlyph: (marker: unknown) => marker,
      MarkerMotionSprite: 'MotionSprite',
      PoiMarkerSprite: 'PoiSprite',
    },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  }, {
    setTimeout: (callback: () => void) => { timer.set(++frameId, callback); return frameId; },
    clearTimeout: (id: number) => timer.delete(id),
    requestAnimationFrame: (callback: (time: number) => void) => { animation.set(++frameId, callback); return frameId; },
    cancelAnimationFrame: (id: number) => animation.delete(id),
  });

  const point = { latitude: 37, longitude: 127 };
  const circle = { ...point, image: 1, width: 30, height: 30, anchor: { x: 0.5, y: 0.5 },
    isHideCollidedSymbols: hideSymbols, isHideCollidedCaptions: true,
    onTap() {},
    caption: { text: '장소', textSize: 12, minZoom: 8, offset: 3 } };
  const pin = { ...point, image: 2, width: 38, height: 44, isHideCollidedSymbols: hideSymbols,
    zIndex: 100, caption: { text: '장소', textSize: 13 } };
  function renderInstance(element: any) {
    for (let i = 0; i < 8; i++) {
      cursor = 0;
      dirty = false;
      const tree = element.type(element.props);
      while (changes.length) changes.shift()!();
      if (!dirty) {
        const [marker, sibling, motion] = tree.props.children;
        if (tree.props.children.length === 3) {
          return { marker, sprite: motion?.props.motion, collisionMarker: sibling };
        }
        if (sibling?.type === 'Marker') return { marker, sprite: undefined, collisionMarker: sibling };
        const sprite = sibling;
        return { marker, sprite: sprite?.props?.motion ?? sprite?.props };
      }
    }
    throw new Error('마커 상태가 안정되지 않음');
  }

  return {
    render: (selected: boolean, animateSelection = true, morphOnMap = false) =>
      renderInstance(render({ circle, pin, selected, animateSelection, morphOnMap })),
    morph(selected: boolean) {
      cursor = 0;
      const element = render({ circle, pin, selected, morphOnMap: true });
      return element.type(element.props).props;
    },
    poi: (selected: boolean) => renderInstance({ type: SelectedPoiMarker,
      props: { marker: selected ? { ...pin, source: pin.image, caption: undefined } : null } }),
    settle() { Array.from(timer.values()).at(-1)?.(); },
    async projected() { completeProjection({ x: 100, y: 150 }); await Promise.resolve(); },
    cameraChanged: () => watchers.forEach(stop => stop()),
    projectionCount: () => projectionCount,
    tick(time: number) {
      const pending = [...animation.values()];
      animation.clear();
      pending.forEach(callback => callback(time));
    },
    timer,
  };
}

test('iOS는 한 지도 마커에서 아이콘을 바꾸고 원형 크기로 기본 심벌 충돌을 처리한다', () => {
  const f = setup({ platform: 'ios', reduceMotion: true });
  const resting = f.render(false).marker;
  for (const selected of [true, false, true, false]) {
    const frame = f.render(selected);
    assert.equal(frame.marker.type, resting.type);
    assert.equal(frame.marker.props.image, selected ? 2 : 1);
    assert.equal(frame.marker.props.alpha, undefined);
    assert.equal(frame.marker.props.isHideCollidedSymbols, !selected);
    assert.equal(frame.marker.props.isHideCollidedCaptions, true);
    assert.deepEqual(frame.marker.props.caption, resting.props.caption);
    assert.equal(frame.marker.props.anchor.y, selected ? 1 - 15 / 44 : 0.5);
    assert.equal(frame.sprite, undefined);
    if (selected) {
      const collision = frame.collisionMarker.props;
      assert.equal(collision.image, 3);
      assert.equal(collision.isHideCollidedSymbols, true);
      assert.equal(collision.latitude, resting.props.latitude);
      assert.equal(collision.longitude, resting.props.longitude);
      assert.equal(collision.width, resting.props.width);
      assert.equal(collision.height, resting.props.height);
      assert.equal(collision.anchor, resting.props.anchor);
      assert.equal(collision.caption, undefined);
      assert.equal(collision.onTap, undefined);
    } else {
      assert.equal(Boolean(frame.collisionMarker), false);
    }
  }
  assert.equal(f.projectionCount(), 0);
  assert.equal(f.timer.size, 0);

  const ordinary = setup({ platform: 'ios', hideSymbols: false, reduceMotion: true }).render(true);
  assert.equal(ordinary.marker.props.isHideCollidedSymbols, false);
  assert.equal(Boolean(ordinary.collisionMarker), false);
});

test('안드로이드 등록 장소의 원형과 핀이 지도에서 동시에 변하고 빠른 재선택은 현재 모양부터 되돌린다', () => {
  const old = setup();
  const next = setup();
  old.render(true, true, true);
  next.render(false, true, true);
  old.render(false, false, true);
  next.render(true, false, true);
  for (const clock of [old, next]) {
    clock.tick(0);
    clock.tick(45);
  }
  const outgoing = old.render(false, false, true);
  const incoming = next.render(true, false, true);
  assert.equal(outgoing.marker.props.image, 6);
  assert.equal(incoming.marker.props.image, 4);
  assert.equal(outgoing.sprite, undefined);
  assert.equal(incoming.sprite, undefined);
  assert.equal(typeof outgoing.marker.props.onTap, 'function');
  assert.equal(outgoing.marker.props.caption.text, '장소');
  assert.equal(incoming.collisionMarker.props.width, 30);
  assert.equal(old.projectionCount(), 0);
  assert.equal(next.projectionCount(), 0);

  assert.equal(old.render(true, false, true).marker.props.image, 6);
  assert.equal(next.render(false, false, true).marker.props.image, 4);
  for (const clock of [old, next]) {
    clock.tick(50);
    clock.tick(90);
  }
  assert.equal(old.render(true, false, true).marker.props.image, 2);
  assert.equal(next.render(false, false, true).marker.props.image, 1);
});

test('native136 안드로이드는 목표 모양만 한 번 보내고 지도 마커의 기본 크기와 충돌 영역은 그대로 둔다', () => {
  const f = setup({ bridgeVersion: 136 });
  const circle = f.morph(false);
  const pin = f.morph(true);
  const { morph, onTap, ...base } = circle;
  const { morph: selected, onTap: _, ...selectedBase } = pin;

  assert.deepEqual(selectedBase, base, '선택해도 원형의 크기와 이미지를 다시 보내지 않는다');
  assert.deepEqual([base.width, base.height, base.image, base.isHideCollidedSymbols], [30, 30, 1, true]);
  assert.deepEqual({ ...morph, images: [...morph.images] }, {
    images: ['drawable_1', 'drawable_4', 'drawable_5', 'drawable_6', 'drawable_2'],
    selected: false, duration: 140, width: 38, height: 44, anchorY: 1 - 15 / 44, zIndex: 100,
  });
  assert.deepEqual({ ...selected, images: [...selected.images] }, { ...morph, images: [...morph.images], selected: true });
});

test('native136에서도 동작 줄이기와 포커스 없는 지도는 전환 없이 최종 모양을 보낸다', () => {
  assert.equal(setup({ bridgeVersion: 136, reduceMotion: true }).morph(true).morph.duration, 0);
  assert.equal(setup({ bridgeVersion: 136, project: false }).morph(true).morph.duration, 0);
});

test('native135 이하, 내려받은 그림, iOS에는 네이티브 전환을 보내지 않는다', () => {
  for (const options of [{ bridgeVersion: 135 }, { bridgeVersion: 136, frameUri: () => 'file:///frame.png' },
    { bridgeVersion: 136, platform: 'ios' }]) {
    assert.equal(setup(options).render(true, true, true).marker.props.morph, undefined);
  }
});

test('iOS는 같은 모션에서 선택을 되돌리고 늦게 끝난 이전 방향은 반영하지 않는다', async () => {
  const f = setup({ platform: 'ios' });
  f.render(false);
  assert.equal(f.render(true).marker.props.image, 1);
  await f.projected();
  const growing = f.render(true).sprite;
  assert.equal(growing.selected, true);
  growing.onBegin();
  const reverse = f.render(false);
  assert.equal(reverse.marker.props.image, 3);
  assert.equal(reverse.sprite.selected, false);
  assert.equal(reverse.sprite.point, growing.point);
  assert.equal(f.projectionCount(), 1);
  growing.onFinish(true);
  assert.equal(f.render(false).marker.props.image, 3);
  reverse.sprite.onFinish(false);
  assert.equal(f.render(false).marker.props.image, 1);
  assert.ok(f.render(false).sprite);
  f.settle();
  assert.equal(f.render(false).sprite, undefined);
});

test('iOS는 지도 이동을 시작하면 선택 아이콘을 같은 지도 마커에 즉시 붙인다', async () => {
  const f = setup({ platform: 'ios' });
  f.render(false);
  f.render(true);
  await f.projected();
  const { sprite } = f.render(true);
  sprite.onBegin();
  assert.equal(f.render(true).marker.props.image, 3);
  f.cameraChanged();
  const moved = f.render(true);
  assert.equal(moved.marker.props.image, 2);
  assert.equal(moved.sprite, undefined);
  assert.equal(moved.collisionMarker.props.width, 30);
  sprite.onFinish(false);
  assert.equal(f.render(true).marker.props.image, 2);
});

test('안드로이드에서 선택을 옮겨도 기본 심벌은 원형 마커의 범위만 피한다', async () => {
  const from = setup();
  const to = setup();
  const circle = to.render(false).marker.props;
  const pin = from.render(true).marker.props;
  assert.equal(pin.isHideCollidedSymbols, false);
  const initialFootprint = from.render(true).collisionMarker.props;
  assert.equal(initialFootprint.image, 3);
  assert.equal(initialFootprint.isHideCollidedSymbols, true);
  assert.equal(initialFootprint.width, circle.width);
  assert.equal(initialFootprint.height, circle.height);
  assert.deepEqual(initialFootprint.anchor, circle.anchor);
  assert.equal(initialFootprint.caption, undefined);

  from.render(false);
  to.render(true);
  await from.projected();
  await to.projected();
  const outgoing = from.render(false).sprite;
  const incoming = to.render(true).sprite;
  incoming.onBegin();
  assert.equal(to.render(true).marker.props.isHideCollidedSymbols, true);
  assert.equal(to.render(true).collisionMarker, false);

  outgoing.onBegin();
  assert.deepEqual(from.render(false).collisionMarker.props, initialFootprint);
  incoming.onFinish();
  assert.equal(to.render(true).marker.props.isHideCollidedSymbols, false);
  assert.deepEqual({ ...to.render(true).collisionMarker.props }, { ...initialFootprint });
  outgoing.onFinish();
  assert.equal(from.render(false).marker.props.isHideCollidedSymbols, true);
  assert.equal(from.render(false).collisionMarker, false);
});

test('안드로이드 등록 장소 사이에서는 진행 중인 모프를 버리고 두 지도 아이콘을 즉시 교체한다', async () => {
  const previous = setup();
  const next = setup();
  previous.render(false);
  previous.render(true);
  next.render(false);
  await previous.projected();
  const stale = previous.render(true).sprite;
  stale.onBegin();

  const circle = previous.render(false, false);
  const pin = next.render(true, false);
  assert.equal(circle.marker.props.image, 1);
  assert.equal(pin.marker.props.image, 2);
  assert.equal(circle.sprite, undefined);
  assert.equal(pin.sprite, undefined);
  assert.equal(previous.projectionCount(), 1);
  assert.equal(next.projectionCount(), 0);
  stale.onFinish();
  assert.equal(previous.render(false).marker.props.image, 1);
  assert.equal(next.render(true).sprite, undefined);

  next.render(false);
  await next.projected();
  assert.equal(next.render(false).sprite.reverse, true, '지도 빈 곳에서 해제할 때의 모프는 유지한다');
});

test('안드로이드 모션이 준비되면 지도에는 캡션만 남기고 정적 아이콘을 한 장만 보여 준다', async () => {
  const f = setup();
  const resting = f.render(false).marker.props;
  assert.equal(resting.image, 1);
  assert.equal(resting.isHideCollidedSymbols, true);
  assert.equal(f.render(true).marker.props.image, 1);
  await f.projected();
  const pending = f.render(true);
  assert.equal(pending.marker.props.image, 1);
  assert.equal(pending.marker.props.alpha, undefined);
  assert.equal(pending.sprite.from.image, 1);
  assert.equal(pending.sprite.to.image, 2);
  assert.equal(pending.sprite.reverse, false);

  pending.sprite.onBegin();
  const during = f.render(true);
  assert.equal(during.marker.type, pending.marker.type);
  assert.equal(during.marker.props.image, 3);
  assert.equal(during.marker.props.caption.text, '장소');
  assert.equal(during.marker.props.alpha, undefined);
  during.sprite.onFinish();
  const selected = f.render(true).marker.props;
  assert.equal(selected.image, 2);
  assert.equal(selected.isHideCollidedSymbols, false);
  assert.equal(selected.alpha, undefined);
  assert.equal(selected.anchor.y, 1 - 15 / 44);
  assert.equal(resting.caption.offset, 3);
  assert.equal(selected.caption.offset, resting.caption.offset);
  assert.equal(selected.caption.textSize, resting.caption.textSize);
  assert.equal(selected.caption.minZoom, resting.caption.minZoom);
  const restingBottom = resting.height * (1 - resting.anchor.y);
  const selectedBottom = selected.height * (1 - selected.anchor.y);
  assert.ok(Math.abs(restingBottom - selectedBottom) < 0.001);
  assert.ok(f.render(true).sprite);
  assert.equal(f.timer.size, 1, '모션 제한 시간이 지도 아이콘의 합성 대기를 끝내면 안 된다');
  f.settle();
  assert.equal(f.render(true).sprite, undefined);
  assert.equal(f.timer.size, 0);
  assert.equal(f.projectionCount(), 1);
});

test('카메라가 이동하면 대기 중인 좌표와 임시 핀을 버리고 최종 모양을 표시한다', async () => {
  const f = setup();
  f.render(false);
  f.render(true);
  f.cameraChanged();
  await f.projected();
  const final = f.render(true);
  assert.equal(final.marker.props.image, 2);
  assert.equal(final.marker.props.alpha, undefined);
  assert.equal(final.sprite, undefined);
});

test('연속 선택 해제 중 오래된 임시 핀이 다시 나타나지 않는다', async () => {
  const f = setup();
  f.render(false);
  f.render(true);
  await f.projected();
  const { sprite } = f.render(true);
  assert.ok(sprite);
  assert.equal(f.render(false).sprite, undefined);
  sprite.onBegin();
  sprite.onFinish();
  assert.equal(f.render(false).marker.props.image, 1);
  assert.equal(f.render(false).sprite, undefined);
  assert.equal(f.timer.size, 0);
});

test('동작 줄이기와 기본 POI는 화면 투영 없이 현재 선택을 바로 표시할 수 있다', () => {
  const f = setup({ reduceMotion: true });
  assert.equal(f.render(false).marker.props.image, 1);
  assert.equal(f.render(true).marker.props.image, 2);
  assert.equal(f.render(false).marker.props.image, 1);
  assert.equal(f.projectionCount(), 0);
  const poi = setup({ project: false });
  const selected = poi.poi(true);
  assert.deepEqual({ ...selected.marker.props.anchor }, { x: 0.5, y: 1 });
  assert.equal(poi.poi(false).marker, null);
  assert.equal(poi.projectionCount(), 0);
});

test('정지한 지도의 기본 POI는 하나의 화면 핀으로 나타나고 함께 사라진다', async () => {
  const f = setup();
  assert.equal(f.poi(true).marker, null);
  await f.projected();
  const selected = f.poi(true);
  assert.equal(selected.marker, null);
  assert.equal(selected.sprite.visible, true);
  const closing = f.poi(false);
  assert.equal(closing.marker, null);
  assert.equal(closing.sprite.visible, false);
  assert.equal(closing.sprite.point, selected.sprite.point);
  assert.equal(f.projectionCount(), 1);
  closing.sprite.onHidden();
  assert.equal(f.poi(false).sprite, undefined);
});

test('지도가 움직이면 고정 핀을 폐기하고 좌표에 붙는 지도 핀을 표시한다', async () => {
  const f = setup();
  f.poi(true);
  await f.projected();
  assert.ok(f.poi(true).sprite);
  f.cameraChanged();
  const moved = f.poi(true);
  assert.equal(moved.marker.props.image, 2);
  assert.equal(moved.sprite, undefined);
  assert.equal(f.poi(false).marker, null);
});

test('iOS의 같은 지도 좌표 투영은 순서를 지키고 카메라가 바뀌면 이전 요청을 버린다', async () => {
  type Point = { latitude: number; longitude: number };
  type Screen = { isValid: boolean; screenX: number; screenY: number };
  const pending: { point: Point; resolve: (screen: Screen) => void }[] = [];
  const map = { coordinateToScreen: (point: Point) => new Promise<Screen>(resolve => pending.push({ point, resolve })) };
  const { useMapMarkerMotion } = loadModule<typeof import('../components/map/MarkerMotion')>('components/map/MarkerMotion.tsx', {
    react: {
      createContext() {},
      useId: () => 'map',
      useMemo: (factory: () => unknown) => factory(),
    },
    'react-native': { Platform: { OS: 'ios' } },
    '@gorhom/portal': {},
    'react-native-reanimated': {},
    '@/constants/markerMorphImages': {},
    'react/jsx-runtime': {},
  });
  const motion = useMapMarkerMotion({ current: map });
  const a = { latitude: 37.5, longitude: 127.1 }, b = { latitude: 37.5, longitude: 127.2 };
  const next = () => new Promise<void>(resolve => setImmediate(resolve));
  const first = motion.controller.project(a), adjacent = motion.controller.project(b);
  await next();
  assert.deepEqual(pending.map(call => call.point), [a]);
  pending[0].resolve({ isValid: true, screenX: 10, screenY: 20 });
  assert.equal((await first)?.x, 10);
  await next();
  assert.deepEqual(pending.map(call => call.point), [a, b]);
  pending[1].resolve({ isValid: true, screenX: 30, screenY: 40 });
  assert.equal((await adjacent)?.x, 30);

  const inFlight = motion.controller.project(a), queued = motion.controller.project(b);
  await next();
  motion.cameraChanged();
  motion.cameraIdle();
  pending[2].resolve({ isValid: true, screenX: 10, screenY: 20 });
  assert.deepEqual(await Promise.all([inFlight, queued]), [null, null]);
  assert.equal(pending.length, 3);

});

test('마커를 바꿀 때 두 화면 좌표를 각각 올바른 마커에 돌려준다', async () => {
  type Point = { x: number; y: number };
  type Screen = { isValid: boolean; screenX: number; screenY: number };
  type Coordinates = { latitude: number; longitude: number };
  const { useMapMarkerMotion } = loadModule<{
    useMapMarkerMotion(map: unknown): {
      controller: { project(point: Coordinates): Promise<Point | null> };
    };
  }>('components/map/MarkerMotion.tsx', {
    react: { createContext() {}, useId: () => 'map', useMemo: (value: () => unknown) => value() },
    'react-native': { StyleSheet: { absoluteFill: {} } },
    '@gorhom/portal': {},
    'react-native-reanimated': {},
    '@/constants/markerMorphImages': {},
    'react/jsx-runtime': {},
  });
  let resolveCurrent: ((screen: Screen) => void) | undefined;
  const { controller } = useMapMarkerMotion({ current: {
    coordinateToScreen(point: Coordinates) {
      // 지도 래퍼는 요청 ID 없이 현재 응답 콜백 하나만 유지한다.
      resolveCurrent?.({ isValid: false, screenX: 0, screenY: 0 });
      return new Promise<Screen>(resolve => {
        resolveCurrent = resolve;
        queueMicrotask(() => {
          resolveCurrent?.({ isValid: true, screenX: point.latitude, screenY: point.longitude });
          resolveCurrent = undefined;
        });
      });
    },
  } });
  const previous = controller.project({ latitude: 130, longitude: 410 });
  const next = controller.project({ latitude: 320, longitude: 160 });
  const actual = await Promise.all([previous, next]);
  assert.deepEqual(actual.map(point => point && { ...point }), [{ x: 130, y: 410 }, { x: 320, y: 160 }]);

});

test('정·역방향에 한 프레임 크기의 창으로 정적 이미지 한 장만 표시한다', () => {
  type Element = { type: string; props: Record<string, any> };
  const jsx = (type: string, props: Record<string, unknown>): Element => ({ type, props });
  const frames: (() => void)[] = [];
  const nextFrame = () => frames.shift()!();
  const { MarkerMotionSprite } = loadModule<{
    MarkerMotionSprite: (props: { motion: unknown }) => Element;
  }>('components/map/MarkerMotion.tsx', {
    react: {
      createContext() {},
      useRef: (value: unknown) => ({ current: value }),
      useState: (value: unknown) => [value, () => {}],
      useEffect() {},
    },
    'react-native': { StyleSheet: { absoluteFill: {} }, View: 'View' },
    '@gorhom/portal': { Portal: 'Portal' },
    'react-native-reanimated': {
      __esModule: true,
      default: { Image: 'Image' },
      useAnimatedStyle: (calculate: () => unknown) => calculate(),
      useSharedValue: (value: number) => ({ value }),
      withTiming: () => 1,
      Easing: { inOut: () => null },
      ReduceMotion: { System: true },
    },
    '@/constants/markerMorphImages': {
      MARKER_MORPH_FRAME: { width: 48, height: 64, x: 24, y: 36, count: 9 },
      MARKER_MORPH_IMAGES: { '1:2:38': { source: 4, opacity: 1 } },
    },
    'react/jsx-runtime': { jsx, jsxs: jsx },
  }, {
    requestAnimationFrame: (callback: () => void) => frames.push(callback),
  });
  const first = { source: 1, width: 30, height: 30, anchor: { x: 0.5, y: 0.5 } };
  const last = { source: 2, width: 38, height: 44, anchor: { x: 0.5, y: 1 - 15 / 44 } };
  for (const [from, to] of [[first, last], [last, first]]) {
    let errors = 0;
    let starts = 0;
    const layer = MarkerMotionSprite({
      motion: {
        hostName: 'map', point: { x: 150, y: 300 }, from, to, reverse: from === last,
        onBegin: () => { starts++; }, onError: () => { errors++; },
      },
    }).props.children as Element;
    assert.equal(layer.props.style.overflow, 'hidden');
    assert.equal(layer.props.style.width, 48);
    const image = layer.props.children as Element;
    assert.equal(image.type, 'Image');
    assert.equal(image.props.source, 4);
    assert.equal(image.props.fadeDuration, 0);
    const initialOffset = image.props.style.at(-1).transform[0].translateX;
    assert.equal(Math.abs(initialOffset), from === first ? 0 : 384);

    image.props.onLoad({ nativeEvent: { source: { width: 1, height: 1 } } });
    assert.equal(starts, 0);
    assert.equal(errors, 1);

    const ready = MarkerMotionSprite({
      motion: {
        hostName: 'map', point: { x: 150, y: 300 }, from, to, reverse: from === last,
        onBegin: () => { starts++; }, onError: () => { errors++; },
      },
    }).props.children.props.children as Element;
    ready.props.onLoad({ nativeEvent: { source: { width: 432, height: 64 } } });
    assert.equal(starts, 1);
    nextFrame();
    nextFrame();
  }
});
