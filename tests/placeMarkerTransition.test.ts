import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

function setup(reduceMotion = false) {
  const jsx = (type: string, props: Record<string, unknown>) => ({ type, props });
  const frames = new Map<number, (time: number) => void>();
  let progress: number | undefined;
  let ref: { current: number } | undefined;
  let dependencies: unknown[] | undefined;
  let cleanup: (() => void) | undefined;
  let frameId = 0;
  const { default: render, SelectedPoiMarker } = loadModule<{ default: (props: unknown) => any; SelectedPoiMarker: (props: unknown) => any }>('components/map/PlaceMarkerTransition.tsx', {
    react: {
      useState(initial: number) {
        progress ??= initial;
        return [progress, (next: number) => { progress = next; }];
      },
      useRef: (initial: number) => ref ??= { current: initial },
      useLayoutEffect(effect: () => (() => void) | undefined, next: unknown[]) {
        if (dependencies?.every((value, index) => value === next[index])) return;
        cleanup?.();
        dependencies = next;
        cleanup = effect();
      },
    },
    '@mj-studio/react-native-naver-map': { NaverMapMarkerOverlay: 'Marker' },
    'react-native-reanimated': { useReducedMotion: () => reduceMotion },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
  }, {
    requestAnimationFrame: (callback: (time: number) => void) => {
      frames.set(++frameId, callback);
      return frameId;
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  });
  const circle = { image: 'circle', width: 30, height: 30, caption: { text: '장소', textSize: 12 } };
  const pin = { image: 'pin', width: 38, height: 44, caption: circle.caption };
  return { render: (selected: boolean) => render({ circle, pin, selected }), SelectedPoiMarker, frames };
}

test('선택과 해제에서 같은 네이티브 마커의 정적 모양을 한 번만 바꾼다', () => {
  const f = setup();
  const circle = f.render(false);
  const pin = f.render(true);
  const restored = f.render(false);

  assert.equal(circle.type, 'Marker');
  assert.equal(pin.type, circle.type);
  assert.equal(restored.type, circle.type);
  assert.equal(circle.props.image, 'circle');
  assert.equal(pin.props.image, 'pin');
  assert.equal(restored.props.image, circle.props.image);
  assert.deepEqual({ ...pin.props.anchor }, { x: 0.5, y: 1 });
  assert.equal(pin.props.caption.text, '장소');
  assert.equal(circle.props.alpha, undefined);
  assert.equal(pin.props.alpha, undefined);
  assert.equal(f.frames.size, 0);
});

test('기본 POI 선택 핀은 즉시 표시하고 해제하면 남기지 않는다', () => {
  const f = setup();
  const pin = f.SelectedPoiMarker({ marker: { image: 'pin', latitude: 37, longitude: 127 } });
  assert.equal(pin.type, 'Marker');
  assert.deepEqual({ ...pin.props.anchor }, { x: 0.5, y: 1 });
  assert.equal(f.SelectedPoiMarker({ marker: null }), null);
  assert.equal(f.frames.size, 0);
});
