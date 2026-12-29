import assert from 'node:assert/strict';
import test from 'node:test';

import { getRestoreResponse, isJwtIssuedAtFutureError, withRestoreResponse } from '../lib/authRestoreError';

test('PostgREST의 JWT future 오류만 일시 재시도 대상으로 분류한다', () => {
  assert.equal(
    isJwtIssuedAtFutureError({
      code: 'PGRST303',
      message: 'JWT issued at future',
    }),
    true,
  );
  assert.equal(
    isJwtIssuedAtFutureError({
      code: 'PGRST303',
      message: 'JWT expired',
    }),
    false,
  );
  assert.equal(
    isJwtIssuedAtFutureError({
      code: '42501',
      message: 'JWT issued at future',
    }),
    false,
  );
  assert.equal(isJwtIssuedAtFutureError(new Error('JWT issued at future')), false);
});

test('확장할 수 없는 오류도 종류·이름·메시지·호출 기록을 지키며 응답 정보를 연결한다', () => {
  for (const lock of [Object.preventExtensions, Object.seal, Object.freeze]) {
    const error = new RangeError('원래 오류');
    error.name = 'CustomError';
    const { stack } = error;
    lock(error);
    const result = withRestoreResponse(error, 'profile', 403);
    assert.equal(result, error);
    assert.ok(result instanceof RangeError);
    assert.deepEqual([result.name, result.message, result.stack], ['CustomError', '원래 오류', stack]);
    assert.deepEqual(getRestoreResponse(result), { restore_request: 'profile', http_status: '403' });
  }
});

test('문자열 오류도 내용을 지키고 연결하지 않은 오류에는 응답 정보가 없다', () => {
  const result = withRestoreResponse('denied', 'profile', 500);
  assert.equal(String(result), 'denied');
  assert.equal(getRestoreResponse(result)?.http_status, '500');
  for (const value of [new Error('other'), {}, null, undefined, 'denied']) assert.equal(getRestoreResponse(value), undefined);
});
