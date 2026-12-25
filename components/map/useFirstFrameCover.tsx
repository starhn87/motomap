import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { useNavigation, type NativeStackNavigationProp } from 'expo-router';
import type { ParamListBase } from 'expo-router/react-navigation';
import Animated, { FadeOut, ReduceMotion } from 'react-native-reanimated';

// Android 지도는 첫 프레임 전까지 검은 화면이라 배경색으로 덮는다. iOS 는 검은 화면이 없고, 덮으면 지도 자리가 오히려 더 오래
// 비어 보여 덮지 않는다(NAV-210). 야간에 흰 바탕이 먼저 비치는 화면만 [iosCoverMs] 동안 덮는다.
const IS_ANDROID = Platform.OS === 'android';
const COVER_FADE = FadeOut.duration(180).reduceMotion(ReduceMotion.System);
const COVER_LIMIT_MS = 2500;
// iOS 지도는 야간 색을 입히기 전에 흰 바탕을 0.1초쯤 먼저 그린다. 그동안만 가린다.
export const IOS_NIGHT_COVER_MS = 200;
// Android 에는 첫 프레임을 알리는 이벤트가 없다. 지도 준비가 끝난 뒤 첫 프레임이 나오기까지의 여유다.
const ANDROID_FIRST_FRAME_MS = 300;
// 화면 전환이 끝났다는 이벤트를 받지 못해도 지도를 붙인다.
const ANDROID_MOUNT_FALLBACK_MS = 500;

/**
 * 화면을 열며 지도를 새로 만들 때만 덮는다. 한 번 걷은 덮개는 화면이 살아 있는 동안 다시 나오지 않는다.
 * 지도는 화면이 나타나는 동안 붙으면 덮개가 있어도 그 자리가 검게 비친다. [waitForTransition]이면 전환이 끝난 뒤
 * 덮개 아래에서 붙인다.
 */
export function useFirstFrameCover({ mapReady, backgroundColor, waitForTransition = true, iosCoverMs = 0, paused = false }: {
  mapReady: boolean;
  backgroundColor: string;
  waitForTransition?: boolean;
  /** iOS에서 덮어 둘 시간. 지도 신호를 기다리지 않아 지도가 이보다 늦게 보이지 않는다. */
  iosCoverMs?: number;
  /** 위치·장소를 기다리느라 아직 지도를 만들지 않았다. 덮개의 제한 시간은 지도를 만들 때부터 잰다. */
  paused?: boolean;
}): { mapMounted: boolean; cover: ReactNode } {
  const [covered, setCovered] = useState(IS_ANDROID || iosCoverMs > 0);
  const [mapMounted, setMapMounted] = useState(!IS_ANDROID || !waitForTransition);
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  useEffect(() => {
    if (mapMounted) return;
    const unsubscribe = navigation.addListener('transitionEnd', ({ data }) => { if (!data.closing) setMapMounted(true); });
    const timer = setTimeout(() => setMapMounted(true), ANDROID_MOUNT_FALLBACK_MS);
    return () => { unsubscribe(); clearTimeout(timer); };
  }, [mapMounted, navigation]);
  // 타일을 못 받거나 이벤트가 빠져도 덮개가 남지 않는다.
  const delay = !IS_ANDROID ? iosCoverMs : mapReady ? ANDROID_FIRST_FRAME_MS : COVER_LIMIT_MS;
  useEffect(() => {
    if (!covered || paused) return;
    const timer = setTimeout(() => setCovered(false), delay);
    return () => clearTimeout(timer);
  }, [covered, paused, delay]);
  return {
    mapMounted,
    cover: covered && !paused ? <Animated.View pointerEvents="none" exiting={IS_ANDROID ? COVER_FADE : undefined}
      style={[StyleSheet.absoluteFill, { backgroundColor }]} /> : null,
  };
}
