import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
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

type ScrollHandlers = Record<'handleOnScroll' | 'handleOnBeginDrag' | 'handleOnEndDrag' | 'handleOnMomentumEnd',
  (event: { contentOffset: { y: number } }, context: object) => void>;

/** iOS 스크롤 뷰처럼 최대 위치는 float32로 자르고, 실제 위치는 1/3pt로 반올림하며, scrollTo 안에서 이벤트를 바로 다시 보낸다. */
function lockedScrollable(contentHeight: number, viewportHeight: number) {
  const max = Math.fround(contentHeight) - viewportHeight;
  const pixel = (y: number) => Math.round(y * 3) / 3;
  const view = { y: pixel(max), scrolls: 0 };
  const context = {};
  const contentOffset = { value: 0 };
  const event = () => ({ contentOffset: { y: view.y } });
  const { useScrollEventsHandlersDefault } = loadModule<{
    useScrollEventsHandlersDefault: (ref: object, offset: object) => ScrollHandlers;
  }>('node_modules/@gorhom/bottom-sheet/src/hooks/useScrollEventsHandlersDefault.ts', {
    react: { useCallback: (fn: unknown) => fn },
    'react-native-gesture-handler': { State: { ACTIVE: 4 } },
    'react-native-reanimated': {
      scrollTo: (_ref: object, _x: number, y: number) => {
        const target = Math.min(y, max);
        if (view.y === target) return;
        view.scrolls++;
        view.y = pixel(target);
        handlers.handleOnScroll(event(), context);
        handlers.handleOnMomentumEnd(event(), context);
      },
    },
    '../constants': {
      ANIMATION_STATUS: { RUNNING: 1 }, SCROLLABLE_STATUS: { LOCKED: 0, UNLOCKED: 1 }, SHEET_STATE: { OPENED: 1, EXTENDED: 2, FILL_PARENT: 4 },
    },
    './useBottomSheetInternal': {
      useBottomSheetInternal: () => ({
        animatedSheetState: { value: 1 }, animatedScrollableStatus: { value: 0 }, animatedHandleGestureState: { value: 0 },
        animatedScrollableState: { set() {} }, animatedAnimationState: { get: () => ({ status: 0 }) },
      }),
    },
  });
  const handlers = useScrollEventsHandlersDefault({}, contentOffset);
  return { handlers, view, context, contentOffset, event };
}

// 1196⅔는 float32에서 작아져 반올림한 위치가 최대 위치를 넘고, 1196⅓은 커져서 넘지 않는다.
for (const contentHeight of [1196 + 2 / 3, 1196 + 1 / 3]) {
  test(`목록 끝까지 내린 뒤 중간 높이에서 끌어도 위치 되돌리기가 스스로를 다시 부르지 않는다 (${contentHeight.toFixed(2)})`, () => {
    for (const release of ['handleOnEndDrag', 'handleOnMomentumEnd'] as const) {
      const { handlers, view, context, contentOffset, event } = lockedScrollable(contentHeight, 846);
      const end = view.y;
      handlers.handleOnBeginDrag(event(), context);
      for (const dragged of [end - 12, end + 5, end - 40]) {
        view.y = dragged;
        view.scrolls = 0;
        handlers.handleOnScroll(event(), context);
        assert.equal(view.y, end);
        assert.equal(view.scrolls, 1);
        assert.ok(Math.abs(contentOffset.value - end) < 0.01);
      }
      view.y = end - 12;
      handlers[release](event(), context);
      assert.equal(view.y, end);
    }
  });
}

/** 시트 본체의 위치 계산만 떼어 실행한다. 높이가 800에서 containerHeight로 바뀐 순간이며, keyboardHidden이면 키보드도 함께 닫힌다. */
function resizeWhile(nextIndex: number, containerHeight: number, keyboardHidden = true) {
  const source = readFileSync(new URL('../node_modules/@gorhom/bottom-sheet/src/components/bottomSheet/BottomSheet.tsx', import.meta.url), 'utf8');
  const part = (name: string) => {
    const start = source.indexOf(`const ${name} = useCallback(`);
    assert.ok(start > 0, name);
    return source.slice(start, source.indexOf('\n    );\n', start) + 7);
  };
  const value = <T>(initial: T) => ({ value: initial, get() { return this.value; },
    set(next: T | ((state: T) => T)) { this.value = typeof next === 'function' ? (next as (state: T) => T)(this.value) : next; } });
  const events: string[] = [];
  const position = value(600);
  const currentIndex = value(1);
  const scope: Record<string, unknown> = {
    __DEV__: false, INITIAL_VALUE: -999, ANIMATION_STATUS: { RUNNING: 1, STOPPED: 2 }, ANIMATION_SOURCE: { NONE: 0, USER: 3, KEYBOARD: 4, SNAP_POINT_CHANGE: 5 },
    KEYBOARD_STATUS: { UNDETERMINED: 0, SHOWN: 1, HIDDEN: 2 }, KEYBOARD_BLUR_BEHAVIOR: { restore: 'restore' }, State: { ACTIVE: 4 },
    KEYBOARD_BEHAVIOR: { extend: 'extend', fillParent: 'fillParent', interactive: 'interactive' }, Platform: { OS: 'android' },
    keyboardBehavior: 'extend', keyboardBlurBehavior: 'restore', android_keyboardInputMode: 'adjustResize', _providedIndex: -1,
    animatedKeyboardState: value({ status: keyboardHidden ? 2 : 0, heightWithinContainer: 0 }),
    animatedContentGestureState: value(0), animatedHandleGestureState: value(0),
    useCallback: (fn: unknown) => fn, runOnJS: (fn: unknown) => fn, cancelAnimation() {},
    animatedPosition: position, animatedCurrentIndex: currentIndex, animatedIndex: value(1), reduceMotion: false, animateOnMount: false,
    animatedAnimationState: value({ status: 1, source: 3, nextIndex, nextPosition: nextIndex === -1 ? 800 : 120 }),
    animatedDetentsState: value({ detents: [containerHeight - 100, containerHeight / 2, 120], closedDetentPosition: containerHeight, highestDetentPosition: 120 }),
    animatedContainerHeightDidChange: value(true), didAnimateOnMount: value(true), isLayoutCalculated: value(true),
    isInTemporaryPosition: value(false),
    animateToPosition: (to: number) => { events.push(`animate ${to}`); },
    handleOnChange: (index: number) => { events.push(`change ${index}`); }, handleOnClose: () => { events.push('close'); },
  };
  const { outputText } = ts.transpileModule(
    `${['stopAnimation', 'setToPosition', 'getEvaluatedPosition', 'evaluatePosition'].map(part).join('\n')}\nevaluatePosition(${keyboardHidden ? 4 : 5});`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
  new Function(...Object.keys(scope), outputText)(...Object.values(scope));
  return { events, position: position.value, index: currentIndex.value };
}

test('닫히는 도중 키보드와 화면 높이가 함께 바뀌면 바로 닫고 닫힘을 한 번 알린다', () => {
  assert.deepEqual(resizeWhile(-1, 900), { events: ['change -1', 'close'], position: 900, index: -1 });
});

test('닫히는 도중 높이가 그대로면 애니메이션이 끝날 때 알리도록 둔다', () => {
  assert.deepEqual(resizeWhile(-1, 800), { events: [], position: 600, index: 1 });
});

test('펼치는 도중 높이가 바뀌면 닫힘으로 보지 않는다', () => {
  assert.deepEqual(resizeWhile(2, 900), { events: ['animate 120'], position: 600, index: 1 });
});

test('닫히는 도중 화면 높이만 바뀌면 하던 애니메이션을 그대로 둔다', () => {
  assert.deepEqual(resizeWhile(-1, 900, false), { events: [], position: 600, index: 1 });
});
