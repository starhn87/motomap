import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

type Scope = { shown: Set<string>; keep: boolean };

/** 마커 하나를 한 번 만들고 다시 그리고 없앤다. React처럼 옛 마커를 정리한 뒤 새 마커를 등록한다. */
function setup({ native = true, reduceMotion = false } = {}) {
  const env = { reduceMotion, scope: null as Scope | null, slots: [] as unknown[], cursor: 0, effects: [] as (() => (() => void) | void)[] };
  const module = loadModule<{
    useMarkerAppearScope: (keep?: boolean) => Scope;
    AppearingMarker: (props: Record<string, unknown>) => { props: Record<string, unknown> };
  }>('components/map/markerAppear.tsx', {
    react: {
      createContext: () => 'context', useContext: () => env.scope,
      useState(initial: () => unknown) { const i = env.cursor++; if (!(i in env.slots)) env.slots[i] = initial(); return [env.slots[i]]; },
      useLayoutEffect(effect: () => (() => void) | void) { env.effects.push(effect); },
    },
    'react/jsx-runtime': { jsx: (type: unknown, props: unknown) => ({ type, props }) },
    'react-native-reanimated': { useReducedMotion: () => env.reduceMotion },
    '@mj-studio/react-native-naver-map': { NaverMapMarkerOverlay: 'Marker' },
    '@/modules/kakao-navi': { supportsKakaoNaviFeature: (name: string) => native && name === 'map_marker_appear' },
  });
  const run = <T>(slots: unknown[], render: () => T) => { env.slots = slots; env.cursor = 0; env.effects = []; return render(); };
  const scopeSlots: unknown[] = [];
  const map = (keep = false) => { env.scope = run(scopeSlots, () => module.useMarkerAppearScope(keep)); };
  map();
  const mount = (appearId: string, selected = false) => {
    const slots: unknown[] = [];
    const draw = (next = selected) => run(slots, () => module.AppearingMarker({ appearId, selected: next, latitude: 37 })).props;
    const first = draw();
    const [effect] = env.effects;
    let cleanup: (() => void) | void;
    return { first, draw, commit: () => { cleanup = effect(); }, unmount: () => cleanup?.() };
  };
  return { env, map, mount };
}
const plays = (props: Record<string, unknown>) => (props.appear as { duration: number } | undefined)?.duration === 180;

test('새 마커만 재생하고 크기나 불투명도 속성은 보내지 않는다', () => {
  const f = setup();
  const marker = f.mount('a');
  assert.ok(plays(marker.first));
  assert.deepEqual(Object.keys(marker.first).sort(), ['appear', 'latitude']);
  marker.commit();
  assert.ok(plays(marker.draw()), '다시 그려도 속성이 바뀌지 않아 네이티브에 새 값이 가지 않는다');
});

test('별 표시나 가격이 바뀌어 같은 장소의 마커를 새로 만들어도 다시 재생하지 않는다', () => {
  const f = setup();
  const before = f.mount('a');
  before.commit();
  const after = f.mount('a');
  before.unmount();
  after.commit();
  assert.equal(plays(after.first), false);
  after.unmount();
  assert.ok(plays(f.mount('a').first), '화면 밖으로 나갔다 들어오면 재생한다');
});

test('지도를 잠시 내렸다 돌아오면 보이던 마커는 재생하지 않고 새 마커만 재생한다', () => {
  const f = setup();
  const marker = f.mount('a');
  marker.commit();
  f.map(true);
  marker.unmount();
  f.map(false);
  assert.equal(plays(f.mount('a').first), false);
  assert.ok(plays(f.mount('b').first));
});

test('선택한 마커, 동작 줄이기, 이 기능이 없는 바이너리에서는 재생하지 않는다', () => {
  const f = setup();
  const marker = f.mount('a');
  marker.commit();
  assert.equal(plays(marker.draw(true)), false, '재생 중 선택하면 속성을 빼 바로 끝낸다');
  assert.equal(plays(f.mount('b', true).first), false);
  assert.equal(plays(setup({ reduceMotion: true }).mount('a').first), false);
  assert.equal(plays(setup({ native: false }).mount('a').first), false);
});
