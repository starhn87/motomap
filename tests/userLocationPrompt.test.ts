import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import * as tracking from '../lib/userLocationTracking';

const flush = () => new Promise<void>((done) => setImmediate(done));

// 기기 위치가 꺼진 Android처럼, 창을 띄울 수 있으면 앱이 비활성이 됐다가 취소 후 돌아온다.
function setup(status = 'granted', onFailure?: (failed: true) => void, home?: { cached: any; startup: object }) {
  const slots: any[] = [];
  const effects: { deps: any[]; cleanup?: () => void }[] = [];
  let slot = 0, effect = 0, retry = 0, dirty = false;
  let pending: (() => void)[] = [];
  let listener: (state: string) => void = () => {};
  const prompts: boolean[] = [];
  const toasts: string[] = [];
  const permission = { status };
  const react = {
    useState(initial: any) {
      const i = slot++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], (value: any) => { if (slots[i] !== value) { slots[i] = value; dirty = true; } }];
    },
    useRef(initial: any) { return react.useState({ current: initial })[0]; },
    useEffect(run: any, deps: any[]) {
      const i = effect++;
      if (effects[i]?.deps.every((value, n) => Object.is(value, deps[n]))) return;
      pending.push(() => { effects[i]?.cleanup?.(); effects[i] = { deps, cleanup: run() }; });
    },
  };
  const away = () => { listener('background'); render(); listener('active'); render(); };
  const privacy = { revision: 1 };
  const located: any[] = [];
  let complete = () => {};
  const mapStore = { setUserLocation(location: any) { located.push(location); } };
  const { useUserLocation } = loadModule<any>('hooks/useUserLocation.ts', {
    react,
    'react-native': { AppState: { currentState: 'active', addEventListener(_: string, fn: any) { listener = fn; return { remove() {} }; } } },
    'expo-location': {
      Accuracy: { High: 4 },
      getForegroundPermissionsAsync: async () => ({ ...permission }),
      requestForegroundPermissionsAsync: async () => { permission.status = 'granted'; away(); return { ...permission }; },
      getLastKnownPositionAsync: async () => home?.cached ?? null,
      getCurrentPositionAsync: async (options: any) => {
        prompts.push(options.mayShowUserSettingsDialog);
        if (options.mayShowUserSettingsDialog) away();
        throw new Error('위치가 꺼져 있음');
      },
    },
    '@/stores/useMapStore': { useMapStore: (select: any) => select(mapStore) },
    '@/lib/guideSession': { useGuideSession: () => false },
    '@/lib/toast': { toast: { info(title: string) { toasts.push(title); } } },
    '@/lib/userLocationTracking': tracking,
    '@/lib/locationPrivacy': { LocationUsageLimitError: class extends Error {} },
    '@/stores/useLocationPrivacyStore': {
      useLocationPrivacyStore: Object.assign((select: any) => select(privacy), { getState: () => privacy }),
      locationUseAllowed: () => true,
      withLocationUse: async (_: string, __: string, run: any) => {
        const result = await run();
        if (home) await new Promise<void>((resolve) => { complete = resolve; });
        return result;
      },
    },
  });
  function render() {
    do {
      dirty = false; slot = 0; effect = 0;
      useUserLocation(true, false, retry, home?.startup, onFailure);
      const run = pending; pending = [];
      run.forEach((fn) => fn());
    } while (dirty);
  }
  return { prompts, toasts, located, complete: () => complete(), away, render, pressMyLocation() { retry += 1; render(); } };
}
const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };

test('위치 켜기 창을 닫은 뒤 자동으로 다시 추적할 때는 창을 다시 띄우지 않는다', async () => {
  const f = setup();
  f.render();
  await settle();
  assert.deepEqual(f.prompts, [true, false]);
  f.away();
  await settle();
  assert.deepEqual(f.prompts, [true, false, false]);
  f.pressMyLocation();
  await settle();
  assert.deepEqual(f.prompts, [true, false, false, true, false]);
});

test('권한창 때문에 다시 추적할 때는 위치 켜기 창을 한 번 띄울 수 있다', async () => {
  const f = setup('undetermined');
  f.render();
  await settle();
  assert.deepEqual(f.prompts, [true, false]);
});

test('실패를 직접 받는 화면에서는 알림 대신 그 화면에만 알린다', async () => {
  const home = setup();
  home.render();
  await settle();
  assert.ok(home.toasts.length > 0);
  const failures: boolean[] = [];
  const navi = setup('granted', (failed) => failures.push(failed));
  navi.render();
  await settle();
  assert.ok(failures.length > 0);
  assert.deepEqual(navi.toasts, []);
});

test('권한이 거부된 경우도 실패를 받는 화면에 알린다', async () => {
  const failures: boolean[] = [];
  const navi = setup('denied', (failed) => failures.push(failed));
  navi.render();
  await settle();
  assert.deepEqual(failures, [true]);
  assert.deepEqual(navi.prompts, []);
});

test('홈은 최근 위치를 이용 기록의 완료 응답 전에 바로 쓰고, 오래되거나 넓은 위치는 예비로만 넘긴다', async () => {
  const coords = { latitude: 36.35, longitude: 127.38 };
  const at = (minutes: number, accuracy: number) => ({ timestamp: Date.now() - minutes * 60_000, coords: { ...coords, accuracy } });
  for (const [cached, recent] of [[at(5, 100), true], [at(60, 20), false], [at(1, 5000), false]] as const) {
    const fallback: any[] = []; let released = 0;
    const f = setup('granted', undefined, { cached, startup: { fallback: (location: any) => fallback.push({ ...location }), release: () => { released++; } } });
    f.render();
    await settle();
    assert.deepEqual(f.located.map((location) => ({ ...location })), recent ? [coords] : []);
    assert.deepEqual(fallback, recent ? [] : [coords]);
    f.complete();
    await settle();
    assert.ok(released > 0, '현재 위치 조회가 실패하면 더 기다리지 않게 한다');
  }
});
