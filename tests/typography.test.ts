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
    assert.equal(compact.props.style[2].lineHeight, 24 * scale);
    assert.equal(compact.props.allowFontScaling, true);
    assert.equal(Component({ style, allowFontScaling: false }, ref).props.style[2], undefined);
    scale = 1;
  }
});

test('Android 화면 폭 보정은 제목 비율을 맞추고 작은 라벨과 넓은 화면의 기본 크기를 보존한다', () => {
  const phone = sizing.getAndroidTypographyScale(360);
  const title = sizing.fitTextToAndroidWidth(22, undefined, phone);
  assert.ok(title);
  assert.equal(title.fontSize / 360, 22 / 393);
  assert.equal(sizing.fitTextToAndroidWidth(11, 14, phone), undefined);
  assert.equal(sizing.fitTextToAndroidWidth(13, undefined, sizing.getAndroidTypographyScale(300))?.fontSize, 12);
  assert.equal(sizing.fitTextToAndroidWidth(22, 27, sizing.getAndroidTypographyScale(448)), undefined);
  assert.equal(sizing.getAndroidTypographyScale(0), 1);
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
