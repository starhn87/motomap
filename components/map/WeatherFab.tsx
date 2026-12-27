import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/ui/AppText';
import Ionicons from '@expo/vector-icons/Ionicons';
import Animated from 'react-native-reanimated';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import type { RidingWeather } from '@/lib/api/weather';
import GlassSurface from '@/components/ui/GlassSurface';
import WeatherEmoji from '@/components/weather/WeatherEmoji';
import { useMapControlPress } from '@/hooks/useMapControlPress';

interface Props {
  weather?: RidingWeather;
  failed?: boolean;
  refreshing?: boolean;
  onRetry?: () => void;
  onLocationSettings?: () => void;
  open: boolean;
  onPress: () => void;
  top?: number;
}

// 지도 좌측(카테고리 필터 아래)의 라이딩 날씨 플로팅 버튼 — 날씨 아이콘,
// 테두리 색이 라이딩 적합도 등급을 나타낸다. 탭하면 상세 바텀시트.
// iPhone의 바탕은 다른 지도 버튼과 같은 유리이고, 등급 테두리는 지도 색과 섞이지 않게 유리 위에 불투명하게 그린다.
export default function WeatherFab({ weather, failed = false, refreshing = false, onRetry, onLocationSettings, open, onPress, top = 158 }: Props) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { animatedStyle, onPressIn, onPressOut } = useMapControlPress();

  const blocked = !!onLocationSettings;
  const loading = !blocked && refreshing;

  const graded = !!weather && !failed;

  return (
    <Animated.View pointerEvents="box-none" style={[styles.position, { top }, animatedStyle]}>
      <GlassSurface homeMap style={styles.surface} fallbackStyle={{ backgroundColor: colors.background }}>
        {glass => <Pressable
          accessibilityLabel={blocked ? '날씨 위치정보 설정' : weather
            ? `라이딩 날씨 ${weather.current.temp}도, ${failed ? '이전 예보, ' : ''}상세 ${open ? '닫기' : '보기'}`
            : loading ? '날씨 확인 중' : '날씨를 불러오지 못했어요. 다시 시도'}
          accessibilityRole="button"
          accessibilityState={{ expanded: !!weather && open, disabled: !weather && loading, busy: loading }}
          disabled={!weather && loading}
          onPress={onLocationSettings ?? (weather ? onPress : onRetry)}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          style={[styles.button, { borderColor: graded ? weather.gradeColor : glass ? 'transparent' : colors.border }]}>
          {weather ? (
            <WeatherEmoji emoji={weather.current.emoji} size={failed ? 18 : 24} lineHeight={failed ? 20 : 28} homeButton />
          ) : loading ? (
            <ActivityIndicator size="small" color={colors.textSecondary} />
          ) : (
            <Ionicons name={blocked ? "settings-outline" : "cloud-offline-outline"} size={18} color={colors.textSecondary} />
          )}
          {(weather ? failed : !loading) && <Text allowFontScaling={false} style={[styles.status, { color: colors.text }]}>
            {blocked ? '위치 설정' : weather ? '이전 예보' : '재시도'}
          </Text>}
        </Pressable>}
      </GlassSurface>
    </Animated.View>
  );
}

const SIZE = 52;

const styles = StyleSheet.create({
  position: {
    position: 'absolute',
    left: 16,
    zIndex: 5,
  },
  // 즐겨찾기 버튼과 같은 유리와 그림자. 원으로 잘라내면 그림자도 함께 잘린다.
  surface: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  status: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '700',
  },
});
