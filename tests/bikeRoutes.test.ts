import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import { allowedLocationPrivacy } from './helpers/allowedLocationPrivacy';
import type * as Provider from '../lib/providerErrors';
import type * as Errors from '../lib/kakaoRouteErrors';
import type { BikeRoute, RoutePriority } from '../modules/kakao-navi';
import type { useBikeRoutes } from '../hooks/useBikeRoutes';

class LocationUsageLimitError extends Error {}

const route: BikeRoute = { distance: 1200, duration: 100, polyline: [127, 37, 128, 38] };

// 실제 훅의 effect·상태를 실행한다. 자동화 SDK·서버·계정 데이터는 사용하지 않는다.
function setup(request: (vias: number[], priority: RoutePriority) => Promise<BikeRoute>, course = true, allowed = true, os = 'ios',
  options: Partial<Parameters<typeof useBikeRoutes>[0]> = {}) {
  const provider = loadModule<typeof Provider>('lib/providerErrors.ts', {});
  const errors = loadModule<typeof Errors>('lib/kakaoRouteErrors.ts', { '@/lib/providerErrors': provider });
  const values: unknown[] = [];
  const effects: { deps?: unknown[]; cleanup?: () => void }[] = [];
  const scheduled: (() => void)[] = [];
  const timers = new Map<number, () => void>();
  let nextTimer = 0;
  let stateIndex = 0;
  let effectIndex = 0;
  let calls = 0;
  let nativeCalls = 0;
  let extraTrafficCalls = 0;
  const trafficParts = [{ state: 4, coords: [{ longitude: 127, latitude: 37 }, { longitude: 128, latitude: 38 }] }];
  const module = loadModule<{ useBikeRoutes: typeof useBikeRoutes }>('hooks/useBikeRoutes.ts', {
    'react-native': { Platform: { OS: os } },
    '@/stores/useLocationPrivacyStore': { ...allowedLocationPrivacy,providerLocationAllowed: () => allowed },
    react: {
      useMemo: (calculate: () => unknown) => calculate(),
      useRef(initial: unknown) {
        const index = stateIndex++;
        if (!(index in values)) values[index] = { current: initial };
        return values[index];
      },
      useState(initial: unknown) {
        const index = stateIndex++;
        if (!(index in values)) values[index] = initial;
        return [values[index], (next: unknown) => {
          values[index] = typeof next === 'function' ? next(values[index]) : next;
        }];
      },
      useEffect(run: () => (() => void) | undefined, deps: unknown[]) {
        const index = effectIndex++;
        const previous = effects[index];
        if (previous?.deps && deps.every((dep, i) => Object.is(dep, previous.deps![i]))) return;
        scheduled.push(() => {
          previous?.cleanup?.();
          effects[index] = { deps, cleanup: run() };
        });
      },
    },
    '@/modules/kakao-navi': {
      __esModule: true, default: { requestBikeRoute: async (_a: number, _b: number, _c: number, _d: number, vias: number[], priority: RoutePriority) => {
        calls += 1;
        nativeCalls += 1;
        return request(vias, priority);
      } },
      ROUTE_PRIORITIES: [{ value: 0, label: '추천' }, { value: 1, label: '시간 우선' }, { value: 2, label: '거리 우선' }, { value: 4, label: '큰길 우선' }],
      ...errors,
      pairsFromFlat: (flat: number[]) => Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2], flat[i * 2 + 1]]),
    },
    '@/lib/navigation': { sampleWaypoints: (pairs: number[][], count: number) => pairs.slice(0, count) },
    '@/lib/locationPrivacy': { LocationUsageLimitError },
    '@/lib/kakaoNaviInit': { ensureKakaoNaviReady: async () => {
      if (os === 'android') throw new Error('Android cannot initialize the iOS module');
      provider.requireProviderAvailable('kakao-navi');
    } },
    '@/lib/api/directions': {
      fetchBikeTraffic: async () => { extraTrafficCalls += 1; return []; },
      fetchBikePreview: async (_start: number[], _goal: number[], vias: number[][], priority: RoutePriority) => {
        calls += 1;
        try {
          return { route: await request(vias.flat(), priority), trafficParts };
        } catch (error) {
          const code = (error as { rest?: string }).rest;
          throw code ? new provider.ProviderError('kakao-directions', 'preview', 'invalid_request', undefined, code) : error;
        }
      },
    },
    '@/lib/toast': { toast: { info() {} } },
    '@/lib/analytics': { track: { navigationPreviewed() {}, routeFailed() {} } },
    '@/lib/kakaoRouteErrors': errors,
    '@/lib/providerErrors': provider,
  }, {
    AbortController,
    setTimeout: (callback: () => void) => { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearTimeout: (id: number) => timers.delete(id),
  });
  const args: Parameters<typeof useBikeRoutes>[0] = {
    start: [127, 37], startName: null,
    goal: { longitude: 128, latitude: 38, name: '테스트 목적지' },
    userVias: [], courseVias: course ? [127.1, 37.1, 127.2, 37.2] : [], isCourseMode: course,
    ...options,
  };
  const render = () => {
    stateIndex = effectIndex = 0;
    const view = module.useBikeRoutes(args);
    while (scheduled.length) scheduled.shift()!();
    return view;
  };
  const settle = async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
    return render();
  };
  render();
  return {
    render, settle, calls: () => calls, nativeCalls: () => nativeCalls, extraTrafficCalls: () => extraTrafficCalls, trafficParts,
    args,
    timeout: () => { for (const timer of [...timers.values()]) timer(); },
    unmount: () => effects.forEach((effect) => effect.cleanup?.()),
  };
}

test('위치 미사용·공급자 미선택 상태는 SDK 요청과 영구 로딩 대신 설정 안내로 종료한다', async () => {
  const f=setup(async()=>route,false,false);
  const view=await f.settle();
  assert.equal(view.loading,false);
  assert.match(view.routeError ?? '',/위치정보 설정/);
  assert.equal(view.canRetryRoute,false);
  assert.equal(f.calls(),0);
});

test('인증·일시 장애는 경유지 축소/코스 출발지 재요청 없이 오류 상태로 끝난다', async () => {
  for (const code of ['G401', 'G503', 'C103', '20411']) {
    const hook = setup(async () => { throw { code: `E_KNSDK_ROUTE_${code}`, message: 'secret-key' }; });
    const view = await hook.settle();
    assert.equal(hook.calls(), 1);
    assert.equal(view.loading, false);
    assert.equal(view.courseOnly, false);
    assert.ok(view.routeError);
    assert.equal(view.routeError.includes('secret-key'), false);
    assert.equal(view.canRetryRoute, code !== 'G401');
    hook.unmount();
  }
});

test('경유지 단절 20412는 축소 후 성공한 실제 경유지를 유지한다', async () => {
  const hook = setup(async (vias) => {
    if (vias.length > 2) throw { code: 'E_KNSDK_ROUTE_20412' };
    return route;
  });
  const view = await hook.settle();
  assert.equal(hook.calls(), 2);
  assert.equal(view.route?.distance, route.distance);
  assert.equal(view.activeVias?.length, 2);
  assert.equal(view.routeError, null);
  hook.unmount();
});

test('안내 중 편집한 경유지는 20412 실패와 재시도에서도 생략하지 않는다', async () => {
  const requested: number[][] = [];
  let connected = false;
  const via = { name: '테스트 경유지', longitude: 127.1, latitude: 37.1 };
  const expected = [via.longitude, via.latitude];
  const hook = setup(async (vias) => {
    requested.push(vias);
    if (vias.length && !connected) throw { code: 'E_KNSDK_ROUTE_20412' };
    return route;
  }, false, true, 'ios', { userVias: [via], preserveVias: true });

  const failed = await hook.settle();
  assert.deepEqual(requested, [expected]);
  assert.equal(failed.route, undefined);
  assert.ok(failed.routeError);

  connected = true;
  failed.retryRoute();
  hook.render();
  const retried = await hook.settle();
  assert.deepEqual(requested.slice(0, 2), [expected, expected]);
  assert.deepEqual(retried.activeVias, expected);
  assert.equal(retried.route?.distance, route.distance);
  hook.unmount();
});

test('현재 출발지 단절 20410은 기존 코스 출발지 폴백을 유지한다', async () => {
  const hook = setup(async () => { throw { code: 'E_KNSDK_ROUTE_20410' }; });
  const view = await hook.settle();
  assert.equal(view.courseOnly, true);
  assert.equal(view.effStart?.[0], 127.1);
  hook.unmount();
});

test('설정 실패 후 수동 재시도·다른 경로 옵션도 네이티브 재호출을 막는다', async () => {
  const hook = setup(async () => { throw { code: 'E_KNSDK_ROUTE_G401' }; });
  const view = await hook.settle();
  view.retryRoute();
  hook.render();
  await hook.settle();
  view.setPriority(1);
  hook.render();
  const changed = await hook.settle();
  assert.equal(hook.calls(), 1);
  assert.equal(changed.loading, false);
  assert.equal(changed.canRetryRoute, false);
  hook.unmount();
});

test('출발 위치를 찾는 동안 옵션은 조회할 수 있는 것처럼 보이지 않는다', async () => {
  const hook = setup(async () => route, false, true, 'ios', { start: null });
  const view = await hook.settle();
  assert.equal(hook.calls(), 0);
  assert.ok(view.alternatives.every((option) => option.loading));
  hook.unmount();
});

test('20초 제한 뒤 도착한 응답은 오류 상태를 덮거나 경유지 요청을 이어가지 않는다', async () => {
  let resolve!: (value: BikeRoute) => void;
  const hook = setup(() => new Promise((done) => { resolve = done; }), false);
  await hook.settle();
  hook.timeout();
  resolve(route);
  const view = await hook.settle();
  assert.equal(view.loading, false);
  assert.match(view.routeError ?? '', /응답이 늦어/);
  assert.equal(view.route, undefined);
  assert.equal(hook.calls(), 1);
  hook.unmount();
});

test('비교 옵션을 순차 확보하고 옵션마다 실제 경유지를 안내 선택과 함께 보존한다', async () => {
  const priorities: RoutePriority[] = [];
  const hook = setup(async (vias, priority) => {
    priorities.push(priority);
    if (priority === 1 && vias.length > 2) throw { code: 'E_KNSDK_ROUTE_20412' };
    return { ...route, duration: 100 + priority };
  });
  let view = hook.render();
  for (let i = 0; i < 8; i++) view = await hook.settle();
  assert.deepEqual(priorities, [0, 1, 1, 2, 4]);
  assert.equal(view.alternatives.filter((option) => option.route).length, 4);
  assert.equal(view.alternatives.find((option) => option.value === 0)?.vias?.length, 4);
  assert.equal(view.alternatives.find((option) => option.value === 1)?.vias?.length, 2);
  view.setPriority(1);
  view = hook.render();
  assert.equal(view.route?.duration, 101);
  assert.equal(view.activeVias?.length, 2);
  view.setPriority(0);
  view = hook.render();
  assert.equal(view.route?.duration, 100);
  assert.equal(view.activeVias?.length, 4);
  assert.equal(hook.calls(), 5);
  hook.unmount();
});

test('비교 요청 실패는 선택 경로를 유지하고 나머지 자동 요청을 멈춘다', async () => {
  const hook = setup(async (_vias, priority) => {
    if (priority !== 0) throw { code: 'E_KNSDK_ROUTE_G503' };
    return route;
  }, false);
  let view = hook.render();
  for (let i = 0; i < 5; i++) view = await hook.settle();
  assert.equal(view.route?.distance, route.distance);
  assert.equal(view.loading, false);
  assert.equal(view.routeError, null);
  assert.ok(view.alternatives.find((option) => option.value === 1)?.error);
  assert.equal(hook.calls(), 2);
  assert.ok(view.alternatives.every((option) => !option.loading), '자동 비교 중단 후 대기 옵션에 스피너를 남기지 않는다');
  hook.unmount();
});

test('순차 조회 중 대기 카드도 로딩을 표시하고 완료한 경로만 지도에 제공한다', async () => {
  let finish!: (value: BikeRoute) => void;
  const h = setup(() => new Promise((resolve) => { finish = resolve; }), false);
  let view = h.render();
  assert.equal(view.alternatives.filter((option) => option.loading).length, 4);
  assert.equal(view.mapRoutes.length, 0);
  await h.settle();
  finish(route);
  view = await h.settle();
  assert.equal(view.alternatives.filter((option) => option.loading).length, 3);
  assert.equal(view.mapRoutes.length, 1);
  assert.equal(view.mapRoutes[0].value, 0);
  h.args.enabled = false;
  view = h.render();
  assert.ok(view.alternatives.every((option) => !option.loading));
  h.unmount();
});

test('지점 변경 즉시 이전 경로를 숨기고 늦게 끝난 비교 응답을 버린다', async () => {
  let resolveComparison!: (value: BikeRoute) => void;
  const hook = setup(async (_vias, priority) => priority === 1
    ? new Promise((resolve) => { resolveComparison = resolve; }) : route, false);
  await hook.settle();
  await hook.settle();
  hook.args.goal = { name: '새 목적지', longitude: 129, latitude: 36 };
  const changed = hook.render();
  assert.equal(changed.route, undefined);
  assert.ok(changed.alternatives.every((option) => !option.route));
  resolveComparison({ ...route, distance: 9999 });
  let view = await hook.settle();
  assert.notEqual(view.alternatives.find((option) => option.value === 1)?.route?.distance, 9999);
  hook.args.enabled = false;
  view = hook.render();
  const calls = hook.calls();
  await hook.settle();
  assert.equal(hook.calls(), calls);
  assert.ok(view.alternatives.every((option) => !option.loading));
  hook.unmount();
});


test('Android 미리보기는 iOS SDK 없이 REST 경로와 같은 응답의 교통을 표시한다', async () => {
  const hook = setup(async () => route, false, true, 'android');
  const view = await hook.settle();
  assert.equal(view.route, route);
  assert.equal(view.trafficParts, hook.trafficParts);
  assert.equal(hook.nativeCalls(), 0);
  assert.equal(hook.extraTrafficCalls(), 0);
  hook.unmount();
});


test('Android는 선택 경로를 받은 뒤 나머지 옵션을 한꺼번에 요청하고 도착한 순서대로 보인다', async () => {
  const pending = new Map<RoutePriority, (value: BikeRoute) => void>();
  const hook = setup((_vias, priority) => new Promise((resolve) => { pending.set(priority, resolve); }), false, true, 'android');
  await hook.settle();
  assert.deepEqual([...pending.keys()], [0], '선택 경로를 먼저 받는다');
  pending.get(0)!(route);
  await hook.settle();
  assert.deepEqual([...pending.keys()], [0, 1, 2, 4]);
  pending.get(4)!({ ...route, duration: 104 });
  let view = await hook.settle();
  assert.equal(view.alternatives.find((option) => option.value === 4)?.route?.duration, 104);
  assert.deepEqual(view.alternatives.filter((option) => option.loading).map((option) => option.value), [1, 2]);
  // 기다리는 카드를 눌러도 다시 요청하지 않고, 다른 카드의 요청도 이어진다.
  view.setPriority(2);
  hook.render();
  pending.get(2)!({ ...route, duration: 102 });
  pending.get(1)!({ ...route, duration: 101 });
  view = await hook.settle();
  assert.equal(view.route?.duration, 102);
  assert.equal(view.alternatives.filter((option) => option.route).length, 4);
  assert.equal(hook.calls(), 4);
  hook.unmount();
});

test('Android 비교 옵션 하나가 실패하거나 늦어도 다른 옵션은 그대로 보인다', async () => {
  const hook = setup(async (_vias, priority) => {
    if (priority === 1) throw { code: 'E_KNSDK_ROUTE_G503' };
    if (priority === 2) return new Promise<BikeRoute>(() => {});
    return route;
  }, false, true, 'android');
  await hook.settle();
  let view = await hook.settle();
  assert.ok(view.alternatives.find((option) => option.value === 1)?.error);
  assert.ok(view.alternatives.find((option) => option.value === 4)?.route);
  assert.deepEqual(view.alternatives.filter((option) => option.loading).map((option) => option.value), [2]);
  hook.timeout();
  view = await hook.settle();
  assert.match(view.alternatives.find((option) => option.value === 2)?.error ?? '', /응답이 늦어/);
  assert.equal(view.route?.distance, route.distance);
  assert.equal(hook.calls(), 4, '실패한 옵션을 스스로 다시 요청하지 않는다');
  hook.unmount();
});

test('Android에서 지점이 바뀌거나 화면이 가려지면 함께 보낸 요청의 늦은 응답을 모두 버린다', async () => {
  const late: (() => void)[] = [];
  const hook = setup(async (_vias, priority) => priority === 0 ? route
    : new Promise((resolve) => { late.push(() => resolve({ ...route, distance: 9999 })); }), false, true, 'android');
  await hook.settle();
  await hook.settle();
  assert.equal(late.length, 3);
  hook.args.goal = { name: '새 목적지', longitude: 129, latitude: 36 };
  hook.args.enabled = false;
  hook.render();
  late.forEach((finish) => finish());
  let view = await hook.settle();
  assert.ok(view.alternatives.every((option) => !option.route && !option.loading));
  hook.args.enabled = true;
  hook.render();
  view = await hook.settle();
  assert.equal(view.route?.distance, route.distance);
  hook.unmount();
});

test('Android 위치 이용 한도에 도달하면 일반 경로 오류 대신 제한 안내를 표시한다', async () => {
  const hook = setup(async () => { throw new LocationUsageLimitError('위치 이용 요청이 잠시 제한됐어요.'); }, false, true, 'android');
  const view = await hook.settle();
  assert.match(view.routeError ?? '', /위치 이용 요청이 잠시 제한/);
  assert.equal(view.canRetryRoute, true);
  assert.equal(hook.calls(), 1);
  hook.unmount();
});

const threeVias = [127.1, 127.2, 127.3].map((longitude, i) => ({ name: `테스트 경유지 ${i + 1}`, longitude, latitude: 37 }));
const flatThree = threeVias.flatMap((via) => [via.longitude, via.latitude]);
const unlinked = (os: string) => os === 'android' ? { rest: '101' } : { code: 'E_KNSDK_ROUTE_20412' };

test('직접 넣은 경유지는 빼지 않고 도로에 못 붙는 경유지 번호를 한 번만 찾아 알린다', async () => {
  for (const os of ['ios', 'android']) {
    const requested: number[][] = [];
    const hook = setup(async (vias) => {
      requested.push([...vias]);
      if (vias.includes(127.2)) throw unlinked(os);
      return route;
    }, false, true, os, { userVias: [threeVias[0], null, threeVias[1], threeVias[2]] });
    await hook.settle();
    let view = await hook.settle();
    assert.deepEqual(requested, [flatThree, [127.1, 37], [127.2, 37]], '전체 1회, 문제를 찾을 때까지만 하나씩');
    assert.equal(view.route, undefined);
    assert.equal(view.routeError, '경유지 2에 이어지는 도로가 없어요.');
    assert.equal(view.loading, false);

    view.setPriority(1);
    hook.render();
    await hook.settle();
    view = await hook.settle();
    assert.deepEqual(requested.slice(3), [flatThree], '옵션을 바꿔도 경유지를 다시 확인하지 않는다');
    assert.equal(view.routeError, '경유지 2에 이어지는 도로가 없어요.');
    hook.unmount();
  }
});

test('경유지가 하나면 추가 요청 없이 그 경유지를 알린다', async () => {
  for (const os of ['ios', 'android']) {
    const hook = setup(async () => { throw unlinked(os); }, false, true, os, { userVias: [threeVias[0]] });
    const view = await hook.settle();
    assert.equal(view.routeError, '경유지 1에 이어지는 도로가 없어요.');
    assert.equal(hook.calls(), 1);
    hook.unmount();
  }
});

test('하나씩은 모두 이어지면 경유지를 특정하지 않고 옵션마다 다시 확인하지 않는다', async () => {
  const hook = setup(async (vias) => {
    if (vias.length > 2) throw unlinked('ios');
    if (vias[0] === 127.1) throw { code: 'E_KNSDK_ROUTE_20413' };
    return route;
  }, false, true, 'ios', { userVias: threeVias });
  await hook.settle();
  let view = await hook.settle();
  assert.equal(view.routeError, '경유지가 도로와 이어지지 않아요.');
  assert.equal(hook.calls(), 4);
  view.setPriority(2);
  hook.render();
  await hook.settle();
  view = await hook.settle();
  assert.equal(view.routeError, '경유지가 도로와 이어지지 않아요.');
  assert.equal(hook.calls(), 5);
  hook.unmount();
});

test('경유지 확인 중 네트워크·한도 오류는 거기서 멈추고 결과를 기억하지 않는다', async () => {
  for (const error of [{ code: 'E_KNSDK_ROUTE_G503' }, new LocationUsageLimitError('제한')]) {
    let failing = true;
    const hook = setup(async (vias) => {
      if (vias.length > 2) throw unlinked('ios');
      if (failing) throw error;
      if (vias[0] === 127.3) throw unlinked('ios');
      return route;
    }, false, true, 'ios', { userVias: threeVias });
    await hook.settle();
    let view = await hook.settle();
    assert.equal(view.routeError, '경유지가 도로와 이어지지 않아요.');
    assert.equal(hook.calls(), 2);
    failing = false;
    view.retryRoute();
    hook.render();
    await hook.settle();
    view = await hook.settle();
    assert.equal(view.routeError, '경유지 3에 이어지는 도로가 없어요.');
    hook.unmount();
  }
});

test('경유지 확인도 20초 제한과 지점 변경 뒤의 늦은 응답 차단을 따른다', async () => {
  for (const os of ['ios', 'android']) {
    for (const change of [false, true]) {
      const requested: number[][] = [];
      let finish!: (value: BikeRoute) => void;
      const hook = setup(async (vias) => {
        requested.push([...vias]);
        if (vias.length > 2) throw unlinked(os);
        return vias.length ? new Promise((resolve) => { finish = resolve; }) : route;
      }, false, true, os, { userVias: threeVias });
      await hook.settle();
      assert.equal(requested.length, 2);
      if (change) {
        hook.args.userVias = [];
        hook.render();
      } else hook.timeout();
      finish(route);
      await hook.settle();
      const view = await hook.settle();
      assert.equal(requested.filter((vias) => vias.length).length, 2, '중단 뒤 다음 경유지를 확인하지 않는다');
      assert.equal(view.routeError, change ? null : '경유지가 도로와 이어지지 않아요.');
      assert.equal(view.route?.distance, change ? route.distance : undefined);
      hook.unmount();
    }
  }
});

test('개별 확인 한도보다 많은 경유지는 추가 요청 없이 일반 문구로 알린다', async () => {
  const hook = setup(async () => { throw unlinked('ios'); }, false, true, 'ios',
    { userVias: [...threeVias, { ...threeVias[0], longitude: 127.4 }], preserveVias: true });
  const view = await hook.settle();
  assert.equal(view.routeError, '경유지가 도로와 이어지지 않아요.');
  assert.equal(hook.calls(), 1);
  hook.unmount();
});
