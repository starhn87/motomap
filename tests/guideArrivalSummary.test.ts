import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

// 네이티브 Surface 입력으로 실제 패널 JSX를 실행하고 화면에 남는 글자를 확인한다.
type Style = { fontFamily?: string; fontSize?: number; fontWeight?: string; width?: number; height?: number; paddingHorizontal?: number };
type Measurements = { textStyles?: Map<string, Style>; controls?: Map<string, Style>; padding?: number };

function renderPanel(platform: 'IOS', state: Record<string, unknown>, showGoal = false, measured?: Measurements) {
  let hook = 0;
  const element = (type: unknown, props: Record<string, unknown>) => ({ type, props });
  function require(name: string): unknown {
    if (name === 'react/jsx-runtime') return { jsx: element, jsxs: element, Fragment: 'Fragment' };
    if (name === 'react') return {
      useEffect() {}, useRef: (value: unknown) => ({ current: value }),
      useMemo: (create: () => unknown) => create(), useCallback: (callback: unknown) => callback,
      useState: (initial: unknown) => {
        const index = hook++;
        const value = index === 0 ? { state, expanded: false, bottomInset: 0 }
          : typeof initial === 'function' ? initial() : initial;
        return [value, () => {}];
      },
    };
    if (name === './useGuidePlaceLabel') return {
      useGuidePlaceLabel: (goal: string | undefined, location: string | undefined, enabled: boolean) =>
        enabled && !showGoal && location ? { place: location, destination: false } :
          { place: goal || '목적지', destination: true },
    };
    if (name === 'react-native') return {
      Platform: { OS: 'ios' }, View: 'View', Text: 'Text', Image: 'Image', Pressable: 'Pressable', ScrollView: 'ScrollView',
      StyleSheet: { create: (value: unknown) => value }, useColorScheme: () => 'light',
      PanResponder: { create: () => ({ panHandlers: {} }) },
    };
    if (name === 'expo-modules-core') return { requireOptionalNativeModule: () => null };
    if (name.startsWith('@expo/vector-icons/')) return () => null;
    if (name === '@/lib/typography') return { APP_FONT_FAMILY: 'Pretendard', APP_FONT_STYLE: { fontFamily: 'Pretendard' } };
    if (name === '@/lib/guideDistance') return load<typeof import('../lib/guideDistance')>('../lib/guideDistance.ts');
    if (name === './GuideSummaryMetrics') return load<{ default: (props: unknown) => unknown }>('../components/navigation/GuideSummaryMetrics.tsx');
    if (name.endsWith('.png')) return 0;
    throw new Error(`Unexpected panel import: ${name}`);
  }
  function load<T>(path: string): T {
    const module = { exports: {} as T };
    const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    runInNewContext(code, { module, exports: module.exports, require });
    return module.exports;
  }
  const panel = load<{ default: (props: unknown) => unknown }>(`../components/navigation/${platform}GuidePanel.tsx`);
  function text(node: any): string {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(text).join('');
    if (typeof node.type === 'function') return text(node.type(node.props));
    if (node.props.accessibilityElementsHidden || node.props.importantForAccessibility === 'no-hide-descendants') return '';
    const content = text(node.props.children);
    if (measured) {
      const raw = typeof node.props.style === 'function' ? node.props.style({ pressed: false }) : node.props.style;
      const style: Style = Object.assign({}, ...[raw].flat(Infinity).filter(Boolean));
      if (node.type === 'Text' && style.fontFamily) measured.textStyles?.set(content, style);
      if (node.type === 'Pressable' && node.props.accessibilityLabel) measured.controls?.set(node.props.accessibilityLabel, style);
      if (style.paddingHorizontal === 4) measured.padding = style.paddingHorizontal;
    }
    return content;
  }
  return text(panel.default({ token: 'arrival-test', menu: false }));
}

const summary = { goalName: '도착 카페', currentLocationName: '테헤란로', remainingTime: 45, remainingDistance: 120 };

for (const platform of ['IOS'] as const) {
test(`${platform}: 도착 대기와 복귀 경로 요청 중에도 시간·거리·목적지를 유지한다`, () => {
  for (const status of ['', '복귀 경로를 찾고 있어요']) {
    for (const showGoal of [false, true]) {
      const text = renderPanel(platform, { ...summary, status, busy: !!status }, showGoal);
      assert.match(text, /1분/);
      assert.match(text, /120m/);
      assert.match(text, /도착 카페/);
      assert.doesNotMatch(text, /테헤란로|복귀 경로를 찾고 있어요/);
    }
  }
});

test(`${platform}: 새 안내에서는 새 숫자를 표시하고 위치·목적지 교대를 복원한다`, () => {
  const state = { ...summary, goalName: '새 도착지', remainingTime: 180, remainingDistance: 900 };
  assert.match(renderPanel(platform, state), /테헤란로3분900m/);
  assert.match(renderPanel(platform, state, true), /새 도착지3분900m/);
});

test(`${platform}: 확인된 경로 요약이 없으면 남은 거리와 시간을 만들지 않는다`, () => {
  const text = renderPanel(platform, { goalName: '도착 카페', status: '복귀 경로를 찾고 있어요' });
  assert.match(text, /도착 카페복귀 경로를 찾고 있어요/);
  assert.doesNotMatch(text, /0분|0m/);
});
}

test('iOS 지도 탐색 상태가 숫자여도 하단 요약과 현재 위치로 버튼을 표시한다', () => {
  const browsing = { ...summary, showRecenter: 1 };
  assert.match(renderPanel('IOS', browsing), /현재 위치로테헤란로1분120m/);
  assert.match(renderPanel('IOS', browsing, true), /현재 위치로도착 카페1분120m/);
  const following = renderPanel('IOS', { ...summary, showRecenter: 0 });
  assert.doesNotMatch(following, /현재 위치로/);
  assert.match(following, /테헤란로/);
});

test('iOS 하단 바는 가장자리 4pt에 48pt 버튼을 두고 시간·거리의 서체를 통일한다', () => {
  const measured: Measurements = { textStyles: new Map(), controls: new Map() };
  assert.match(renderPanel('IOS', { ...summary, remainingTime: 3661, remainingDistance: 1250 }, false, measured), /1시간2분1\.3km/);
  assert.equal(measured.padding, 4);
  for (const label of ['현재 경로 새로고침', '길안내 메뉴 열기']) {
    assert.equal(measured.controls?.get(label)?.width, 48);
    assert.equal(measured.controls?.get(label)?.height, 48);
  }
  for (const [label, fontSize, fontWeight] of [
    ['1시간2분', 28, '700'], ['1.3km', 28, '700'], ['시간', 18, '600'], ['분', 18, '600'], ['km', 18, '600'],
  ] as const) {
    const style = measured.textStyles?.get(label);
    assert.equal(style?.fontFamily, 'Pretendard');
    assert.equal(style?.fontSize, fontSize);
    assert.equal(style?.fontWeight, fontWeight);
  }
});
