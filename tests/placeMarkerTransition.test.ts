import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

function setup({ reduceMotion = false, project = true } = {}) {
  const jsx = (type: string, props: Record<string, unknown>) => ({ type, props });
  const frames = new Map<number, () => void>();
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
    'react-native-reanimated': { useReducedMotion: () => reduceMotion },
    './MarkerMotion': {
      MarkerMotionContext: {},
      markerGlyph: (marker: unknown) => marker,
      MarkerMotionSprite: 'MotionSprite',
    },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  }, {
    setTimeout: (callback: () => void) => { timer.set(++frameId, callback); return frameId; },
    clearTimeout: (id: number) => timer.delete(id),
    requestAnimationFrame: (callback: () => void) => { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });

  const point = { latitude: 37, longitude: 127 };
  const circle = { ...point, image: 1, width: 30, height: 30, caption: { text: '장소', textSize: 12 } };
  const pin = { ...point, image: 2, width: 38, height: 44, caption: circle.caption };
  function renderInstance(element: any) {
    for (let i = 0; i < 8; i++) {
      cursor = 0;
      dirty = false;
      const tree = element.type(element.props);
      while (changes.length) changes.shift()!();
      if (!dirty) {
        const [marker, sprite] = tree.props.children;
        return { marker, sprite: sprite?.props.motion };
      }
    }
    throw new Error('마커 상태가 안정되지 않음');
  }

  return {
    render: (selected: boolean) => renderInstance(render({ circle, pin, selected })),
    poi: (selected: boolean) => renderInstance(SelectedPoiMarker({ marker: selected ? pin : null })),
    frame() {
      const pending = Array.from(frames.values());
      frames.clear();
      pending.forEach(run => run());
    },
    async projected() { completeProjection({ x: 100, y: 150 }); await Promise.resolve(); },
    cameraChanged: () => watchers.forEach(stop => stop()),
    projectionCount: () => projectionCount,
    frames,
  };
}

test('두 이미지가 겹치는 동안 지도 마커를 한 번만 교체하고 네이티브 불투명도는 그대로 둔다', async () => {
  const f = setup();
  assert.equal(f.render(false).marker.props.image, 1);
  assert.equal(f.render(true).marker.props.image, 1);
  await f.projected();
  const pending = f.render(true);
  assert.equal(pending.marker.props.image, 1);
  assert.equal(pending.marker.props.alpha, undefined);
  assert.equal(pending.sprite.from.image, 1);
  assert.equal(pending.sprite.to.image, 2);

  pending.sprite.onSwap();
  const during = f.render(true);
  assert.equal(during.marker.type, pending.marker.type);
  assert.equal(during.marker.props.image, 2);
  assert.equal(during.marker.props.alpha, undefined);
  during.sprite.onFinish();
  assert.equal(f.render(true).marker.props.alpha, undefined);
  f.frame();
  assert.ok(f.render(true).sprite);
  f.frame();
  assert.equal(f.render(true).sprite, undefined);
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
  sprite.onSwap();
  sprite.onFinish();
  assert.equal(f.render(false).marker.props.image, 1);
  assert.equal(f.render(false).sprite, undefined);
  assert.equal(f.frames.size, 0);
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
