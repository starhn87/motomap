import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { settleWithin } from '../lib/settleWithin';
import { loadModule } from './helpers/loadModule';

const { fetchStartupPolicy, isVersionAtLeast, resolveServiceGate } =
  loadModule<typeof import('../lib/startupPolicy')>('lib/startupPolicy.ts', {
    '@/config/release-policy.json': JSON.parse(readFileSync('config/release-policy.json', 'utf8')),
    '@/lib/env': { requireEnv: (_: unknown, name: string) => name.endsWith('URL') ? 'https://db.test' : 'public-key' },
  }, { fetch, AbortController, process: { env: {} } });

test('플랫폼 정책만 공개 키로 읽고 로그인 정보는 보내지 않는다', async () => {
  let seen: { url: string; headers: Record<string, string> } | undefined;
  const policy = await fetchStartupPolicy('ios', async (url, init) => {
    seen = { url: String(url), headers: init?.headers as Record<string, string> };
    return Response.json([{ minimum_supported_version: '1.2.8' }]);
  });
  assert.equal(policy?.minimumVersion, '1.2.8');
  assert.match(seen!.url, /^https:\/\/db\.test\/rest\/v1\/app_compatibility_policy\?platform=eq\.ios&/);
  assert.equal(seen!.headers.apikey, 'public-key');
  assert.equal(seen!.headers.Authorization, undefined);
});

test('정책 행이 없는 것과 연결 실패를 구분한다', async () => {
  assert.equal((await fetchStartupPolicy('android', async () => Response.json([])))?.minimumVersion, null);
  assert.equal(await fetchStartupPolicy('ios', async () => { throw new Error('offline'); }), null);
  assert.equal(await fetchStartupPolicy('ios', async () => new Response('', { status: 503 })), null);
  for (const body of [{}, [{}], [{ minimum_supported_version: '1.2' }]]) {
    assert.equal(await fetchStartupPolicy('ios', async () => Response.json(body)), null);
  }
});

test('일시적인 실패는 한 번만 다시 시도한다', async () => {
  let calls = 0;
  const policy = await fetchStartupPolicy('ios', async () => ++calls === 1
    ? new Response('', { status: 503 }) : Response.json([{ minimum_supported_version: '1.2.8' }]));
  assert.equal(policy?.minimumVersion, '1.2.8');
  assert.equal(calls, 2);
});

test('응답이 없으면 두 시도를 합친 한도에서 멈추고 요청을 취소한다', async () => {
  let calls = 0;
  let aborted = false;
  const policy = await fetchStartupPolicy('ios', (_, init) => new Promise((__, reject) => {
    calls++;
    init?.signal?.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); });
  }), 20);
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(policy, null);
  assert.equal(aborted, true);
  assert.equal(calls, 1);
});

test('버전을 모르면 서비스를 열지 않는다', () => {
  assert.equal(isVersionAtLeast(null, '1.2.8'), false);
  assert.equal(isVersionAtLeast('1.2.7', '1.2.8'), false);
  assert.equal(isVersionAtLeast('1.2.8', '1.2.8'), true);
  assert.equal(isVersionAtLeast('1.3.0', '1.2.8'), true);
  assert.equal(isVersionAtLeast('invalid', '1.2.8'), false);
});

test('번들과 원격 최소 버전 중 하나라도 못 미치면 업데이트를 안내한다', () => {
  assert.equal(resolveServiceGate('1.2.8', 'ios', null), 'check-update');
  assert.equal(resolveServiceGate('1.2.8', 'ios'), 'check-update');
  assert.equal(resolveServiceGate('1.2.7', 'ios', '1.2.8'), 'update');
  assert.equal(resolveServiceGate('1.2.3', 'ios', '1.0.0'), 'update');
  assert.equal(resolveServiceGate(null, 'ios'), 'update');
  assert.equal(resolveServiceGate('1.0.0', 'android', '1.0.1'), 'update');
  assert.equal(resolveServiceGate('1.0.0', 'android', null), 'check-update');
});

test('시간 한도는 성공, 실패, 지연을 구분해 끝낸다', async () => {
  assert.equal(await settleWithin(Promise.resolve(1), 50), 1);
  assert.equal(await settleWithin(Promise.reject(new Error('x')), 50), null);
  assert.equal(await settleWithin(new Promise(() => {}), 5), null);
});
