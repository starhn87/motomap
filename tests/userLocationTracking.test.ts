import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { getOrRequestLocationPermission, LocationAnswerTimeout, withLocationAnswerLimit, markerHeadingMotion, markerPositionMotion, shouldTrackUserLocation, smoothMapHeading, startUserLocationTracking, type UserLocationSource } from '../lib/userLocationTracking';

// 재시도와 조용할 때의 확인은 실제 시간을 기다리지 않는다.
mock.timers.enable({ apis: ['setTimeout'] });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}
const flush = () => new Promise<void>((done) => setImmediate(done));
const coords = { latitude: 37, longitude: 127 };

test('지도 센서는 실제 지도 노출·앱 활성·안내 중이 아님을 모두 요구한다', () => {
  for (const enabled of [true, false]) {
    for (const state of ['active', 'inactive', 'background', 'unknown', null]) {
      for (const guiding of [true, false]) {
        assert.equal(shouldTrackUserLocation(enabled, state, guiding), enabled && state === 'active' && !guiding);
      }
    }
  }
});

function fixture() {
  const calls: string[] = [];
  const positions: typeof coords[] = [];
  const headings: number[] = [];
  let errors = 0;
  let positionRemoved = 0;
  let headingRemoved = 0;
  let positionCallback: Parameters<UserLocationSource['watchPosition']>[0] = () => {};
  let headingCallback: Parameters<UserLocationSource['watchHeading']>[0] = () => {};
  const positionSub = { remove: () => { positionRemoved += 1; } };
  const headingSub = { remove: () => { headingRemoved += 1; } };
  const source: UserLocationSource = {
    requestPermission: async () => { calls.push('permission'); return { status: 'granted' }; },
    current: async () => { calls.push('current'); return { coords }; },
    watchPosition: async (callback) => { calls.push('position'); positionCallback = callback; return positionSub; },
    check: async () => { calls.push('check'); return { coords }; },
    watchHeading: async (callback) => { calls.push('heading'); headingCallback = callback; return headingSub; },
  };
  return {
    source, calls, positions, headings, positionSub, headingSub,
    start: (trackHeading = true) => startUserLocationTracking(source, (value) => positions.push(value), (value) => headings.push(value), () => { errors += 1; }, trackHeading),
    emit: () => {
      positionCallback({ coords });
      headingCallback({ trueHeading: -1, magHeading: 45 });
    },
    counts: () => ({ errors, positionRemoved, headingRemoved }),
  };
}

test('첫 위치 조회가 실패해도 한 번만 알리고 구독을 이어 가 나중 위치를 받는다', async () => {
  const f = fixture();
  f.source.current = async () => { throw new Error('위치를 아직 모름'); };
  const stop = f.start(false);
  await flush();
  assert.equal(f.counts().errors, 1);
  assert.equal(f.positions.length, 0);
  f.emit();
  assert.deepEqual(f.positions, [coords]);
  stop();
  assert.equal(f.counts().positionRemoved, 1);
});

test('활성 추적은 유지하고 종료 후 구독과 늦은 콜백을 모두 정리한다', async () => {
  const f = fixture();
  const stop = f.start();
  await flush();
  f.emit();
  assert.equal(f.positions.length, 2);
  assert.deepEqual(f.headings, [45]);
  stop();
  stop();
  f.emit();
  assert.equal(f.positions.length, 2);
  assert.deepEqual(f.headings, [45]);
  assert.deepEqual(f.counts(), { errors: 0, positionRemoved: 1, headingRemoved: 1 });
});

test('권한 응답 대기 중 종료하면 위치·센서를 시작하지 않는다', async () => {
  const f = fixture();
  const permission = deferred<{ status: string }>();
  f.source.requestPermission = () => permission.promise;
  const stop = f.start();
  stop();
  permission.resolve({ status: 'granted' });
  await flush();
  assert.deepEqual(f.calls, []);
  assert.deepEqual(f.positions, []);
});

test('현재 위치 대기 중 종료하면 늦은 위치를 반영하거나 센서를 시작하지 않는다', async () => {
  const f = fixture();
  const current = deferred<{ coords: typeof coords }>();
  f.source.current = () => current.promise;
  const stop = f.start();
  await flush();
  stop();
  current.resolve({ coords });
  await flush();
  assert.deepEqual(f.calls, ['permission']);
  assert.equal(f.positions.length, 0);
});

test('늦게 만들어진 위치 구독은 즉시 해제하고 방향 구독은 시작하지 않는다', async () => {
  const f = fixture();
  const subscription = deferred<typeof f.positionSub>();
  f.source.watchPosition = () => subscription.promise;
  const stop = f.start();
  await flush();
  stop();
  subscription.resolve(f.positionSub);
  await flush();
  assert.ok(!f.calls.includes('heading'));
  assert.deepEqual(f.counts(), { errors: 0, positionRemoved: 1, headingRemoved: 0 });
});

test('방향 구독 대기 중 종료해도 두 native 구독을 정확히 한 번 해제한다', async () => {
  const f = fixture();
  const subscription = deferred<typeof f.headingSub>();
  f.source.watchHeading = () => subscription.promise;
  const stop = f.start();
  await flush();
  stop();
  subscription.resolve(f.headingSub);
  await flush();
  assert.deepEqual(f.counts(), { errors: 0, positionRemoved: 1, headingRemoved: 1 });
});

test('권한 거절은 조용히 멈추고 권한 조회 실패는 처리된 오류로 알린다', async () => {
  for (const denied of [true, false]) {
    const f = fixture();
    f.source.requestPermission = async () => {
      if (denied) return { status: 'denied' };
      throw new Error('permission unavailable');
    };
    f.start()();
    await flush();
    assert.equal(f.counts().errors, 0);
    assert.deepEqual(f.calls, []);
  }
  const f = fixture();
  f.source.requestPermission = async () => { throw new Error('permission unavailable'); };
  const stop = f.start();
  await flush();
  assert.equal(f.counts().errors, 1);
  stop();
});

test('활성 상태의 권한 거절은 센서를 시작하지 않는다', async () => {
  const denied = fixture();
  denied.source.requestPermission = async () => ({ status: 'denied' });
  const stop = denied.start();
  await flush();
  assert.deepEqual(denied.calls, []);
  assert.equal(denied.counts().errors, 0);
  stop();
});

test('종료된 첫 세션의 늦은 위치가 새 세션으로 새지 않는다', async () => {
  const old = fixture();
  const current = deferred<{ coords: typeof coords }>();
  old.source.current = () => current.promise;
  const stopOld = old.start();
  await flush();
  stopOld();
  const next = fixture();
  const stopNext = next.start();
  current.resolve({ coords });
  await flush();
  assert.equal(old.positions.length, 0);
  assert.equal(next.positions.length, 1);
  assert.ok(!old.calls.includes('position'));
  stopNext();
});

test('지도 진입과 이탈을 10회 반복해도 매번 위치·방향 구독을 정리한다', async () => {
  const f = fixture();
  for (let i = 0; i < 10; i += 1) {
    const stop = f.start();
    await flush();
    f.emit();
    stop();
    const before = f.positions.length;
    f.emit();
    assert.equal(f.positions.length, before);
  }
  assert.deepEqual(f.counts(), { errors: 0, positionRemoved: 10, headingRemoved: 10 });
});

test('경로 미리보기는 위치 구독을 유지하고 방향 센서를 생성하지 않는다', async () => {
  const f = fixture();
  const stop = f.start(false);
  await flush();
  assert.deepEqual(f.calls, ['permission', 'current', 'position']);
  f.emit();
  assert.equal(f.positions.length, 2);
  assert.deepEqual(f.headings, []);
  stop();
  assert.deepEqual(f.counts(), { errors: 0, positionRemoved: 1, headingRemoved: 0 });
});


test('권한을 받은 상태로 지도를 반복해서 열어도 Android 권한 요청을 다시 띄우지 않는다', async () => {
  for (const status of ['granted', 'denied', 'undetermined']) {
    let requested = 0;
    const permission = await getOrRequestLocationPermission(
      async () => ({ status }),
      async () => { requested += 1; return { status: 'granted' }; },
    );
    assert.equal(requested, status === 'undetermined' ? 1 : 0);
    assert.equal(permission.status, status === 'undetermined' ? 'granted' : status);
  }
});

test('지도 방위는 낮은 신뢰도와 작은 흔들림을 무시하고 북쪽 경계를 최단 방향으로 지난다', () => {
  assert.equal(smoothMapHeading(null, { trueHeading: 20, magHeading: 24, accuracy: 0 }), null);
  assert.equal(smoothMapHeading(10, { trueHeading: NaN, magHeading: -1 }), 10);
  assert.equal(smoothMapHeading(359, { trueHeading: 1, magHeading: 8 }), 359);
  const acrossNorth = smoothMapHeading(358, { trueHeading: -1, magHeading: 12 });
  assert.ok(acrossNorth !== null && acrossNorth < 6);
  const right = { trueHeading: 90, magHeading: 99 };
  assert.equal(smoothMapHeading(0, right, { trueHeading: 0, magHeading: 0 }), 0);
  const turn = smoothMapHeading(0, right, { trueHeading: 88, magHeading: 91 });
  assert.ok(turn !== null && turn > 40 && turn < 60);
});


test('표시용 위치는 가까운 좌표만 보간하고 먼 캐시 보정은 바로 반영한다', () => {
  const close = { ...coords, latitude: 37.0002 };
  const motion = markerPositionMotion(coords, close);
  assert.ok(motion);
  assert.ok(Math.abs(motion(0.5).latitude - 37.0001) < 1e-8);
  assert.equal(motion(0.5).longitude, 127);
  assert.equal(markerPositionMotion(coords, { ...coords, latitude: 37.1 }), null);
  assert.equal(markerPositionMotion(coords, coords), null);
});

test('표시용 화살표는 북쪽을 지나 양방향으로 최단 회전한다', () => {
  assert.equal(markerHeadingMotion(350, 10)?.(0.25), 355);
  assert.equal(markerHeadingMotion(350, 10)?.(0.5), 0);
  assert.equal(markerHeadingMotion(10, 350)?.(0.75), 355);
  assert.equal(markerHeadingMotion(50, 50), null);
});

// 끊김과 복구를 다루는 시험용 위치 원천
function recovering() {
  let deliver: (position: any) => void = () => {};
  let fail: () => void = () => {};
  const live = new Set<object>();
  const counts = { records: 0, watches: 0, checks: 0, alerts: 0 };
  const shown: number[] = [];
  const statuses: string[] = [];
  const at = (latitude: number, accuracy = 5) => ({ coords: { latitude, longitude: 127, accuracy } });
  const source: UserLocationSource = {
    requestPermission: async () => { counts.records += 1; return { status: 'granted' }; },
    current: async () => at(37),
    watchPosition: async (callback, onError) => {
      counts.watches += 1; deliver = callback; fail = onError;
      const sub = { remove: () => { live.delete(sub); } }; live.add(sub); return sub;
    },
    check: async () => { counts.checks += 1; return at(37); },
    watchHeading: async () => ({ remove() {} }),
  };
  const start = () => startUserLocationTracking(source, (c) => shown.push(c.latitude), () => {}, () => { counts.alerts += 1; }, false, (s) => statuses.push(s));
  const wait = async (ms: number) => { await flush(); mock.timers.tick(ms); await flush(); };
  return { source, counts, shown, statuses, live, at, start, wait, deliver: (p: any) => deliver(p), fail: () => fail() };
}

test('이용 기록 실패는 한 번만 알리고 간격을 두어 다시 시도하며, 기록 전에는 위치를 구독하지 않는다', async () => {
  const f = recovering();
  let online = false;
  f.source.requestPermission = async () => { f.counts.records += 1; if (!online) throw new Error('오프라인'); return { status: 'granted' }; };
  const stop = f.start();
  await f.wait(2_999);
  assert.deepEqual([f.counts.records, f.counts.watches], [1, 0]);
  await f.wait(1);
  assert.equal(f.counts.records, 2);
  assert.equal(f.statuses.at(-1), 'stalled');
  online = true;
  await f.wait(6_000);
  assert.deepEqual([f.counts.records, f.counts.watches, f.counts.alerts, f.live.size], [3, 1, 1, 1]);
  assert.equal(f.statuses.at(-1), 'live');
  stop();
});

test('기록이 계속 실패하면 30번에서 멈추고, 서버 한도에 걸렸거나 종료했으면 다시 시도하지 않는다', async () => {
  const f = recovering();
  f.source.requestPermission = async () => { f.counts.records += 1; throw new Error('오프라인'); };
  const stop = f.start();
  for (let i = 0; i < 100; i++) await f.wait(60_000);
  assert.deepEqual([f.counts.records, f.counts.alerts], [31, 1]);
  stop();

  const limited = recovering();
  limited.source.requestPermission = async () => { limited.counts.records += 1; throw new Error('한도'); };
  limited.source.canRetry = () => false;
  const stopLimited = limited.start();
  await limited.wait(600_000);
  assert.deepEqual([limited.counts.records, limited.statuses.at(-1)], [1, 'stalled']);
  stopLimited();

  const left = recovering();
  left.source.requestPermission = f.source.requestPermission;
  const before = f.counts.records;
  left.start()();
  await left.wait(600_000);
  assert.equal(f.counts.records, before + 1);
});

test('위치 구독이 끊기면 기록을 다시 남기지 않고 구독만 새로 잇는다', async () => {
  const f = recovering();
  const stop = f.start();
  await flush();
  f.fail();
  assert.deepEqual([f.live.size, f.statuses.at(-1)], [0, 'stalled']);
  await f.wait(3_000);
  assert.deepEqual([f.counts.records, f.counts.watches, f.counts.alerts, f.live.size], [1, 2, 0, 1]);
  f.deliver(f.at(37.01));
  assert.equal(f.shown.at(-1), 37.01);
  f.fail();
  stop();
  await f.wait(600_000);
  assert.deepEqual([f.counts.watches, f.live.size], [2, 0], '멈춘 뒤에는 다시 잇지 않는다');
});

test('가만히 있으면 구독을 유지하고, 알림 없이 멈춘 채 움직였으면 새로 잇는다', async () => {
  const f = recovering();
  const stop = f.start();
  await flush();
  for (let i = 0; i < 10; i++) await f.wait(30_000);
  assert.deepEqual([f.counts.checks, f.counts.watches, f.counts.records, f.shown.length], [10, 1, 1, 1]);
  // 오차 안의 흔들림은 이동이 아니다
  f.source.check = async () => f.at(37.0005, 100);
  await f.wait(30_000);
  assert.equal(f.counts.watches, 1);
  f.source.check = async () => f.at(37.002);
  await f.wait(30_000);
  assert.deepEqual([f.counts.watches, f.counts.records, f.shown.at(-1), f.live.size], [2, 1, 37.002, 1]);
  stop();
});

test('위치 서비스가 답하지 않으면 8초 뒤 거부가 아닌 시간 초과로 끝내고, 권한창은 사람이 답할 때까지 기다린다', async () => {
  const failures: unknown[] = [];
  void getOrRequestLocationPermission(() => new Promise<{ status: string }>(() => {}), async () => ({ status: 'granted' })).catch(error => { failures.push(error); });
  await flush(); mock.timers.tick(7_999); await flush();
  assert.equal(failures.length, 0);
  mock.timers.tick(1); await flush();
  assert.ok(failures[0] instanceof LocationAnswerTimeout);

  const dialog = deferred<{ status: string }>();
  let asked: unknown;
  void getOrRequestLocationPermission(async () => ({ status: 'undetermined' }), () => dialog.promise).then(value => { asked = value; }, error => { asked = error; });
  await flush(); mock.timers.tick(600_000); await flush();
  assert.equal(asked, undefined);
  dialog.resolve({ status: 'denied' }); await flush();
  assert.deepEqual(asked, { status: 'denied' });

  await assert.rejects(withLocationAnswerLimit(Promise.reject(new Error('원래 오류'))), /원래 오류/);
});

test('늦은 권한 확인은 간격을 두고 다시 시도하고, 답이 오면 남은 간격을 기다리지 않고 한 번만 잇는다', async () => {
  const f = recovering();
  const reads: ReturnType<typeof deferred<{ status: string }>>[] = [];
  let answering = false;
  f.source.requestPermission = () => {
    f.counts.records += 1;
    return getOrRequestLocationPermission(() => {
      if (answering) return Promise.resolve({ status: 'granted' });
      const read = deferred<{ status: string }>(); reads.push(read); return read.promise;
    }, async () => ({ status: 'granted' }));
  };
  const stop = f.start();
  await f.wait(8_000);
  assert.deepEqual([f.counts.alerts, f.statuses.at(-1), f.counts.watches], [1, 'stalled', 0]);
  await f.wait(3_000); await f.wait(8_000);
  assert.deepEqual([reads.length, f.counts.alerts], [2, 1]);
  // 밀린 확인 두 개가 한꺼번에 답한다
  answering = true;
  reads.forEach(read => read.resolve({ status: 'granted' }));
  await flush(); await flush();
  assert.deepEqual([f.counts.records, f.counts.watches, f.statuses.at(-1), f.live.size], [3, 1, 'live', 1]);
  await f.wait(20_000);
  assert.deepEqual([f.counts.records, f.counts.watches], [3, 1], '예약한 재시도가 겹치지 않는다');
  stop();

  const left = recovering();
  const read = deferred<{ status: string }>();
  left.source.requestPermission = () => { left.counts.records += 1; return getOrRequestLocationPermission(() => read.promise, async () => ({ status: 'granted' })); };
  const leave = left.start();
  await left.wait(8_000);
  leave(); read.resolve({ status: 'granted' }); await flush();
  assert.deepEqual([left.counts.records, left.counts.watches], [1, 0], '떠난 뒤의 늦은 답은 잇지 않는다');
});
