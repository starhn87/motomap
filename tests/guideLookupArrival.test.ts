import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

type Node = { type: unknown; props: Record<string, any> };

// 안내 위의 검색·주유소 창을 연 채 도착하는 경우. 실제 GuideLookupOverlay의 상태와 effect를 실행한다.
function open(mode: 'search' | 'fuel', arrived = false) {
  const values: any[] = [];
  const effects: { deps?: unknown[]; cleanup?: () => void }[] = [];
  const scheduled: (() => void)[] = [];
  const previews: unknown[] = [];
  let stateIndex = 0, effectIndex = 0, dirty = false, dismissed = 0, keyboard = 0;
  const jsx = (type: unknown, props: Record<string, any>): Node => ({ type, props });
  const react = {
    useState(initial: any) {
      const index = stateIndex++;
      if (!(index in values)) values[index] = typeof initial === 'function' ? initial() : initial;
      return [values[index], (next: any) => {
        const value = typeof next === 'function' ? next(values[index]) : next;
        if (!Object.is(value, values[index])) { values[index] = value; dirty = true; }
      }];
    },
    useRef(initial: any) { return react.useState(() => ({ current: initial }))[0]; },
    useEffect(run: () => (() => void) | undefined, deps?: unknown[]) {
      const index = effectIndex++;
      const previous = effects[index];
      if (previous?.deps && deps?.every((dep, i) => Object.is(dep, previous.deps![i]))) return;
      scheduled.push(() => { previous?.cleanup?.(); effects[index] = { deps, cleanup: run() }; });
    },
  };
  const { default: Overlay } = loadModule<{ default: (props: any) => Node }>('components/navigation/GuideLookupOverlay.tsx', {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Keyboard: { dismiss() { keyboard++; } }, StyleSheet: { create: (style: unknown) => style, absoluteFill: {} } },
    '@gorhom/portal': { PortalProvider: 'PortalProvider' },
    '@tanstack/react-query': { QueryClientProvider: 'QueryClientProvider' },
    'react-native-safe-area-context': { SafeAreaProvider: 'SafeAreaProvider' },
    '@/components/search/PointSearchModal': { __esModule: true, default: 'Search' },
    './GuideFuelPanel': { __esModule: true, default: 'Fuel' },
    '@/modules/kakao-navi': { __esModule: true, default: { getGuideLookupContext: () => new Promise(() => {}) } },
    '@/lib/guideLookup': { previewGuideLookup: (...args: unknown[]) => { previews.push(args); } },
    '@/lib/guideSession': { useGuideSession: { getState: () => ({ goal: { name: '목적지' } }) } },
    '@/hooks/useRecentTargets': { useRecentTargets: () => ({ recents: [], removal: undefined, reload: async () => {} }) },
    '@/lib/queryClient': { queryClient: {} },
    '@/stores/useMyPlacesStore': { useMyPlacesStore: { getState: () => ({ load: async () => {} }) } },
    '@/stores/useLocationPrivacyStore': { useLocationPrivacyStore: { getState: () => ({ revision: 1 }) } },
    './guideControlColor': { guideControlColor: () => '#000000' },
  });
  const props = { mode, landscape: false, night: false, inline: true, arrived, onDismiss: () => { dismissed++; } };
  let tree: Node;
  const render = () => {
    do {
      dirty = false; stateIndex = effectIndex = 0;
      tree = Overlay(props);
      while (scheduled.length) scheduled.shift()!();
    } while (dirty);
  };
  const panel = (node: any = tree): Node => node.type === 'Search' || node.type === 'Fuel' ? node : panel(node.props.children);
  render();
  return {
    panel: () => panel().props, render, previews,
    arrive(value = true) { props.arrived = value; render(); },
    dismissed: () => dismissed, keyboard: () => keyboard,
  };
}

for (const mode of ['search', 'fuel'] as const) {
  test(`연 채 도착하면 ${mode} 창을 기존 닫기 흐름으로 한 번 닫는다`, () => {
    const f = open(mode);
    assert.equal(f.panel().visible, true);
    f.arrive();
    assert.equal(f.panel().visible, false);
    assert.equal(f.keyboard(), 1, '키보드도 내린다');
    assert.equal(f.dismissed(), 0, '시트가 다 내려간 뒤에 치운다');
    f.panel().onDismiss();
    f.panel().onDismiss();
    assert.equal(f.dismissed(), 1);
    assert.deepEqual(f.previews, []);
  });

  test(`도착한 뒤에 연 ${mode} 창은 닫지 않고, 다시 안내하다 또 도착하면 닫는다`, () => {
    const f = open(mode, true);
    f.render();
    assert.equal(f.panel().visible, true);
    f.arrive(false);
    assert.equal(f.panel().visible, true);
    f.arrive();
    assert.equal(f.panel().visible, false);
  });
}

test('다음 목적지를 찾는 중이면 도착해도 검색 창을 두고, 나중에 검색어를 지워도 닫지 않는다', () => {
  const f = open('search');
  f.panel().guideChoosing.current = true;
  f.arrive();
  assert.equal(f.panel().visible, true);
  f.panel().guideChoosing.current = false;
  f.render();
  assert.equal(f.panel().visible, true);
});

test('장소를 골라 미리보기로 넘어가는 중에 도착해도 고른 장소를 잃지 않는다', () => {
  const f = open('search');
  f.panel().onSelect({ name: '다음 장소', latitude: 37.5, longitude: 127 }, undefined, false);
  f.arrive();
  f.panel().onDismiss();
  return Promise.resolve().then(() => {
    assert.equal(f.previews.length, 1);
    assert.equal((f.previews[0] as any[])[0].name, '다음 장소');
  });
});
