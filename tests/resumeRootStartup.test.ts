import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as appConstants from '../constants/app';
import { loadModule } from './helpers/loadModule';
import { settleWithin } from '../lib/settleWithin';
import type { StartupPolicy } from '../lib/startupPolicy';
import type { ResumeStartupOutcome } from '../lib/serviceResumeNotification';

const { resolveServiceGate } = loadModule<typeof import('../lib/startupPolicy')>('lib/startupPolicy.ts', {
  '@/config/release-policy.json': JSON.parse(readFileSync('config/release-policy.json', 'utf8')),
  '@/lib/env': { requireEnv: () => 'https://example.test' },
}, { fetch, AbortController, process: { env: {} } });
const activePolicy: StartupPolicy = { minimumVersion: '1.2.8' };

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

function rootFixture(settle: () => Promise<ResumeStartupOutcome>, available = false,
  download: () => Promise<{ isNew: boolean }> = async () => ({ isNew: true }), checkError = false,
  policy: StartupPolicy | null = activePolicy, platform: 'ios' | 'android' = 'ios',
  wait: { policy?: Promise<void>; check?: Promise<void> } = {},
  limit: (ms: number) => number = (ms) => ms) {
  const effects: Array<() => (() => void) | void> = [];
  const stages: string[] = [];
  const limits: number[] = [];
  let stateIndex = 0;
  let checks = 0;
  let downloads = 0;
  let reloads = 0;
  const controller = { settleStartup: settle, dispose() {} };
  const component = () => null;
  const { default: Root } = loadModule<{ default: () => unknown }>('app/_layout.tsx', {
    'react': {
      lazy: () => component, Suspense: component,
      useEffect: (effect: typeof effects[number]) => { effects.push(effect); },
      useRef: (value: unknown) => ({ current: value }),
      useState: (value: unknown) => {
        const index = stateIndex++;
        const initial = typeof value === 'function' ? value() : value;
        return [initial, (next: string) => {
          if (index === 0) stages.push(next);
        }];
      },
    },
    'react/jsx-runtime': { jsx: component, jsxs: component },
    'react-native': { View: component, Platform: { OS: platform } },
    'expo-router': { ErrorBoundary: component },
    'expo-splash-screen': { preventAutoHideAsync() {}, setOptions() {}, hide() {} },
    'expo-updates': {
      channel: 'production',
      checkForUpdateAsync: async () => {
        checks++;
        await wait.check;
        if (checkError) throw new Error('offline');
        return { isAvailable: available };
      },
      fetchUpdateAsync: async () => { downloads++; return download(); },
      reloadAsync: async () => { reloads++; },
    },
    '@/components/ServiceLoadingScreen': component,
    '@/components/ServiceResumeScreen': component,
    '@/components/ErrorFallback': { ErrorFallback: component },
    '@/lib/errorTracking': { captureHandledException() {} },
    '@/constants/app': appConstants,
    '@/lib/appVersion': { getInstalledAppVersion: () => platform === 'android' ? '1.0.0' : '1.2.8' },
    '@/lib/startupPolicy': { fetchStartupPolicy: async () => { await wait.policy; return policy; }, resolveServiceGate },
    '@/lib/settleWithin': { settleWithin: (work: Promise<unknown>, ms: number) => { limits.push(ms); return settleWithin(work, limit(ms)); } },
    '@/lib/startupSplash': { STARTUP_SPLASH_FADE_MS: 180, scheduleStartupSplashHide() {} },
    '@/lib/setupServiceResumeNotification': { setupResumeStoreLink: () => controller },
  }, { __DEV__: false, performance: { now: () => 0 } });
  Root();
  const cleanup = effects[0]();
  return { stages, limits, counts: () => ({ checks, downloads, reloads }), dispose: () => cleanup?.() };
}

test('원격 최소 버전보다 낮으면 업데이트 안내만 열고 OTA를 적용하지 않는다', async () => {
  const root = rootFixture(async () => 'none', true, undefined, false, { minimumVersion: '1.0.1' }, 'android');
  await flush();
  assert.equal(root.stages.at(-1), 'update');
  assert.equal(root.counts().downloads, 0);
  root.dispose();
});

test('서버에 Android 정책이 아직 없어도 앱을 시작하고 OTA는 계속 받는다', async () => {
  const root = rootFixture(async () => 'none', true, undefined, false, { minimumVersion: null }, 'android');
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 1, reloads: 1 });
  root.dispose();
});

test('업데이트 서버가 답하지 않으면 3초까지만 기다리고 설치된 버전으로 시작한다', async () => {
  const root = rootFixture(async () => 'none', true, undefined, false, activePolicy, 'ios',
    { check: new Promise(() => {}) }, () => 1);
  await flush();
  assert.equal(root.stages.at(-1), 'active');
  assert.deepEqual(root.limits, [3000]);
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  root.dispose();
});

test('업데이트 다운로드가 10초를 넘기면 시작하고, 늦게 끝나도 사용 중에 재시작하지 않는다', async () => {
  let finish: (value: { isNew: boolean }) => void = () => {};
  const root = rootFixture(async () => 'none', true, () => new Promise((resolve) => { finish = resolve; }),
    false, activePolicy, 'ios', {}, () => 5);
  await flush(); await flush();
  assert.equal(root.stages.at(-1), 'active');
  assert.deepEqual(root.limits, [3000, 10000]);
  finish({ isNew: true });
  await flush();
  assert.equal(root.counts().reloads, 0);
  root.dispose();
});

test('루트는 알림 처리 완료 전에 OTA 적용·재시작으로 응답을 잃지 않는다', async () => {
  let finish: (value: ResumeStartupOutcome) => void = () => {};
  const pending = new Promise<ResumeStartupOutcome>((resolve) => { finish = resolve; });
  const root = rootFixture(() => pending, true);
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  finish('opened');
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  assert.equal(root.stages.at(-1), 'active');
  root.dispose();
});

test('다운로드 도중 탭한 알림도 다시 정리하고 스토어 연결 뒤 강제 reload하지 않는다', async () => {
  let finish: (value: { isNew: boolean }) => void = () => {};
  const pending = new Promise<{ isNew: boolean }>((resolve) => { finish = resolve; });
  let calls = 0;
  const root = rootFixture(async () => ++calls === 1 ? 'none' : 'opened', true, () => pending);
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 1, reloads: 0 });
  finish({ isNew: true });
  await flush();
  assert.equal(calls, 2);
  assert.equal(root.counts().reloads, 0);
  assert.equal(root.stages.at(-1), 'active');
  root.dispose();
});

test('일반 실행은 OTA 재시작을 유지하고 알림 연결 실패 시 설치 버전으로 시작한다', async () => {
  const ordinary = rootFixture(async () => 'none', true);
  await flush();
  assert.deepEqual(ordinary.counts(), { checks: 1, downloads: 1, reloads: 1 });
  ordinary.dispose();
  const failed = rootFixture(async () => 'failed', true);
  await flush();
  assert.equal(failed.stages.at(-1), 'active');
  assert.equal(failed.counts().reloads, 0);
  failed.dispose();
});

test('알림 조회 시간 초과는 시작을 막지 않고, 확인되지 않은 응답을 OTA 재시작으로 지우지 않는다', async () => {
  const root = rootFixture(async () => 'unavailable', true);
  await flush();
  assert.equal(root.stages.at(-1), 'active');
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  root.dispose();
});

test('OTA를 확인하지 못하거나 적용할 번들이 없어도 지원 버전으로 시작한다', async () => {
  for (const checkError of [true, false]) {
    const root = rootFixture(async () => 'none', true, async () => ({ isNew: false }), checkError);
    await flush();
    assert.equal(root.stages.at(-1), 'active');
    assert.equal(root.counts().reloads, 0);
    root.dispose();
  }
});

test('상태 조회에 실패하면 OTA를 추가로 기다리지 않는다', async () => {
  const root = rootFixture(async () => 'none', true, undefined, false, null, 'ios', { check: new Promise(() => {}) }, () => 1000);
  await flush();
  assert.equal(root.stages.at(-1), 'active');
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  root.dispose();
});

test('OTA 확인은 상태 조회와 함께 시작하되, 최소 버전을 확인하기 전에는 적용하지 않는다', async () => {
  let answer = () => {};
  const root = rootFixture(async () => 'none', true, undefined, false, activePolicy, 'ios',
    { policy: new Promise<void>((resolve) => { answer = resolve; }) });
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  assert.equal(root.stages.at(-1), 'checking');
  answer();
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 1, reloads: 1 });
  root.dispose();

  const blocked = rootFixture(async () => 'none', true, undefined, false, { minimumVersion: '9.0.0' });
  await flush();
  assert.equal(blocked.stages.at(-1), 'update');
  assert.deepEqual(blocked.counts(), { checks: 1, downloads: 0, reloads: 0 });
  blocked.dispose();
});
