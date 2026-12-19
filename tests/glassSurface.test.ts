import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';
import { androidLightControl } from '../constants/Colors';

type Element = { type: any; props: any };
const jsx = (type: any, props: any) => ({ type, props });
const flatten = (value: any): any => Array.isArray(value) ? Object.assign({}, ...value.map(flatten)) : value ?? {};
const nodes = (node: any): Element[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props ? [node, ...nodes(node.props.children)] : [];

function fixture({ os = 'ios', native = null as any, reduced = false, scheme = 'light' } = {}) {
  let state = true, started = false, pendingEffect: (() => any) | undefined, cleanup: (() => void) | undefined;
  let listener: ((value: boolean) => void) | undefined, removed = 0, nativeLoads = 0, availabilityChecks = 0;
  let resolveSetting: (value: boolean) => void = () => {};
  const setting = new Promise<boolean>(resolve => { resolveSetting = resolve; });
  const module = loadModule<{ default: (props: any) => Element }>('components/ui/GlassSurface.tsx', {
    expo: { requireOptionalNativeModule: () => { availabilityChecks++; return native; } },
    react: { useState: () => [state, (value: boolean) => { state = value; }], useEffect: (fn: () => any) => { if (!started) pendingEffect = fn; } },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Platform: { OS: os }, View: 'View', StyleSheet: { create: (style: any) => style, flatten, hairlineWidth: 0.5, absoluteFill: { position: 'absolute' } },
      AccessibilityInfo: { isReduceTransparencyEnabled: () => setting, addEventListener: (_name: string, fn: (value: boolean) => void) => {
        listener = fn; return { remove: () => removed++ };
      } } },
    'expo-glass-effect': { get GlassView() { nativeLoads++; return 'NativeGlass'; } },
    '@/constants/Colors': { __esModule: true, androidLightControl, default: { light: { surfaceElevated: 'white', border: 'gray' }, dark: { surfaceElevated: 'dark', border: 'dark-border' } } },
    '@/components/useColorScheme': { useColorScheme: () => scheme },
  });
  const render = (props: any = {}) => {
    const tree = module.default({ style: { width: 44, height: 44, borderRadius: 22 }, children: jsx('Button', { accessibilityLabel: '설정' }), ...props });
    if (!started) { started = true; cleanup = pendingEffect?.(); }
    return tree;
  };
  return { render, resolve: () => resolveSetting(reduced), setting: resolveSetting,
    change: (value: boolean) => listener?.(value), dispose: () => cleanup?.(),
    counts: () => ({ nativeLoads, availabilityChecks, removed }) };
}

test('모듈 없는 구빌드·미지원 OS/API에서는 native view 모듈을 평가하지 않는다', () => {
  for (const config of [{}, { os: 'android' }, { os: 'web' },
    { native: { isLiquidGlassAvailable: true, isGlassEffectAPIAvailable: false } },
    { native: { isLiquidGlassAvailable: false, isGlassEffectAPIAvailable: true } }]) {
    const app = fixture(config);
    const tree = app.render();
    assert.equal(app.counts().nativeLoads, 0);
    assert.equal(nodes(tree).some(node => node.type === 'NativeGlass'), false);
    assert.equal(flatten(tree.props.style).backgroundColor, config.os === 'android' ? androidLightControl.backgroundColor : 'white');
    assert.equal(nodes(tree).find(node => node.type === 'Button')?.props.accessibilityLabel, '설정');
    assert.equal(flatten(tree.props.style).width, 44);
    if (config.os) assert.equal(app.counts().availabilityChecks, 0);
  }
});

test('Android 라이트 페이지 조작부는 회색 면만 쓰고 홈 지도는 기본 표면을 유지한다', () => {
  const light = flatten(fixture({ os: 'android' }).render().props.style);
  assert.equal(light.backgroundColor, androidLightControl.backgroundColor);
  assert.equal(light.borderWidth, 0);
  assert.equal(light.width, 44);
  assert.equal(light.height, 44);
  const home = fixture({ os: 'android' }).render({ homeMap: true });
  assert.equal(flatten(home.props.style).backgroundColor, 'white');
  assert.equal(flatten(home.props.style).borderWidth, 0.5);
  assert.equal(home.props.homeMap, undefined);
  const dark = flatten(fixture({ os: 'android', scheme: 'dark' }).render().props.style);
  assert.equal(dark.backgroundColor, 'dark');
  assert.equal(dark.borderColor, 'dark-border');
  assert.equal(dark.borderWidth, 0.5);
});

test('실제 API가 있어도 투명도 설정 확인 전에는 단색이며 해제 후 native Glass를 쓴다', async () => {
  const app = fixture({ native: { isLiquidGlassAvailable: true, isGlassEffectAPIAvailable: true }, scheme: 'dark' });
  assert.equal(nodes(app.render()).some(node => node.type === 'NativeGlass'), false);
  app.resolve(); await Promise.resolve();
  let tree = app.render();
  const glass = nodes(tree).find(node => node.type === 'NativeGlass')!;
  assert.ok(glass); assert.equal(glass.props.colorScheme, 'dark');
  assert.equal(glass.props.pointerEvents, undefined);
  assert.equal(glass.props.isInteractive, false);
  assert.equal(nodes(glass).some(node => node.type === 'Button'), true);
  assert.equal(flatten(tree.props.style).backgroundColor, 'transparent');
  const clear = app.render({ glassEffectStyle: 'clear' });
  assert.equal(clear.props.glassEffectStyle, 'clear');
  assert.equal(flatten(clear.props.style).backgroundColor, 'transparent', '다크 모드에서도 강제 검정 배경을 넣지 않는다');
  const regular = app.render({ glassEffectStyle: 'regular' });
  assert.equal(regular.props.colorScheme, 'dark');
  assert.equal(regular.props.tintColor, undefined);
  app.change(true); tree = app.render();
  assert.equal(nodes(tree).some(node => node.type === 'NativeGlass'), false);
  assert.equal(flatten(tree.props.style).backgroundColor, 'dark');
  app.change(false); assert.equal(nodes(app.render()).some(node => node.type === 'NativeGlass'), true);
  app.dispose(); assert.equal(app.counts().removed, 1);
});

test('늦은 접근성 조회 결과가 더 최신 설정 이벤트를 덮어쓰지 않는다', async () => {
  const app = fixture({ native: { isLiquidGlassAvailable: true, isGlassEffectAPIAvailable: true } });
  app.render(); app.change(true); app.setting(false);
  await Promise.resolve();
  const tree = app.render();
  assert.equal(nodes(tree).some(node => node.type === 'NativeGlass'), false);
  assert.equal(flatten(tree.props.style).backgroundColor, 'white');
});

test('상호작용 표면은 실제 버튼을 native Glass 자식으로 두고 같은 재질/tint를 쓴다', async () => {
  const app = fixture({ native: { isLiquidGlassAvailable: true, isGlassEffectAPIAvailable: true } });
  app.render(); app.resolve(); await Promise.resolve();
  const tree = app.render({ interactive: true, children: (native: boolean) => jsx('Button', { native }) });
  assert.equal(tree.type, 'NativeGlass'); assert.equal(tree.props.isInteractive, true);
  assert.equal(tree.props.glassEffectStyle, 'regular'); assert.equal(tree.props.tintColor, undefined);
  assert.equal(tree.props.children.type, 'Button'); assert.equal(tree.props.children.props.native, true);
  const clear = app.render({ glassEffectStyle: 'clear' });
  assert.equal(clear.props.glassEffectStyle, 'clear');
  assert.equal(flatten(clear.props.style).backgroundColor, 'transparent');
  const regular = app.render({ glassEffectStyle: 'regular' });
  assert.equal(regular.props.glassEffectStyle, 'regular');
  assert.equal(regular.props.tintColor, undefined, 'regular는 강제 흰 틴트 없이 시스템 재질을 사용한다');
  assert.equal(flatten(regular.props.style).backgroundColor, 'transparent');
});

test('화면별 폴백 색상은 Android와 투명도 줄이기에만 적용한다', async () => {
  const props = { fallbackStyle: { backgroundColor: '#33333B', borderWidth: 1 } };
  const android = fixture({ os: 'android' }).render(props);
  assert.equal(flatten(android.props.style).backgroundColor, '#33333B');
  assert.equal(flatten(android.props.style).borderWidth, 1);
  const ios = fixture({ native: { isLiquidGlassAvailable: true, isGlassEffectAPIAvailable: true }, reduced: true });
  ios.render(props); ios.resolve(); await Promise.resolve();
  assert.equal(flatten(ios.render(props).props.style).backgroundColor, '#33333B');
  ios.change(false);
  const glass = ios.render(props);
  assert.equal(glass.type, 'NativeGlass');
  assert.equal(flatten(glass.props.style).backgroundColor, 'transparent');
  assert.equal(glass.props.fallbackStyle, undefined);
});


test('원형 Glass 외곽을 고정해도 네이티브 유리와 버튼의 터치 영역을 유지한다', async () => {
  const app = fixture({ native: { isLiquidGlassAvailable: true, isGlassEffectAPIAvailable: true } });
  const props = {
    circleDiameter: 48,
    style: { marginTop: 12, borderWidth: 0 },
    interactive: true,
    fallbackStyle: { backgroundColor: '#33333B', borderWidth: 1 },
    children: (glass: boolean) => jsx('Button', { glass, accessibilityLabel: '지도 확대' }),
  };
  app.render(props); app.resolve(); await Promise.resolve();

  const tree = app.render(props);
  assert.equal(tree.type, 'View');
  assert.equal(tree.props.collapsable, false);
  const frame = flatten(tree.props.style);
  assert.deepEqual([frame.width, frame.height, frame.borderRadius, frame.overflow], [48, 48, 24, 'hidden']);
  assert.equal(frame.marginTop, 12);

  const glass = tree.props.children;
  assert.equal(glass.type, 'NativeGlass');
  assert.equal(glass.props.glassEffectStyle, 'regular');
  assert.equal(glass.props.isInteractive, true);
  const effect = flatten(glass.props.style);
  assert.deepEqual([effect.top, effect.right, effect.bottom, effect.left, effect.borderRadius], [-2, -2, -2, -2, 26]);
  const buttonFrame = glass.props.children;
  assert.equal(buttonFrame.props.pointerEvents, 'box-none');
  const inset = flatten(buttonFrame.props.style);
  assert.deepEqual([inset.top, inset.right, inset.bottom, inset.left], [2, 2, 2, 2]);
  assert.equal(buttonFrame.props.children.props.glass, true);
  assert.equal(buttonFrame.props.children.props.accessibilityLabel, '지도 확대');

  app.change(true);
  const fallback = app.render(props);
  assert.equal(fallback.props.children.type, 'Button');
  assert.equal(fallback.props.children.props.glass, false);
  const fallbackFrame = flatten(fallback.props.style);
  assert.deepEqual([fallbackFrame.width, fallbackFrame.height, fallbackFrame.borderRadius], [48, 48, 24]);
  assert.equal(fallbackFrame.overflow, undefined);
  assert.equal(fallbackFrame.backgroundColor, '#33333B');
  assert.equal(fallbackFrame.borderWidth, 1);
});
