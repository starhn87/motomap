import assert from 'node:assert/strict';
import test from 'node:test';
import { MARKER_GLIDE_LIMIT_M, markerHeadingMotion, markerPositionMotion } from '../lib/userLocationTracking';
import { loadModule } from './helpers/loadModule';

type Marker = { latitude: number; longitude: number; heading: number;
  glide?: { positionDuration: number; angleDuration: number; maxDistance: number } };

function setup({ platform = 'android', native = true, reduceMotion = false, tracking = true, isHome = true } = {}) {
  const hooks: any[] = [];
  let index = 0;
  let location = { latitude: 36.35, longitude: 127.38 };
  let heading = 350;
  let effects: (() => void)[] = [];
  const frames: FrameRequestCallback[] = [];
  const { TrackedUserLocationMarker } = loadModule<{ TrackedUserLocationMarker: (props: { isHome: boolean }) => { props: Marker } }>(
    'components/map/TrackedUserLocationMarker.tsx', {
      react: {
        createContext: () => ({}),
        useContext: () => ({ heading, tracking }),
        useState(value: unknown) { const i = index++; hooks[i] ??= { value }; return [hooks[i].value, (next: unknown) => { hooks[i].value = next; }]; },
        useRef(current: unknown) { const i = index++; return hooks[i] ??= { current }; },
        useEffect(effect: () => void | (() => void), deps: unknown[]) {
          const i = index++;
          const previous = hooks[i];
          if (previous?.deps.every((dep: unknown, k: number) => dep === deps[k])) return;
          hooks[i] = { deps };
          effects.push(() => { previous?.cleanup?.(); hooks[i].cleanup = effect(); });
        },
      },
      'react-native': { Platform: { OS: platform } },
      'react-native-reanimated': { useReducedMotion: () => reduceMotion },
      '@/components/map/UserLocationMarker': { UserLocationMarker: 'Marker' },
      '@/hooks/useUserLocation': {},
      '@/modules/kakao-navi': { supportsKakaoNaviFeature: (name: string) => native && name === 'map_marker_motion' },
      '@/lib/userLocationTracking': { MARKER_GLIDE_LIMIT_M, markerHeadingMotion, markerPositionMotion },
      '@/stores/useMapStore': { useMapStore: (select: (state: object) => unknown) => select({ userLocation: location }) },
      'react/jsx-runtime': { jsx: (type: string, props: object) => ({ type, props }) },
    }, { performance: { now: () => 0 }, requestAnimationFrame: (callback: FrameRequestCallback) => frames.push(callback), cancelAnimationFrame() {} });
  return {
    frames,
    render() {
      index = 0;
      const { props } = TrackedUserLocationMarker({ isHome });
      effects.forEach(run => run());
      effects = [];
      return props;
    },
    move(latitude: number, nextHeading: number) { location = { ...location, latitude }; heading = nextHeading; },
  };
}

test('새 Android 바이너리에는 목표만 한 번 보내고 JS는 프레임을 그리지 않는다', () => {
  const f = setup();
  f.render();
  f.move(36.3501, 10);
  const marker = f.render();
  assert.deepEqual([marker.latitude, marker.heading], [36.3501, 10]);
  assert.deepEqual({ ...marker.glide }, { positionDuration: 320, angleDuration: 240, maxDistance: 100 });
  assert.equal(f.frames.length, 0);
});

test('동작 줄이기, 추적 중지, 홈이 아닌 지도에서는 네이티브도 바로 옮긴다', () => {
  for (const options of [{ reduceMotion: true }, { tracking: false }, { isHome: false }]) {
    const { glide } = setup(options).render();
    assert.deepEqual([glide?.positionDuration, glide?.angleDuration], [0, 0]);
  }
});

test('이전 Android 바이너리는 JS로 움직이고 iOS는 전처럼 바로 옮긴다', () => {
  const old = setup({ native: false });
  old.render();
  old.move(36.3501, 10);
  const marker = old.render();
  assert.equal(marker.glide, undefined);
  assert.equal(marker.latitude, 36.35);
  assert.equal(old.frames.length, 2);

  const ios = setup({ platform: 'ios' });
  ios.render();
  ios.move(36.3501, 10);
  assert.deepEqual({ ...ios.render() }, { latitude: 36.3501, longitude: 127.38, heading: 10, glide: undefined });
  assert.equal(ios.frames.length, 0);
});
