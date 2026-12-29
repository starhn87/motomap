import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

const nativeKey = '0123456789abcdef0123456789abcdef';
const links = loadModule<typeof import('../lib/placeLinks')>('lib/placeLinks.ts', {});
function fixture(key: unknown) {
  return loadModule<typeof import('../app/+native-intent')>('app/+native-intent.tsx', {
    'expo-constants': { expoConfig: { extra: { kakaoNativeAppKey: key } } },
    '@/lib/placeLinks': links,
  }).redirectSystemPath;
}

test('카카오 성공·취소 복귀는 콜드/웜 모두 라우터 이동 없이 SDK에 맡긴다', () => {
  const redirect = fixture(nativeKey);
  for (const initial of [true, false]) {
    for (const suffix of ['?code=test-code&state=test-state', '?error=access_denied', '/?code=test-code', '']) {
      assert.equal(redirect({ path: `kakao${nativeKey}://oauth${suffix}`, initial }), null);
    }
  }
});

test('브라우저 로그인 성공·취소 복귀는 카카오 키와 관계없이 화면으로 열지 않는다', () => {
  for (const key of [nativeKey, undefined]) {
    const redirect = fixture(key);
    for (const suffix of ['?code=test-code', '?error=access_denied', '#access_token=test', '/?code=test-code', '']) {
      for (const initial of [true, false]) assert.equal(redirect({ path: `ridemap://auth/callback${suffix}`, initial }), null);
    }
  }
});

test('공유·일반 경로·다른 제공자와 잘못된 URL은 원문 그대로 기존 라우터에 전달한다', () => {
  const redirect = fixture(nativeKey);
  const paths = [
    'https://motomap.kr/riding/test-ride', 'https://example.com/place/test-place', 'https://motomap.kr/place/',
    'https://motomap.kr/place/a/b', 'ridemap://auth/callback-other', 'ridemap://auth/callback/other',
    'ridemap://auth', 'https://motomap.kr/auth/callback?code=test-code',
    '/settings', '/does-not-exist', 'not a url', '',
    `kakao${nativeKey}://other`, `kakao${nativeKey}://oauth/another-page`,
    `kakao${nativeKey}://user@oauth`, `kakao${nativeKey}://oauth:123`,
    'kakaoffffffffffffffffffffffffffffffff://oauth?code=test-code',
  ];
  for (const path of paths) {
    for (const initial of [true, false]) assert.equal(redirect({ path, initial }), path);
  }
});

test('공유 장소는 켜진 앱의 지도에서 바로 열고 콜드 스타트는 지도의 첫 화면으로 바꾼다', () => {
  const redirect = fixture(nativeKey);
  const opened: string[] = [];
  const forms = ['https://motomap.kr/place/p-1', 'https://motomap.kr/place/p-1/?utm=x', 'ridemap://place/p-1', 'ridemap:///place/p-1'];
  for (const path of forms) {
    assert.equal(redirect({ path, initial: true }), '/?focusPlaceId=p-1&focusTs=link&focusSource=share');
  }
  links.setPlaceLinkHandler((id) => opened.push(id));
  for (const path of forms) assert.equal(redirect({ path, initial: false }), null);
  assert.deepEqual(opened, forms.map(() => 'p-1'));
  links.setPlaceLinkHandler(null);
});

test('지도가 없을 때 받은 링크는 맡아 두었다가 지도가 나타나면 마지막 것만 한 번 연다', () => {
  const redirect = fixture(nativeKey);
  assert.equal(redirect({ path: 'ridemap://place/p-1', initial: false }), null);
  assert.equal(redirect({ path: 'ridemap://place/p-2', initial: false }), null);
  assert.equal(links.getHeldPlaceLink(), 'p-2');
  assert.equal(links.takeHeldPlaceLink(), 'p-2');
  assert.equal(links.takeHeldPlaceLink(), null);

  const opened: string[] = [];
  redirect({ path: 'ridemap://place/p-1', initial: false });
  links.setPlaceLinkHandler((id) => opened.push(id));
  redirect({ path: 'ridemap://place/p-3', initial: false });
  assert.deepEqual(opened, ['p-3']);
  assert.equal(links.takeHeldPlaceLink(), null, '더 새로운 링크를 연 뒤에 옛 링크로 돌아가지 않는다');
  links.setPlaceLinkHandler(null);
});

test('키가 없거나 잘못된 설정에서는 다른 스킴을 추측해서 차단하지 않는다', () => {
  const path = `kakao${nativeKey}://oauth?code=test-code`;
  for (const key of [null, undefined, '', 'bad-key', 123]) {
    assert.equal(fixture(key)({ path, initial: false }), path);
  }
});

test('설치된 Router의 실제 warm 구독은 로그인 콜백에서 화면 이동하지 않고 공유는 전달한다', async () => {
  let receive: (event: { url: string }) => Promise<void> = async () => {};
  let removed = 0;
  const navigations: string[] = [];
  const linking = loadModule<{ subscribe: (intent: unknown, redirects: unknown[]) =>
    (listener: (url: string) => void) => () => void }>('node_modules/expo-router/build/link/linking.js', {
    'expo-linking': { addEventListener: (_event: string, listener: typeof receive) => {
      receive = listener;
      return { remove: () => { removed++; } };
    } },
    'react-native': { Platform: { OS: 'ios' } },
    '../fork/extractPathFromURL': {}, '../fork/getPathFromState': {}, '../fork/getStateFromPath': {},
    '../fork/getInitialURLWithTimeout': {}, '../getRoutesRedirects': { applyRedirects: (url: string) => url },
  });
  const cleanup = linking.subscribe({ redirectSystemPath: fixture(nativeKey) }, [])((url) => navigations.push(url));
  await receive({ url: `kakao${nativeKey}://oauth?code=test-code` });
  await receive({ url: `kakao${nativeKey}://oauth?error=access_denied` });
  await receive({ url: 'ridemap://auth/callback?code=test-code' });
  assert.deepEqual(navigations, []);
  const share = 'https://motomap.kr/riding/test-ride';
  await receive({ url: share });
  assert.deepEqual(navigations, [share]);
  cleanup();
  assert.equal(removed, 1);
});

test('설치된 Router의 실제 cold 초기 URL은 SDK 콜백만 null로 시작한다', async () => {
  for (const path of [`kakao${nativeKey}://oauth?code=test-code`, 'https://motomap.kr/riding/test-ride']) {
    for (const asyncUrl of [false, true]) {
      const configModule = loadModule<{ getLinkingConfig: (routes: unknown, context: unknown,
        getRouteInfo: unknown, options: unknown) => { getInitialURL: () => string | null | Promise<string | null> } }>(
        'node_modules/expo-router/build/getLinkingConfig.js', {
          expo: { Platform: { OS: 'ios' } }, 'expo-linking': {},
          './constants': { INTERNAL_SLOT_NAME: '__root', SITEMAP_ROUTE_NAME: '_sitemap', NOT_FOUND_ROUTE_NAME: '+not-found',
            NATIVE_INTENT_FILE_REGEX: /\+native-intent/ },
          './getReactNavigationConfig': { getReactNavigationConfig: () => ({ screens: {} }) },
          './getRoutesRedirects': { resolveIncomingRedirect: (url: string) => url },
          './link/linking': { getInitialURL: () => asyncUrl ? Promise.resolve(path) : path, subscribe: () => {} },
          './react-navigation/native': {}, './react-navigation/routers': {},
        });
      const context = Object.assign(() => ({ redirectSystemPath: fixture(nativeKey) }), {
        keys: () => ['./+native-intent.tsx'],
      });
      const config = configModule.getLinkingConfig({}, context, () => ({ segments: [] }), { skipGenerated: true });
      assert.equal(await config.getInitialURL(), path.startsWith('kakao') ? null : path);
    }
  }
});
