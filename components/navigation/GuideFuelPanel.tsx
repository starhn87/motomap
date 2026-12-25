import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Text } from '@/components/ui/AppText';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import GuideLookupSheet from './GuideLookupSheet';
import { fetchNearbyGasStationsSnapshot, FUEL_LABELS, type GasStation } from '@/lib/api/gasStations';
import { searchKakaoLocal } from '@/lib/api/kakaoLocal';
import { guideFuelCorridor } from '@/lib/guideFuelCorridor';
import { formatMeters } from '@/lib/api/directions';
import { haversine } from '@/lib/distance';
import type { GuideLookupContext } from '@/modules/kakao-navi';
import { providerLocationAllowed, useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';
import { useGasStationDetail } from '@/hooks/useGasStations';
import { useMyBike } from '@/lib/bike';

type Fuel = keyof typeof FUEL_LABELS;
type Station = GasStation & { provider: 'opinet' | 'kakao' };
const filterKeys = ['scope', 'sort', 'fuel'] as const;
type Filter = typeof filterKeys[number];

export default function GuideFuelPanel({ visible, landscape, inline, context, canAddVia, actionColor, onClose, onDismiss, onContextRetry, onSelect }: {
  visible: boolean;
  landscape: boolean;
  inline: boolean;
  context: GuideLookupContext | null | undefined;
  canAddVia: boolean;
  actionColor: string;
  onClose: () => void;
  onDismiss: () => void;
  onContextRetry: () => void;
  onSelect: (station: Station & { address?: string }, via: boolean) => void;
}) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const { spec } = useMyBike();
  const [chosenFuel, setFuel] = useState<Fuel | null>(null);
  const fuel = chosenFuel ?? (spec?.fuelGrade === 'premium' ? 'B034' : 'B027');
  const [scope, setScope] = useState<'route' | 'nearby'>('route');
  const [priceFirst, setPriceFirst] = useState(false);
  const [openFilter, setOpenFilter] = useState<Filter | null>(null);
  const [response, setResponse] = useState<{ key: string; stations: Station[]; issue?: string } | null>(null);
  const [selectedId, select] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const revision = useLocationPrivacyStore(state => state.revision);
  const opinet = providerLocationAllowed('opinet');
  const location = context?.location;
  const corridor = useMemo(() => location && context?.polyline
    ? guideFuelCorridor(context.polyline, location, context.remaining) : null, [context, location]);
  const route = scope === 'route' ? corridor : null;
  const key = `${revision}:${fuel}:${!!route}:${attempt}:${location?.longitude}:${location?.latitude}`;
  const result = response?.key === key ? response : null;
  const selection = result?.stations.find(station => station.id === selectedId);
  const { data: detail } = useGasStationDetail(opinet && selection?.provider === 'opinet' ? selection.id : null);

  useEffect(() => {
    if (!visible || !location) return;
    const controller = new AbortController();
    const { signal } = controller;
    setResponse(null);
    select(null);
    const publish = (stations: Station[], issue?: string) => {
      if (!signal.aborted && useLocationPrivacyStore.getState().revision === revision) setResponse({ key, stations, issue });
    };
    void (async () => {
      try {
        if (!opinet) {
          const places = await searchKakaoLocal('주유소', location, { signal, categoryGroupCode: 'OL7', radius: 5000, sort: 'distance' });
          publish(places.flatMap(place => {
            const distance = haversine(location, place);
            if (distance > 5000 || place.placeName.includes('휴게소') ||
              (/충전소|LPG/i.test(place.placeName) && !place.placeName.includes('주유소'))) return [];
            return [{
              id: place.providerId ?? `${place.longitude}:${place.latitude}`,
              name: place.placeName, brand: '', price: 0, distance, isSelf: false,
              longitude: place.longitude, latitude: place.latitude, provider: 'kakao',
            }];
          }));
          return;
        }
        const centers = route?.centers ?? [location];
        const found = new Map<string, Station>();
        let failures = 0;
        for (let i = 0; i < centers.length && !signal.aborted; i += 3) {
          const batch = await Promise.allSettled(centers.slice(i, i + 3).map(center =>
            fetchNearbyGasStationsSnapshot({ ...center, prod: fuel, radius: 5000, signal })));
          for (const response of batch) {
            if (response.status === 'rejected') { failures++; continue; }
            for (const station of response.value.stations) {
              const distance = route ? route.distanceToStation(station) : haversine(location, station);
              if (distance === null || (!route && distance > 5000) || station.price <= 0) continue;
              found.set(station.id, { ...station, distance, provider: 'opinet' });
            }
          }
        }
        publish([...found.values()], failures
          ? failures === centers.length ? '주유소 정보를 불러오지 못했어요.' : '일부 주유소만 불러왔어요.'
          : undefined);
      } catch {
        publish([], '주유소 정보를 불러오지 못했어요.');
      }
    })();
    return () => controller.abort();
  }, [visible, location, route, fuel, opinet, revision, key]);

  const stations = [...(result?.stations ?? [])].sort((a, b) =>
    (opinet && priceFirst ? a.price - b.price : 0) || a.distance - b.distance);
  const lowest = Math.min(...stations.filter(station => station.price > 0).map(station => station.price));
  const menus = {
    scope: { title: '조회 범위', current: route ? '경로 주변' : '내 주변', options: [
      ...(corridor ? [{ label: '경로 주변', apply: () => setScope('route') }] : []),
      { label: '내 주변', apply: () => setScope('nearby') },
    ] },
    sort: { title: '정렬', current: priceFirst ? '가격순' : '거리순', options: [
      { label: '거리순', apply: () => setPriceFirst(false) },
      { label: '가격순', apply: () => setPriceFirst(true) },
    ] },
    fuel: { title: '유종', current: FUEL_LABELS[fuel], options: [
      { label: FUEL_LABELS.B027, apply: () => setFuel('B027') },
      { label: FUEL_LABELS.B034, apply: () => setFuel('B034') },
    ] },
  };
  const action = (label: string, onPress: () => void, disabled = false, highlighted = false): ReactNode =>
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.action, { backgroundColor: highlighted ? actionColor : colors.surfaceMuted }, disabled && styles.disabled]}>
      <Text style={{ color: highlighted ? '#FFFFFF' : colors.text, fontWeight: '700' }}>{label}</Text>
    </Pressable>;

  return (
    <GuideLookupSheet visible={visible} landscape={landscape} inline={inline}
      onClose={onClose} onDismiss={onDismiss}>
      <View style={styles.header}>
        <MaterialIcons name="local-gas-station" size={21} color={colors.text} />
        <Text style={[styles.title, { color: colors.text }]}>주유소 정보</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="주유소 닫기" onPress={onClose}
          onAccessibilityTap={onClose} style={styles.close}>
          <Ionicons name="close" size={23} color={colors.text} />
        </Pressable>
      </View>
      <FlatList
        data={stations} keyExtractor={station => station.id}
        contentContainerStyle={styles.results}
        ListHeaderComponent={<>
          {opinet && <View style={styles.filters}>
            <View style={styles.filterRow}>
              {filterKeys.map(key => {
                const menu = menus[key];
                const expanded = openFilter === key;
                return <Pressable key={key} accessibilityRole="button" accessibilityLabel={menu.title}
                  accessibilityValue={{ text: menu.current }} accessibilityState={{ expanded }}
                  onPress={() => setOpenFilter(expanded ? null : key)}
                  style={[styles.filter, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
                  <Text style={[styles.filterTitle, { color: colors.textSecondary }]}>{menu.title}</Text>
                  <View style={styles.filterValue}>
                    <Text numberOfLines={2} style={[styles.filterLabel, { color: colors.text }]}>{menu.current}</Text>
                    <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color={colors.textSecondary} />
                  </View>
                </Pressable>;
              })}
            </View>
            {openFilter && <View style={[styles.options, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
              {menus[openFilter].options.map(({ label, apply }) => {
                const selected = label === menus[openFilter].current;
                return <Pressable key={label} accessibilityRole="menuitem" accessibilityState={{ selected }}
                  onPress={() => { setOpenFilter(null); apply(); }} style={styles.option}>
                  <Text style={{ color: colors.text }}>{label}</Text>
                  {selected && <Ionicons name="checkmark" size={18} color={colors.text} />}
                </Pressable>;
              })}
            </View>}
          </View>}
          {location && <Text style={[styles.hint, { color: colors.textSecondary }]}>
            {opinet ? route ? '전방 경로 주변 · 예상 거리 · 오피넷' : '내 주변 5km · 직선거리 · 오피넷' : '내 주변 5km · 직선거리 · 카카오 장소 검색'}
          </Text>}
          {result?.issue && <View style={[styles.message, styles.messageRow]}>
            <Text style={[styles.messageText, { color: colors.textSecondary }]}>{result.issue}</Text>
            {action('다시 시도', () => setAttempt(value => value + 1))}
          </View>}
        </>}
        ListEmptyComponent={
          context === undefined || (location && !result)
            ? <ActivityIndicator style={styles.message} color={colors.tint} accessibilityLabel="주유소 확인 중" />
            : !location ? <View style={[styles.message, styles.messageRow]}>
              <Text style={[styles.messageText, { color: colors.textSecondary }]}>현재 위치를 찾지 못했어요.</Text>
              {action('다시 확인', onContextRetry)}
            </View> : !result?.issue ? <Text style={[styles.message, { color: colors.textSecondary }]}>
              {route ? '경로 주변에 주유소가 없어요.' : '내 주변에 주유소가 없어요.'}
            </Text> : null
        }
        renderItem={({ item }) => {
          const selected = selection?.id === item.id;
          return <View style={[styles.station, { borderColor: colors.border }]}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: selected }}
              onPress={() => select(selected ? null : item.id)} style={styles.stationHeading}>
              <View style={styles.stationCopy}>
                <Text style={[styles.stationName, { color: colors.text }]}>{item.name}</Text>
                <Text style={{ color: colors.textSecondary }}>
                  {[item.brand, formatMeters(item.distance), item.isSelf ? '셀프' : ''].filter(Boolean).join(' · ')}
                </Text>
                {item.price > 0 && <Text style={{ color: colors.text, fontWeight: '700' }}>
                  {FUEL_LABELS[fuel]} {item.price.toLocaleString('ko-KR')}원/L
                  {stations.length > 1 && item.price === lowest ? ' · 목록 최저가' : ''}
                </Text>}
              </View>
              <Ionicons name={selected ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSecondary} />
            </Pressable>
            {selected && <>
              {!!detail?.address && <Text style={{ color: colors.textSecondary }}>{detail.address}</Text>}
              {detail?.carWash && <Text style={{ color: colors.textSecondary }}>세차장</Text>}
              <View style={styles.actions}>
                {action('경유지로', () => onSelect({ ...item, address: detail?.address }, true), !canAddVia, true)}
                {action('도착지로', () => onSelect({ ...item, address: detail?.address }, false), false, true)}
              </View>
            </>}
          </View>;
        }}
      />
    </GuideLookupSheet>
  );
}

const styles = StyleSheet.create({
  header: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 18, paddingRight: 8 },
  title: { flex: 1, fontSize: 19, fontWeight: '700' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  results: { paddingBottom: 12 },
  filters: { paddingHorizontal: 16, paddingVertical: 6, gap: 6 },
  filterRow: { flexDirection: 'row', gap: 6 },
  filter: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 12, minHeight: 48, justifyContent: 'center', paddingHorizontal: 9 },
  filterTitle: { fontSize: 11 },
  filterValue: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 3 },
  filterLabel: { flexShrink: 1, fontWeight: '700' },
  options: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, paddingHorizontal: 12 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  disabled: { opacity: 0.45 },
  hint: { paddingHorizontal: 18, paddingVertical: 8, fontSize: 12 },
  station: { paddingHorizontal: 18, paddingVertical: 12, gap: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  stationHeading: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  stationCopy: { flex: 1, gap: 5 },
  stationName: { fontSize: 17, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10 },
  message: { alignItems: 'flex-start', gap: 10, paddingHorizontal: 18, paddingVertical: 12 },
  messageRow: { flexDirection: 'row', alignItems: 'center' },
  messageText: { flex: 1 },
});
