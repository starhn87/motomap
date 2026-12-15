import assert from 'node:assert/strict';
import test from 'node:test';

import { guideLaneDirections } from '../lib/guide-lanes';

const straightAndRight = { turnType: 40, highlightType: 6, suggest: 1, busType: 0 };

test('복합 차로에서 실제 회전과 일치하는 화살표만 추천한다', () => {
  const lane = guideLaneDirections(straightAndRight, 2);
  assert.deepEqual(lane.allowed.map(direction => direction.label), ['직진', '우회전']);
  assert.equal(lane.compatible?.label, '우회전');
  assert.equal(lane.recommended, true);
  assert.equal(guideLaneDirections(straightAndRight, 0).recommended, false);
});

test('버스 전용, 충돌하는 방향, 매핑되지 않은 회전에는 추천을 표시하지 않는다', () => {
  for (const lane of [
    { ...straightAndRight, busType: 1 },
    { ...straightAndRight, busType: 2 },
    { ...straightAndRight, turnType: 8 },
    { ...straightAndRight, turnType: 0 },
    { ...straightAndRight, suggest: 0 },
    { ...straightAndRight, highlightType: 0 },
  ]) assert.equal(guideLaneDirections(lane, 2).recommended, false);
  assert.equal(guideLaneDirections(straightAndRight, 9).recommended, false);
});

test('유턴과 양쪽 분기까지 서로 다른 방향으로 표시한다', () => {
  assert.equal(guideLaneDirections({ turnType: 3, highlightType: 1, suggest: 1, busType: 0 }, 3).compatible?.label, '유턴');
  assert.equal(guideLaneDirections({ turnType: 4, highlightType: 3, suggest: 1, busType: 0 }, 5).compatible?.label, '왼쪽 분기');
  assert.equal(guideLaneDirections({ turnType: 16, highlightType: 5, suggest: 1, busType: 0 }, 6).compatible?.label, '오른쪽 분기');
});

test('우회전 가능과 SDK의 명시적 차로 추천을 구분한다', () => {
  const lane = guideLaneDirections({ ...straightAndRight, suggest: 0 }, 2);
  assert.equal(lane.compatible?.label, '우회전');
  assert.equal(lane.recommended, false);
});
