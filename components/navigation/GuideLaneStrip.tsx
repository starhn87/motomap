import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { guideLaneDirections, type GuideLanes } from '@/lib/guide-lanes';

export default function GuideLaneStrip({ value, bottom, dark, compact = false }: {
  value: GuideLanes; bottom: number; dark: boolean; compact?: boolean;
}) {
  const background = dark ? '#18181B' : '#FFFFFF';
  const border = dark ? '#3F3F46' : '#D4D4D8';
  const ink = dark ? '#FAFAFA' : '#18181B';
  const muted = dark ? '#A1A1AA' : '#52525B';
  const accent = dark ? '#91C7FF' : '#1559C5';
  const tint = dark ? '#21436C' : '#DCEBFF';
  const distance = value.distance >= 1000
    ? `${(value.distance / 1000).toFixed(1)}km`
    : `${value.distance}m`;

  const distanceLabel = <Text style={compact ? [styles.compactDistance, { color: ink }] : styles.distance}
    allowFontScaling={false} accessibilityLabel={`차로 안내 ${distance}`}>{distance}</Text>;

  return <View pointerEvents="none" style={[styles.container, { bottom }]}>
    <View style={[styles.cardWidth, { width: compact ? Math.min(320, 48 + value.lanes.length * 46)
      : Math.min(320, Math.max(76, value.lanes.length * 42)) }]}>
      {!compact && distanceLabel}
      <View style={[styles.card, { backgroundColor: background, borderColor: border }, compact && styles.compactCard]}>
        {compact && distanceLabel}
        <View style={[styles.lanes, compact && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: border }]}>
          {value.lanes.map((lane, index) => {
            const { allowed, compatible, recommended } = guideLaneDirections(lane, value.turnCode);
            const bus = lane.busType !== 0;
            const label = [`왼쪽에서 ${index + 1}번째 차로`, bus ? '버스 전용' : '',
              allowed.map(direction => direction.label).join(', ') || '방향 정보 없음',
              compatible ? `${compatible.label} ${recommended ? '추천' : '경로 방향'}` : ''].filter(Boolean).join(', ');
            const iconSize = value.lanes.length > 7 ? 10 : allowed.length > 2 || value.lanes.length > 5 ? 12 : allowed.length > 1 ? 16 : 24;
            return <View key={index} accessible accessibilityLabel={label}
              style={[styles.lane, index > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: border },
                recommended && { backgroundColor: tint }]}>
              {bus && <MaterialCommunityIcons name="bus" size={13} color={muted} allowFontScaling={false} />}
              <View style={styles.arrows}>
                {allowed.length === 0
                  ? <Text style={{ color: muted }}>·</Text>
                  : allowed.map(direction => <MaterialCommunityIcons key={direction.icon} name={direction.icon}
                    size={iconSize} color={direction === compatible ? accent : muted} allowFontScaling={false} />)}
              </View>
            </View>;
          })}
        </View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  container: { position: 'absolute', left: 36, right: 36, alignItems: 'center' },
  cardWidth: { maxWidth: '100%' },
  card: { flexDirection: 'row', alignItems: 'center', height: 38,
    borderRadius: 12, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  compactCard: { height: 44, borderRadius: 16 },
  distance: { height: 26, paddingLeft: 6, color: '#FFFFFF', fontSize: 18, lineHeight: 23, fontWeight: '700',
    fontVariant: ['tabular-nums'], textShadowColor: '#16161C', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  compactDistance: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, fontVariant: ['tabular-nums'] },
  lanes: { flexDirection: 'row', alignSelf: 'stretch', flex: 1 },
  lane: { flex: 1, alignItems: 'center', justifyContent: 'center', minWidth: 0, paddingHorizontal: 1 },
  arrows: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' },
});
