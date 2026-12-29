import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Script } from 'node:vm';
import { transformSync } from 'esbuild';
import { loadModule } from './helpers/loadModule';
import * as distance from '../lib/distance';
import { NIGHT_PARTLY_CLOUDY_EMOJI } from '../constants/weather';
import type { useGasLayer } from '../hooks/useGasLayer';

type Element = { type: unknown; props: Record<string, any> };

function weatherButton() {
  const source = readFileSync(new URL('../components/map/WeatherFab.tsx', import.meta.url), 'utf8');
  const { code } = transformSync(source, { loader: 'tsx', format: 'cjs', jsx: 'automatic' });
  const module = { exports: {} as { default: (props: Record<string, unknown>) => Element } };
  const scales: { value: number }[] = [];
  const reanimated = {
    default: { View: 'AnimatedView' },
    __esModule: true,
    useSharedValue: (value: number) => { const scale = { value }; scales.push(scale); return scale; },
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useReducedMotion: () => false,
    withTiming: (value: number) => value,
    Easing: { cubic: 'cubic', out: (value: unknown) => value },
  };
  const colors = { background: 'black', border: 'gray', text: 'white', textSecondary: 'gray' };
  const dependencies: Record<string, unknown> = {
    'react/jsx-runtime': {
      jsx: (type: unknown, props: unknown) => ({ type, props }),
      jsxs: (type: unknown, props: unknown) => ({ type, props }),
    },
    'react-native': { ActivityIndicator: 'Spinner', Pressable: 'Pressable', Text: 'Text', StyleSheet: { create: (value: unknown) => value } },
    '@expo/vector-icons/Ionicons': 'Icon',
    'react-native-reanimated': reanimated,
    '@/hooks/useMapControlPress': loadModule('hooks/useMapControlPress.ts', { 'react-native-reanimated': reanimated }),
    '@/constants/Colors': { light: colors },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/components/weather/WeatherEmoji': 'WeatherEmoji',
    '@/components/ui/GlassSurface': 'GlassSurface',
  };
  new Script(code).runInNewContext({ module, exports: module.exports, require: (name: string) => {
    if (name === '@/components/ui/AppText') return dependencies['react-native'];
    if (!(name in dependencies)) throw new Error(`미지정 날씨 버튼 의존성: ${name}`);
    return dependencies[name];
  } });
  const surface = (props: Record<string, unknown>): Element => module.exports.default(props).props.children;
  // 유리와 불투명 바탕 모두 같은 버튼을 담는다.
  const render = (props: Record<string, unknown>, glass = false): Element => surface(props).props.children(glass);
  return { render, surface, scales };
}

test('날씨 최초 실패·조회 중에도 동일한 버튼 공간과 재시도 상태를 유지한다', () => {
  const { render } = weatherButton();
  let retries = 0;
  const failed = render({ failed: true, open: false, onRetry: () => retries++ });
  assert.equal(failed.props.children[1].props.children, '재시도');
  assert.equal(failed.props.style[0].width, 52);
  assert.equal(failed.props.style[0].height, 52);
  assert.equal(failed.props.disabled, false);
  failed.props.onPress();
  assert.equal(retries, 1);
  const loading = render({ refreshing: true, open: false });
  assert.equal(loading.props.disabled, true);
  assert.equal(loading.props.accessibilityState.busy, true);
  assert.equal(loading.props.children[0].type, 'Spinner');
  assert.equal(loading.props.children[1], false);
  assert.equal(loading.props.style[0].width, 52);
  assert.equal(loading.props.style[0].height, 52);
});

test('날씨 버튼은 유리 위에서도 등급 테두리를 유지하고, 유리가 없으면 이전의 불투명 바탕을 쓴다', () => {
  const { render, surface } = weatherButton();
  const props = { weather: { current: { temp: 20, emoji: '☀️' }, gradeColor: 'green' }, open: false };
  for (const glass of [false, true]) assert.equal(render(props, glass).props.style[1].borderColor, 'green');
  assert.equal(render({ ...props, failed: true }, true).props.style[1].borderColor, 'transparent');
  const { circleDiameter, style, fallbackStyle, homeMap } = surface(props).props;
  // 원으로 잘라내면 유리와 버튼의 그림자가 함께 사라진다.
  assert.equal(circleDiameter, undefined);
  assert.equal(style.width, 52);
  assert.equal(style.shadowOpacity, 0.15);
  assert.equal(homeMap, true);
  assert.equal(style.borderWidth, 0);
  assert.equal(fallbackStyle.backgroundColor, 'black');
});

test('날씨 위치 동의가 빠졌을 때 재시도 대신 위치 설정을 연다', () => {
  const { render } = weatherButton();
  let opened = 0;
  const blocked = render({
    failed: true,
    refreshing: true,
    open: false,
    onLocationSettings: () => opened++,
    onRetry: () => assert.fail('동의가 없는 상태로 다시 조회했다'),
  });
  assert.equal(blocked.props.accessibilityLabel, '날씨 위치정보 설정');
  assert.equal(blocked.props.children[1].props.children, '위치 설정');
  assert.equal(blocked.props.disabled, false);
  blocked.props.onPress();
  assert.equal(opened, 1);
});

test('이전 날씨는 명시적으로 표시하고 상세 토글과 공통 지도 버튼 눌림 효과를 유지한다', () => {
  const { render, scales } = weatherButton();
  let opens = 0;
  const weather = { current: { temp: 20, emoji: '☀️' }, gradeColor: 'green' };
  const normal = render({ weather, open: false, onPress: () => opens++ });
  assert.equal(normal.props.children[0].props.emoji, '☀️');
  assert.equal(normal.props.children[1], false);
  normal.props.onPressIn();
  assert.equal(scales[0].value, 0.92);
  normal.props.onPressOut();
  assert.equal(scales[0].value, 1);
  const cached = render({ weather, failed: true, open: true, onPress: () => opens++ });
  assert.equal(cached.props.children[1].props.children, '이전 예보');
  assert.equal(cached.props.style[1].borderColor, 'gray');
  assert.match(cached.props.accessibilityLabel, /이전 예보.*닫기/);
  cached.props.onPress();
  assert.equal(opens, 1);
});

function androidWeatherEmoji(os = 'android') {
  const jsx = (type: unknown, props: unknown) => ({ type, props });
  return loadModule<{ default: (props: any) => Element }>('components/weather/WeatherEmoji.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Platform: { OS: os }, View: 'View', StyleSheet: { create: (styles: unknown) => styles } },
    '@expo/vector-icons/MaterialCommunityIcons': 'Icon',
    '@/components/ui/AppText': { Text: 'Text' },
    '@/constants/weather': { NIGHT_PARTLY_CLOUDY_EMOJI },
    '@/components/weather/SunShape': { __esModule: true, default: 'SunShape', FULL_SUN_HEIGHT: 28, SUNRISE_SUN_COLOR: '#FBBF24' },
  }).default;
}

test('Android 홈 날씨 버튼은 맑은 밤과 구름 많은 밤의 달만 확대한다', () => {
  const WeatherEmoji = androidWeatherEmoji();
  const { render } = weatherButton();
  for (const emoji of ['🌙', NIGHT_PARTLY_CLOUDY_EMOJI]) {
    const button = render({ weather: { current: { temp: 20, emoji }, gradeColor: 'green' }, open: false });
    const buttonProps = button.props.children[0].props;
    const original: Element[] = WeatherEmoji({ ...buttonProps, homeButton: false, sunriseSun: true }).props.children.props.children;
    const enlarged: Element[] = WeatherEmoji(buttonProps).props.children.props.children;
    assert.equal(enlarged[0].props.style[2].transform[0].rotate, '38deg');
    assert.equal(original[0].props.style[2].transform[1].scale, 1);
    assert.equal(enlarged[0].props.style[2].transform[1].scale, 1.2);
    for (let index = 1; index < enlarged.length; index++) {
      assert.equal(enlarged[index].props.size, original[index].props.size);
      assert.equal(enlarged[index].props.style[2], false);
    }
  }
});

test('Android 날씨 그림은 홈 버튼에서만 중앙으로 옮기고 아이콘 크기에 비례한다', () => {
  const WeatherEmoji = androidWeatherEmoji();
  const offset = (props: object) => {
    const { left = 0, top = 0 } = WeatherEmoji({ emoji: '⛅', size: 24, ...props }).props.children.props.style[1] ?? {};
    return [left, top];
  };
  const [left, top] = offset({ homeButton: true });
  assert.ok(left > 0 && top > 1);
  assert.deepEqual(offset({ homeButton: true, size: 12 }), [left / 2, top / 2]);
  assert.deepEqual(offset({ sunriseSun: true }), [0, 0]);
  assert.deepEqual(offset({ homeButton: true, emoji: '☀️' }), [0, 0]);
});

test('iOS 홈 날씨 버튼은 자리를 바꾸지 않고 줄에 여유를 줘 이모지를 자르지 않으며, 날씨 시트는 그대로다', () => {
  const WeatherEmoji = androidWeatherEmoji('ios');
  for (const [size, lineHeight] of [[24, 28], [18, 20]]) {
    for (const homeButton of [false, true]) {
      assert.equal(WeatherEmoji({ emoji: '🌧️', size, lineHeight, homeButton }).props.allowFontScaling, !homeButton);
    }
    const sheet = WeatherEmoji({ emoji: '🌧️', size, lineHeight }).props.style;
    assert.deepEqual({ ...sheet }, { fontSize: size, lineHeight });
    const home = WeatherEmoji({ emoji: '🌧️', size, lineHeight, homeButton: true }).props.style;
    assert.equal(home.fontSize, size);
    assert.ok(home.lineHeight >= size * 1.4, '그림이 줄 밖으로 나가지 않는다');
    assert.equal(home.lineHeight + home.marginVertical * 2, lineHeight, '이전 예보 글자의 자리는 그대로다');

    const night = (homeButton: boolean) => WeatherEmoji({ emoji: NIGHT_PARTLY_CLOUDY_EMOJI, size, lineHeight, homeButton });
    assert.equal(night(false).props.style[1], false);
    assert.ok(night(true).props.style[1].transform[0].translateY > 0);
    for (const layer of night(false).props.children) assert.equal(layer.props.style[2], false);
  }
});

test('Android 홈·날씨 점수·시간대별 예보는 같은 온전한 해와 구름을 사용한다', () => {
  const WeatherEmoji = androidWeatherEmoji();
  const { render } = weatherButton();
  const jsx = (type: unknown, props: unknown) => ({ type, props });
  const { default: WeatherSheet } = loadModule<{ default: (props: any) => Element }>('components/map/WeatherSheet.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    react: { useCallback: (fn: unknown) => fn, useLayoutEffect() {}, useRef: () => ({ current: null }), useState: (value: unknown) => [value] },
    'react-native': {
      Platform: { OS: 'android' }, View: 'View', Text: 'Text', StyleSheet: { create: (styles: unknown) => styles },
      useWindowDimensions: () => ({ width: 400, height: 800, fontScale: 1 }),
    },
    'react-native-gesture-handler': { ScrollView: 'HourlyScrollView' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) },
    '@gorhom/bottom-sheet': { __esModule: true, default: 'BottomSheet', BottomSheetScrollView: 'BottomSheetScrollView' },
    '@tanstack/react-query': { useQuery: () => ({}) },
    '@expo/vector-icons/Ionicons': 'Icon',
    '@/lib/api/kakaoLocal': {},
    '@/lib/api/weather': { EXTREME_COLD_FEELS: -5, EXTREME_HOT_FEELS: 35 },
    '@/lib/api/air': {},
    '@/lib/sun': {},
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/components/map/WarningDetailModal': 'WarningDetailModal',
    '@/components/weather/WeatherEmoji': WeatherEmoji,
    '@/components/weather/SunShape': {},
    '@/hooks/useProviderLocationAllowed': { useProviderLocationAllowed: () => true },
    '@/hooks/useWeatherWarnings': { useWeatherWarnings: () => [] },
  });
  for (const emoji of ['☀️', '⛅']) {
    const weather = {
      current: { temp: 20, emoji }, gradeColor: 'green',
      hourly: [{ at: '2026-11-29T04:00:00Z', emoji, temp: 20, pop: 0 }],
    };
    const buttonProps = render({ weather, open: false }).props.children[0].props;
    const sheet = WeatherSheet({ weather, open: true });
    const [gradeRow, , statsGrid, hourlyRow] = sheet.props.children[0].props.children;
    const scoreIcon = gradeRow.props.children[0];
    // 농도가 없는 '-'는 바람, 습도와 같은 높이에 오도록 빈 농도 줄을 위아래로 나눈다.
    const cells = statsGrid.props.children.flatMap((row: Element) => row.props.children);
    assert.equal(cells.map((cell: Element) => cell.props.children[1].props.style[1]?.paddingVertical ?? 0).join(), '0,0,9,9');
    assert.ok(cells.every((cell: Element) => !cell.props.children[1].props.children[1]));
    const hourlyIcon = hourlyRow.props.children[0].props.children[1];
    assert.equal(scoreIcon.type, WeatherEmoji);
    assert.equal(hourlyIcon.type, WeatherEmoji);
    const defaultLayers: Element[] = WeatherEmoji({ ...buttonProps, homeButton: false }).props.children.props.children;
    const buttonLayers: Element[] = WeatherEmoji(buttonProps).props.children.props.children;
    const scoreLayers: Element[] = WeatherEmoji(scoreIcon.props).props.children.props.children;
    const hourlyLayers: Element[] = WeatherEmoji(hourlyIcon.props).props.children.props.children;
    assert.equal(defaultLayers[0].props.name, 'weather-sunny');
    const buttonSun = buttonLayers[0].props.children;
    const hourlySun = hourlyLayers[0].props.children;
    assert.equal(buttonSun.type, 'SunShape');
    assert.equal(hourlySun.type, 'SunShape');
    assert.equal(scoreLayers[0].props.children?.type, 'SunShape');
    assert.deepEqual(scoreLayers[0].props.children.props, buttonSun.props);
    assert.equal(buttonSun.props.full, true);
    assert.equal(hourlySun.props.full, true);
    assert.equal(buttonSun.props.color, '#FBBF24');
    assert.equal(hourlySun.props.color, buttonSun.props.color);
    assert.equal(buttonSun.props.scale, (emoji === '☀️' ? 1 : 0.65) * 0.92);
    assert.equal(hourlySun.props.scale, buttonSun.props.scale);
    for (let index = 1; index < buttonLayers.length; index++) {
      assert.equal(buttonLayers[index].props.name, defaultLayers[index].props.name);
      assert.equal(scoreLayers[index].props.name, defaultLayers[index].props.name);
      assert.equal(hourlyLayers[index].props.name, defaultLayers[index].props.name);
    }
  }
});

test('일출은 반원, 낮 예보는 위·아래 빛살이 있는 원으로 그린다', () => {
  const jsx = (type: unknown, props: unknown) => ({ type, props });
  const { default: SunShape } = loadModule<{ default: (props: any) => Element }>('components/weather/SunShape.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'Fragment' },
    'react-native': { View: 'View', StyleSheet: { create: (styles: unknown) => styles } },
  });
  const sunrise = SunShape({ color: '#FBBF24' }).props.children;
  const daylight = SunShape({ color: '#FBBF24', full: true }).props.children;
  assert.equal(sunrise[1].props.style[0].height, 8);
  assert.equal(daylight[1].props.style[1].height, 16);
  assert.equal(daylight[0].props.children[1].props.style[1].transform[0].scaleY, -1);
});

test('날씨·유가 재시도는 안내와 원래 문구 공간을 유지하고 진행 문구 대신 스피너를 표시한다',()=>{
  const cases=[
    {file:'WeatherSheet',label:'날씨 다시 확인',flag:'refreshing'},
    {file:'GasStationCard',label:'주유소 상세 유가 다시 확인',flag:'isFetching'},
    {file:'TempPlaceSheet',label:'이 장소의 유가 다시 확인',flag:'gasFetching'},
  ];
  function nodes(node:any):Element[]{
    if(Array.isArray(node)) return node.flatMap(nodes);
    return node?.props ? [node,...nodes(node.props.children)] : [];
  }
  for(const item of cases){
    const source=readFileSync(new URL(`../components/map/${item.file}.tsx`,import.meta.url),'utf8');
    const start=source.lastIndexOf('<Pressable',source.indexOf(`accessibilityLabel="${item.label}"`));
    const end=source.indexOf('</Pressable>',start)+'</Pressable>'.length;
    assert.ok(start>=0 && end>start);
    const fragment=source.slice(start,end);
    const {code}=transformSync(`export default function Retry(){return (${fragment});}`,{loader:'tsx',format:'cjs',jsx:'automatic'});
    function render(loading:boolean){
      const module={exports:{} as {default:()=>Element}};
      new Script(code).runInNewContext({module,exports:module.exports,
        require:()=>({jsx:(type:unknown,props:unknown)=>({type,props}),jsxs:(type:unknown,props:unknown)=>({type,props})}),
        Pressable:'Pressable',View:'View',Text:'Text',ActivityIndicator:'Spinner',
        styles:{gradeComment:{},meta:{},tradeAt:{},providerRetry:{}},StyleSheet:{absoluteFill:{position:'absolute',top:0,bottom:0,left:0,right:0}},
        colors:{textSecondary:'gray',tint:'green'},[item.flag]:loading,
        detail:true,fuelPrices:[{}],onRetry(){},refetch(){},refetchGas(){},
      });
      return module.exports.default();
    }
    const idle=render(false),loading=render(true);
    assert.equal(idle.props.disabled,false); assert.equal(loading.props.disabled,true);
    assert.equal(loading.props.accessibilityState.busy,true);
    assert.equal(nodes(loading).filter(n=>n.type==='Spinner').length,1);
    const idleTexts=nodes(idle).filter(n=>n.type==='Text'),loadingTexts=nodes(loading).filter(n=>n.type==='Text');
    assert.equal(JSON.stringify(loadingTexts.map(n=>n.props.children)),JSON.stringify(idleTexts.map(n=>n.props.children)));
    assert.ok(!loadingTexts.some(n=>String(n.props.children).includes('확인 중')));
    const action=loadingTexts.find(n=>n.props.children==='다시 시도')!;
    assert.ok(action.props.style.some((s:any)=>s?.opacity===0),'스피너 중에도 원래 문구의 공간은 유지한다');
  }
});

function gasLayer() {
  const state: unknown[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  let effectCursor = 0;
  const effectDeps: unknown[][] = [];
  const products: unknown[] = [];
  let retries = 0;
  const query = { data: [], error: new Error('fixture'), isFetching: false, refetch: () => { retries++; return Promise.resolve(); } };
  const hooks = loadModule<{ useGasLayer: typeof useGasLayer }>('hooks/useGasLayer.ts', {
    react: {
      useState(initial: unknown) {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (next: unknown) => { state[index] = next; }];
      },
      useEffect(fn: () => void, deps: unknown[]) {
        const index = effectCursor++;
        const previous = effectDeps[index];
        if (!previous || deps.some((value, i) => !Object.is(value, previous[i]))) effects.push(fn);
        effectDeps[index] = deps;
      },
    },
    '@/hooks/useGasStations': { useGasStations: (_spec: unknown, _enabled: boolean, prod: unknown) => { products.push(prod); return query; } },
    '@/lib/distance': distance,
  });
  const args = { active: true, prod: 'B027' as 'B027' | 'B034', mapReady: true, mapCenter: { latitude: 37.5, longitude: 127, zoom: 14 }, screenWidth: 400, screenHeight: 800 };
  function render() {
    cursor = 0;
    effectCursor = 0;
    effects = [];
    const result = hooks.useGasLayer(args);
    effects.forEach(fn => fn());
    return result;
  }
  render();
  return { args, query, render, products, retries: () => retries };
}

test('유종을 바꾸면 즉시 선택 카드를 닫고 되돌려도 이전 카드가 재등장하지 않는다', () => {
  const fixture = gasLayer();
  fixture.render().setSelectedStation({ id: 'regular' } as any);
  assert.equal(fixture.render().selectedStation?.id, 'regular');
  fixture.args.prod = 'B034';
  assert.equal(fixture.render().selectedStation, null);
  assert.equal(fixture.products.at(-1), 'B034');
  fixture.args.prod = 'B027';
  assert.equal(fixture.render().selectedStation, null);
});

test('유가 실패에서 같은 지도 범위 재시도는 실제 refetch를 한 번 호출하고 선택 카드를 닫는다', () => {
  const fixture = gasLayer();
  let layer = fixture.render();
  assert.equal(layer.showGasRefresh, true);
  assert.equal(layer.gasError, fixture.query.error);
  layer.setSelectedStation({ id: 'fixture' } as any);
  layer = fixture.render();
  layer.refreshHere();
  assert.equal(fixture.retries(), 1);
  assert.equal(fixture.render().selectedStation, null);
});

test('다른 지도 범위 재검색·조회 중에는 이전 쿼리를 중복 호출하지 않는다', () => {
  const fixture = gasLayer();
  fixture.args.mapCenter = { ...fixture.args.mapCenter, longitude: 128 };
  fixture.render().refreshHere();
  assert.equal(fixture.retries(), 0);
  fixture.query.isFetching = true;
  fixture.render().refreshHere();
  assert.equal(fixture.retries(), 0);
  fixture.args.active = false;
  fixture.render();
  assert.equal(fixture.render().showGasRefresh, false);
});
