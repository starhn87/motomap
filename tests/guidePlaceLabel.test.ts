import assert from 'node:assert/strict';
import test from 'node:test';

import { loadModule } from './helpers/loadModule';
import type { useGuidePlaceLabel } from '../components/navigation/useGuidePlaceLabel';

function fixture() {
  let time = 0;
  let nextTimer = 0;
  let step = 0;
  const timers = new Map<number, { deadline: number; callback: () => void }>();
  const slots: unknown[] = [];
  const effects: (() => void)[] = [];
  const { useGuidePlaceLabel: useLabel } = loadModule<{ useGuidePlaceLabel: typeof useGuidePlaceLabel }>(
    'components/navigation/useGuidePlaceLabel.ts',
    { react: {
      useRef(value: unknown) {
        const index = step++;
        return slots[index] ?? (slots[index] = { current: value });
      },
      useState(initial: string) {
        const index = step++;
        slots[index] ??= initial;
        return [slots[index], (value: string) => { slots[index] = value; }];
      },
      useEffect(run: () => (() => void) | undefined, deps: unknown[]) {
        const index = step++;
        const previous = slots[index] as { deps: unknown[]; cleanup?: () => void } | undefined;
        if (previous?.deps.every((value, i) => Object.is(value, deps[i]))) return;
        effects.push(() => {
          previous?.cleanup?.();
          slots[index] = { deps, cleanup: run() };
        });
      },
    } }, {
      setTimeout(callback: () => void, ms: number) {
        timers.set(++nextTimer, { deadline: time + ms, callback });
        return nextTimer;
      },
      clearTimeout: (id: number) => timers.delete(id),
    },
  );

  let label = '';
  return {
    label: () => label,
    render(location?: string, enabled = true, arrived = false, address?: string, goal = '공개 목적지') {
      step = 0;
      const result = useLabel(goal, location, enabled, arrived, address);
      for (const effect of effects.splice(0)) effect();
      label = result.label;
      return result.place;
    },
    at(ms: number) {
      time = ms;
      for (const [id, timer] of timers) {
        if (timer.deadline > time) continue;
        timers.delete(id);
        timer.callback();
      }
    },
  };
}

test('늦게 온 위치명과 갱신 중인 도로명은 표시를 앞당기지 않는다', () => {
  const guide = fixture();
  assert.equal(guide.render(), '공개 목적지');
  guide.at(4_900);
  assert.equal(guide.render('첫 도로'), '공개 목적지');
  guide.at(5_000);
  assert.equal(guide.render('최신 도로'), '공개 목적지');
  guide.at(9_900);
  assert.equal(guide.render('최신 도로'), '최신 도로');
  guide.at(10_000);
  assert.equal(guide.render('새 도로'), '최신 도로');
  guide.at(12_000);
  assert.equal(guide.render(), '최신 도로');
  guide.at(14_900);
  assert.equal(guide.render(), '공개 목적지');
});

test('메뉴에서 복귀하면 목적지부터 새로 5초 표시한다', () => {
  const guide = fixture();
  assert.equal(guide.render('현재 도로'), '공개 목적지');
  guide.at(5_000);
  assert.equal(guide.render('현재 도로'), '현재 도로');
  guide.at(6_000);
  assert.equal(guide.render('현재 도로', false), '공개 목적지');
  guide.at(7_000);
  assert.equal(guide.render('현재 도로'), '공개 목적지');
  guide.at(11_999);
  assert.equal(guide.render('현재 도로'), '공개 목적지');
  guide.at(12_000);
  assert.equal(guide.render('현재 도로'), '현재 도로');
});

test('도착하면 목적지 주소를 고정하고 지금 있는 곳은 보여주지 않는다', () => {
  const guide = fixture();
  for (const location of ['현재 도로', undefined, '현재 위치']) {
    assert.equal(guide.render(location, false, true, ' 대전 유성구 대학로 99 '), '대전 유성구 대학로 99');
    assert.equal(guide.label(), '목적지 대전 유성구 대학로 99');
    guide.at(5_000);
  }
  // 주소를 모르거나 네이티브가 보내지 않으면 이름을 쓴다.
  for (const address of [undefined, ' ']) {
    assert.equal(guide.render('현재 도로', false, true, address), '공개 목적지');
    assert.equal(guide.label(), '목적지 공개 목적지');
  }
  assert.equal(guide.render('현재 도로', false, true, undefined, ' '), '목적지');
  // 새 안내에서는 다시 이름부터 번갈아 보여준다.
  assert.equal(guide.render('현재 도로', true, false, '대전 유성구 대학로 99'), '공개 목적지');
  guide.at(10_000);
  assert.equal(guide.render('현재 도로', true, false, '대전 유성구 대학로 99'), '현재 도로');
});
