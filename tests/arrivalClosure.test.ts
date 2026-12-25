import assert from 'node:assert/strict';
import test from 'node:test';
import { describeArrivalClosure, type Hours } from '../lib/hours';

// 2026-11-02 월요일
const now = new Date(2026, 10, 2, 19, 0);
const at = (h: number, m = 0, day = 2) => new Date(2026, 10, day, h, m);
const weekday: Hours = { mon: [{ open: '11:00', close: '21:00' }], tue: [] };

test('도착 시각에 영업 중이거나 근거가 없으면 안내하지 않는다', () => {
  assert.equal(describeArrivalClosure({ hours: weekday }, at(20, 30), now), null);
  assert.equal(describeArrivalClosure({ hours: null }, at(20, 30), now), null);
  // 수요일은 시간표에 없다(모름) — 휴무로 추정하지 않는다
  assert.equal(describeArrivalClosure({ hours: weekday }, at(12, 0, 4), now), null);
});

test('도착 시각 기준 영업 종료·영업 전·휴무를 구분한다', () => {
  assert.deepEqual(describeArrivalClosure({ hours: weekday }, at(21, 40), now), { title: '영업 종료 후에 도착해요', message: '21:40 도착 · 21:00 마감' });
  assert.deepEqual(describeArrivalClosure({ hours: weekday }, at(9, 5), new Date(2026, 10, 2, 8, 0)), { title: '영업 시작 전에 도착해요', message: '09:05 도착 · 11:00 오픈' });
  assert.deepEqual(describeArrivalClosure({ hours: weekday }, at(1, 10, 3), now), { title: '휴무일에 도착해요', message: '내일 01:10 도착' });
});

test('자정을 넘기는 영업은 다음 날 새벽 도착도 영업 중으로 본다', () => {
  const late: Hours = { mon: [{ open: '18:00', close: '02:00' }] };
  assert.equal(describeArrivalClosure({ hours: late }, at(1, 30, 3), now), null);
  // 새벽 마감 뒤에는 전날 영업의 마감 시각을 보인다
  assert.deepEqual(describeArrivalClosure({ hours: { ...late, tue: [{ open: '00:30', close: '01:00' }] } }, at(2, 30, 3), now),
    { title: '영업 종료 후에 도착해요', message: '내일 02:30 도착 · 02:00 마감' });
});

test('휴업·폐업 상태는 시간표보다 먼저 안내한다', () => {
  assert.deepEqual(describeArrivalClosure({ hours: weekday, statusLabel: '임시 휴업' }, at(12), now), { title: '임시 휴업 중이에요' });
  assert.deepEqual(describeArrivalClosure({ statusLabel: '폐업' }, at(12), now), { title: '폐업한 곳이에요' });
  assert.deepEqual(describeArrivalClosure({ statusLabel: '이전' }, at(12), now), { title: '이전한 곳이에요' });
});
