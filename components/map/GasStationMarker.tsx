import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';
import { useReducedMotion } from 'react-native-reanimated';

import { BRAND_BADGES, type GasStation } from '@/lib/api/gasStations';
import { MARKER_TRANSITION_MS } from './MarkerMotion';

interface Props {
  station: GasStation;
  isCheapest: boolean;
  isSelected: boolean;
  /** 가격순 순위(0=최저) — 겹침 시 싼 마커가 살아남도록 zIndex 에 반영 */
  rank: number;
  onTap: (station: GasStation) => void;
}

// 캡슐 자연 폭이 얼마든 잘리지 않도록 마커 캔버스를 넉넉히 잡는다 (여백은 투명으로 캡처됨)
const HEIGHT = 40;
const RESTING_ALPHA = 0.84;

// 가격 캡슐은 한 번 캡처하고, 선택 전환은 네이버 지도에서 합성하는 불투명도만 갱신한다.
export default function GasStationMarker({ station, isCheapest, isSelected, rank, onTap }: Props) {
  const badge = BRAND_BADGES[station.brand];
  const width = isCheapest ? 150 : 120;
  const targetAlpha = isSelected ? 1 : RESTING_ALPHA;
  const reduceMotion = useReducedMotion();
  const currentAlpha = useRef(targetAlpha);
  const [alpha, setAlpha] = useState(targetAlpha);

  useEffect(() => {
    const from = currentAlpha.current;
    if (from === targetAlpha) return;
    if (reduceMotion) {
      currentAlpha.current = targetAlpha;
      setAlpha(targetAlpha);
      return;
    }

    let startedAt: number | undefined;
    let frame: number;
    const advance = (now: number) => {
      startedAt ??= now;
      const progress = Math.min(1, (now - startedAt) / MARKER_TRANSITION_MS);
      const eased = progress * progress * (3 - 2 * progress);
      const next = progress === 1 ? targetAlpha : from + (targetAlpha - from) * eased;
      currentAlpha.current = next;
      setAlpha(next);
      if (progress < 1) frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [targetAlpha, reduceMotion]);

  return (
    <NaverMapMarkerOverlay
      latitude={station.latitude}
      longitude={station.longitude}
      anchor={{ x: 0.5, y: 1 }}
      width={width}
      height={HEIGHT}
      alpha={reduceMotion ? targetAlpha : alpha}
      zIndex={isSelected ? 2000 : 1000 - rank}
      isHideCollidedMarkers
      isForceShowIcon={isCheapest || isSelected}
      onTap={() => onTap(station)}>
      <View collapsable={false} style={[styles.wrap, { width }]}>
        <View style={styles.capsule}>
          {badge && (
            <View style={[styles.brandChip, { backgroundColor: badge.color }]}>
              <Text numberOfLines={1} style={[styles.brandText, badge.textColor ? { color: badge.textColor } : null]}>
                {badge.label}
              </Text>
            </View>
          )}
          <View style={[styles.priceChip, isCheapest && styles.priceChipCheapest]}>
            <Text numberOfLines={1} style={styles.price}>
              {isCheapest ? '최저 ' : ''}
              {station.price.toLocaleString()}
            </Text>
          </View>
        </View>
      </View>
    </NaverMapMarkerOverlay>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: HEIGHT,
  },
  capsule: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  brandChip: {
    paddingLeft: 9,
    paddingRight: 7,
    justifyContent: 'center',
  },
  brandText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  priceChip: {
    backgroundColor: '#1F2937',
    paddingHorizontal: 9,
    paddingVertical: 5,
    justifyContent: 'center',
  },
  priceChipCheapest: {
    backgroundColor: '#16A34A',
  },
  price: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
