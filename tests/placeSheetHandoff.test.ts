import assert from 'node:assert/strict';
import test from 'node:test';
import type { PlaceSheetHandoff, usePlaceSheetPosition } from '../components/map/usePlaceSheetHandoff';
import { loadModule } from './helpers/loadModule';

test('등록 장소와 기본 POI의 전환은 처음 열린 높이를 그대로 사용한다', () => {
  const frames: Array<() => void> = [];
  const commands: unknown[][] = [];
  let scrolls = 0;
  const { usePlaceSheetPosition: position } = loadModule<{ usePlaceSheetPosition: typeof usePlaceSheetPosition }>(
    'components/map/usePlaceSheetHandoff.ts', {
      react: { useLayoutEffect: (effect: () => void) => effect() },
    }, {
      requestAnimationFrame: (frame: () => void) => frames.push(frame),
      cancelAnimationFrame() {},
    },
  );
  function sheet(name: string) {
    return { current: {
      close: (options: unknown) => commands.push([name, 'close', options]),
      snapToIndex: (index: number, options: unknown) => commands.push([name, 'snap', index, options]),
    } } as unknown as Parameters<typeof position>[0]['sheet'];
  }
  const registered = sheet('registered');
  const general = sheet('general');
  const handoff: PlaceSheetHandoff = {
    position: { current: null },
    instant: { current: false },
    hasSelectedPlace: true,
    presented: null,
    setPresented(kind) { handoff.presented = kind; },
  };
  const scrollRef = { current: { scrollTo() { scrolls++; } } };
  const animatedIndex = { get: () => -1 } as Parameters<typeof position>[0]['animatedIndex'];
  const show = (sheet: typeof registered, selectionKey: string | null, replacing = false, holding = false) => position({
    sheet, handoff, scrollRef, selectionKey, replacing, holding, initialIndex: 1,
    kind: sheet === registered ? 'registered' : 'general', animatedIndex,
  });

  const reportFirst = show(registered, '공원');
  assert.equal(commands.length, 0);
  frames.shift()?.();
  reportFirst(0);
  const reportRegistered = show(registered, '카페');
  show(registered, null, true, true);
  const reportGeneral = show(general, '식당');
  assert.equal(commands.length, 3, '새 시트가 준비될 때까지 이전 시트를 닫지 않는다');
  assert.equal(handoff.presented, 'registered');
  reportGeneral(0);
  assert.equal(handoff.presented, 'general');
  show(registered, null, true);
  reportRegistered(2);
  show(general, null, true);
  show(registered, '공원');
  show(registered, null);

  assert.deepEqual(commands.map(command => [...command.slice(0, -1), Object.assign({}, command.at(-1))]), [
    ['registered', 'snap', 1, {}],
    ['registered', 'snap', 0, { duration: 0 }],
    ['general', 'snap', 0, { duration: 0 }],
    ['registered', 'close', { duration: 0 }],
    ['general', 'close', { duration: 0 }],
    ['registered', 'snap', 0, { duration: 0 }],
    ['registered', 'close', {}],
  ]);
  assert.equal(scrolls, 4);
  assert.equal(frames.length, 0);

  // 제보에서 보던 장소로 돌아오면 첫 열림도 움직임 없이 보이고, 다음 열림부터는 원래대로다.
  commands.length = 0;
  handoff.instant.current = true;
  for (let i = 0; i < 2; i++) {
    handoff.position.current = null;
    show(general, '식당');
    frames.shift()?.();
  }
  assert.deepEqual(commands.map(command => Object.assign({}, command.at(-1))), [{ duration: 0 }, {}]);
});
