import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

// Android에서 '뒤로' 나간 뒤 다시 열면 스토어에 이전 로그인·위치 상태가 남은 채 루트가 새로 마운트된다.
test('이전 상태가 남아 있어도 화면 스택은 복원이 끝난 뒤 한 번만 만든다', () => {
  const path = 'components/ActiveRootLayout.tsx';
  const names = [...readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
    .matchAll(/(?:from|import) '([^']+)'/g)].map((match) => match[1]);
  const slots: any[] = [], tasks: (() => void)[] = [];
  let cursor = 0, dirty = false;
  const react = {
    useState(initial: any) { const i = cursor++; if (!(i in slots)) slots[i] = initial;
      return [slots[i], (v: any) => { if (v !== slots[i]) { slots[i] = v; dirty = true; } }]; },
    useRef(initial: any) { return react.useState({ current: initial })[0]; },
    useEffect(fn: any, deps: any[]) { const i = cursor++; const old = slots[i]; if (old && deps.every((v, n) => Object.is(v, old[n]))) return;
      slots[i] = deps; tasks.push(fn); },
  };
  const auth: any = { status: 'signed_out', session: null, restoreError: null,
    initialize() { auth.status = 'restoring'; dirty = true; } };
  const privacy: any = { ready: true, browsing: false, status: 'active', version: 'v', actor: null, error: null,
    load() { privacy.ready = false; dirty = true; }, restore() { privacy.load(); } };
  const store = (state: any) => Object.assign((select: any) => select(state), { getState: () => state });
  const stub: any = new Proxy(function () {}, { get: (_t, key) => key === Symbol.toPrimitive ? () => '' : key === 'then' ? undefined : stub, apply: () => stub });
  const jsx = (type: any, props: any) => ({ type, props });
  const deps: Record<string, unknown> = Object.fromEntries(names.map((name) => [name, stub]));
  Object.assign(deps, {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Platform: { OS: 'android' }, StyleSheet: { create: (x: any) => x }, View: 'View', Text: 'Text', Pressable: 'Pressable' },
    'expo-font': { useFonts: () => [true, null] },
    'expo-constants': { __esModule: true, default: {} },
    '@sentry/react-native': { wrap: (component: any) => component },
    '@/lib/analytics': { posthog: null, useScreenTracking() {} },
    '@/lib/appVersion': { getAppReleaseContext: () => ({}) },
    '@/lib/guideEvents': { registerGuideEvents() {} },
    '@/modules/kakao-navi': { getKakaoNaviCapabilities: () => ({ bridgeVersion: 200 }) },
    '@/components/ServiceLoadingScreen': { __esModule: true, default: 'Loading' },
    '@/lib/locationPrivacy': { LOCATION_CONSENT_VERSION: 'v' },
    '@/stores/useAuthStore': { useAuthStore: store(auth) },
    '@/stores/useLocationPrivacyStore': { useLocationPrivacyStore: store(privacy) },
    '@/stores/useThemeStore': { useThemeStore: store({ loadMode() {} }) },
    '@/stores/useMapStore': { useMapStore: store({ async loadShowFavorites() {} }) },
  });
  const { default: Root } = loadModule<{ default: (props: object) => any }>(path, deps, { process: { env: {} }, setTimeout: () => 0 });
  const Layout = Root({}).props.children.type;
  const shown: string[] = [];
  const render = () => {
    do {
      dirty = false; cursor = 0;
      const { type } = Layout({});
      const name = typeof type === 'string' ? type : type.name;
      if (shown.at(-1) !== name) shown.push(name);
      while (tasks.length) tasks.shift()!();
    } while (dirty);
  };
  render();
  assert.deepEqual(shown, ['Loading'], '복원 전에 만든 스택은 곧 내려가 링크로 받은 화면을 잃는다');
  auth.status = 'signed_out'; privacy.ready = true;
  render();
  assert.deepEqual(shown, ['Loading', 'ActiveRootLayoutNav']);
});
