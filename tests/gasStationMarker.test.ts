import assert from 'node:assert/strict';
import test from 'node:test';
import type GasStationMarker from '../components/map/GasStationMarker';
import { loadModule } from './helpers/loadModule';

const DURATION = 140;
const station = { id: 'station', name: '주유소', brand: 'SK에너지', price: 1599, distance: 1,
  latitude: 37.5, longitude: 127, isSelf: false };

function fixture(reduceMotion = false, native = false) {
  const anchor = { current: 0 };
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  let step: number | undefined;
  let previousTarget: number | undefined;
  let cleanup: void | (() => void);
  const jsx = (type: string, props: Record<string, unknown>) => ({ type, props });
  const { default: render } = loadModule<{ default: (props: Parameters<typeof GasStationMarker>[0]) => {
    props: { width: number; height: number; anchor: { x: number; y: number };
      zIndex: number; isForceShowIcon: boolean; children: object; swell?: { scale: number; duration: number } };
  } }>('components/map/GasStationMarker.tsx', {
    react: {
      useRef(value: number) { if (step === undefined) anchor.current = value; return anchor; },
      useState(value: number) { step ??= value; return [step, (next: number) => { step = next; }]; },
      useEffect(effect: () => void | (() => void), [target]: [number]) {
        if (previousTarget === target) return;
        previousTarget = target;
        cleanup?.();
        cleanup = effect();
      },
    },
    'react-native': { useWindowDimensions: () => ({ fontScale: 1 }), View: 'View', Text: 'Text', StyleSheet: { create: (style: unknown) => style } },
    'react-native-reanimated': { useReducedMotion: () => reduceMotion },
    '@mj-studio/react-native-naver-map': { NaverMapMarkerOverlay: 'Marker' },
    '@/lib/api/gasStations': { BRAND_BADGES: { SK에너지: { label: 'SK', color: 'red' } } },
    '@/modules/kakao-navi': { supportsKakaoNaviFeature: (name: string) => native && name === 'map_marker_motion' },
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

test('가격 캡슐 캡처와 기준점을 유지하면서 최대 여섯 단계로 12% 커진다', () => {
  const { draw, tick, frames } = fixture();
  const idle = draw(false);
  const selected = draw(true);
  assert.equal(selected.width, idle.width);
  assert.equal(selected.height, idle.height);
  assert.deepEqual(selected.anchor, idle.anchor);
  assert.deepEqual(selected.children, idle.children);
  assert.ok(selected.zIndex > idle.zIndex && selected.isForceShowIcon);
  const widths = new Set<number>();
  for (let time = 0; time <= DURATION; time += 5) {
    tick(time);
    const marker = draw(true);
    assert.deepEqual(marker.children, idle.children);
    assert.deepEqual(marker.anchor, idle.anchor);
    widths.add(marker.width);
  }
  assert.equal(widths.size, 7);
  assert.equal(draw(true).width, idle.width * 1.12);
  assert.equal(draw(true).height, idle.height * 1.12);
  assert.equal(frames.size, 0);

  draw(false);
  tick(200);
  tick(200 + DURATION / 2);
  const halfway = draw(false).width;
  assert.ok(halfway > idle.width && halfway < idle.width * 1.12);
  assert.equal(draw(true).width, halfway);
  tick(280);
  tick(280 + DURATION);
  assert.equal(draw(true).width, idle.width * 1.12);
  draw(false);
  tick(450);
  tick(450 + DURATION);
  assert.equal(draw(false).width, idle.width);
  assert.equal(frames.size, 0);
});

test('새 Android 바이너리에는 목표 크기만 보내고 JS는 단계를 그리지 않는다', () => {
  const { draw, frames } = fixture(false, true);
  const idle = draw(false);
  const selected = draw(true);
  assert.deepEqual([selected.width, selected.height], [idle.width, idle.height], '캡처 크기는 그대로다');
  assert.deepEqual({ ...idle.swell }, { scale: 1, duration: DURATION });
  assert.deepEqual({ ...selected.swell }, { scale: 1.12, duration: DURATION });
  assert.equal(frames.size, 0);
  assert.equal(fixture(true, true).draw(true).swell?.duration, 0);
  assert.equal(fixture().draw(true).swell, undefined);
});

test('동작 줄이기는 한 번에 확대하고 최저가의 우선순위를 유지한다', () => {
  const { draw, tick, frames } = fixture(true);
  const idle = draw(false, true);
  draw(true, true);
  tick(0);
  const selected = draw(true, true);
  assert.ok(idle.isForceShowIcon);
  assert.equal(selected.width, idle.width * 1.12);
  assert.equal(selected.height, idle.height * 1.12);
  assert.deepEqual(selected.children, idle.children);
  assert.equal(frames.size, 0);
});

test('캔버스는 캡슐에 맞춰 이웃을 가리는 투명 여백이 작고, 글자가 커지면 함께 커진다', () => {
  const { gasMarkerSize } = loadModule<{ gasMarkerSize: (label: string | undefined, price: number, cheapest: boolean, fontScale: number) =>
    { width: number; height: number } }>('components/map/GasStationMarker.tsx', {
    react: {}, 'react/jsx-runtime': {}, 'react-native-reanimated': {}, '@mj-studio/react-native-naver-map': {},
    'react-native': { StyleSheet: { create: (style: unknown) => style } },
    '@/lib/api/gasStations': { BRAND_BADGES: {} }, './MarkerMotion': { MARKER_TRANSITION_MS: DURATION },
    '@/components/ui/AppText': {}, '@/modules/kakao-navi': { supportsKakaoNaviFeature: () => false },
  });
  // Pretendard에서 잰 캡슐의 실제 폭: 브랜드 글자 + 가격 글자 + 안쪽 여백 34 + 테두리 3.
  for (const [label, price, cheapest, actual] of [
    ['GS', 1659, false, 84], ['S-OIL', 1712, false, 98], ['알뜰', 2000, false, 94], ['SK', 1650, true, 110], [undefined, 1712, false, 53],
  ] as const) {
    const { width, height } = gasMarkerSize(label, price, cheapest, 1);
    assert.ok(width >= actual + 2 && width <= actual + 14, `${label} ${width}`);
    assert.equal(height, 33);
    const large = gasMarkerSize(label, price, cheapest, 2);
    assert.ok(large.width > width && large.height >= 48);
  }
});
