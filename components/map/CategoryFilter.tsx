import type { ReactNode } from 'react';
import CategoryIcon from '@/components/ui/CategoryIcon';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/AppText';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useColorScheme } from '@/components/useColorScheme';
import { CATEGORY_LIST } from '@/constants/categories';
import Colors from '@/constants/Colors';
import { useMapStore } from '@/stores/useMapStore';
import { track } from '@/lib/analytics';
import { HOME_MAP_FONT_SCALE_LIMIT } from '@/lib/typographySizing';
import type { PlaceCategory } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';

// Android는 가장 큰 2배에서도 다 들어가므로 줄이지 않는다.
const FONT_SCALE_LIMIT = Platform.OS === 'ios' ? HOME_MAP_FONT_SCALE_LIMIT : undefined;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// 선택한 칩의 바탕 — 카테고리 색을 흰 글자와 4.5:1 이상이 되도록 짙게 한 값(INTERACTION-049)
export const SELECTED_CHIP_FILL: Record<PlaceCategory, string> = {
  cafe: '#A16207',
  restaurant: '#DC2626',
  rest_stop: '#2563EB',
  gas_station: '#15803D',
  repair_shop: '#7C3AED',
  viewpoint: '#DB2777',
  gear_shop: '#0369A1',
  camping: '#C2410C',
  car_wash: '#0F766E',
};

function FilterChip({
  label,
  categoryKey,
  color,
  isActive,
  onPress,
}: {
  label: string;
  categoryKey: PlaceCategory;
  color: string;
  isActive: boolean;
  onPress: () => void;
}) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isDark = colorScheme === 'dark';
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.92);
  };

  const handlePressOut = () => {
    scale.value = withSpring(1);
  };

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        styles.chip,
        animatedStyle,
        {
          backgroundColor: isActive ? SELECTED_CHIP_FILL[categoryKey] : colors.background,
          borderColor: isActive ? SELECTED_CHIP_FILL[categoryKey] : colors.border,
        },
        isDark && !isActive && styles.darkChip,
      ]}>
      {/* 색만으로 구분하지 않도록 같은 크기의 체크로 바꾼다. 칩 폭은 그대로다. */}
      <View style={styles.chipIcon}>
        {isActive
          ? <Ionicons name="checkmark-circle" size={16} color="#FFFFFF" />
          : <CategoryIcon category={categoryKey} size={15} color={color} />}
      </View>
      <Text
        maxFontSizeMultiplier={FONT_SCALE_LIMIT}
        style={[
          styles.chipLabel,
          { color: isActive ? '#FFFFFF' : colors.text },
          isDark && !isActive && styles.darkChipLabel,
        ]}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function RiderShareFilterChip({ isActive, onPress }: { isActive: boolean; onPress: () => void }) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isDark = colorScheme === 'dark';
  const labelColor = isActive ? colors.background : isDark ? '#E4E4E7' : colors.text;
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ selected: isActive }}
      onPress={onPress}
      onPressIn={() => {
        scale.value = withSpring(0.92);
      }}
      onPressOut={() => {
        scale.value = withSpring(1);
      }}
      style={[
        styles.chip,
        animatedStyle,
        {
          backgroundColor: isActive
            ? colors.text
            : colors.background,
          borderColor: isActive ? colors.text : colors.border,
        },
        isDark && !isActive && styles.darkChip,
      ]}>
      <Ionicons
        name={isActive ? 'checkmark-circle' : 'checkmark-circle-outline'}
        size={16}
        color={labelColor}
      />
      <Text maxFontSizeMultiplier={FONT_SCALE_LIMIT} style={[styles.chipLabel, { color: labelColor }]}>
        추천 장소
      </Text>
    </AnimatedPressable>
  );
}

export default function CategoryFilter({ actions }: { actions?: ReactNode }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const activeFilter = useMapStore((state) => state.activeFilter);
  const premiumGasOnly = useMapStore((state) => state.premiumGasOnly);
  const togglePremiumGasOnly = useMapStore((state) => state.togglePremiumGasOnly);
  const setActiveFilter = useMapStore((state) => state.setActiveFilter);
  const showRiderShares = useMapStore((state) => state.showRiderShares);
  const toggleRiderShares = useMapStore((state) => state.toggleRiderShares);
  const handlePress = (key: PlaceCategory) => {
    // 끄는 동작은 세지 않는다 — 무엇을 보려 했는지가 관심사다
    if (activeFilter !== key) track.categoryFiltered({ category: key });
    setActiveFilter(activeFilter === key ? null : key);
  };

  return (
    <View pointerEvents="box-none">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.container}>
        {CATEGORY_LIST.map((cat) => (
          <FilterChip
            key={cat.key}
            label={cat.label}
            categoryKey={cat.key}
            color={cat.color}
            isActive={activeFilter === cat.key}
            onPress={() => handlePress(cat.key)}
          />
        ))}
        <RiderShareFilterChip
          isActive={showRiderShares}
          onPress={() => {
            track.generalSharedLayerToggled({ on: !showRiderShares });
            toggleRiderShares();
          }}
        />
      </ScrollView>
      {(actions || activeFilter === 'gas_station') && (
        <View pointerEvents="box-none" style={[styles.subfilters, actions ? styles.actionsRow : null]}>
          {actions}
          {activeFilter === 'gas_station' && <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="고급휘발유 판매 주유소만 보기"
            accessibilityState={{ checked: premiumGasOnly }}
            onPress={() => {
              togglePremiumGasOnly();
            }}
            style={({ pressed }) => [styles.chip, styles.subfilterChip, {
              backgroundColor: premiumGasOnly ? colors.tint : colors.background,
              borderColor: premiumGasOnly ? colors.tint : colors.border,
              opacity: pressed ? 0.7 : 1,
            }]}>
            <Ionicons
              name={premiumGasOnly ? 'checkbox' : 'square-outline'}
              size={16}
              color={premiumGasOnly ? colors.background : colors.text}
            />
            <Text numberOfLines={1} maxFontSizeMultiplier={FONT_SCALE_LIMIT} style={[styles.chipLabel, { flexShrink: 1, color: premiumGasOnly ? colors.background : colors.text }]}>
              고급휘발유만
            </Text>
          </Pressable>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  darkChip: {
    backgroundColor: '#24262B',
    borderColor: '#41444B',
  },
  darkChipLabel: { color: '#E4E4E7' },
  container: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    gap: 4,
  },
  subfilters: {
    // 좌우의 날씨·즐겨찾기 버튼 자리를 비우고 가운데에만 터치 영역을 둔다.
    paddingHorizontal: 80,
    paddingTop: 12,
    paddingBottom: 4,
    alignItems: 'center',
  },
  actionsRow: {
    marginTop: 6,
    paddingTop: 0,
    paddingBottom: 0,
    minHeight: 52,
    justifyContent: 'center',
  },
  subfilterChip: {
    minHeight: 44,
    maxWidth: '100%',
  },
  chip: {
    gap: 5,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
    elevation: 2,
  },
  chipIcon: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
});
