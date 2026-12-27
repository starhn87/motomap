import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

const CONTENT = 3;
const HANDLE = 2;
const [LOW, MIDDLE, HIGH] = [700, 400, 120];

type Handler = (source: number, event: { translationY: number; absoluteY: number; velocityY: number }) => void;
type Handlers = Record<'handleOnStart' | 'handleOnChange' | 'handleOnEnd', Handler>;

/** 목록이 scrolled만큼 내려간 시트를 끌고, 놓은 뒤 향하는 위치를 돌려준다. 이동하지 않으면 놓은 위치다. */
function drag(from: number, translationY: number, scrolled: number, source = CONTENT) {
  const position = { value: from };
  let destination: number | undefined;
  const state = (value: object) => ({ get: () => value });
  const { useGestureEventsHandlersDefault } = loadModule<{ useGestureEventsHandlersDefault: () => Handlers }>(
    'node_modules/@gorhom/bottom-sheet/src/hooks/useGestureEventsHandlersDefault.tsx', {
      react: { useCallback: (fn: unknown) => fn },
      'react-native': { Keyboard: { dismiss() {} }, Platform: { OS: 'android' } },
      'react-native-reanimated': { runOnJS: (fn: unknown) => fn, useSharedValue: (value: unknown) => ({ value }) },
      '../constants': {
        ANIMATION_SOURCE: { GESTURE: 2 }, GESTURE_SOURCE: { CONTENT, HANDLE },
        KEYBOARD_STATUS: { UNDETERMINED: 0, SHOWN: 1, HIDDEN: 2 },
        SCROLLABLE_TYPE: { UNDETERMINED: 0, VIEW: 1, FLATLIST: 2 },
      },
      '../utilities/clamp': { clamp: (value: number, min: number, max: number) => Math.min(Math.max(value, min), max) },
      '../utilities/snapPoint': {
        snapPoint: (value: number, velocity: number, points: number[]) => {
          const target = value + 0.2 * velocity;
          return points.reduce((best, point) => (Math.abs(point - target) < Math.abs(best - target) ? point : best));
        },
      },
      './useBottomSheetInternal': {
        useBottomSheetInternal: () => ({
          animatedPosition: position,
          animatedDetentsState: state({ highestDetentPosition: HIGH, detents: [LOW, MIDDLE, HIGH], closedDetentPosition: 800 }),
          animatedKeyboardState: state({ status: 0 }),
          animatedScrollableState: state({ contentOffsetY: scrolled, refreshable: false, type: 2 }),
          animatedLayoutState: state({ containerHeight: 800, window: { height: 800 } }),
          isInTemporaryPosition: { value: false },
          enableOverDrag: false, enablePanDownToClose: false, overDragResistanceFactor: 2.5,
          animateToPosition: (to: number) => { destination = to; }, stopAnimation() {},
        }),
      },
    });
  const handlers = useGestureEventsHandlersDefault();
  const event = { translationY, absoluteY: 500, velocityY: 0 };
  handlers.handleOnStart(source, event);
  handlers.handleOnChange(source, event);
  const dragged = position.value;
  handlers.handleOnEnd(source, event);
  return { dragged, settled: destination ?? position.value };
}

test('목록을 내려 본 뒤에도 중간 높이에서 줄을 끌면 손가락을 따라간 쪽에 멈춘다', () => {
  assert.deepEqual(drag(MIDDLE, 200, 520), { dragged: 600, settled: LOW });
  assert.deepEqual(drag(MIDDLE, -200, 520), { dragged: 200, settled: HIGH });
  assert.equal(drag(MIDDLE, 60, 520).settled, MIDDLE);
});

test('다 펼친 채 목록을 스크롤하면 시트는 그대로이고, 목록 맨 위와 손잡이에서는 내려간다', () => {
  assert.deepEqual(drag(HIGH, 200, 520), { dragged: HIGH, settled: HIGH });
  assert.equal(drag(HIGH, 200, 0).settled, MIDDLE);
  assert.equal(drag(HIGH, 200, 520, HANDLE).settled, MIDDLE);
});
