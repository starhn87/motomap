import assert from 'node:assert/strict';
import test from 'node:test';
import { create } from 'zustand';
import { loadModule } from './helpers/loadModule';
import type * as Navigation from '../lib/navigation';

const goal = { name: '카페', latitude: 37.5, longitude: 127.1 };
const rain = { regions: ['강남구'], count: 1, worstCondition: '비', maxPop: 80 };

function setup({ weather = null as unknown, hazards = [] as unknown[] } = {}) {
  const pushed: any[] = [], dialogs: any[] = [];
  const closed: string[] = [];
  let launching = false;
  const store = Object.assign(() => {}, {
    getState: () => ({ launching }), setState: (next: { launching: boolean }) => { launching = next.launching; },
  });
  const nav = loadModule<typeof Navigation>('lib/navigation.ts', {
    zustand: { create: () => store },
    'expo-router': { router: { push: (route: any) => { pushed.push(route.params); } } },
    '@/lib/dialog': { appAlert: (title: string, _message: string, buttons: any[]) => { dialogs.push({ title, press: (text: string) => buttons.find((b) => b.text === text).onPress() }); return () => { closed.push(title); }; } },
    '@/constants/hazards': { HAZARDS: { pothole: { label: '포트홀' } } },
    '@/stores/useMapStore': { useMapStore: { getState: () => ({ userLocation: null }) } },
    '@/lib/api/hazards': { fetchNearbyHazards: async () => hazards },
    '@/lib/api/weather': { checkRouteWeather: async () => weather },
  });
  return { nav, pushed, dialogs, closed, isLaunching: () => launching };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('미리보기는 바로 열리고, 나타날 때까지 연타를 막으며 그때 검색 창을 닫게 한다', async () => {
  const f = setup();
  let closed = 0;
  const entered = f.nav.openNavigation(goal, undefined, undefined, () => { closed += 1; });
  assert.equal(f.pushed.length, 1);
  assert.equal(f.pushed[0].covered, '1');
  assert.equal(await f.nav.openNavigation(goal), false, '나타나기 전에 다시 누르면 무시한다');
  assert.equal(f.pushed.length, 1);
  const check = f.nav.getLaunchCheck(f.pushed[0].check)!;
  assert.equal(closed, 0);
  check.ready(); check.ready();
  assert.equal(closed, 1);
  assert.equal(f.isLaunching(), false);
  assert.equal((await check.warnings).length, 0);
  check.settle(true);
  assert.equal(await entered, true);
  assert.equal(f.nav.getLaunchCheck(f.pushed[0].check), undefined);
});

test('날씨와 위험을 차례로 묻고 하나라도 취소하면 들어가지 않은 것으로 본다', async () => {
  const f = setup({ weather: rain, hazards: [{ id: 'h', type: 'pothole', staleness: 0 }] });
  void f.nav.openNavigation(goal);
  const check = f.nav.getLaunchCheck(f.pushed[0].check)!;
  const warnings = await check.warnings;
  assert.deepEqual(Array.from(warnings, (w) => w.title), ['경로에 비 예보가 있어요', '경로 주변에 노면 위험이 있어요']);
  assert.equal(warnings[0].message, '강남구, 강수확률 80%');
  const go = f.nav.confirmLaunchWarnings(warnings);
  f.dialogs[0].press('출발');
  await new Promise((resolve) => setTimeout(resolve, f.nav.MODAL_CLOSE_MS + 50));
  assert.equal(f.dialogs.length, 2);
  f.dialogs[1].press('취소');
  assert.equal(await go, false);
  check.settle(false);
});

test('떠 있는 경고만 거두고 다음 경고는 띄우지 않는다', async () => {
  const warnings = [{ title: '날씨', message: '' }, { title: '위험', message: '' }];
  const f = setup();
  const open = new AbortController();
  const first = f.nav.confirmLaunchWarnings(warnings, open.signal);
  open.abort();
  assert.equal(await first, null);
  assert.deepEqual([f.closed, f.dialogs.length], [['날씨'], 1]);
  const between = new AbortController();
  const second = f.nav.confirmLaunchWarnings(warnings, between.signal);
  f.dialogs[1].press('출발');
  await settle();
  between.abort();
  assert.equal(await second, null, '첫 경고에 답했어도 남은 경고를 묻지 못했으면 출발이 아니다');
  assert.equal(f.dialogs.length, 2);
});

test('거두는 창이 이미 다른 창으로 바뀌었으면 그 창은 남긴다', () => {
  const { appAlert, useDialogStore } = loadModule<any>('lib/dialog.ts', { zustand: { create } });
  const close = appAlert('경로 날씨 주의');
  close();
  assert.equal(useDialogStore.getState().dialog, null);
  const closeOld = appAlert('경로 날씨 주의');
  appAlert('업데이트');
  closeOld();
  assert.equal(useDialogStore.getState().dialog.title, '업데이트');
});

/** 훅의 상태와 효과를 순서대로 실행하는 최소 대역. */
function hook(warnings: { title: string; message: string }[], confirm: (signal: AbortSignal) => Promise<boolean | null>) {
  const slots: any[] = [], effects: any[] = [], tasks: (() => void)[] = [], settled: boolean[] = [];
  let cursor = 0, ec = 0, dirty = false, cancelled = 0, asked = 0, ready = 0;
  const react = {
    useState(initial: any) { const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], (v: any) => { if (!Object.is(v, slots[i])) { slots[i] = v; dirty = true; } }]; },
    useRef(initial: any) { return react.useState(() => ({ current: initial }))[0]; },
    useCallback: (fn: any) => fn,
    useEffect(fn: any, deps: any[]) { const i = ec++, old = effects[i]; if (old && deps.every((v, n) => Object.is(v, old.deps[n]))) return;
      tasks.push(() => { old?.cleanup?.(); effects[i] = { deps, cleanup: fn() }; }); },
  };
  const { useLaunchCheck } = loadModule<any>('hooks/useLaunchCheck.ts', {
    react, '@/lib/navigation': { MODAL_CLOSE_MS: 0, confirmLaunchWarnings: (_: unknown, signal: AbortSignal) => { asked++; return confirm(signal); },
      getLaunchCheck: () => ({ warnings: Promise.resolve(warnings), ready() { ready++; }, settle(v: boolean) { settled.push(v); } }) },
  }, { AbortController });
  const props = { shown: false, modalOpen: false };
  let result: any;
  const render = () => { do { dirty = false; cursor = ec = 0; result = useLaunchCheck('1', props.shown, props.modalOpen, () => { cancelled++; }); while (tasks.length) tasks.shift()!(); } while (dirty); return result; };
  const flush = async () => { for (let i = 0; i < 4; i++) { await settle(); render(); } return result; };
  render();
  return { props, render, flush, settled, state: () => ({ checked: result.checked, asked, cancelled, ready }), unmount: () => effects.forEach((e) => e?.cleanup?.()) };
}

test('경고가 있으면 화면이 나타나고 검색 창이 없을 때만 한 번 묻고, 그 전에는 안내를 시작할 수 없다', async () => {
  const f = hook([{ title: '날씨', message: '' }], async () => true);
  await f.flush();
  assert.deepEqual([f.state().asked, f.state().checked], [0, false]);
  f.props.shown = true; f.props.modalOpen = true; await f.flush();
  assert.equal(f.state().asked, 0);
  f.props.modalOpen = false; await f.flush();
  assert.deepEqual([f.state().asked, f.state().checked, f.state().cancelled], [1, true, 0]);
  assert.deepEqual(f.settled, [true]);
});

test('경고를 취소하면 앞 화면으로 돌아가고, 경고가 없으면 묻지 않고 풀린다', async () => {
  const no = hook([{ title: '날씨', message: '' }], async () => false);
  no.props.shown = true; await no.flush();
  assert.deepEqual([no.state().cancelled, no.state().checked], [1, false]);
  assert.equal(no.settled[0], false);
  const clear = hook([], async () => { throw Error('묻지 않아야 한다'); });
  await clear.flush();
  assert.equal(clear.state().checked, true);
});

test('경고에 답하기 전에 화면을 떠나면 창을 거두고, 돌아오면 다시 묻고, 그 전에는 안내를 시작하지 않는다', async () => {
  let answer: (go: boolean) => void = () => {};
  const signals: AbortSignal[] = [];
  const f = hook([{ title: '날씨', message: '' }], (signal) => new Promise((resolve) => {
    signals.push(signal); answer = resolve; signal.addEventListener('abort', () => resolve(null));
  }));
  f.props.shown = true; await f.flush();
  f.props.shown = false; await f.flush();
  assert.equal(signals[0].aborted, true);
  assert.deepEqual([f.state().checked, f.state().cancelled, f.settled.length], [false, 0, 0]);
  f.props.shown = true; await f.flush();
  assert.deepEqual([f.state().asked, signals[1].aborted], [2, false]);
  answer(true); await f.flush(); await f.flush();
  assert.equal(f.state().checked, true);
  f.props.shown = false; await f.flush();
  f.props.shown = true; await f.flush();
  assert.equal(f.state().asked, 2, '답한 뒤에는 다시 묻지 않는다');
  const gone = hook([{ title: '날씨', message: '' }], (signal) => new Promise((resolve) => {
    signals.push(signal); signal.addEventListener('abort', () => resolve(null));
  }));
  gone.props.shown = true; await gone.flush();
  gone.unmount(); await settle();
  assert.equal(signals[2].aborted, true);
  assert.equal(gone.state().cancelled, 0, '이미 떠난 화면이 새 화면을 닫지 않는다');
});

test('조회가 먼저 끝나도 화면이 나타난 뒤에 끝났다고 알려 검색 창이 일찍 닫히지 않는다', async () => {
  const f = hook([], async () => true);
  await f.flush();
  assert.equal(f.state().checked, true);
  assert.deepEqual(f.settled, []);
  f.props.shown = true; await f.flush();
  assert.deepEqual(f.settled, [true]);
});
