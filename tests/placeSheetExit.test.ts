import assert from 'node:assert/strict';
import test from 'node:test';
import type { usePlaceSheetExit } from '../components/map/usePlaceSheetExit';
import { loadModule } from './helpers/loadModule';

function setup(deselectFirst = false) {
  const values: unknown[] = [];
  const effects: (() => void)[] = [];
  const dependencies = new Map<number, unknown[]>();
  let cursor = 0;
  let index = 1;
  let choice: string | null = null;
  let replacing = false;
  let cleared = 0;
  let closes = 0;
  const animatedIndex = { get: () => index };
  const onClose = () => { cleared++; };
  let deselected = 0;
  const onDeselect = deselectFirst ? () => { deselected++; } : undefined;
  const { usePlaceSheetExit: renderExit } = loadModule<{ usePlaceSheetExit: typeof usePlaceSheetExit }>(
    'components/map/usePlaceSheetExit.ts',
    { react: {
      useRef<T>(initial: T) {
        const slot = cursor++;
        return values[slot] ??= { current: initial };
      },
      useState<T>(initial: T) {
        const slot = cursor++;
        if (!(slot in values)) values[slot] = initial;
        return [values[slot], (next: T) => { values[slot] = next; }];
      },
      useCallback<T>(callback: T) {
        return values[cursor++] ??= callback;
      },
      useLayoutEffect(effect: () => void, deps: unknown[]) {
        const slot = cursor++;
        const previous = dependencies.get(slot);
        if (previous?.length === deps.length && deps.every((value, i) => Object.is(value, previous[i]))) return;
        dependencies.set(slot, deps);
        effects.push(effect);
      },
    } },
  );
  function render() {
    cursor = 0;
    const output = renderExit(choice, choice, animatedIndex as never, onClose, replacing, onDeselect);
    output.sheet.current ??= { close: () => { closes++; } } as never;
    effects.splice(0).forEach(effect => effect());
    return output;
  }
  return {
    render,
    select(next: string | null, isReplacing = false) {
      choice = next;
      replacing = isReplacing;
      render();
      return render();
    },
    setIndex(next: number) { index = next; },
    get cleared() { return cleared; },
    get closes() { return closes; },
    get deselected() { return deselected; },
  };
}

test('지도 선택을 해제하면 닫히는 동안 마지막 장소를 보여준다', () => {
  const f = setup();
  f.select('공원');
  const closing = f.select(null);
  assert.equal(closing.place, '공원');
  closing.finishClose();
  assert.equal(f.render().place, null);
  assert.equal(f.cleared, 0);
});

test('이전 닫힘 콜백은 전환한 장소나 다시 선택한 장소를 해제하지 않는다', () => {
  const f = setup();
  const first = f.select('공원');
  first.requestClose();
  f.select(null);
  f.select('공원');
  first.finishClose();
  assert.equal(f.render().place, '공원');
  assert.equal(f.cleared, 0);

  f.render().requestClose();
  f.select('카페');
  first.finishClose();
  assert.equal(f.render().place, '카페');
  assert.equal(f.cleared, 0);
  f.render().requestClose();
  f.render().finishClose();
  assert.equal(f.cleared, 1);
});

test('다른 종류의 상세가 열리면 이전 내용은 다시 나타나지 않는다', () => {
  const f = setup();
  f.select('공원');
  assert.equal(f.select(null, true).place, null);
  assert.equal(f.select(null).place, null);
});

test('해제 직후 늦게 열린 시트는 다시 닫는다', () => {
  const f = setup();
  f.setIndex(-1);
  f.select('공원');
  const closing = f.select(null);
  assert.equal(closing.place, null);
  closing.closeIfDeselected(1);
  assert.equal(f.closes, 1);
});

test('지도에서는 닫기를 누른 순간 선택을 풀고, 시트는 내용을 둔 채 내려간다', () => {
  const f = setup(true);
  f.select('공원').requestClose();
  assert.equal(f.deselected, 1);
  const closing = f.select(null);
  assert.equal(closing.place, '공원');
  closing.requestClose();
  closing.finishClose();
  assert.equal(f.render().place, null);
  assert.deepEqual([f.deselected, f.cleared], [1, 0]);
});
