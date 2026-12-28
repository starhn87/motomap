import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { transformSync } from 'esbuild';

const { code } = transformSync(
  readFileSync(new URL('../lib/searchResultsSheetGestures.ts', import.meta.url), 'utf8'),
  { loader: 'ts', format: 'cjs' },
);

const CONTENT = 3;
const HANDLE = 2;
const GESTURE = 2;
const LOW = 786;
const MIDDLE = 481;
const HIGH = 168;
const LIBRARY = 'library';

type Pan = { translationX: number; translationY: number; velocityX: number; velocityY: number };
type Options = { from: number; source?: number; detents?: number[]; offset?: number; temporary?: boolean; x?: number; vx?: number; end?: number };

/** 손가락이 path의 이동 거리를 차례로 지나 velocity로 놓였을 때 가는 높이. 라이브러리에 맡기면 LIBRARY, 그대로면 null. */
function drag(path: number[], velocityY: number, options: Options) {
  const { from, source = CONTENT, detents = [LOW, MIDDLE, HIGH], offset = 0, temporary = false, x = 0, vx = 0, end = path.at(-1)! } = options;
  const animatedPosition = { value: from };
  let settled: number | string | null = null;
  const dependencies: Record<string, unknown> = {
    react: { useCallback: (fn: unknown) => fn },
    'react-native-reanimated': { useSharedValue: (value: unknown) => ({ value }) },
    '@gorhom/bottom-sheet': {
      ANIMATION_SOURCE: { GESTURE },
      GESTURE_SOURCE: { CONTENT, HANDLE },
      useBottomSheetInternal: () => ({
        animatedPosition,
        animatedDetentsState: { get: () => ({ detents, highestDetentPosition: detents.at(-1) }) },
        animatedScrollableState: { get: () => ({ contentOffsetY: offset }) },
        isInTemporaryPosition: { value: temporary },
        animateToPosition: (position: number, animationSource: number, velocity: number) => {
          assert.equal(animationSource, GESTURE);
          assert.equal(velocity, velocityY / 2);
          settled = position;
        },
      }),
      useGestureEventsHandlersDefault: () => ({
        handleOnStart() {},
        handleOnChange(_source: number, { translationY }: Pan) {
          animatedPosition.value = Math.min(detents[0], Math.max(detents.at(-1)!, from + translationY));
        },
        handleOnEnd: () => { settled = LIBRARY; },
      }),
    },
  };
  type Handler = (source: number, payload: Pan) => void;
  const tested = { exports: {} as {
    useSearchResultsSheetGestures: () => Record<'handleOnStart' | 'handleOnChange' | 'handleOnEnd', Handler>;
  } };
  new Script(code).runInNewContext({
    module: tested, exports: tested.exports,
    require: (name: string) => { assert.ok(name in dependencies, name); return dependencies[name]; },
  });
  const { handleOnStart, handleOnChange, handleOnEnd } = tested.exports.useSearchResultsSheetGestures();
  const event = (translationY: number): Pan => ({ translationX: x, translationY, velocityX: vx, velocityY });
  handleOnStart(source, event(0));
  for (const translationY of path) handleOnChange(source, event(translationY));
  handleOnEnd(source, event(end));
  return { settled, position: animatedPosition.value };
}

// iOS 시뮬레이터에 실제로 전달된 거리와 속도다. 앞의 둘은 70pt, 나머지는 40pt를 쓴 것이다
// (감속하며 놓기, 일정하게 250pt/s, 빠르게 1000pt/s, Android 100dp/s).
const SWIPES = [[50, 190], [43, 410], [25, 56], [21, 192], [0, 579], [29, 100]] as const;

for (const [name, source] of [['본문', CONTENT], ['손잡이', HANDLE]] as const) {
  test(`${name}에서 짧게 쓸면 그 방향으로 한 단계 간다`, () => {
    for (const [distance, speed] of SWIPES) {
      assert.equal(drag([-distance], -speed, { from: LOW, source }).settled, MIDDLE);
      assert.equal(drag([-distance], -speed, { from: MIDDLE, source }).settled, HIGH);
      assert.equal(drag([distance], speed, { from: HIGH, source }).settled, MIDDLE);
      assert.equal(drag([distance], speed, { from: MIDDLE, source }).settled, LOW);
    }
  });
}

test('화면이 버벅여 시트가 덜 따라온 채 놓아도 손가락이 옮긴 거리로 정한다', () => {
  assert.equal(drag([-10], -501, { from: LOW, end: -58.6 }).settled, MIDDLE);
  assert.equal(drag([], 501, { from: HIGH, end: 58.6 }).settled, MIDDLE);
  assert.equal(drag([-120], 500, { from: MIDDLE, end: -10 }).settled, MIDDLE);
});

test('아무리 길거나 세게 쓸어도 한 단계만 간다', () => {
  for (const source of [CONTENT, HANDLE]) {
    for (const [distance, speed] of [[600, 900], [600, 0], [200, 2400], [37, 750], [300, 8000]]) {
      assert.equal(drag([-distance], -speed, { from: LOW, source }).settled, MIDDLE);
      assert.equal(drag([distance], speed, { from: HIGH, source }).settled, MIDDLE);
    }
  }
  // 끝 단계에서 더 끌면 그 단계에 남는다.
  assert.equal(drag([-200], -2400, { from: HIGH, source: HANDLE }).settled ?? HIGH, HIGH);
  assert.equal(drag([100], 2400, { from: LOW, source: HANDLE }).settled ?? LOW, LOW);
});

test('두 단계의 한가운데로 어림되어도 제자리로 돌아오지 않는다', () => {
  const half = (LOW - MIDDLE) / 2;
  for (const reach of [half - 0.5, half, half + 0.5]) assert.equal(drag([-52.5], -(reach - 52.5) * 5, { from: LOW }).settled, MIDDLE);
});

test('결과가 적어 단계 사이가 좁아도 한 단계씩 간다', () => {
  const detents = [LOW, 694, HIGH];
  assert.equal(drag([-50], -190, { from: 694, detents }).settled, HIGH);
  assert.equal(drag([50], 190, { from: HIGH, detents }).settled, 694);
  assert.equal(drag([50], 190, { from: 694, detents }).settled, LOW);
});

test('목록을 스크롤한 동작은 맨 위에 닿은 뒤에도 시트를 움직이지 않는다', () => {
  assert.deepEqual(drag([100, 300], 700, { from: HIGH, offset: 120 }), { settled: null, position: HIGH });
  // 맨 위에서 위로 스크롤했다가 그대로 아래로 끌어도 같다.
  assert.deepEqual(drag([-60, -120, 180], 600, { from: HIGH }), { settled: null, position: HIGH });
  // 스크롤한 채 낮춘 시트와 손잡이는 목록 위치와 상관없이 움직인다.
  assert.equal(drag([50], 190, { from: MIDDLE, offset: 120 }).settled, LOW);
  assert.equal(drag([50], 190, { from: HIGH, offset: 120, source: HANDLE }).settled, MIDDLE);
});

test('되돌린 끌기는 처음 단계에 두고, 놓는 속도로 반대쪽 단계까지 가지 않는다', () => {
  assert.equal(drag([-120, -10], 500, { from: MIDDLE }).settled, MIDDLE);
  assert.equal(drag([-120, -40], 1500, { from: MIDDLE }).settled, MIDDLE);
  assert.equal(drag([120, 40], -1500, { from: MIDDLE }).settled, MIDDLE);
  assert.equal(drag([-120, 60], 900, { from: MIDDLE }).settled, MIDDLE);
  assert.equal(drag([120, 5], -500, { from: HIGH }).settled, HIGH);
  // 조금 갔다가 반대로 튕겨도 반대쪽 단계로 가지 않는다.
  assert.equal(drag([-10], 1500, { from: MIDDLE }).settled, MIDDLE);
  assert.equal(drag([10], -1500, { from: MIDDLE }).settled, MIDDLE);
});

test('손을 떼며 살짝 밀려도 쓴 방향으로 간다', () => {
  assert.equal(drag([-32, -26], 60, { from: MIDDLE }).settled, HIGH);
  assert.equal(drag([32, 26], -60, { from: MIDDLE }).settled, LOW);
});

test('다음 단계를 지나쳤다가 맞춘 끌기는 놓은 곳에서 가까운 단계에 둔다', () => {
  assert.equal(drag([350, 310], -100, { from: HIGH }).settled, MIDDLE);
  // 두 단계 떨어진 곳에서 되돌려 놓아도 한 단계만 간다.
  assert.equal(drag([590, 560], -50, { from: HIGH }).settled, MIDDLE);
  assert.equal(drag([-590, -560], 50, { from: LOW }).settled, MIDDLE);
});

test('가로 움직임과 흔들린 탭은 시트를 제자리에 둔다', () => {
  assert.equal(drag([-60], -400, { from: MIDDLE, x: 150 }).settled, MIDDLE);
  assert.equal(drag([-5], -390, { from: MIDDLE, x: 150 }).settled, MIDDLE);
  // 빠른 가로 쓸기는 거리가 0으로 전달될 수 있어 속도의 방향으로 안다.
  assert.equal(drag([], -450, { from: MIDDLE, end: 0, vx: 1200 }).settled, null);
  assert.equal(drag([-16], -250, { from: MIDDLE }).settled, MIDDLE);
  assert.equal(drag([19], 300, { from: 694, detents: [LOW, 694, HIGH] }).settled, 694);
});

test('키보드로 잠시 옮긴 높이에서는 라이브러리 동작을 쓴다', () => {
  assert.equal(drag([-50], -190, { from: MIDDLE, temporary: true }).settled, LIBRARY);
});
