import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { loadModule } from './helpers/loadModule';
import * as sizing from '../lib/typographySizing';

test('바이너리에 서체가 있는 경우만 Pretendard를 선택하고 이전 설치본은 시스템으로 폴백한다', () => {
  for (const loaded of [true, false]) {
    const fonts = loadModule<any>('lib/typography.ts', { 'expo-font': { isLoaded: () => loaded } });
    assert.equal(fonts.APP_FONT_FAMILY, loaded ? 'Pretendard' : undefined);
  }
});

test('앱 Text/Input은 ref·접근성·편집 이벤트·기존 크기와 굵기를 보존한다', () => {
  const jsx = (type: any, props: any) => ({ type, props });
  let scale = 1;
  const module = loadModule<any>('components/ui/AppText.tsx', {
    react: { createContext: () => ({}), useContext: () => scale, forwardRef: (render: any) => render },
    'react/jsx-runtime': { jsx },
    'react-native': { Text: 'Text', TextInput: 'Input', StyleSheet: { flatten: (style: unknown) => style } },
    '@/lib/typography': { APP_FONT_STYLE: { fontFamily: 'Pretendard' } },
    '@/lib/typographySizing': sizing,
  });
  const ref = {}, onChangeText = () => {}, style = { fontSize: 18, fontWeight: '700' };
  for (const Component of [module.Text, module.TextInput]) {
    const result = Component({ style, accessibilityLabel: '입력', allowFontScaling: true, onChangeText }, ref);
    assert.equal(result.props.ref, ref);
    assert.equal(result.props.style[0].fontFamily, 'Pretendard');
    assert.equal(result.props.style[1], style);
    assert.equal(result.props.allowFontScaling, true);
    assert.equal(result.props.onChangeText, onChangeText);
    assert.equal(result.props.style[2], undefined);
    scale = sizing.getAndroidTypographyScale(360);
    const compact = Component({ style: { ...style, lineHeight: 24 }, allowFontScaling: true }, ref);
    assert.equal(compact.props.style[2].fontSize, 18 * scale);
    assert.ok(Math.abs(compact.props.style[2].lineHeight - 24 * scale) < 1e-10);
    assert.equal(compact.props.allowFontScaling, true);
    assert.equal(Component({ style, allowFontScaling: false }, ref).props.style[2], undefined);
    scale = 1;
  }
});

test('iOS에서 글자 배율이 바뀌면 글자만 다시 마운트하고 입력창과 Android는 그대로 둔다', () => {
  const render = (os: string, fontScale: number) => {
    const values = new Map<object, unknown>();
    const module = loadModule<any>('components/ui/AppText.tsx', {
      react: {
        createContext: (value: unknown) => { const context = { Provider: {} }; (context.Provider as any).context = context; values.set(context, value); return context; },
        useContext: (context: object) => values.get(context), forwardRef: (component: any) => component,
      },
      'react/jsx-runtime': { jsx: (type: any, props: any, key: unknown) => {
        if (type.context) values.set(type.context, props.value);
        return { type, props, key };
      } },
      'react-native': { Platform: { OS: os }, Text: 'Text', TextInput: 'Input', StyleSheet: { flatten: (style: unknown) => style },
        useWindowDimensions: () => ({ width: 393, fontScale }) },
      '@/lib/typography': { APP_FONT_STYLE: {} },
      '@/lib/typographySizing': sizing,
    });
    const outside = module.Text({}, null).key;
    module.AppTypographyProvider({ children: null });
    return { outside, text: module.Text({}, null).key, input: module.TextInput({}, null).key };
  };
  const normal = render('ios', 1), large = render('ios', 1.353);
  assert.equal(normal.outside, undefined);
  assert.notEqual(normal.text, large.text);
  assert.equal(normal.input, large.input);
  assert.equal(render('android', 1).text, render('android', 1.3).text);
});

test('지도 위 검색창과 필터 글자는 일반 설정의 가장 큰 글자까지 커지고 그 위에서 멈춘다', () => {
  assert.ok(sizing.HOME_MAP_FONT_SCALE_LIMIT > 1.353);
  for (const file of ['components/search/SearchEntry.tsx', 'components/map/CategoryFilter.tsx']) {
    const source = readFileSync(file, 'utf8');
    assert.equal(source.match(/<Text\b/g)?.length, source.match(/maxFontSizeMultiplier=\{FONT_SCALE_LIMIT\}/g)?.length, file);
    assert.match(source, /FONT_SCALE_LIMIT = Platform\.OS === 'ios' \? HOME_MAP_FONT_SCALE_LIMIT : undefined/);
  }
});

test('Android는 iPhone 기준에 맞춰 글자를 보정하고 좁은 화면의 축소 폭을 제한한다', () => {
  const phone = sizing.getAndroidTypographyScale(360);
  const referencePhone = sizing.getAndroidTypographyScale(393);
  const title = sizing.fitTextToAndroidWidth(22, undefined, phone);
  assert.ok(title);
  assert.equal(title.fontSize, 22 * 0.9);
  assert.deepEqual(sizing.fitTextToAndroidWidth(11, 14, phone), { fontSize: 11 * 0.98, lineHeight: 14 * 0.98 });
  assert.deepEqual(sizing.fitTextToAndroidWidth(18, 24, referencePhone), { fontSize: 18 * 0.98, lineHeight: 24 * 0.98 });
  assert.equal(sizing.fitTextToAndroidWidth(13, undefined, sizing.getAndroidTypographyScale(300))?.fontSize, 12);
  assert.equal(sizing.fitTextToAndroidWidth(22, undefined, sizing.getAndroidTypographyScale(448))?.fontSize, 22 * 0.98);
  assert.equal(sizing.fitTextToAndroidWidth(undefined, 14, referencePhone), undefined);
  assert.equal(sizing.getAndroidTypographyScale(0), 1);
});

test('따로 뜨는 길안내 화면도 두 플랫폼 모두 글자 배율을 받는다', () => {
  assert.equal(readFileSync('index.js', 'utf8').match(/createElement\(AppTypographyProvider/g)?.length, 2);
});

test('번들 서체는 공식 배포의 원본9굵기와 전체 OFL 고지를 보존한다', () => {
  const sources = JSON.parse(readFileSync('assets/fonts/sources.json', 'utf8'));
  assert.equal(sources.files.length, 9);
  for (const file of sources.files) {
    const bytes = readFileSync(`assets/fonts/${file.file}`);
    assert.equal(bytes.length, file.bytes);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256);
    assert.ok(file.source.startsWith('https://raw.githubusercontent.com/orioncactus/pretendard/v1.3.9/'));
  }
  assert.equal(JSON.parse(readFileSync('assets/fonts/license.json', 'utf8')).text, readFileSync('assets/fonts/OFL.txt', 'utf8'));
});

test('iOS 길안내 RN 패널은 앱에 포함된 Pretendard를 쓴다', () => {
  const panel = readFileSync('components/navigation/IOSGuidePanel.tsx', 'utf8');
  assert.match(panel, /<GuideSummaryMetrics/);
  const metrics = readFileSync('components/navigation/GuideSummaryMetrics.tsx', 'utf8');
  assert.match(metrics, /\.\.\.APP_FONT_STYLE/);
  for (const weight of ['Regular', 'SemiBold', 'Bold']) {
    assert.ok(readFileSync(`assets/fonts/Pretendard-${weight}.otf`).length > 0);
  }
});
