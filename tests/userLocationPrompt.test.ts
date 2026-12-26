import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { loadModule } from './helpers/loadModule';
import * as tracking from '../lib/userLocationTracking';

// 재시도와 조용할 때의 확인은 실제 시간을 기다리지 않는다.
mock.timers.enable({ apis: ['setTimeout'] });
const flush = () => new Promise<void>((done) => setImmediate(done));

// 기기 위치가 꺼진 Android처럼, 창을 띄울 수 있으면 앱이 비활성이 됐다가 취소 후 돌아온다.
function setup(status = 'granted', onFailure?: (failed: true) => void, home?: { cached: any; startup: object }, lookup?: { os: string; stream: any; single: Promise<any> }) {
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
  const watching = new Set<any>(), followed: any[] = [];
  const mapStore = { setUserLocation(location: any) { located.push(location); } };
  const { useUserLocation } = loadModule<any>('hooks/useUserLocation.ts', {
    react,
    'react-native': { Platform: { OS: lookup?.os ?? 'android' }, AppState: { currentState: 'active', addEventListener(_: string, fn: any) { listener = fn; return { remove() {} }; } } },
    'expo-location': {
      Accuracy: { High: 4 },
      getForegroundPermissionsAsync: async () => ({ ...permission }),
      requestForegroundPermissionsAsync: async () => { permission.status = 'granted'; away(); return { ...permission }; },
      watchPositionAsync: async (options: any, receive: any) => {
        watching.add(receive);
        // 첫 위치를 찾는 구독만 바로 답한다. 이어지는 추적(10m 간격)은 따로 센다.
        if (options.distanceInterval) followed.push(receive);
        else {
          assert.equal(options.mayShowUserSettingsDialog, false, '위치 켜기 창은 단발 조회만 띄운다');
          if (lookup) setImmediate(() => receive(lookup.stream));
        }
        return { remove() { watching.delete(receive); } };
      },
      getLastKnownPositionAsync: async () => home?.cached ?? null,
      getCurrentPositionAsync: async (options: any) => {
        prompts.push(options.mayShowUserSettingsDialog);
        if (lookup) return lookup.single;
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
  return { prompts, toasts, located, watching, followed, complete: () => complete(), away, render, pressMyLocation() { retry += 1; render(); } };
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

for (const os of ['ios', 'android']) test(`${os}에서 답하지 않는 단발 조회를 기다리지 않고 연속 조회의 최근 위치를 쓴다`, async () => {
  const position = (latitude: number, ageMs: number) => ({ timestamp: Date.now() - ageMs, coords: { latitude, longitude: 127.38, accuracy: 20 } });
  const setupHome = (stream: any, single: Promise<any>) => {
    const fallback: any[] = [];
    const f = setup('granted', undefined, { cached: null, startup: { fallback: (location: any) => fallback.push(location.latitude), release() {} } }, { os, stream, single });
    return { f, fallback };
  };
  const recent = setupHome(position(36.35, 80_000), new Promise(() => {}));
  recent.f.render(); await settle(); recent.f.complete(); await settle();
  assert.deepEqual(recent.f.located.map((location) => location.latitude), [36.35]);
  assert.equal(recent.f.followed.length, 1);
  assert.equal(recent.f.watching.size, 1, '첫 위치를 찾던 구독은 끝내고 추적만 남긴다');

  let answer: (value: any) => void = () => {};
  const old = setupHome(position(35.1, 3600_000), new Promise((resolve) => { answer = resolve; }));
  old.f.render(); await settle(); old.f.complete(); await settle();
  assert.deepEqual([old.fallback, old.f.located.length], [[35.1], 0], '오래된 위치는 첫 지도의 예비로만 쓴다');
  answer(position(36.35, 0)); await settle();
  assert.deepEqual(old.f.located.map((location) => location.latitude), [36.35]);
  assert.equal(old.f.watching.size, 1);
});

test('이용 기록의 완료 응답이 늦어도 이동 추적을 바로 시작한다', async () => {
  const coords = { latitude: 36.35, longitude: 127.38, accuracy: 20 };
  const position = { timestamp: Date.now(), coords };
  const f = setup('granted', undefined, { cached: position, startup: { fallback() {}, release() {} } }, { os: 'ios', stream: position, single: new Promise(() => {}) });
  f.render(); await settle();
  assert.equal(f.followed.length, 1, '완료 응답을 기다리지 않는다');
  f.followed[0]({ ...position, coords: { ...coords, latitude: 36.36 } });
  assert.equal(f.located.at(-1).latitude, 36.36);
});
