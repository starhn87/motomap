import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import * as tracking from '../lib/userLocationTracking';

const flush = () => new Promise<void>((done) => setImmediate(done));

// 기기 위치가 꺼진 Android처럼, 창을 띄울 수 있으면 앱이 비활성이 됐다가 취소 후 돌아온다.
function setup(status = 'granted') {
  const slots: any[] = [];
  const effects: { deps: any[]; cleanup?: () => void }[] = [];
  let slot = 0, effect = 0, retry = 0, dirty = false;
  let pending: (() => void)[] = [];
  let listener: (state: string) => void = () => {};
  const prompts: boolean[] = [];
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
  const mapStore = { setUserLocation() {} };
  const { useUserLocation } = loadModule<any>('hooks/useUserLocation.ts', {
    react,
    'react-native': { AppState: { currentState: 'active', addEventListener(_: string, fn: any) { listener = fn; return { remove() {} }; } } },
    'expo-location': {
      Accuracy: { High: 4 },
      getForegroundPermissionsAsync: async () => ({ ...permission }),
      requestForegroundPermissionsAsync: async () => { permission.status = 'granted'; away(); return { ...permission }; },
      getLastKnownPositionAsync: async () => null,
      getCurrentPositionAsync: async (options: any) => {
        prompts.push(options.mayShowUserSettingsDialog);
        if (options.mayShowUserSettingsDialog) away();
        throw new Error('위치가 꺼져 있음');
      },
    },
    '@/stores/useMapStore': { useMapStore: (select: any) => select(mapStore) },
    '@/lib/guideSession': { useGuideSession: () => false },
    '@/lib/toast': { toast: { info() {} } },
    '@/lib/userLocationTracking': tracking,
    '@/lib/locationPrivacy': { LocationUsageLimitError: class extends Error {} },
    '@/stores/useLocationPrivacyStore': {
      useLocationPrivacyStore: Object.assign((select: any) => select(privacy), { getState: () => privacy }),
      locationUseAllowed: () => true,
      withLocationUse: async (_: string, __: string, run: any) => run(),
    },
  });
  function render() {
    do {
      dirty = false; slot = 0; effect = 0;
      useUserLocation(true, false, retry);
      const run = pending; pending = [];
      run.forEach((fn) => fn());
    } while (dirty);
  }
  return { prompts, away, render, pressMyLocation() { retry += 1; render(); } };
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
