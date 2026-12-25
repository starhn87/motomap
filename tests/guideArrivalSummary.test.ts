import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import * as guideLanes from '../lib/guide-lanes';
import * as guideDistance from '../lib/guideDistance';
import { loadModule } from './helpers/loadModule';

// 도착 뒤에는 5초 교대가 없어 첫 렌더 결과만 있으면 된다.
const { useGuidePlaceLabel } = loadModule<typeof import('../components/navigation/useGuidePlaceLabel')>(
  'components/navigation/useGuidePlaceLabel.ts',
  { react: { useRef: (value: unknown) => ({ current: value }), useState: (value: unknown) => [value], useEffect() {} } },
);

type TextAppearance = { fontSize?: number; fontWeight?: string; fontFamily?: string };
type PanelMeasurements = {
  textStyles?: Map<string, TextAppearance>;
  textLabels?: Map<string, string | undefined>;
  icons?: unknown[];
  buttonSizes?: Map<string, { width: number; height: number }>;
  footerInsets?: { padding: number; gap: number };
  landscape?: boolean;
  bridgeVersion?: number;
  dockLandscapeFooter?: boolean;
  systemBottom?: number;
  barBottom?: number;
  barPaddingBottom?: number;
  shortcutBottom?: number;
  shortcutRow?: boolean;
  dockedShortcuts?: boolean;
  shortcutBrowsing?: boolean;
  shortcutTop?: number;
  shortcutsHidden?: boolean;
  shortcutsDisabled?: boolean;
  zoomVisible?: boolean;
  trafficTrack?: { top: number; height: number; width: number; borderWidth: number; liveHeight: number };
  trafficRail?: { frameWidth: number; markerWidth: number; stripeWidth?: number };
  barMaxWidth?: number;
  barHeight?: number;
  menuMaxWidth?: number;
  menuAlignment?: string;
  menuOffsetX?: number;
  menuOffsetY?: number;
  menuHeight?: number;
  fontScale?: number;
  recenter?: { minWidth?: number; maxWidth?: string; width?: number; height?: number; lines?: number; shrinks?: boolean };
};

test('iOS는 숫자로 전달되는 둘러보기 상태도 확대·축소 표시로 반영한다', () => {
  const measurements: PanelMeasurements = { landscape: false, bridgeVersion: 101 };
  renderPanel('IOS', { showRecenter: 1, showZoom: 1 }, false, undefined, measurements);
  assert.equal(measurements.zoomVisible, true);
  renderPanel('IOS', { showRecenter: 0, showZoom: 0 }, false, undefined, measurements);
  assert.equal(measurements.zoomVisible, false);
});

// 네이티브 Surface 입력으로 실제 패널 JSX를 실행하고 화면에 남는 글자를 확인한다.
function renderPanel(platform: 'IOS' | 'Android', state: Record<string, unknown>, showGoal = false,
  trafficFixture?: {
    traffic: Record<string, unknown>;
    marker: { color: string; position: number }[];
    expanded?: boolean;
    visible?: boolean;
    bottom?: number;
  },
  measurements?: PanelMeasurements) {
  let hook = 0;
  const element = (type: unknown, props: Record<string, unknown>) => ({ type, props });
  const jsxRuntime = { jsx: element, jsxs: element, Fragment: 'Fragment' };
  const guideSummaryMetrics = loadModule('components/navigation/GuideSummaryMetrics.tsx', {
    'react/jsx-runtime': jsxRuntime,
    'react-native': { Text: 'Text', StyleSheet: { create: (value: unknown) => value },
      Platform: { OS: platform === 'IOS' ? 'ios' : 'android' } },
    '@/lib/guideDistance': guideDistance,
    '@/components/ui/AppText': { Text: 'Text' },
    '@/lib/typography': { APP_FONT_STYLE: { fontFamily: 'Pretendard' } },
  });
  const guideLaneStrip = loadModule('components/navigation/GuideLaneStrip.tsx', {
    'react/jsx-runtime': jsxRuntime,
    'react-native': { Text: 'Text', View: 'View', StyleSheet: { create: (value: unknown) => value, hairlineWidth: 1 } },
    '@expo/vector-icons/MaterialCommunityIcons': () => null,
    '@/lib/guide-lanes': guideLanes,
  });
  const module = { exports: {} as { default?: (props: unknown) => unknown } };
  const code = ts.transpileModule(readFileSync(new URL(`../components/navigation/${platform}GuidePanel.tsx`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  runInNewContext(code, { module, exports: module.exports, require: (name: string) => {
    if (name === 'react/jsx-runtime') return jsxRuntime;
    if (name === 'react') return {
      useEffect() {}, useRef: (value: unknown) => ({ current: value }),
      useMemo: (create: () => unknown) => create(), useCallback: (callback: unknown) => callback,
      useState: (initial: unknown) => {
        const index = hook++;
        const value = index === 0 ? { state, expanded: trafficFixture?.expanded ?? false, bottomInset: 0,
          landscape: measurements?.landscape, dockLandscapeFooter: measurements?.dockLandscapeFooter,
          lookupBottomInset: measurements?.systemBottom, portraitShortcutTop: platform === 'Android' ? 81 : undefined, traffic: trafficFixture?.traffic }
          : typeof initial === 'function' ? initial() : initial;
        return [value, () => {}];
      },
    };
    if (name === './useGuidePlaceLabel') return {
      useGuidePlaceLabel: (goal: string | undefined, location: string | undefined, active: boolean, arrived?: unknown, address?: string) =>
        arrived ? useGuidePlaceLabel(goal, location, active, true, address) :
          active && !showGoal && location ? { place: location, destination: false, label: `현재 위치 ${location}` } :
            { place: goal || '목적지', destination: true, label: `목적지 ${goal || '목적지'}` },
    };
    if (name === 'react-native') return {
      View: 'View', Text: 'Text', Image: 'Image', Pressable: 'Pressable', ScrollView: 'ScrollView',
      StyleSheet: { create: (value: unknown) => value }, useColorScheme: () => 'light',
      useWindowDimensions: () => ({ fontScale: measurements?.fontScale ?? 1 }),
      PanResponder: { create: () => ({ panHandlers: {} }) },
      Animated: { View: 'View', Value: class { interpolate() { return '0deg'; } } }, Easing: { linear: 0 },
    };
    if (name === 'expo-modules-core') return { requireOptionalNativeModule: () => measurements?.landscape === undefined
      ? null : { bridgeVersion: measurements.bridgeVersion ?? 94 } };
    if (name.startsWith('@expo/vector-icons/')) return () => null;
    if (name === 'react-native-reanimated') return {
      __esModule: true, default: { View: 'View' },
      useSharedValue: (value: unknown) => ({ value }), useAnimatedStyle: (create: () => unknown) => create(),
    };
    if (name === './GuideLaneStrip') return guideLaneStrip;
    if (name === './GuideSummaryMetrics') return guideSummaryMetrics;
    if (name === './GuideLookupShortcuts') return { __esModule: true, default: 'GuideShortcuts' };
    if (name === './GuideZoomControls') return { __esModule: true, default: 'GuideZoomControls' };
    if (name === '@/components/ui/AppText') return { Text: 'Text' };
    if (name === '@/lib/typography') return { APP_FONT_FAMILY: 'Pretendard' };
    if (name.endsWith('.png')) return 0;
    throw new Error(`Unexpected panel import: ${name}`);
  } });
  function text(node: any): string {
    if (node == null || typeof node === 'boolean') return '';
    if (typeof node === 'string' || typeof node === 'number') return String(node);
    if (Array.isArray(node)) return node.map(text).join('');
    if (typeof node.type === 'function') measurements?.icons?.push(node.props.name);
    if (typeof node.type === 'function') return text(node.type(node.props));
    const [, tint, motion] = Array.isArray(node.props.style) ? node.props.style : [];
    const childStyle = node.props.children?.props?.style;
    const [, arrowTint] = Array.isArray(childStyle) ? childStyle : [];
    if (trafficFixture && tint?.borderColor && arrowTint?.borderBottomColor === tint.borderColor &&
      motion?.transform?.[0]?.translateY !== undefined) {
      const { top, height } = node.props.style[0];
      trafficFixture.marker.push({ color: tint.borderColor, position: top + motion.transform[0].translateY + height / 2 });
    }
    if (trafficFixture && node.props.accessibilityLabel?.includes('경로 교통 흐름')) {
      trafficFixture.visible = node.props.accessible;
      trafficFixture.bottom = tint?.bottom;
      if (platform === 'Android' && measurements) {
        const [track, marker] = node.props.children;
        const { top, height, width, borderWidth } = Object.assign({}, ...track.props.style);
        const live = track.props.children;
        const liveStyle = Object.assign({}, ...live.props.style);
        const firstSegment = live.props.children[1]?.props.children[0];
        const firstStripe = firstSegment?.props.children?.[0];
        measurements.trafficTrack = { top, height, width, borderWidth, liveHeight: liveStyle.height };
        measurements.trafficRail = {
          frameWidth: node.props.style[0].width,
          markerWidth: marker.props.style[0].width,
          stripeWidth: firstStripe?.props.style[0].width,
        };
      }
    }
    if (measurements && node.type === 'GuideShortcuts') {
      measurements.shortcutRow = node.props.horizontal;
      measurements.dockedShortcuts = node.props.docked;
      measurements.shortcutBrowsing = node.props.browsing;
      measurements.shortcutTop = node.props.portraitTop;
      measurements.shortcutsHidden = node.props.hidden;
      measurements.shortcutsDisabled = node.props.disabled;
      measurements.shortcutBottom = node.props.landscapeBottom;
    }
    if (measurements && node.type === 'GuideZoomControls') measurements.zoomVisible = node.props.visible;
    if (measurements && (node.props.testID === 'android-guide-bar' || node.props.testID === 'ios-guide-bar')) {
      const bar = Object.assign({}, ...[node.props.style].flat().filter(Boolean));
      measurements.barMaxWidth = bar.maxWidth;
      measurements.barHeight = bar.height;
      measurements.barBottom = bar.bottom;
      measurements.barPaddingBottom = bar.paddingBottom;
    }
    if (measurements && node.props.testID === 'android-guide-menu') {
      const menuStyle = Object.assign({}, ...[node.props.style].flat().filter(Boolean));
      const offset = Object.assign({}, ...(menuStyle.transform ?? []));
      measurements.menuMaxWidth = menuStyle.maxWidth;
      measurements.menuHeight = menuStyle.height;
      measurements.menuOffsetX = offset.translateX;
      measurements.menuOffsetY = offset.translateY;
    }
    if (measurements && Array.isArray(node.props.children)) {
      const menu = node.props.children.find((child: any) => child?.props?.testID === 'android-guide-menu');
      if (menu) {
        const menuStyle = Object.assign({}, ...[menu.props.style].flat().filter(Boolean));
        const layer = Object.assign({}, ...[node.props.style].flat().filter(Boolean));
        if (menuStyle.position !== 'absolute' && layer.justifyContent === 'flex-end') {
          measurements.menuAlignment = layer.alignItems;
        }
      }
    }
    if (measurements && platform === 'Android' && node.props.accessibilityLabel === '현재 위치로') {
      const { minWidth, maxWidth, width, height } = Object.assign({}, ...node.props.style({ pressed: false }).filter(Boolean));
      const label = node.props.children.find((child: any) => child.type === 'Text').props;
      measurements.recenter = { minWidth, maxWidth, width, height,
        lines: label.numberOfLines, shrinks: label.adjustsFontSizeToFit };
    }
    const children = text(node.props.children);
    if (node.type === 'Text') measurements?.textLabels?.set(children, node.props.accessibilityLabel);
    if (measurements?.textStyles && node.type === 'Text') {
      const styles = [node.props.style].flat();
      const { fontSize, fontWeight, fontFamily } = Object.assign({}, ...styles);
      measurements.textStyles.set(children, { fontSize, fontWeight, fontFamily });
    }
    if (measurements?.buttonSizes) {
      const style = typeof node.props.style === 'function' ? node.props.style({ pressed: false }) : node.props.style;
      const merged = Object.assign({}, ...[style].flat());
      if (node.type === 'Pressable' && node.props.accessibilityLabel) {
        measurements.buttonSizes.set(node.props.accessibilityLabel, { width: merged.width, height: merged.height });
      }
      if (node.type === 'View' && merged.position === 'absolute' && merged.flexDirection === 'row' && merged.height === 68) {
        measurements.footerInsets = { padding: merged.paddingHorizontal ?? 0, gap: merged.gap ?? 0 };
      }
    }
    return children;
  }
  return text(module.exports.default!({ token: 'arrival-test', menu: false }));
}

const summary = { goalName: '도착 카페', currentLocationName: '테헤란로', remainingTime: 45, remainingDistance: 120 };

test('길안내 버튼은 방향과 둘러보기에 맞춰 이동하고 가로 안내 바는 얇게 펼쳐진다', () => {
  for (const platform of ['IOS', 'Android'] as const) {
    for (const landscape of [false, true]) {
      const measurements: PanelMeasurements = { landscape, bridgeVersion: 102 };
      renderPanel(platform, { ...summary, canRouteEdit: true, showRecenter: true }, false, undefined, measurements);
      assert.equal(measurements.shortcutRow, landscape);
      assert.equal(measurements.dockedShortcuts, true);
      assert.equal(measurements.shortcutBrowsing, true);
      assert.equal(measurements.shortcutTop, platform === 'Android' ? 81 : undefined);
      assert.equal(measurements.barMaxWidth, undefined);
      assert.equal(measurements.barHeight, landscape ? 56 : 68);
      if (platform === 'Android') {
        assert.equal(measurements.menuMaxWidth, landscape ? 328 : undefined);
        assert.equal(measurements.menuAlignment, 'center');
        assert.equal(measurements.menuOffsetX ?? 0, 0);
        assert.ok((measurements.menuOffsetY ?? 0) > 0);
      }
    }
  }
});

for (const platform of ['IOS', 'Android'] as const) {
test(`${platform}: 도착하면 교대를 멈추고 목적지만 보여준다`, () => {
  const arrived = { ...summary, arrived: true, status: '' };
  for (const currentLocationName of ['테헤란로', undefined]) {
    for (const showGoal of [false, true]) {
      const measurements: PanelMeasurements = { textLabels: new Map(), icons: [] };
      const text = renderPanel(platform, { ...arrived, currentLocationName }, showGoal, undefined, measurements);
      assert.match(text, /도착 카페/);
      assert.doesNotMatch(text, /테헤란로|현재 위치/);
      assert.equal(measurements.textLabels?.get('도착 카페'), '목적지 도착 카페');
    }
  }
});
}

test('Android는 도착하면 네이티브가 보낸 목적지 주소를 목적지 아이콘과 함께 보여준다', () => {
  const measurements: PanelMeasurements = { textLabels: new Map(), icons: [], textStyles: new Map() };
  const text = renderPanel('Android', { ...summary, goalAddress: '서울 강남구 테헤란로 1', arrived: true, status: '' }, false, undefined, measurements);
  assert.match(text, /서울 강남구 테헤란로 1/);
  assert.doesNotMatch(text, /도착 카페/);
  assert.equal(measurements.textLabels?.get('서울 강남구 테헤란로 1'), '목적지 서울 강남구 테헤란로 1');
  assert.ok(!measurements.icons?.includes('navigate'));
  assert.equal(measurements.textStyles?.get('안내 종료')?.fontSize, 18);
  // 안내 중에는 주소가 있어도 이름을 쓴다.
  assert.doesNotMatch(renderPanel('Android', { ...summary, goalAddress: '서울 강남구 테헤란로 1' }, true), /강남구/);
});

test('Android는 도착 카드가 떠 있는 동안에만 검색·주유소 버튼을 숨긴다', () => {
  for (const [shortcutsHidden, hidden] of [[true, true], [false, false], [undefined, false]] as const) {
    const measurements: PanelMeasurements = { landscape: false, bridgeVersion: 125 };
    renderPanel('Android', { ...summary, canRouteEdit: true, shortcutsHidden }, false, undefined, measurements);
    assert.equal(measurements.shortcutsHidden, hidden);
  }
});

for (const platform of ['IOS', 'Android'] as const) {
test(`${platform}: 도착 뒤 문구가 비어 있으면 검색·주유소 버튼을 쓸 수 있고, 경로를 찾는 동안에는 막는다`, () => {
  for (const [status, disabled] of [[undefined, false], ['', false], ['경로를 찾고 있어요', true]] as const) {
    const measurements: PanelMeasurements = { landscape: false, bridgeVersion: 125 };
    renderPanel(platform, { ...summary, canRouteEdit: true, status }, false, undefined, measurements);
    assert.equal(measurements.shortcutsDisabled, disabled);
  }
});
}

test('iOS는 도착하면 시간·거리를 내리고 새로고침 자리에 안내 종료를 놓는다', () => {
  const arrived = renderPanel('IOS', { ...summary, arrived: 1 });
  assert.match(arrived, /안내 종료/);
  assert.match(arrived, /도착 카페/);
  assert.doesNotMatch(arrived, /1분|120m|테헤란로/);
  assert.doesNotMatch(renderPanel('IOS', summary), /안내 종료/);
});

test('iOS의 안내 종료 글자는 한 단계 큰 17이다', () => {
  const measurements: PanelMeasurements = { textStyles: new Map() };
  renderPanel('IOS', { ...summary, arrived: 1 }, false, undefined, measurements);
  assert.equal(measurements.textStyles?.get('안내 종료')?.fontSize, 17);
});

test('가로 안내 바를 하단에 붙여도 시스템 여백은 콘텐츠 높이에 포함하지 않는다', () => {
  for (const platform of ['IOS', 'Android'] as const) {
    for (const systemBottom of [0, 21]) {
      const measurements: PanelMeasurements = { landscape: true, bridgeVersion: 113, dockLandscapeFooter: true, systemBottom };
      const fixture = { traffic: { colors: [], visible: true, height: 220, fraction: 1 }, marker: [],
        bottom: undefined as number | undefined };
      renderPanel(platform, { ...summary, canRouteEdit: true }, false, fixture, measurements);
      assert.equal(measurements.barHeight, 48 + systemBottom);
      assert.equal(measurements.barBottom || 0, -systemBottom || 0);
      assert.equal(measurements.barPaddingBottom, systemBottom);
      assert.equal(measurements.shortcutBottom, 56);
      if (platform === 'Android') assert.equal(fixture.bottom, 56);
    }
  }
});

test('Android 가로 경로 막대는 메뉴와 별개로 안내 바 위에 고정되고 이전 바이너리는 기존 배치를 사용한다', () => {
  for (const [bridgeVersion, bottom] of [[92, 84], [93, 8], [94, 72]] as const) {
    for (const expanded of [false, true]) {
      const fixture = { traffic: { colors: [], visible: true, height: 220, fraction: 1 }, marker: [],
        expanded, bottom: undefined as number | undefined };
      const measurements: PanelMeasurements = { landscape: true, bridgeVersion };
      renderPanel('Android', summary, false, fixture, measurements);
      assert.equal(fixture.bottom, bottom);
      assert.equal(measurements.barMaxWidth, bridgeVersion === 93 ? 328 : undefined);
      assert.equal(measurements.menuMaxWidth, bridgeVersion >= 93 ? 328 : 480);
    }
  }
});

test('Android 현재 위치로 버튼은 글자만큼 넓어지고 메뉴는 커진 글자만큼 높아진다', () => {
  for (const [fontScale, menuHeight] of [[0.85, 238], [1, 238], [1.3, 244], [2, 258]] as const) {
    const measurements: PanelMeasurements = { landscape: false, bridgeVersion: 113, fontScale };
    renderPanel('Android', { ...summary, showRecenter: true }, false, undefined, measurements);
    assert.deepEqual(measurements.recenter,
      { minWidth: 132, maxWidth: '100%', width: undefined, height: 44, lines: 1, shrinks: true });
    assert.equal(measurements.menuHeight, menuHeight);
    // 닫힌 시트는 커진 높이만큼 내려가 화면 아래로 비치지 않는다.
    assert.equal(measurements.menuOffsetY, menuHeight);
  }
});

test('iOS 지도 탐색 상태가 숫자여도 현재 위치로 버튼을 구분한다', () => {
  assert.match(renderPanel('IOS', { ...summary, showRecenter: 1 }), /현재 위치로테헤란로1분120m/);
  assert.doesNotMatch(renderPanel('IOS', { ...summary, showRecenter: 0 }), /현재 위치로/);
});

test('Android 교통 막대는 저장된 진행 위치에서 지도 자차의 GPS 색을 따른다', () => {
  const snapshots = [
    { positioned: false, gpsAvailable: true, color: '#22C55E' },
    { positioned: true, gpsAvailable: false, color: '#A1A1AA' },
    { positioned: true, gpsAvailable: true, color: '#22C55E' },
    { positioned: true, gpsAvailable: undefined, color: '#22C55E' },
    { positioned: false, gpsAvailable: undefined, color: '#A1A1AA' },
  ];
  for (const { positioned, gpsAvailable, color } of snapshots) {
    const marker: { color: string; position: number }[] = [];
    const traffic = { colors: [0xffb8bbc0], fraction: 0.75, sampledFraction: 0.75, height: 222,
      visible: true, positioned, ...(gpsAvailable === undefined ? {} : { gpsAvailable }) };
    renderPanel('Android', summary, false, { traffic, marker });
    assert.deepEqual(marker, [{ color, position: 161 }]);
  }
});

test('Android 교통 막대는 메뉴와 재탐색 중에도 지도에서 위치를 유지한다', () => {
  const traffic = { colors: [0xffb8bbc0], fraction: 0.5, sampledFraction: 0.5, height: 222,
    positioned: false, hasVerifiedPosition: true, gpsAvailable: false, visible: true };
  for (const expanded of [false, true]) {
    const fixture = { traffic, marker: [], expanded, visible: false, bottom: 0 };
    renderPanel('Android', { ...summary, status: '경로를 다시 찾고 있어요' }, false, fixture);
    assert.equal(fixture.visible, !expanded);
    assert.equal(fixture.bottom, 84);
    assert.deepEqual(fixture.marker, [{ color: '#A1A1AA', position: 111 }]);
  }
});

test('Android의 짧은 교통 막대에서는 가운데 위치 마커의 위아래로 트랙 색이 보인다', () => {
  for (const [height, expectedTop, expectedHeight] of [[32, 1, 30], [41, 5.5, 30], [80, 11, 58]]) {
    const traffic = { colors: [0xff1155aa], fraction: 0.5, sampledFraction: 1, height,
      positioned: true, gpsAvailable: true, visible: true };
    const fixture = { traffic, marker: [] as { color: string; position: number }[] };
    const measurements: PanelMeasurements = {};
    renderPanel('Android', summary, false, fixture, measurements);
    assert.deepEqual(measurements.trafficTrack,
      { top: expectedTop, height: expectedHeight, width: 12, borderWidth: 1.5, liveHeight: expectedHeight / 2 });
    const center = height / 2;
    assert.deepEqual(fixture.marker, [{ color: '#22C55E', position: center }]);
    assert.ok(expectedTop + 1.5 < center - 13);
    assert.ok(expectedTop + expectedHeight - 1.5 > center + 13);
  }
});

test('Android 교통 막대는 세로·가로에서 같은 폭으로 통제 구간 사선을 그린다', () => {
  for (const landscape of [false, true]) {
    const traffic = { colors: [0xff851f29], blockedSamples: [0], fraction: 0.5,
      sampledFraction: 1, height: 222, positioned: true, visible: true };
    const measurements: PanelMeasurements = { landscape, bridgeVersion: 111 };
    renderPanel('Android', summary, false, { traffic, marker: [] }, measurements);
    assert.equal(measurements.trafficTrack?.width, 12);
    assert.equal(measurements.trafficTrack?.borderWidth, 1.5);
    assert.deepEqual(measurements.trafficRail, { frameWidth: 24, markerWidth: 26, stripeWidth: 12 });
  }
});

test('Android 교통 막대는 첫 경로 매칭을 기다릴 때 출발점에 화살표를 표시한다', () => {
  for (const { colors, gpsAvailable, color } of [
    { colors: [], gpsAvailable: false, color: '#A1A1AA' },
    { colors: [0xffb8bbc0], gpsAvailable: true, color: '#22C55E' },
  ]) {
    const traffic = { colors, fraction: 1, sampledFraction: 1, height: 222,
      positioned: false, hasVerifiedPosition: false, gpsAvailable, visible: true };
    const fixture = { traffic, marker: [], visible: false };
    renderPanel('Android', summary, false, fixture);
    assert.equal(fixture.visible, true);
    assert.deepEqual(fixture.marker, [{ color, position: 211 }]);
  }
});

for (const platform of ['IOS', 'Android'] as const) {
test(`${platform}: 하단 새로고침·메뉴는 48 크기의 터치 영역을 양쪽 끝에 둔다`, () => {
  const buttonSizes = new Map<string, { width: number; height: number }>();
  const measurements: PanelMeasurements = { buttonSizes };
  renderPanel(platform, summary, false, undefined, measurements);
  assert.deepEqual(buttonSizes.get('현재 경로 새로고침'), { width: 48, height: 48 });
  assert.deepEqual(buttonSizes.get('길안내 메뉴 열기'), { width: 48, height: 48 });
  assert.deepEqual(measurements.footerInsets, { padding: platform === 'IOS' ? 4 : 0, gap: 0 });
});

test(`${platform}: 남은 거리와 시간의 글자 크기·굵기가 일치한다`, () => {
  for (const [meters, distance, unit] of [[120, '120m', 'm'], [1200, '1.2km', 'km']] as const) {
    const textStyles = new Map<string, TextAppearance>();
    renderPanel(platform, { ...summary, remainingDistance: meters }, false, undefined, { textStyles });
    const valueStyle = { fontFamily: 'Pretendard', fontSize: 28, fontWeight: '700' };
    const unitStyle = { fontFamily: 'Pretendard', fontSize: 18, fontWeight: '600' };
    assert.deepEqual(textStyles.get('1분'), valueStyle);
    assert.deepEqual(textStyles.get(distance), valueStyle);
    assert.deepEqual(textStyles.get('분'), unitStyle);
    assert.deepEqual(textStyles.get(unit), unitStyle);
  }
});

test(`${platform}: 도착 대기와 복귀 경로 요청 중에도 시간·거리·목적지를 유지한다`, () => {
  for (const status of ['', '경로를 찾고 있어요']) {
    for (const showGoal of [false, true]) {
      const text = renderPanel(platform, { ...summary, status, busy: !!status }, showGoal);
      assert.match(text, /1분/);
      assert.match(text, /120m/);
      assert.match(text, /도착 카페/);
      assert.doesNotMatch(text, /테헤란로|경로를 찾고 있어요/);
    }
  }
});

test(`${platform}: SDK가 확인한 도착 값은 하단에 0분 0m로 표시한다`, () => {
  const arrival = { ...summary, remainingTime: 0, remainingDistance: 0 };
  assert.match(renderPanel(platform, arrival), /0분0m/);
  for (const status of ['', '경로를 찾고 있어요']) {
    assert.match(renderPanel(platform, { ...arrival, status }), /도착 카페0분0m/);
  }
});

test(`${platform}: 새 안내에서는 새 숫자를 표시하고 위치·목적지 교대를 복원한다`, () => {
  const state = { ...summary, goalName: '새 도착지', remainingTime: 180, remainingDistance: 900 };
  assert.match(renderPanel(platform, state), /테헤란로3분900m/);
  assert.match(renderPanel(platform, state, true), /새 도착지3분900m/);
});

test(`${platform}: 확인된 경로 요약이 없으면 남은 거리와 시간을 만들지 않는다`, () => {
  const text = renderPanel(platform, { goalName: '도착 카페', status: '경로를 찾고 있어요' });
  assert.match(text, /도착 카페경로를 찾고 있어요/);
  assert.doesNotMatch(text, /0분|0m/);
});
}

test('양쪽 하단 패널은 차로 안내 카드를 지도 복귀 버튼과 동시에 표시하지 않는다', () => {
  const lane = { distance: 350, turnCode: 2, lanes: [{ turnType: 40, highlightType: 6, suggest: 0, busType: 0 }] };
  for (const platform of ['IOS', 'Android'] as const) {
    assert.match(renderPanel(platform, { ...summary, lane }), /350m/);
    assert.doesNotMatch(renderPanel(platform, { ...summary, lane, showRecenter: true }), /350m/);
  }
});
