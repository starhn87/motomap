import assert from 'node:assert/strict';
import test from 'node:test';
import * as appConstants from '../constants/app';
import { loadModule } from './helpers/loadModule';
import { resolveServiceGate, type ServiceStatus } from '../lib/serviceStatus';
import type { ResumeStartupOutcome } from '../lib/serviceResumeNotification';

const activeStatus: ServiceStatus = {
  schemaVersion: 1, status: 'active', minimumAppVersion: '1.2.8',
  storeUrl: 'https://apps.apple.com/kr/app/id6773636183', message: '',
};

const flush = () => new Promise((resolve) => setTimeout(resolve, 10));

function rootFixture(settle: () => Promise<ResumeStartupOutcome>, available = false,
  download: () => Promise<{ isNew: boolean }> = async () => ({ isNew: true }), checkError = false,
  status: ServiceStatus | null = activeStatus, platform: 'ios' | 'android' = 'ios',
  androidMinimum?: string, wait: { status?: Promise<void>; check?: Promise<void> } = {}) {
  const effects: Array<() => (() => void) | void> = [];
  const stages: string[] = [];
  const storeUrls: string[] = [];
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
        if (index === 1) storeUrls.push(initial);
        return [initial, (next: string) => {
          if (index === 0) stages.push(next);
          if (index === 1) storeUrls.push(next);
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
    '@/lib/appCompatibility': {
      fetchAppCompatibilityPolicy: async () => androidMinimum ? { minimumSupportedVersion: androidMinimum } : null,
    },
    '@/lib/appVersion': { getInstalledAppVersion: () => platform === 'android' ? '1.0.0' : '1.2.8' },
    '@/lib/serviceStatus': { fetchServiceStatus: async () => { await wait.status; return status; }, resolveServiceGate },
    '@/lib/startupSplash': { STARTUP_SPLASH_FADE_MS: 180, scheduleStartupSplashHide() {} },
    '@/lib/setupServiceResumeNotification': { setupResumeStoreLink: () => controller },
  }, { __DEV__: false, performance: { now: () => 0 } });
  Root();
  const cleanup = effects[0]();
  return { stages, storeUrls, counts: () => ({ checks, downloads, reloads }), dispose: () => cleanup?.() };
}

test('Android 필수 업데이트는 구형 상태 응답에 App Store 주소가 있어도 Google Play를 연다', async () => {
  const root = rootFixture(async () => 'none', false, undefined, false, {
    ...activeStatus, minimumAppVersion: '1.3.0',
  }, 'android', '1.0.1');
  await flush();
  assert.equal(root.stages.at(-1), 'update');
  assert.deepEqual(root.storeUrls, [appConstants.GOOGLE_PLAY_URL]);
  root.dispose();
});

test('Android 1.0.0은 원격 Android 정책이 없을 때 기존 iOS 최소 버전으로 차단되지 않는다', async () => {
  const root = rootFixture(async () => 'none', false, undefined, false, activeStatus, 'android');
  await flush();
  assert.equal(root.stages.at(-1), 'active');
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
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

test('명시된 운영 중단 응답도 최소 버전을 충족하면 시작한다', async () => {
  const root = rootFixture(async () => 'none', false, undefined, false, {
    schemaVersion: 1, status: 'suspended', minimumAppVersion: '1.2.8',
    storeUrl: 'https://apps.apple.com/kr/app/id6773636183', message: '',
  });
  await flush();
  assert.equal(root.stages.at(-1), 'active');
  root.dispose();
});

test('상태 조회에 실패하면 OTA를 추가로 기다리지 않는다', async () => {
  const root = rootFixture(async () => 'none', true, undefined, false, null, 'ios', undefined, { check: new Promise(() => {}) });
  await flush();
  assert.equal(root.stages.at(-1), 'active');
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  root.dispose();
});

test('OTA 확인은 상태 조회와 함께 시작하되, 최소 버전을 확인하기 전에는 적용하지 않는다', async () => {
  let answer = () => {};
  const root = rootFixture(async () => 'none', true, undefined, false, activeStatus, 'ios', undefined,
    { status: new Promise<void>((resolve) => { answer = resolve; }) });
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 0, reloads: 0 });
  assert.equal(root.stages.at(-1), 'checking');
  answer();
  await flush();
  assert.deepEqual(root.counts(), { checks: 1, downloads: 1, reloads: 1 });
  root.dispose();

  const blocked = rootFixture(async () => 'none', true, undefined, false, { ...activeStatus, minimumAppVersion: '9.0.0' });
  await flush();
  assert.equal(blocked.stages.at(-1), 'update');
  assert.deepEqual(blocked.counts(), { checks: 1, downloads: 0, reloads: 0 });
  blocked.dispose();
});
