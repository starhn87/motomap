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
const SCALE_STEPS = 6;
const SCALE_INCREMENT = 0.12 / SCALE_STEPS;

// 가격 뷰는 정해진 크기로 한 번 캡처하고, 지도에는 최대 여섯 단계의 확대 크기만 전달한다.
export default function GasStationMarker({ station, isCheapest, isSelected, rank, onTap }: Props) {
  const badge = BRAND_BADGES[station.brand];
  const width = isCheapest ? 150 : 120;
  const targetStep = isSelected ? SCALE_STEPS : 0;
  const reduceMotion = useReducedMotion();
  const currentStep = useRef(0);
  const [scaleStep, setScaleStep] = useState(0);

  useEffect(() => {
    const from = currentStep.current;
    if (from === targetStep) return;
    let frame: number;
    if (reduceMotion) {
      frame = requestAnimationFrame(() => {
        currentStep.current = targetStep;
        setScaleStep(targetStep);
      });
      return () => cancelAnimationFrame(frame);
    }

    let startedAt: number | undefined;
    const advance = (now: number) => {
      startedAt ??= now;
      const progress = Math.min(1, (now - startedAt) / MARKER_TRANSITION_MS);
      const eased = progress * progress * (3 - 2 * progress);
      const next = Math.round(from + (targetStep - from) * eased);
      if (next !== currentStep.current) {
        currentStep.current = next;
        setScaleStep(next);
      }
      if (progress < 1) frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [targetStep, reduceMotion]);

  const scale = 1 + scaleStep * SCALE_INCREMENT;
  return (
    <NaverMapMarkerOverlay
      latitude={station.latitude}
      longitude={station.longitude}
      anchor={{ x: 0.5, y: 1 }}
      width={width * scale}
      height={HEIGHT * scale}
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
