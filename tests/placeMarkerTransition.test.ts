import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

function setup({ reduceMotion = false, project = true } = {}) {
  const jsx = (type: string, props: Record<string, unknown>) => ({ type, props });
  const changes: (() => void)[] = [];
  const values: unknown[] = [];
  const watchers = new Set<() => void>();
  const timer = new Map<number, () => void>();
  let cursor = 0;
  let dirty = false;
  let dependencies: unknown[] | undefined;
  let cleanup: (() => void) | undefined;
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
        if (dependencies?.every((value, index) => value === next[index])) return;
        changes.push(() => {
          cleanup?.();
          dependencies = next;
          cleanup = effect();
        });
      },
    },
    '@mj-studio/react-native-naver-map': { NaverMapMarkerOverlay: 'Marker' },
    'react-native': { Platform: { OS: 'android' } },
    '@/assets/images/markers/blank.png': 3,
    'react-native-reanimated': { useReducedMotion: () => reduceMotion },
    './MarkerMotion': {
      MarkerMotionContext: {},
      markerGlyph: (marker: unknown) => marker,
      MarkerMotionSprite: 'MotionSprite',
      PoiMarkerSprite: 'PoiSprite',
    },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  }, {
    setTimeout: (callback: () => void) => { timer.set(++frameId, callback); return frameId; },
    clearTimeout: (id: number) => timer.delete(id),
  });

  const point = { latitude: 37, longitude: 127 };
  const circle = { ...point, image: 1, width: 30, height: 30, anchor: { x: 0.5, y: 0.5 },
    caption: { text: '장소', textSize: 12, minZoom: 8, offset: 3 } };
  const pin = { ...point, image: 2, width: 38, height: 44, caption: { text: '장소', textSize: 13 } };
  function renderInstance(element: any) {
    for (let i = 0; i < 8; i++) {
      cursor = 0;
      dirty = false;
      const tree = element.type(element.props);
      while (changes.length) changes.shift()!();
      if (!dirty) {
        const [marker, sprite] = tree.props.children;
        return { marker, sprite: sprite?.props.motion ?? sprite?.props };
      }
    }
    throw new Error('마커 상태가 안정되지 않음');
  }

  return {
    render: (selected: boolean) => renderInstance(render({ circle, pin, selected })),
    poi: (selected: boolean) => renderInstance({ type: SelectedPoiMarker,
      props: { marker: selected ? { ...pin, source: pin.image, caption: undefined } : null } }),
    settle() { Array.from(timer.values()).at(-1)?.(); },
    async projected() { completeProjection({ x: 100, y: 150 }); await Promise.resolve(); },
    cameraChanged: () => watchers.forEach(stop => stop()),
    projectionCount: () => projectionCount,
    timer,
  };
}

test('모션이 준비되면 지도에는 캡션만 남기고 정적 아이콘을 한 장만 보여 준다', async () => {
  const f = setup();
  const resting = f.render(false).marker.props;
  assert.equal(resting.image, 1);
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
  const { MarkerMotionSprite } = loadModule<{
    MarkerMotionSprite: (props: { motion: unknown }) => Element;
  }>('components/map/MarkerMotion.tsx', {
    react: {
      createContext() {},
      useRef: (value: unknown) => ({ current: value }),
      useEffect() {},
    },
    'react-native': { StyleSheet: { absoluteFill: {} }, View: 'View' },
    '@gorhom/portal': { Portal: 'Portal' },
    'react-native-reanimated': {
      __esModule: true,
      default: { Image: 'Image' },
      useAnimatedStyle: (calculate: () => unknown) => calculate(),
      useSharedValue: (value: number) => ({ value }),
    },
    '@/constants/markerMorphImages': {
      MARKER_MORPH_FRAME: { width: 48, height: 64, x: 24, y: 36, count: 9 },
      MARKER_MORPH_IMAGES: { '1:2:38': { source: 4, opacity: 1 } },
    },
    'react/jsx-runtime': { jsx, jsxs: jsx },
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
  }
});
