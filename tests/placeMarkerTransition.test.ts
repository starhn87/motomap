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
  const { default: render } = loadModule<{ default: (props: unknown) => any }>('components/map/PlaceMarkerTransition.tsx', {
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
  return {
    render: (selected: boolean) => render({ circle, pin, selected }).props.children
      .filter(Boolean).map((marker: any) => marker.props),
    frame(time: number) {
      const pending = Array.from(frames.values());
      frames.clear();
      pending.forEach(run => run(time));
    },
    frames,
  };
}

test('원과 핀은 정적 텍스처를 유지하고 선택과 빠른 해제에서 중간 진행도를 이어간다', () => {
  const f = setup();
  assert.equal(f.render(false)[0].image, 'circle');
  f.render(true);
  f.frame(0);
  f.frame(75);
  const [circle, pin] = f.render(true);
  assert.equal(circle.alpha, 0.5);
  assert.equal(pin.alpha, 0.5);
  assert.equal(circle.caption.text, '');
  assert.equal(pin.caption.text, '장소');
  assert.equal(circle.width, 30);
  assert.equal(pin.height, 44);
  assert(pin.anchor.y > 0.73 && pin.anchor.y < 1);

  const reversing = f.render(false);
  assert.equal(reversing[1].alpha, 0.5);
  assert.equal(f.frames.size, 1);
  f.frame(80);
  f.frame(155);
  assert.equal(f.render(false)[1].alpha, 0.25);
  f.frame(230);
  const settled = f.render(false);
  assert.equal(settled.length, 1);
  assert.equal(settled[0].alpha, 1);
  assert.equal(f.frames.size, 0);
});

test('동작 줄이기일 때는 한 모양만 바로 표시한다', () => {
  const f = setup(true);
  assert.equal(f.render(false)[0].image, 'circle');
  const selected = f.render(true);
  assert.equal(selected.length, 1);
  assert.equal(selected[0].image, 'pin');
  assert.equal(selected[0].anchor.y, 1);
  assert.equal(f.frames.size, 0);
});
