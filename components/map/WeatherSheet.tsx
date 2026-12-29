import { ActivityIndicator, View, StyleSheet, Platform, ScrollView, Pressable, useWindowDimensions } from 'react-native';
import { ScrollView as GestureScrollView } from 'react-native-gesture-handler';
import { Text } from '@/components/ui/AppText';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import BottomSheet, { BottomSheetScrollView, BottomSheetBackdrop } from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';

import { useQuery } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import { coordToRegion } from '@/lib/api/kakaoLocal';
import { fetchAirQuality, AIR_GRADE_LABEL, AIR_GRADE_COLOR } from '@/lib/api/air';
import { sunEvents, type SunEvent } from '@/lib/sun';
import Colors, { semantic } from '@/constants/Colors';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@/components/useColorScheme';
import { EXTREME_COLD_FEELS, EXTREME_HOT_FEELS, type RidingWeather } from '@/lib/api/weather';
import WarningDetailModal from '@/components/map/WarningDetailModal';
import WeatherEmoji from '@/components/weather/WeatherEmoji';
import SunShape, { SUNRISE_SUN_COLOR } from '@/components/weather/SunShape';
import { useProviderLocationAllowed } from '@/hooks/useProviderLocationAllowed';
import { useWeatherWarnings } from '@/hooks/useWeatherWarnings';

interface Props {
  open: boolean;
  /** 장소 상세 전환처럼 다른 시트와 겹치면 안 되는 경우에만 즉시 닫는다 */
  closeImmediately?: boolean;
  weather: RidingWeather;
  failed?: boolean;
  refreshing?: boolean;
  onRetry?: () => void;
  /** 예보 기준 좌표 — 하단에 동네 이름으로 표기해 "어디 날씨인지" 혼동을 없앤다 */
  latitude?: number;
  longitude?: number;
  onClose: () => void;
}

// "05:24" → "5:24" (시간대별 스트립의 24시간제 표기와 톤을 맞춘다)
function toShortTime(hhmm: string): string {
  const [h, m] = hhmm.split(':');
  return `${Number(h)}:${m}`;
}

// 일출·일몰 글리프 — 폰트 아이콘은 단색뿐이라 아이폰 날씨처럼 해(노랑·주황)와
// 수평선·화살표를 색을 나눠 View 로 직접 그린다
function SunGlyph({ type, lineColor, arrowColor }: { type: 'sunrise' | 'sunset'; lineColor: string; arrowColor: string }) {
  const sunColor = type === 'sunrise' ? SUNRISE_SUN_COLOR : '#F97316';
  return (
    <View style={glyph.wrap}>
      <Ionicons
        name={type === 'sunrise' ? 'arrow-up' : 'arrow-down'}
        size={13}
        color={arrowColor}
        style={glyph.arrow}
      />
      <SunShape color={sunColor} />
      <View style={[glyph.horizon, { backgroundColor: lineColor }]} />
    </View>
  );
}

const glyph = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 1,
  },
  // 아이콘 뷰박스의 상하 여백을 상쇄해 해에 바짝 붙인다
  arrow: {
    marginBottom: -4,
  },
  horizon: {
    width: 24,
    height: 2,
    borderRadius: 1,
  },
});

// 체감 옆의 보조 수치. 체감 줄의 기준선을 확보해 작은 값도 체감과 같은 높이에 맞춘다.
function SecondaryCondition({ label, value }: { label: string; value: string }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  return (
    <View style={styles.primaryCondition}>
      <Text style={[styles.primaryLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.primaryValue, { color: colors.text }]}>
        {'\u200B'}
        <Text style={styles.secondaryValue}>{value}</Text>
      </Text>
    </View>
  );
}

const HourlyScrollView = Platform.OS === 'android' ? GestureScrollView : ScrollView;

const WEATHER_SHEET_HANDLE_HEIGHT = 24;
const CONTENT_HORIZONTAL_PADDING = 22;
const STAT_COLUMN_GAP = 8;
const STAT_VALUE_GAP = 2;
const STAT_SUB_LINE = 16;

// 라이딩 날씨 상세 바텀시트 — 적합도 등급·점수, 현재 조건, 시간별 예보
export default function WeatherSheet({
  open,
  closeImmediately = false,
  weather,
  failed = false,
  refreshing = false,
  onRetry,
  latitude,
  longitude,
  onClose,
}: Props) {
  const bottomSheetRef = useRef<BottomSheet>(null);
  const didOpenRef = useRef(false);
  const insets = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const [contentHeight, setContentHeight] = useState(0);
  const snapHeight = contentHeight > 0
    ? Math.min(Math.ceil(contentHeight) + WEATHER_SHEET_HANDLE_HEIGHT, Math.floor(height * 0.62))
    : '62%';

  // 시트 인스턴스는 닫힌 상태로 계속 유지한다. 이미 준비된 ref를 여는 방식이라
  // 버튼 탭과 마운트 타이밍이 경합해 snap 명령이 유실되지 않는다.
  useLayoutEffect(() => {
    if (open) {
      bottomSheetRef.current?.snapToIndex(0);
    } else {
      didOpenRef.current = false;
      // 버튼으로 닫으면 열릴 때와 같은 기본 전환을 쓰고, 장소 상세로 전환할
      // 때만 두 시트가 잠깐 겹치지 않도록 즉시 닫는다.
      bottomSheetRef.current?.close(closeImmediately ? { duration: 0 } : undefined);
    }
  }, [closeImmediately, open]);

  const handleSheetChange = (index: number) => {
    if (index >= 0) {
      didOpenRef.current = true;
    } else if (didOpenRef.current) {
      didOpenRef.current = false;
      onClose();
    }
  };

  const allowKakao = useProviderLocationAllowed('kakao');
  const allowAirKorea = useProviderLocationAllowed('airkorea');
  const { data: regionData } = useQuery({
    queryKey: ['weather-region', latitude?.toFixed(2), longitude?.toFixed(2)],
    queryFn: () => coordToRegion(latitude!, longitude!),
    enabled: open && allowKakao && latitude != null && longitude != null,
    staleTime: 30 * 60 * 1000,
  });

  const region = allowKakao ? regionData : undefined;

  // 기상특보 — 매칭·정렬까지 훅이 끝내 준다. 대표 하나만 칩에, 전체는 모달에.
  const regionWarnings = useWeatherWarnings(latitude, longitude, open && allowKakao);
  const warnings = allowKakao ? regionWarnings : [];
  const topWarning = warnings[0];

  // 칩 탭 — 발효 특보 전체와 라이딩 유의사항을 카드 모달로
  const [warningDetailOpen, setWarningDetailOpen] = useState(false);
  const [warningWidth, setWarningWidth] = useState(0);

  // 미세먼지 — 측정소 데이터가 시간 단위라 30분 캐시면 충분
  const { data: airData } = useQuery({
    queryKey: ['air-quality', latitude?.toFixed(2), longitude?.toFixed(2)],
    queryFn: () => fetchAirQuality(latitude!, longitude!),
    enabled: open && allowKakao && allowAirKorea && latitude != null && longitude != null,
    staleTime: 30 * 60 * 1000,
  });

  const air = allowKakao && allowAirKorea ? airData : undefined;

  // 일출·일몰은 아이폰 날씨처럼 시간대별 예보 사이에 끼워 넣는다. 첫 예보의
  // 절대 시각을 기준으로 잡아 자정과 기기 시간대가 달라도 날짜가 뒤집히지 않는다.
  const firstForecastAt = weather.hourly[0]?.at
    ? new Date(weather.hourly[0].at)
    : new Date();
  const suns =
    latitude != null && longitude != null
      ? sunEvents(latitude, longitude, firstForecastAt)
      : [];

  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  // 시트 밖 영역 탭으로 닫기 — 살짝 어둡게 깔리는 백드롭
  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        // 닫힌 위치가 화면 높이의 소수점 때문에 -0.9999…로 계산되기도 한다. -1로 두면 투명한 배경이 닫힌 뒤에도 터치를 막는다(MAP-092).
        disappearsOnIndex={-0.99}
        opacity={0.25}
        pressBehavior="close"
      />
    ),
    [],
  );

  const airStat = (grade: number | null | undefined, value: number | null | undefined) =>
    grade != null
      ? {
          text: AIR_GRADE_LABEL[grade] ?? '-',
          color: AIR_GRADE_COLOR[grade],
          sub: value != null ? `${value}㎍/m³` : undefined,
        }
      : { text: '-', color: undefined, sub: undefined };
  const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replaceAll('-', '');
  const daily = weather.daily?.date === today ? weather.daily : undefined;
  // 아주 춥거나 더운 날과 달리기 좋은 날은 체감에도 등급 색을 쓴다. 비 오는 날은 기온이 좋아도 초록이 되지 않는다.
  const feelsGraded = weather.grade === '최고' || weather.grade === '좋음'
    || weather.current.feels <= EXTREME_COLD_FEELS || weather.current.feels >= EXTREME_HOT_FEELS;
  const stats: { label: string; text: string; color?: string; sub?: string }[] = [
    { label: '바람', text: `${weather.current.windMs}m/s` },
    { label: '습도', text: `${weather.current.humidity}%` },
    { label: '미세먼지', ...airStat(air?.pm10Grade, air?.pm10) },
    { label: '초미세먼지', ...airStat(air?.pm25Grade, air?.pm25) },
  ];
  // 좌우 여백과 열 간격을 제외하고 가장 긴 라벨이 들어갈 폭을 확보한다.
  const singleStatRow = (width - CONTENT_HORIZONTAL_PADDING * 2 - STAT_COLUMN_GAP * 3) / fontScale >= 248;
  const statRows = singleStatRow ? [stats] : [stats.slice(0, 2), stats.slice(2)];

  // 시간대별 셀 목록에 일출·일몰 카드를 시각 순서대로 삽입한다.
  const hourItems: (
    | { kind: 'hour'; h: (typeof weather.hourly)[number] }
    | { kind: 'sun'; e: SunEvent }
  )[] = [];
  weather.hourly.forEach((h) => {
    hourItems.push({ kind: 'hour', h });
    const cellStart = new Date(h.at).getTime();
    for (const e of suns) {
      if (e.at.getTime() >= cellStart && e.at.getTime() < cellStart + 3600000) {
        hourItems.push({ kind: 'sun', e });
      }
    }
  });

  return (
    <BottomSheet
      ref={bottomSheetRef}
      // iOS 화면 낭독기가 시트 전체를 한 요소로 묶지 않고 안의 버튼을 각각 읽게 한다.
      accessible={false}
      index={-1}
      snapPoints={[snapHeight]}
      animateOnMount={false}
      enableDynamicSizing={false}
      enablePanDownToClose
      onChange={handleSheetChange}
      backdropComponent={renderBackdrop}
      backgroundStyle={{
        backgroundColor: colors.background,
        borderRadius: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 8,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.tabIconDefault }}>
      <BottomSheetScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 6 }]}
        onContentSizeChange={(_width, height) => setContentHeight(height)}
        showsVerticalScrollIndicator={false}>
        {/* 등급 헤더 */}
        <View style={styles.gradeRow}>
          <WeatherEmoji
            emoji={weather.current.emoji}
            size={40}
            lineHeight={48}
            sunriseSun
          />
          <View style={styles.gradeInfo}>
            {/* 특보가 있으면 그 폭을 비워, 큰 글자에서 제목과 점수가 특보에 겹치지 않고 줄어들게 한다 */}
            <View style={[styles.gradeTitleRow, { minHeight: 26 * fontScale }, topWarning && { paddingRight: warningWidth + 8 }]}>
              <Text key={Platform.OS === 'android' ? warningWidth : undefined}
                numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}
                style={[styles.gradeTitle, { color: failed ? colors.textSecondary : weather.gradeColor }]}>
                {failed ? '이전 예보' : `라이딩 ${weather.grade}`}
              </Text>
              <Text style={[styles.gradeScore, { color: colors.textSecondary }]}>
                {weather.score}점
              </Text>
              {/* 발효 중인 특보 — 점수 줄 우측 끝. 조회가 늦어도 이 줄 높이는
                  이미 있어서 나타날 때 레이아웃 시프트가 없다 */}
              {topWarning && (
                <Pressable
                  accessibilityLabel="기상특보 상세 보기"
                  accessibilityRole="button"
                  onPress={() => setWarningDetailOpen(true)}
                  hitSlop={8}
                  onLayout={event => setWarningWidth(event.nativeEvent.layout.width)}
                  style={({ pressed }) => [
                    styles.warningChip,
                    {
                      backgroundColor:
                        (topWarning.level === '경보' ? semantic.danger : semantic.warning) + '1A',
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}>
                  <Ionicons
                    name="warning-outline"
                    size={12}
                    color={topWarning.level === '경보' ? semantic.danger : semantic.warning}
                  />
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={[
                      styles.warningText,
                      { color: topWarning.level === '경보' ? semantic.danger : semantic.warning },
                    ]}>
                    {topWarning.type}
                    {topWarning.level}
                    {warnings.length > 1 ? ` +${warnings.length - 1}` : ''}
                  </Text>
                </Pressable>
              )}
            </View>
            {failed ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="날씨 다시 확인"
                accessibilityState={{ disabled: refreshing, busy: refreshing }}
                disabled={refreshing}
                hitSlop={16}
                onPress={onRetry}
                style={({ pressed }) => ({ alignSelf: 'flex-start', opacity: refreshing ? 0.65 : pressed ? 0.7 : 1 })}>
                <View>
                  <Text accessible={false} style={[styles.gradeComment, { color: colors.tint, opacity: refreshing ? 0 : 1 }]}>다시 시도</Text>
                  {refreshing && <ActivityIndicator size="small" color={colors.tint} style={StyleSheet.absoluteFill} />}
                </View>
              </Pressable>
            ) : (
              // 큰 글자에서도 한 줄을 지키도록 줄이고, 말줄임은 하지 않는다.
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}
                style={[styles.gradeComment, { color: colors.text }]}>
                {weather.comment}
              </Text>
            )}
          </View>
        </View>

        <View style={[styles.currentConditions, { borderBottomColor: colors.border }]}>
          <View style={[styles.primaryGroup, styles.temperatureGroup, daily && styles.beforeDailyGroup]}>
            <View style={styles.primaryCondition}>
              <Text style={[styles.primaryLabel, { color: colors.textSecondary }]}>체감</Text>
              <Text style={[styles.primaryValue, { color: feelsGraded && !failed ? weather.gradeColor : colors.text }]}>
                {weather.current.feels}°
              </Text>
            </View>
            <SecondaryCondition label="기온" value={`${weather.current.temp}°`} />
          </View>
          {daily && (
            <View style={[styles.primaryGroup, styles.temperatureGroup]}>
              <SecondaryCondition label="최저" value={`${daily.min}°`} />
              <SecondaryCondition label="최고" value={`${daily.max}°`} />
            </View>
          )}
          <View style={styles.primaryGroup}>
            <SecondaryCondition label="강수확률" value={`${weather.current.pop}%`} />
          </View>
        </View>

        <View style={styles.statsGrid}>
          {statRows.map((row) => (
            <View key={row[0].label} style={styles.statRow}>
              {row.map((stat) => (
                <View key={stat.label} style={styles.statCell}>
                  <Text style={[styles.statLabel, styles.statCentered, { color: colors.textSecondary }]}>{stat.label}</Text>
                  {/* 농도가 없으면 그 자리를 위아래로 나눠 값을 가운데 두고, 늦게 와도 시트 높이는 그대로다. */}
                  <View style={[styles.statValues, 'sub' in stat && !stat.sub && { paddingVertical: (STAT_SUB_LINE * Math.max(1, fontScale) + STAT_VALUE_GAP) / 2 }]}>
                    <Text style={[styles.statValue, { color: stat.color ?? colors.text }]}>{stat.text}</Text>
                    {!!stat.sub && (
                      <Text style={[styles.statSub, { color: colors.textSecondary }]}>{stat.sub}</Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>

        {/* 12시간 예보 — 본문 여백을 벗어나 좌우 8pt만 남기고 가로 스와이프 */}
        <HourlyScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.hourlyScroll}
          contentContainerStyle={styles.hourlyRow}>
          {hourItems.map((item) =>
            item.kind === 'hour' ? (
              <View
                key={item.h.at}
                style={styles.hourCell}>
                <Text style={[styles.hourLabel, { color: colors.textSecondary }]}>{item.h.hour}</Text>
                <WeatherEmoji
                  emoji={item.h.emoji}
                  size={26}
                  lineHeight={31}
                  sunriseSun
                />
                <Text style={[styles.hourTemp, { color: colors.text }]}>{item.h.temp}°</Text>
                {/* 강수확률 0%는 표기 자체를 비운다 (자리는 유지해 셀 높이 정렬) */}
                <Text style={[styles.hourPop, { color: colors.tint }]}>
                  {item.h.pop > 0 ? `💧${item.h.pop}%` : ' '}
                </Text>
              </View>
            ) : (
              <View
                key={`${item.e.type}-${item.e.time}`}
                style={styles.hourCell}>
                <Text
                  style={[styles.hourLabel, styles.sunTime, { color: colors.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit>
                  {toShortTime(item.e.time)}
                </Text>
                <View style={styles.sunIcon}>
                  <SunGlyph
                    type={item.e.type}
                    lineColor={colors.textSecondary}
                    arrowColor={colors.text}
                  />
                </View>
                <Text style={[styles.hourTemp, { color: colors.text }]}>
                  {item.e.type === 'sunrise' ? '일출' : '일몰'}
                </Text>
                <Text style={styles.hourPop}> </Text>
              </View>
            ),
          )}
        </HourlyScrollView>

        <View style={styles.source}>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>{region ?? '현재 지도 위치'} 기준</Text>
          <Text style={[styles.footnote, { color: colors.textSecondary }]}>기상청 단기예보 / 에어코리아</Text>
        </View>
      </BottomSheetScrollView>
      {warningDetailOpen && (
        <WarningDetailModal warnings={warnings} onClose={() => setWarningDetailOpen(false)} />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: CONTENT_HORIZONTAL_PADDING,
    gap: 16,
  },
  // absolute — 행 레이아웃에 참여하지 않아 늦게 나타나도 행 높이가 변할 수 없다
  warningChip: {
    position: 'absolute',
    right: 0,
    top: '50%',
    height: 20,
    transform: [{ translateY: -10 }],
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 10,
    paddingHorizontal: 8,
  },
  warningText: {
    fontSize: 12,
    fontWeight: '700',
  },
  gradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  gradeInfo: {
    flex: 1,
    gap: 2,
  },
  gradeTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  gradeTitle: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: '800',
  },
  gradeScore: {
    fontSize: 13,
    fontWeight: '600',
  },
  gradeComment: {
    fontSize: 14,
    lineHeight: 20,
  },
  currentConditions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 16,
    rowGap: 8,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  primaryGroup: { flexGrow: 1, flexShrink: 1 },
  temperatureGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 8,
    rowGap: 8,
  },
  beforeDailyGroup: { marginEnd: 4 },
  primaryCondition: { flexShrink: 1, alignItems: 'center', gap: 4 },
  primaryLabel: { fontSize: 12, textAlign: 'center' },
  primaryValue: { fontSize: 28, lineHeight: 36, fontWeight: '700', fontVariant: ['tabular-nums'], textAlign: 'center' },
  secondaryValue: { fontSize: 22, fontWeight: '600' },
  statsGrid: {
    gap: 12,
  },
  statRow: {
    flexDirection: 'row',
    gap: STAT_COLUMN_GAP,
  },
  statCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 2,
  },
  statValues: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: STAT_VALUE_GAP,
  },
  statCentered: { textAlign: 'center' },
  statLabel: {
    fontSize: 12,
  },
  statValue: {
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  statSub: {
    textAlign: 'center',
    fontSize: 11,
    lineHeight: STAT_SUB_LINE,
    minHeight: STAT_SUB_LINE,
  },
  hourlyScroll: {
    flexGrow: 0,
    marginHorizontal: -CONTENT_HORIZONTAL_PADDING,
  },
  hourlyRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  hourCell: {
    alignItems: 'center',
    gap: 4,
    width: 56,
    paddingVertical: 8,
  },
  hourLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  sunTime: {
    fontWeight: '700',
    maxWidth: 52,
  },
  sunIcon: {
    height: 31,
    justifyContent: 'center',
  },
  hourTemp: {
    fontSize: 15,
    fontWeight: '700',
  },
  hourPop: {
    fontSize: 12,
    fontWeight: '600',
    minHeight: 14,
  },
  footnote: {
    fontSize: 11,
    textAlign: 'center',
  },
  source: { gap: 4 },
});
