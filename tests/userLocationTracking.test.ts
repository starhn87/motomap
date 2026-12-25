import assert from 'node:assert/strict';
import test from 'node:test';
import { getOrRequestLocationPermission, markerHeadingMotion, markerPositionMotion, shouldTrackUserLocation, smoothMapHeading, startUserLocationTracking, type UserLocationSource } from '../lib/userLocationTracking';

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
    lastKnown: async () => { calls.push('cached'); return { coords }; },
    current: async () => { calls.push('current'); return { coords }; },
    watchPosition: async (callback) => { calls.push('position'); positionCallback = callback; return positionSub; },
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
  f.source.lastKnown = async () => null;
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
  assert.equal(f.positions.length, 3);
  assert.deepEqual(f.headings, [45]);
  stop();
  stop();
  f.emit();
  assert.equal(f.positions.length, 3);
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
  assert.deepEqual(f.calls, ['permission', 'cached']);
  assert.equal(f.positions.length, 1);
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

test('캐시 조회 실패는 최신 위치 추적을 막지 않는다', async () => {
  const f = fixture();
  f.source.lastKnown = async () => { throw new Error('cache unavailable'); };
  const stop = f.start();
  await flush();
  assert.equal(f.positions.length, 1);
  assert.deepEqual(f.calls, ['permission', 'current', 'position', 'heading']);
  assert.equal(f.counts().errors, 0);
  stop();
});

test('캐시 대기 중 종료와 활성 상태의 권한 거절도 센서를 시작하지 않는다', async () => {
  const cached = deferred<{ coords: typeof coords } | null>();
  const f = fixture();
  f.source.lastKnown = () => cached.promise;
  const stop = f.start();
  await flush();
  stop();
  cached.resolve({ coords });
  await flush();
  assert.deepEqual(f.positions, []);
  assert.ok(!f.calls.includes('current'));

  const denied = fixture();
  denied.source.requestPermission = async () => ({ status: 'denied' });
  const stopDenied = denied.start();
  await flush();
  assert.deepEqual(denied.calls, []);
  assert.equal(denied.counts().errors, 0);
  stopDenied();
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
  assert.equal(old.positions.length, 1);
  assert.equal(next.positions.length, 2);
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
  assert.deepEqual(f.calls, ['permission', 'cached', 'current', 'position']);
  f.emit();
  assert.equal(f.positions.length, 3);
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
