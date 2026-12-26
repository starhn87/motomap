import assert from 'node:assert/strict';
import test from 'node:test';
import * as appConstants from '../constants/app';
import releasePolicy from '../config/release-policy.json';
import { loadModule } from './helpers/loadModule';

const storePolicy = {
  latest_version: '1.3.4',
  recommended_version: '1.3.3',
  minimum_supported_version: '1.2.4',
  update_message: '업데이트해 주세요.',
  store_url: appConstants.APP_STORE_URL,
};

function fixture(platform: 'android' | 'ios', row: typeof storePolicy | null) {
  const platformQueries: string[] = [];
  const opened: string[] = [];
  const shown: { title: string; message: string; press: (() => void) | undefined }[] = [];
  const stored = new Map([['store-update-prompted', '1.3.4']]);
  const native = {
    Platform: { OS: platform },
    Linking: { openURL: async (url: string) => { opened.push(url); } },
  };
  let appleRequests = 0;
  const compatibility = loadModule<typeof import('../lib/appCompatibility')>('lib/appCompatibility.ts', {
    'react-native': native,
    '@/constants/app': appConstants,
    '@/config/release-policy.json': releasePolicy,
    '@/lib/supabase': {
      supabase: {
        from: () => ({
          select: () => ({
            eq: (_column: string, value: string) => {
              platformQueries.push(value);
              return { maybeSingle: async () => ({ data: row, error: null }) };
            },
          }),
        }),
      },
    },
  }, {
    fetch: async () => {
      appleRequests++;
      return { ok: true, json: async () => ({ results: [{ version: '1.3.5' }] }) };
    },
  });
  const startup = loadModule<typeof import('../lib/updateCheck')>('lib/updateCheck.ts', {
    'react-native': native,
    '@react-native-async-storage/async-storage': {
      getItem: async (key: string) => stored.get(key) ?? null,
      setItem: async (key: string, value: string) => { stored.set(key, value); },
    },
    '@/constants/app': appConstants,
    '@/lib/appCompatibility': compatibility,
    '@/lib/appVersion': { getInstalledAppVersion: () => '1.3.3' },
    '@/lib/dialog': {
      appAlert: (title: string, message: string, buttons?: { onPress?: () => void }[]) => {
        shown.push({ title, message, press: buttons?.[0]?.onPress });
      },
    },
  }, { __DEV__: false });
  return { startup, compatibility, shown, opened, stored, platformQueries, appleRequests: () => appleRequests };
}

test('Android는 런타임이 없을 때 Android 앱 버전과 최소 지원 버전을 사용한다', () => {
  const config = { version: releasePolicy.appVersion, android: { version: releasePolicy.android.appVersion } };
  const version = (platform: 'android' | 'ios', runtimeVersion: string | null) =>
    loadModule<typeof import('../lib/appVersion')>('lib/appVersion.ts', {
      'expo-constants': { expoConfig: config },
      'expo-updates': { runtimeVersion },
      'react-native': { Platform: { OS: platform } },
      '@/config/release-policy.json': releasePolicy,
    }).getInstalledAppVersion();

  assert.equal(version('android', null), releasePolicy.android.appVersion);
  assert.equal(version('android', '1.3.4'), '1.3.4');
  assert.equal(version('ios', null), releasePolicy.appVersion);
  const androidPolicy = fixture('android', null).compatibility.LOCAL_COMPATIBILITY_POLICY;
  assert.equal(androidPolicy.minimumSupportedVersion, releasePolicy.android.minimumSupportedVersion);
});

test('Android 정책이 비어 있으면 Apple 최신 버전을 조회하지 않고 아무 안내도 띄우지 않는다', async () => {
  const f = fixture('android', null);
  await f.startup.checkStartupNotices();
  assert.equal(f.appleRequests(), 0);
  assert.deepEqual(f.platformQueries, ['android']);
  assert.equal(f.shown.length, 0);
  assert.equal(await f.compatibility.fetchStoreVersion(), null);
});

test('Android 최신 버전은 Play 정책으로 한 번 안내하고 Google Play를 연다', async () => {
  const f = fixture('android', storePolicy);
  await f.startup.checkStartupNotices();
  await f.startup.checkStartupNotices();
  assert.deepEqual(f.platformQueries, ['android', 'android']);
  assert.equal(f.appleRequests(), 0);
  assert.equal(f.shown.length, 1);
  assert.match(f.shown[0].message, /1\.3\.4/);
  f.shown[0].press?.();
  assert.deepEqual(f.opened, [appConstants.GOOGLE_PLAY_URL]);
  assert.equal(f.stored.get('store-update-prompted:android'), '1.3.4');
  assert.equal(await f.compatibility.fetchStoreVersion(), '1.3.4');
});

test('Android 필수 업데이트도 정책의 Apple 주소 대신 Google Play를 연다', async () => {
  const f = fixture('android', {
    ...storePolicy, recommended_version: '1.3.4', minimum_supported_version: '1.3.4',
  });
  await f.startup.checkStartupNotices();
  assert.equal(f.shown[0]?.title, '업데이트가 필요해요');
  f.shown[0].press?.();
  assert.deepEqual(f.opened, [appConstants.GOOGLE_PLAY_URL]);
});

test('iOS는 Apple 최신 버전과 App Store 링크를 사용한다', async () => {
  const f = fixture('ios', null);
  await f.startup.checkStartupNotices();
  assert.deepEqual(f.platformQueries, ['ios']);
  assert.equal(f.appleRequests(), 1);
  assert.match(f.shown[0]?.message ?? '', /1\.3\.5/);
  f.shown[0]?.press?.();
  assert.deepEqual(f.opened, [appConstants.APP_STORE_URL]);
});

test('최신 버전을 쓰고 있으면 업데이트 뒤 첫 실행에도 변경 안내를 띄우지 않는다', async () => {
  const f = fixture('android', { ...storePolicy, latest_version: '1.3.3' });
  await f.startup.checkStartupNotices();
  assert.equal(f.shown.length, 0);
});
