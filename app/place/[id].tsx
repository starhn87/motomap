import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { track } from '@/lib/analytics';
import { openPlaceLink } from '@/lib/placeLinks';

// 공유 링크는 보통 +native-intent 가 지도에서 바로 연다. 동의·로그인 화면처럼 지도가 없던 때에 받은 링크만 여기로 온다.
export default function SharedPlaceScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  useEffect(() => {
    const placeId = typeof id === 'string' ? id.trim() : '';
    if (!placeId) {
      router.replace('/');
      return;
    }

    // 아래에 지도가 있으면 새로 만들지 않고 그 지도로 돌아간다.
    if (openPlaceLink(placeId)) return;
    track.placeViewed({ place_id: placeId, source: 'share' });
    router.replace({
      pathname: '/',
      params: {
        focusPlaceId: placeId,
        focusTs: String(Date.now()),
      },
    });
  }, [id]);

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tint} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
