import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

const jsx = (type: any, props: any) => ({ type, props });
const nodes = (node: any): any[] => Array.isArray(node) ? node.flatMap(nodes) : node?.props
  ? [node, ...nodes(node.props.children)] : [];
const exported = (value: any) => ({ __esModule: true, default: value });
const colors = {
  light: { text: '#18181B', background: '#FFFFFF', border: '#E4E4E7' },
  dark: { text: '#FAFAFA', background: '#0A0A0A', border: '#27272A' },
};
const flat = (style: any): any => Array.isArray(style) ? Object.assign({}, ...style.map(flat)) : style || {};
function contrast(a: string, b: string) {
  const luminance = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}
function base(scheme: 'light' | 'dark', log: string[] = [], reduceMotion = false) {
  return {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    react: { useEffect: (run: () => void) => run() },
    'react-native': { View: 'View', Pressable: 'Pressable', ScrollView: 'ScrollView', Text: 'Text',
      StyleSheet: { create: (styles: unknown) => styles, hairlineWidth: 0.5 } },
    'react-native-reanimated': { ...exported({ createAnimatedComponent: (value: unknown) => value, View: 'AnimatedView' }),
      Easing: { out: () => 0, inOut: () => 0, quad: 0 }, useAnimatedStyle: (style: () => unknown) => style(),
      useReducedMotion: () => reduceMotion, useSharedValue: (value: number) => ({ value }), withSpring: (value: number) => value,
      withTiming: (value: number) => { log.push(`timing ${value}`); return value; }, withSequence: (...values: number[]) => values.at(-1) },
    '@expo/vector-icons/Ionicons': 'Icon', '@/constants/Colors': exported(colors),
    '@/components/useColorScheme': { useColorScheme: () => scheme },
    '@/hooks/useMapControlPress': { useMapControlPress: () => ({ animatedStyle: {} }) },
  };
}

test('선택한 카테고리는 주간·야간 모두 색을 채우고 체크를 보이며 글자 대비가 4.5:1 이상이다', () => {
  const list = Object.entries({ cafe: '카페', restaurant: '맛집', rest_stop: '휴게소', gas_station: '주유소', repair_shop: '바이크사',
    viewpoint: '뷰포인트', gear_shop: '용품점', camping: '캠핑', car_wash: '세차' }).map(([key, label]) => ({ key, label, color: '#22C55E' }));
  for (const scheme of ['light', 'dark'] as const) for (const active of [...list.map(item => item.key), 'shares']) {
    const state = { activeFilter: active === 'shares' ? null : active, showRiderShares: active === 'shares', premiumGasOnly: true };
    const module = loadModule<any>('components/map/CategoryFilter.tsx', { ...base(scheme),
      '@/components/ui/CategoryIcon': 'CategoryIcon', '@/constants/categories': { CATEGORY_LIST: list },
      '@/stores/useMapStore': { useMapStore: (select: (value: typeof state) => unknown) => select(state) }, '@/lib/analytics': { track: {} } });
    const chips = nodes(module.default({})).filter(node => typeof node.type === 'function').map(node => node.type(node.props));
    assert.equal(chips.length, 10);
    for (const chip of chips) {
      const selected = chip.props.accessibilityState.selected;
      const style = flat(chip.props.style);
      const label = nodes(chip).find(node => node.type === 'Text');
      assert.ok(contrast(style.backgroundColor, flat(label.props.style).color) >= 4.5, `${scheme} ${active} ${label.props.children}`);
      assert.equal(nodes(chip).some(node => node.type === 'Icon' && node.props.name === 'checkmark-circle'), selected);
      if (selected && scheme === 'dark') assert.ok(contrast(style.borderColor, '#24262B') >= 4.5);
    }
    assert.equal(chips.filter(chip => chip.props.accessibilityState.selected).length, 1);
  }
});

test('즐겨찾기 버튼은 날씨 버튼과 크기가 같고 꺼짐·켜짐을 노란 외곽선과 채움으로 구분한다', () => {
  const weather = loadModule<any>('components/map/WeatherFab.tsx', { ...base('light'), '@/components/weather/WeatherEmoji': 'Emoji' })
    .default({ weather: { current: { temp: 20, emoji: '☀️' }, gradeColor: 'green' }, open: false });
  for (const scheme of ['light', 'dark'] as const) {
    const { default: Fab } = loadModule<any>('components/map/FavoritesFab.tsx', base(scheme));
    const off = Fab({ selected: false, top: 158 }), on = Fab({ selected: true, top: 158 });
    const style = flat(off.props.style), other = flat(weather.props.style);
    for (const key of ['width', 'height', 'borderRadius', 'borderWidth', 'top']) assert.equal(style[key], other[key], key);
    const outline = nodes(off).find(node => node.props.name === 'star-outline').props.color;
    assert.equal(outline, style.borderColor);
    assert.ok(contrast(outline, style.backgroundColor) >= 3, scheme);
    const fill = flat(on.props.children[0].props.style), star = nodes(on).findLast(node => node.props.name === 'star');
    assert.equal(fill.opacity, 1);
    assert.equal(flat(off.props.children[0].props.style).opacity, 0);
    assert.ok(contrast(fill.backgroundColor, star.props.color) >= 4.5);
    assert.equal(off.props.accessibilityLabel, '즐겨찾기 장소 보기');
    assert.equal(on.props.accessibilityLabel, '즐겨찾기 장소 숨기기');
    // 지도 마커의 별과 같은 노랑이어야 이어져 보인다.
    const markers = readFileSync(new URL('../scripts/generate-markers.mjs', import.meta.url), 'utf8');
    assert.ok(markers.includes(`STAR_FILL = '${fill.backgroundColor}'`));
  }
});

test('즐겨찾기를 켤 때만 별이 튀고 동작 줄이기에서는 움직이지 않는다', () => {
  for (const [selected, reduceMotion, bounces] of [[false, false, true], [true, false, false], [false, true, false]] as const) {
    const log: string[] = []; let presses = 0;
    const { default: Fab } = loadModule<any>('components/map/FavoritesFab.tsx', base('light', log, reduceMotion));
    const button = Fab({ selected, top: 158, onPress: () => presses++ });
    button.props.onPress();
    assert.equal(presses, 1);
    assert.equal(log.includes('timing 1.3'), bounces);
    if (reduceMotion) assert.deepEqual(log, []);
  }
});
