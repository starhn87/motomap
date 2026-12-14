import assert from 'node:assert/strict';
import test from 'node:test';
import type GasStationMarker from '../components/map/GasStationMarker';
import { loadModule } from './helpers/loadModule';

const DURATION = 140;
const station = { id: 'station', name: '주유소', brand: 'SK에너지', price: 1599, distance: 1,
  latitude: 37.5, longitude: 127, isSelf: false };

function fixture(reduceMotion = false) {
  const anchor = { current: 0 };
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  let alpha: number | undefined;
  let previousTarget: number | undefined;
  let cleanup: void | (() => void);
  const jsx = (type: string, props: Record<string, unknown>) => ({ type, props });
  const { default: render } = loadModule<{ default: (props: Parameters<typeof GasStationMarker>[0]) => {
    props: { width: number; height: number; anchor: { x: number; y: number }; alpha: number;
      zIndex: number; isForceShowIcon: boolean; children: object };
  } }>('components/map/GasStationMarker.tsx', {
    react: {
      useRef(value: number) { if (alpha === undefined) anchor.current = value; return anchor; },
      useState(value: number) { alpha ??= value; return [alpha, (next: number) => { alpha = next; }]; },
      useEffect(effect: () => void | (() => void), [target]: [number]) {
        if (previousTarget === target) return;
        previousTarget = target;
        cleanup?.();
        cleanup = effect();
      },
    },
    'react-native': { View: 'View', Text: 'Text', StyleSheet: { create: (style: unknown) => style } },
    'react-native-reanimated': { useReducedMotion: () => reduceMotion },
    '@mj-studio/react-native-naver-map': { NaverMapMarkerOverlay: 'Marker' },
    '@/lib/api/gasStations': { BRAND_BADGES: { SK에너지: { label: 'SK', color: 'red' } } },
    './MarkerMotion': { MARKER_TRANSITION_MS: DURATION },
    'react/jsx-runtime': { jsx, jsxs: jsx },
  }, {
    requestAnimationFrame(callback: FrameRequestCallback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame(id: number) { frames.delete(id); },
  });

  return {
    draw: (isSelected: boolean, isCheapest = false) => render({ station, isSelected, isCheapest, rank: 3, onTap() {} }).props,
    tick(time: number) {
      const pending = [...frames.values()];
      frames.clear();
      pending.forEach(callback => callback(time));
    },
    frames,
  };
}

test('선택·해제 중 같은 크기와 기준점에서 가격 캡슐 강조만 부드럽게 바뀐다', () => {
  const { draw, tick, frames } = fixture();
  const idle = draw(false);
  const selected = draw(true);
  assert.equal(selected.width, idle.width);
  assert.equal(selected.height, idle.height);
  assert.deepEqual(selected.anchor, idle.anchor);
  assert.deepEqual(selected.children, idle.children);
  assert.ok(selected.zIndex > idle.zIndex && selected.isForceShowIcon);
  assert.equal(selected.alpha, idle.alpha);
  tick(0);
  tick(DURATION / 2);
  const halfway = draw(true).alpha;
  assert.ok(halfway > idle.alpha && halfway < 1);

  // 빠르게 닫아도 현재 프레임에서 뒤집히고, 완전히 선택했을 때는 선명하게 남는다.
  assert.equal(draw(false).alpha, halfway);
  tick(DURATION / 2);
  tick(DURATION);
  assert.ok(draw(false).alpha < halfway && draw(false).alpha > idle.alpha);
  tick(DURATION * 1.5);
  assert.equal(draw(false).alpha, idle.alpha);
  draw(true);
  tick(DURATION * 2);
  tick(DURATION * 3);
  assert.equal(draw(true).alpha, 1);
  assert.equal(frames.size, 0);
});

test('동작 줄이기는 캡슐을 바로 강조하고 최저가의 우선순위를 유지한다', () => {
  const { draw, frames } = fixture(true);
  const idle = draw(false, true);
  draw(true, true);
  const selected = draw(true, true);
  assert.ok(idle.isForceShowIcon);
  assert.equal(selected.alpha, 1);
  assert.equal(selected.height, idle.height);
  assert.equal(selected.width, idle.width);
  assert.equal(frames.size, 0);
});
