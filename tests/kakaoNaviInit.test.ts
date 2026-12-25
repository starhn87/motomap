import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import { allowedLocationPrivacy } from './helpers/allowedLocationPrivacy';

import type * as Provider from '../lib/providerErrors';
import type * as Errors from '../lib/kakaoRouteErrors';

function setup(initialize: (key: string) => Promise<boolean>, key: string | undefined = 'test-key', available = true) {
  const provider = loadModule<typeof Provider>('lib/providerErrors.ts', {});
  const errors = loadModule<typeof Errors>('lib/kakaoRouteErrors.ts', { '@/lib/providerErrors': provider });
  const init = loadModule<{ ensureKakaoNaviReady: () => Promise<void> }>('lib/kakaoNaviInit.ts', {
    'expo-constants': { expoConfig: { extra: { kakaoNativeAppKey: key } } },
    '@/modules/kakao-navi': { __esModule: true, default: { initialize, setLocationUseAllowed: async () => {} },
      isKakaoNaviAvailable: () => available, supportsKakaoNaviFeature: () => true },
    '@/stores/useLocationPrivacyStore': allowedLocationPrivacy,
    '@/lib/kakaoRouteErrors': errors,
    '@/lib/api/kakaoLocal': {},
    '@/lib/providerErrors': provider,
  });
  return { ...init, provider };
}

test('동시 초기화와 성공 후 재진입은 네이티브 초기화 1회만 공유한다', async () => {
  let calls = 0;
  const sdk = setup(async () => { calls += 1; return true; });
  await Promise.all([sdk.ensureKakaoNaviReady(), sdk.ensureKakaoNaviReady()]);
  await sdk.ensureKakaoNaviReady();
  assert.equal(calls, 1);
});

test('C101 설정 실패는 재진입에도 네이티브를 반복 호출하지 않는다', async () => {
  let calls = 0;
  const sdk = setup(async () => { calls += 1; throw { code: 'E_KNSDK_INIT_C101', message: 'secret' }; });
  for (let i = 0; i < 3; i++) {
    await assert.rejects(sdk.ensureKakaoNaviReady(), (error: unknown) =>
      error instanceof sdk.provider.ProviderError && error.kind === 'configuration' && !error.message.includes('secret'));
  }
  assert.equal(calls, 1);
});

test('C103 연결 실패는 다음 명시적 시도에서 회복 가능하다', async () => {
  let calls = 0;
  const sdk = setup(async () => {
    if (++calls === 1) throw { code: 'E_KNSDK_INIT_C103' };
    return true;
  });
  await assert.rejects(sdk.ensureKakaoNaviReady());
  await sdk.ensureKakaoNaviReady();
  assert.equal(calls, 2);
});

test('키 누락·미지원 SDK는 초기화를 호출하지 않는다', async () => {
  let calls = 0;
  const sdk = setup(async () => { calls += 1; return true; }, '');
  const unsupported = setup(async () => { calls += 1; return true; }, 'test-key', false);
  await assert.rejects(sdk.ensureKakaoNaviReady());
  await assert.rejects(sdk.ensureKakaoNaviReady());
  await assert.rejects(unsupported.ensureKakaoNaviReady());
  assert.equal(calls, 0);
});

test('false 응답과 동기 예외는 초기화 성공 캐시에 남지 않는다', async () => {
  let calls = 0;
  const sdk = setup(() => {
    calls += 1;
    if (calls === 1) return Promise.resolve(false);
    if (calls === 2) throw new Error('vendor-secret');
    return Promise.resolve(true);
  });
  await assert.rejects(sdk.ensureKakaoNaviReady());
  await assert.rejects(sdk.ensureKakaoNaviReady(), (error: unknown) =>
    error instanceof sdk.provider.ProviderError && !error.message.includes('vendor-secret'));
  await sdk.ensureKakaoNaviReady();
  assert.equal(calls, 3);
});

test('초기화 대기는 공유하되 재진입마다 위치 동의를 다시 검사한다', async () => {
  let resolve!: (value: boolean) => void;
  let calls = 0;
  const sdk = setup(() => { calls += 1; return new Promise<boolean>((done) => { resolve = done; }); });
  const first = sdk.ensureKakaoNaviReady();
  const second = sdk.ensureKakaoNaviReady();
  await new Promise((done) => setImmediate(done));
  assert.equal(calls, 1);
  resolve(true);
  await Promise.all([first,second]);
});

function guideSetup(native: Record<string, unknown>, coordToAddress: () => Promise<string | null> = async () => null) {
  const calls: unknown[][] = [];
  const provider = loadModule<typeof Provider>('lib/providerErrors.ts', {});
  const init = loadModule<typeof import('../lib/kakaoNaviInit')>('lib/kakaoNaviInit.ts', {
    'expo-constants': { expoConfig: { extra: { kakaoNativeAppKey: 'test-key' } } },
    '@/modules/kakao-navi': { __esModule: true, default: {
      setLocationUseAllowed: async () => {},
      startAndroidGuide: async (...args: unknown[]) => { calls.push(['start', ...args]); },
      setGuideGoalAddress: async (...args: unknown[]) => { calls.push(['address', ...args]); },
      ...native,
    }, isKakaoNaviAvailable: () => true, supportsKakaoNaviFeature: () => true },
    '@/stores/useLocationPrivacyStore': { ...allowedLocationPrivacy, providerLocationAllowed: () => true },
    '@/lib/kakaoRouteErrors': {}, '@/lib/providerErrors': provider, '@/lib/api/kakaoLocal': { coordToAddress },
  });
  return { calls, start: (address?: string) =>
    init.startAndroidGuide([127, 37.4], { longitude: 127.1, latitude: 37.5, name: '카페', address }, [], 0) };
}

test('목적지 주소는 안내를 시작하기 직전에 좌표와 함께 넘긴다', async () => {
  const { calls, start } = guideSetup({});
  await start(' 서울시 강남구 ');
  assert.deepEqual(calls[0], ['address', '서울시 강남구', 127.1, 37.5]);
  assert.equal(calls[1][0], 'start');
});

test('주소를 찾지 못하면 null을 넘겨 이전 목적지의 주소를 지운다', async () => {
  const { calls, start } = guideSetup({});
  await start();
  await start('  ');
  assert.deepEqual(calls.filter(([name]) => name === 'address'), [['address', null, 127.1, 37.5], ['address', null, 127.1, 37.5]]);
});

test('주소 함수가 없거나 실패해도 안내는 시작한다', async () => {
  for (const setGuideGoalAddress of [
    undefined,
    async () => { throw new Error('native'); },
    () => { throw new Error('native'); },
  ]) {
    const { calls, start } = guideSetup({ setGuideGoalAddress });
    await start('서울시 강남구');
    assert.deepEqual(calls.map(([name]) => name), ['start']);
  }
});

test('주소가 없는 목적지는 좌표로 찾은 주소를 넘기고, 찾은 뒤에는 다시 묻지 않는다', async () => {
  let lookups = 0;
  const { calls, start } = guideSetup({}, async () => { lookups++; return lookups === 1 ? null : '대전 유성구 대학로 99'; });
  await start();
  await start();
  await start('서울시 강남구');
  await start();
  assert.equal(lookups, 2);
  assert.deepEqual(calls.filter(([name]) => name === 'address').map(([, address]) => address),
    [null, '대전 유성구 대학로 99', '서울시 강남구', '대전 유성구 대학로 99']);
});

test('주소 조회가 끝나지 않아도 1초 안에 안내를 시작한다', async () => {
  const { calls, start } = guideSetup({}, () => new Promise(() => {}));
  const began = Date.now();
  await start();
  assert.ok(Date.now() - began < 1500);
  assert.deepEqual(calls.map(([name]) => name), ['address', 'start']);
  assert.equal(calls[0][1], null);
});
