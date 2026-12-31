import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { useReducedMotion } from 'react-native-reanimated';
import { supportsKakaoNaviFeature } from '@/modules/kakao-navi';

import { BRAND_BADGES, type GasStation } from '@/lib/api/gasStations';
import { AppearingMarker } from './markerAppear';
import { MARKER_TRANSITION_MS } from './MarkerMotion';

interface Props {
  station: GasStation;
  isCheapest: boolean;
  isSelected: boolean;
  /** 가격순 순위(0=최저) — 겹침 시 싼 마커가 살아남도록 zIndex 에 반영 */
  rank: number;
  onTap: (station: GasStation) => void;
}

// 지도는 투명한 여백까지 겹침으로 본다. iOS는 처음 한 번만 캡처하므로 폭을 미리 계산해 캡슐에 맞춘다.
// 글자 폭은 Pretendard에서 잰 값이고, 숫자는 가장 넓은 0을 기준으로 한다.
const LABEL_WIDTHS: Record<string, number> = { SK: 15, GS: 16, HD: 16, 'S-OIL': 30, 알뜰: 20, 무폴: 20 };
const DIGIT_WIDTH = 8.6;
const COMMA_WIDTH = 3.8;
const CHEAPEST_WIDTH = 26;
const LINE_HEIGHT = 17;
const BRAND_PADDING = 16;
const PRICE_PADDING = 18;
const BORDERS = 3;
const SLACK = 4;
// Android는 큰 글자에서 화면 픽셀로 맞추며 아래 테두리가 1~2px 잘려, 그만큼 띄운다.
const BOTTOM_ROOM = 1;

export function gasMarkerSize(label: string | undefined, price: number, isCheapest: boolean, fontScale: number) {
  const priceText = price.toLocaleString();
  const digits = priceText.replace(/\D/g, '').length;
  const text = (label ? LABEL_WIDTHS[label] ?? label.length * 11 : 0) + (isCheapest ? CHEAPEST_WIDTH : 0)
    + digits * DIGIT_WIDTH + (priceText.length - digits) * COMMA_WIDTH;
  const chrome = (label ? BRAND_PADDING : 0) + PRICE_PADDING + BORDERS + SLACK;
  return { width: Math.ceil(text * fontScale + chrome), height: Math.ceil(LINE_HEIGHT * fontScale + 10 + BORDERS + 2 + BOTTOM_ROOM) };
}

const SELECTED_GROWTH = 0.12;
const SCALE_STEPS = 6;
const SCALE_INCREMENT = SELECTED_GROWTH / SCALE_STEPS;
// 지도 마커가 목표 크기만 받아 스스로 커지는 Android 빌드. 단계 수와 시간은 JS와 같다.
const NATIVE_SWELL = supportsKakaoNaviFeature('map_marker_motion');

// 가격 뷰는 정해진 크기로 한 번 캡처하고, 지도에는 최대 여섯 단계의 확대 크기만 전달한다.
export default function GasStationMarker({ station, isCheapest, isSelected, rank, onTap }: Props) {
  const badge = BRAND_BADGES[station.brand];
  const { fontScale } = useWindowDimensions();
  const { width, height } = gasMarkerSize(badge?.label, station.price, isCheapest, fontScale);
  const targetStep = !NATIVE_SWELL && isSelected ? SCALE_STEPS : 0;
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
    <AppearingMarker
      key={fontScale}
      appearId={`gas-${station.id}`}
      selected={isSelected}
      latitude={station.latitude}
      longitude={station.longitude}
      anchor={{ x: 0.5, y: 1 }}
      width={width * scale}
      height={height * scale}
      swell={NATIVE_SWELL ? { scale: isSelected ? 1 + SELECTED_GROWTH : 1, duration: reduceMotion ? 0 : MARKER_TRANSITION_MS } : undefined}
      zIndex={isSelected ? 2000 : 1000 - rank}
      isHideCollidedMarkers
      isForceShowIcon={isCheapest || isSelected}
      onTap={() => onTap(station)}>
      <View collapsable={false} style={[styles.wrap, { width, height }]}>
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
    </AppearingMarker>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: BOTTOM_ROOM,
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
