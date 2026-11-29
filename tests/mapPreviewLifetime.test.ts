import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

test('iOS 지도 탭은 경로 미리보기 스택에서만 홈 지도 렌더러를 내린다', () => {
  let routes = ['(tabs)'];
  let index = 0;
  const navigation = { getState: () => ({ routes: routes.map(name => ({ name })), index }) };
  const platform = { OS: 'ios' };
  const tab = loadModule<{ default: () => { props: { suspendMap?: boolean } } }>('app/(tabs)/index.tsx', {
    '@/components/map/MapHome': { __esModule: true, default: 'MapHome' },
    '@/components/navigation/NativeTabScreen': { withNativeTabScreen: (screen: unknown) => screen },
    react: { useCallback: (fn: unknown) => fn, useSyncExternalStore: (_sub: unknown, snapshot: () => boolean) => snapshot() },
    'react/jsx-runtime': { jsx: (type: unknown, props: unknown) => ({ type, props }) },
    'react-native': { Platform: platform },
    'expo-router': { useNavigation: () => navigation },
  });
  const suspended = () => Boolean(tab.default().props.suspendMap);
  assert.equal(suspended(), false);
  routes.push('search'); index++;
  assert.equal(suspended(), false);
  routes.push('navi'); index++;
  assert.equal(suspended(), true);
  routes.push('place-preview'); index++;
  assert.equal(suspended(), true);
  platform.OS = 'android';
  assert.equal(suspended(), false);
  platform.OS = 'ios';
  index = 0;
  assert.equal(suspended(), false);
});
