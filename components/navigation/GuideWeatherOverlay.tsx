import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RidingWeatherDetails } from '@/components/map/WeatherSheet';
import { Text } from '@/components/ui/AppText';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useProviderLocationAllowed } from '@/hooks/useProviderLocationAllowed';
import { useWeather, weatherGridCoordinate } from '@/hooks/useWeather';
import { queryClient } from '@/lib/queryClient';
import KakaoNavi, { type GuideLookupContext } from '@/modules/kakao-navi';
import { useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';
import GuideLookupSheet from './GuideLookupSheet';

export default function GuideWeatherOverlay({ landscape, inline, onDismiss }: {
  landscape: boolean;
  inline: boolean;
  onDismiss: () => void;
}) {
  const [visible, setVisible] = useState(true);

  return <QueryClientProvider client={queryClient}>
    <SafeAreaProvider style={inline ? styles.inline : undefined}>
      <GuideLookupSheet visible={visible} landscape={landscape} inline={inline}
        onClose={() => setVisible(false)} onDismiss={onDismiss}>
        <GuideWeatherContent visible={visible} onClose={() => setVisible(false)} />
      </GuideLookupSheet>
    </SafeAreaProvider>
  </QueryClientProvider>;
}

function GuideWeatherContent({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const colors = Colors[useColorScheme() ?? 'light'];
  const allowed = useProviderLocationAllowed('kma');
  const revision = useLocationPrivacyStore(state => state.revision);
  const [attempt, setAttempt] = useState(0);
  const [position, setPosition] = useState<{
    revision: number;
    location: GuideLookupContext['location'];
  }>();
  const currentPosition = position?.revision === revision ? position : undefined;

  useEffect(() => {
    if (!visible || !allowed) return;
    let active = true;
    setPosition(undefined);
    void (async () => {
      try {
        const context = await KakaoNavi.getGuideLookupContext?.(false);
        const location = context?.location;
        if (active) setPosition({ revision, location: location && Number.isFinite(location.latitude) &&
          Number.isFinite(location.longitude) ? location : null });
      } catch {
        if (active) setPosition({ revision, location: null });
      }
    })();
    return () => { active = false; };
  }, [allowed, attempt, revision, visible]);

  const latitude = allowed ? weatherGridCoordinate(currentPosition?.location?.latitude) : null;
  const longitude = allowed ? weatherGridCoordinate(currentPosition?.location?.longitude) : null;
  const query = useWeather(latitude, longitude);
  const validLocation = latitude !== null && longitude !== null;
  const weather = validLocation && !query.isPlaceholderData ? query.data : undefined;
  const waiting = allowed && (!currentPosition || (validLocation && !weather && !query.isError));
  const retry = () => {
    if (validLocation) void query.refetch();
    else setAttempt(value => value + 1);
  };

  return <>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>날씨</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="날씨 닫기" onPress={onClose}
        onAccessibilityTap={onClose} style={styles.close}>
        <Ionicons name="close" size={23} color={colors.text} />
      </Pressable>
    </View>
    {weather && validLocation ? <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
      <RidingWeatherDetails open={visible} weather={weather} latitude={latitude} longitude={longitude}
        locationLabel="현재 위치" failed={query.isError} refreshing={query.isFetching} onRetry={retry} />
    </ScrollView> : <View style={styles.status}>
      {waiting && <ActivityIndicator color={colors.tint} />}
      <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>
        {!allowed ? '위치정보 설정에서 기상청 위치 전달을 켜 주세요.'
          : waiting ? '날씨를 확인 중이에요.'
          : validLocation ? '날씨를 불러오지 못했어요.' : '현재 위치를 확인할 수 없어요.'}
      </Text>
      {allowed && !waiting && <Pressable accessibilityRole="button" onPress={retry} style={styles.close}>
        <Text style={{ color: colors.tint }}>다시 시도</Text>
      </Pressable>}
    </View>}
  </>;
}

const styles = StyleSheet.create({
  inline: { ...StyleSheet.absoluteFill, zIndex: 10, elevation: 10 },
  header: { paddingLeft: 22, paddingRight: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '700' },
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingBottom: 16 },
  status: { paddingHorizontal: 22, paddingVertical: 24, gap: 12, alignItems: 'flex-start' },
});
