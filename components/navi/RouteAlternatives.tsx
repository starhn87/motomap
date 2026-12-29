import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/AppText';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { formatMeters, formatSeconds } from '@/lib/api/directions';
import type { BikeRoute, RoutePriority } from '@/modules/kakao-navi';

const CARD_GAP = 8;
// 큰 글자에서 카드가 지도를 다 덮거나 이름이 잘리지 않게 한다. 이미 큰 시간은 덜 키운다.
const MAX_SCALE = 1.5;
const MAX_TIME_SCALE = 1.3;
const HIDDEN = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

type Alternative = {
  value: RoutePriority;
  label: string;
  route?: BikeRoute;
  vias?: number[];
  error?: string;
  loading: boolean;
};

// 옵션을 차례로 조회하는 사이 교통 때문에 시간은 몇 초씩 달라진다. 같은 길인지는 선형으로만 본다.
const sameRoute = (a: BikeRoute, b: BikeRoute) => a.polyline.length === b.polyline.length && a.polyline.every((value, index) => value === b.polyline[index]);

// 옵션을 다 받은 뒤에만 비교한다. 받는 중에 붙이면 '최단'이 카드 사이를 옮겨 다닌다.
// 경유지가 빠진 경로는 짧은 것이 당연하므로 비교하지 않는다. 화면에 같은 값으로 보이면 같은 값으로 친다.
function compareRoutes(options: Alternative[], requestedViaCount: number) {
  const tags = new Map<RoutePriority, string[]>();
  if (options.some((option) => option.loading)) return tags;
  const comparable = options.flatMap(({ value, route, vias }) =>
    route && (vias?.length ?? 0) / 2 >= requestedViaCount ? [{ value, route }] : []);
  if (comparable.length < 2) return tags;
  const shortestTime = formatSeconds(Math.min(...comparable.map(({ route }) => route.duration)));
  const shortestDistance = formatMeters(Math.min(...comparable.map(({ route }) => route.distance)));
  const recommended = comparable.find(({ value }) => value === 0);
  for (const { value, route } of comparable) {
    if (recommended && value !== 0 && sameRoute(recommended.route, route)) {
      tags.set(value, ['추천과 같음']);
      continue;
    }
    tags.set(value, [
      ...(formatSeconds(route.duration) === shortestTime ? ['최단 시간'] : []),
      ...(formatMeters(route.distance) === shortestDistance ? ['최단 거리'] : []),
    ]);
  }
  return tags;
}

export default function RouteAlternatives({ options, priority, requestedViaCount, horizontalInset, compact = false, disabled, onSelect }: {
  options: Alternative[];
  priority: RoutePriority;
  requestedViaCount: number;
  horizontalInset: number;
  /** 지도 자리가 부족한 화면 — 비교 표시와 경유지 줄을 접는다. 빠진 경유지는 계속 알린다 */
  compact?: boolean;
  disabled: boolean;
  onSelect: (priority: RoutePriority) => void;
}) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const scroll = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const cardWidth = width > 44 ? (width - 44) / 2 : 136;
  const cardStep = cardWidth + CARD_GAP;
  const maxOffset = Math.max(0, options.length * cardStep - CARD_GAP - width);
  const selectedIndex = options.findIndex(option => option.value === priority);
  useEffect(() => {
    if (selectedIndex >= 0 && width > 0) {
      scroll.current?.scrollTo({ x: Math.min(selectedIndex * cardStep, maxOffset), animated: true });
    }
  }, [selectedIndex, width, cardStep, maxOffset]);
  const selected = options.find((option) => option.value === priority);
  const excludesVia = !!selected?.route && (selected.vias?.length ?? 0) / 2 < requestedViaCount;
  const showViaLines = requestedViaCount > 0 && (!compact || excludesVia);
  const tags = compareRoutes(options, requestedViaCount);
  return (
    <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      <ScrollView ref={scroll} style={[styles.scroll, { marginHorizontal: -horizontalInset }]}
        horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.row, { paddingHorizontal: horizontalInset }]} accessibilityRole="radiogroup" accessibilityLabel="경로 비교">
        {options.map((option) => {
          const active = option.value === priority;
          const color = active ? colors.text : colors.textSecondary;
          const viaCount = (option.vias?.length ?? 0) / 2;
          const excludedCount = Math.max(0, requestedViaCount - viaCount);
          const optionTags = tags.get(option.value) ?? [];
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={`${option.label}, ${option.route
                ? [formatSeconds(option.route.duration), formatMeters(option.route.distance),
                    ...(requestedViaCount > 0 ? [`경유 ${viaCount}개`] : []),
                    ...(excludedCount > 0 ? [`도로가 연결되지 않아 경유지 ${excludedCount}개를 제외한 경로`] : []),
                    ...optionTags].join(', ')
                : option.loading ? '경로 불러오는 중' : option.error ? '경로 확인 실패' : '선택하면 조회해요'}`}
              accessibilityState={{ checked: active, disabled, busy: option.loading }}
              disabled={disabled}
              onPress={() => onSelect(option.value)}
              style={[styles.option, { width: cardWidth,
                backgroundColor: colors.background,
                borderColor: active ? colors.tint : colors.border,
              }]}>
              <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.label, { color }]} numberOfLines={1}>{option.label}</Text>
              {/* 같은 정보 줄을 유지해 조회 완료·실패 때 카드와 지도 영역이 밀리지 않게 한다. */}
              <View style={styles.summary}>
                <View>
                  <Text maxFontSizeMultiplier={MAX_TIME_SCALE} style={[styles.time, styles.placeholder]} numberOfLines={1} {...HIDDEN}>0분</Text>
                  {option.route && (
                    <Text maxFontSizeMultiplier={MAX_TIME_SCALE} style={[styles.time, styles.content, { color }]} numberOfLines={1}
                      adjustsFontSizeToFit minimumFontScale={0.6}>
                      {formatSeconds(option.route.duration).split(/(\d+)/).filter(Boolean).map((part, index) =>
                        /\d/.test(part) ? part : <Text key={index} maxFontSizeMultiplier={MAX_TIME_SCALE} style={styles.timeUnit}>{part}</Text>)}
                    </Text>
                  )}
                </View>
                <View>
                  <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.detail, styles.placeholder]} numberOfLines={1} {...HIDDEN}>0km</Text>
                  {option.route && (
                    <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.detail, styles.content, { color }]} numberOfLines={1}
                      adjustsFontSizeToFit minimumFontScale={0.8}>
                      {formatMeters(option.route.distance)}
                    </Text>
                  )}
                </View>
                {showViaLines && (
                  <View>
                    <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.detail, styles.placeholder]} numberOfLines={1} {...HIDDEN}>경유 0개</Text>
                    {option.route && (
                      <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.detail, styles.content, { color }]} numberOfLines={1}
                        adjustsFontSizeToFit minimumFontScale={0.8}>
                        경유 {viaCount}개{excludedCount > 0 ? ` (${excludedCount}개 제외)` : ''}
                      </Text>
                    )}
                  </View>
                )}
                {!option.route && (
                  <View style={styles.status}>
                    {option.loading ? (
                      <ActivityIndicator size="small" color={color} accessibilityLabel={`${option.label} 경로 불러오는 중`} />
                    ) : (
                      <Text maxFontSizeMultiplier={MAX_SCALE} style={[styles.detail, { color }]} numberOfLines={1}>
                        {option.error ? '조회 실패' : '눌러서 조회'}
                      </Text>
                    )}
                  </View>
                )}
              </View>
              {!compact && (
                <View style={styles.tags}>
                  <Text maxFontSizeMultiplier={MAX_TIME_SCALE} style={[styles.tag, styles.placeholder, styles.tagHeight]} numberOfLines={1} {...HIDDEN}>0</Text>
                  {optionTags.map((tag) => (
                    <View key={tag} style={[styles.tagBox, { backgroundColor: colors.surfaceMuted }]}>
                      <Text maxFontSizeMultiplier={MAX_TIME_SCALE} style={[styles.tag, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{tag}</Text>
                    </View>
                  ))}
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // 카드 그림자가 스크롤 영역에서 잘리지 않게 한다.
  scroll: { flexGrow: 0, overflow: 'visible' },
  row: { flexDirection: 'row', gap: CARD_GAP },
  option: {
    borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10,
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4,
  },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
  summary: { marginTop: 2, gap: 2 },
  placeholder: { opacity: 0 },
  content: { ...StyleSheet.absoluteFill },
  status: { ...StyleSheet.absoluteFill, alignItems: 'flex-start', justifyContent: 'center' },
  time: { fontSize: 26, lineHeight: 32, fontWeight: '700' },
  timeUnit: { fontSize: 15, fontWeight: '500' },
  detail: { fontSize: 13, lineHeight: 18 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  // 비교 표시가 없는 카드도 같은 높이를 차지한다.
  tagHeight: { width: 0, marginRight: -4, paddingVertical: 2 },
  tagBox: { flexShrink: 1, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 2 },
  tag: { fontSize: 11, lineHeight: 16, fontWeight: '600' },
});
