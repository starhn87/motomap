import { initializeKakaoSDK } from '@react-native-kakao/core';
import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { QueryClientProvider } from '@tanstack/react-query';
import { PortalProvider } from '@gorhom/portal';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import { Stack, router, type NativeStackNavigationOptions } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { PostHogErrorBoundary, PostHogProvider } from 'posthog-react-native';

import PendingAccountLinkPrompt from '@/components/auth/PendingAccountLinkPrompt';
import ResumePlaceLoginAction from '@/components/auth/ResumePlaceLoginAction';
import LegalConsentScreen from '@/components/auth/LegalConsentScreen';
import GlassButton from '@/components/ui/GlassButton';
import BackIcon from '@/components/ui/BackIcon';
import HeaderBackdrop from '@/components/ui/HeaderBackdrop';
import { MapOverlayHost } from '@/components/map/MapOverlayLayer';
import { ANDROID_BOTTOM_CONTROL_GAP, ANDROID_TOP_CONTROL_GAP, HEADER_CONTROL_SIZE } from '@/components/navigation/headerSpacing';
import { HeaderScrollProvider } from '@/components/navigation/headerScroll';
import ServiceLoadingScreen from '@/components/ServiceLoadingScreen';
import ServiceResumeScreen from '@/components/ServiceResumeScreen';
import { APP_STORE_URL } from '@/constants/app';
import { useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';
import { LOCATION_CONSENT_VERSION } from '@/lib/locationPrivacy';
import PersonalPlaceRideSync from '@/components/PersonalPlaceRideSync';
import PlaceCatalogSync from '@/components/PlaceCatalogSync';
import { useColorScheme } from '@/components/useColorScheme';
import { ErrorFallback } from '@/components/ErrorFallback';
import { ErrorTrackingProbeHost } from '@/lib/errorTrackingProbeHost';
import DialogHost from '@/components/ui/DialogHost';
import { toastConfig } from '@/components/ui/toastConfig';
import Colors from '@/constants/Colors';
import { posthog, useScreenTracking } from '@/lib/analytics';
import { getAppReleaseContext } from '@/lib/appVersion';
import { registerGuideEvents } from '@/lib/guideEvents';
import { setupNotificationTapHandling } from '@/lib/push';
import { startPushTokenSync } from '@/lib/pushTokens';
import { queryClient } from '@/lib/queryClient';
import { restorePlaceCatalog } from '@/lib/placeCatalog';
import { checkStartupNotices } from '@/lib/updateCheck';
import { getKakaoNaviCapabilities } from '@/modules/kakao-navi';
import { useAuthStore } from '@/stores/useAuthStore';
import { useMapStore } from '@/stores/useMapStore';
import { useThemeStore } from '@/stores/useThemeStore';

// 이 모듈은 운영 상태가 active이고 버전·OTA 검사를 통과한 뒤에만 import한다.
const sentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
const nativeCapabilities = getKakaoNaviCapabilities();
const releaseContext = getAppReleaseContext(nativeCapabilities.bridgeVersion);
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    enabled: !__DEV__,
    enableAutoSessionTracking: true,
    tracesSampleRate: 0.2,
    environment: 'production',
  });
  Sentry.setTags({
    app_version: releaseContext.app_version,
    build_number: releaseContext.build_number,
    runtime_version: releaseContext.runtime_version,
    update_id: releaseContext.update_id,
    update_source: releaseContext.update_source,
    native_bridge_version: String(releaseContext.native_bridge_version),
    api_contract_version: String(releaseContext.api_contract_version),
  });
}

// 저장소는 비동기로 읽힌다. 첫 지도가 열리기 전에 끝나도록 화면을 그리기 전에 시작한다.
void restorePlaceCatalog(queryClient);

function AppHeader({ title, colorScheme, glass = false }: { title: string; colorScheme: 'light' | 'dark'; glass?: boolean }) {
  const insets = useSafeAreaInsets();
  const colors = Colors[colorScheme];
  const isAndroid = Platform.OS === 'android';
  const rowHeight = glass ? HEADER_CONTROL_SIZE : 48;
  const centeredGap = (rowHeight - HEADER_CONTROL_SIZE) / 2;
  const topPadding = isAndroid ? ANDROID_TOP_CONTROL_GAP - centeredGap : 0;
  const bottomPadding = isAndroid ? ANDROID_BOTTOM_CONTROL_GAP - centeredGap : 0;
  return (
    <View
      style={{
        paddingTop: insets.top + topPadding,
        paddingBottom: bottomPadding,
        backgroundColor: glass ? 'transparent' : colors.background,
      }}>
      {glass && <HeaderBackdrop />}
      <View style={{ height: rowHeight, alignItems: 'center', justifyContent: 'center' }}>
        {router.canGoBack() && (
          <GlassButton accessibilityRole="button" accessibilityLabel="뒤로 가기" onPress={() => router.back()}
            style={{ position: 'absolute', left: 16, width: HEADER_CONTROL_SIZE, height: HEADER_CONTROL_SIZE, borderRadius: HEADER_CONTROL_SIZE / 2 }}>
            <BackIcon size={26} color={colors.text} />
          </GlassButton>
        )}
        <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{title}</Text>
      </View>
    </View>
  );
}

function ActiveRootLayoutNav({ onReady }: { onReady?: () => void }) {
  const colorScheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const colors = Colors[colorScheme ?? 'light'];
  const settingsDetailHeader: NativeStackNavigationOptions = Platform.OS === 'ios' ? {
    header: undefined,
    headerBackButtonDisplayMode: 'minimal',
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.text,
  } : {};

  useEffect(() => setupNotificationTapHandling(), []);
  useScreenTracking();

  const tree = (
    <GestureHandlerRootView style={{ flex: 1 }} onLayout={onReady}>
      {Platform.OS === 'android' && <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />}
      <PortalProvider shouldAddRootHost={false}>
      <QueryClientProvider client={queryClient}>
        <PersonalPlaceRideSync />
        <PlaceCatalogSync />
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <HeaderScrollProvider>
          <Stack
            screenOptions={{
              headerShadowVisible: false,
              // SDK 58부터 iOS 기본값이 투명이라 본문이 헤더 밑으로 들어간다.
              headerTransparent: false,
              header: ({ options, route }) => (
                <AppHeader
                  title={typeof options.title === 'string' ? options.title : ''}
                  colorScheme={colorScheme === 'dark' ? 'dark' : 'light'}
                  glass={route.name === 'settings'}
                />
              ),
            }}>
            {/* 검색 위에서 돌아올 때도 지도가 포커스 요청을 받아야 한다. */}
            <Stack.Screen name="(tabs)" activityEnabled={false} options={{ headerShown: false }} />
            <Stack.Screen name="search" options={{ headerShown: false, animation: 'none' }} />
            <Stack.Screen name="search-results" options={{ headerShown: false }} />
            <Stack.Screen name="directions" options={{ title: '길찾기' }} />
            <Stack.Screen name="chat" options={{ headerShown: false }} />
            <Stack.Screen name="notifications" options={{ title: '알림' }} />
            <Stack.Screen name="font-license" options={{ ...settingsDetailHeader, title: '서체 라이선스' }} />
          <Stack.Screen name="settings" options={{ title: '설정', headerTransparent: true, headerShadowVisible: false }} />
            <Stack.Screen name="recommended-places" options={{ title: '추천 목적지' }} />
            <Stack.Screen name="location-privacy" options={{ title: '위치정보 관리' }} />
            <Stack.Screen name="location-privacy/consent" options={{ title: '동의 범위 변경' }} />
            <Stack.Screen name="location-privacy/records" options={{ title: '내 기록 열람 및 삭제' }} />
            <Stack.Screen name="edit-nickname" options={{ title: '닉네임 변경' }} />
            <Stack.Screen name="edit-bike" options={{ title: '내 차고' }} />
            <Stack.Screen name="my-rides" options={{ title: '주행 기록' }} />
            <Stack.Screen name="favorites" options={{ title: '즐겨찾기' }} />
            <Stack.Screen name="my-submissions" options={{ title: '내 제보 목록' }} />
            <Stack.Screen name="my-reviews" options={{ title: '내 리뷰' }} />
            <Stack.Screen name="blocked-users" options={{ ...settingsDetailHeader, title: '차단 관리' }} />
            <Stack.Screen name="legal/[type]" options={settingsDetailHeader} />
            <Stack.Screen name="course/[id]" options={{ title: '라이딩 추천' }} />
            <Stack.Screen name="riding/[id]" options={({ route }) => ({
              title: '라이딩 추천',
              // 예전 코스 링크의 로딩 화면이 이미 밀려 들어왔으므로 자리만 바꾼다. 뒤로 갈 때는 원래대로 움직인다.
              ...(route.params && 'replaced' in route.params && route.params.replaced ? { animation: 'none' } : null),
            })} />
            <Stack.Screen name="navi" options={({ route }) => ({
              headerShown: false,
              animation: route.params && ('resume' in route.params || 'covered' in route.params) ? 'none' : 'fade',
            })} />
            <Stack.Screen name="place-action-login" options={{ title: '로그인' }} />
            <Stack.Screen name="place-preview" options={{ headerShown: false }} />
          </Stack>
          <MapOverlayHost />
          <ResumePlaceLoginAction />
          </HeaderScrollProvider>
        </ThemeProvider>
      </QueryClientProvider>
      </PortalProvider>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 200, elevation: 200 }]}>
        <Toast config={toastConfig} topOffset={insets.top + 8} />
      </View>
      <PendingAccountLinkPrompt />
      <DialogHost />
      <ErrorTrackingProbeHost />
    </GestureHandlerRootView>
  );

  return tree;
}

function TrackingShell({ children }: { children: ReactNode }) {
  if (!posthog) return children;
  return (
    <PostHogProvider
      client={posthog}
      autocapture={{ captureScreens: false, captureTouches: false }}>
      <PostHogErrorBoundary
        fallback={({ resetError }) => <ErrorFallback resetError={resetError} />}
        additionalProperties={releaseContext}>
        {children}
      </PostHogErrorBoundary>
    </PostHogProvider>
  );
}

function ActiveRootLayout({ onReady }: { onReady?: () => void }) {
  const [loaded, error] = useFonts(Ionicons.font);
  const initialize = useAuthStore((state) => state.initialize);
  const loadMode = useThemeStore((state) => state.loadMode);
  const authStatus = useAuthStore((state) => state.status);
  const restoreError = useAuthStore((state) => state.restoreError);
  const actor = useAuthStore((state) => state.session?.user.id ?? null);
  const privacyReady = useLocationPrivacyStore((state) => state.ready);
  const privacyBrowsing = useLocationPrivacyStore((state) => state.browsing);
  const privacyStatus = useLocationPrivacyStore((state) => state.status);
  const privacyVersion = useLocationPrivacyStore((state) => state.version);
  const privacyActor = useLocationPrivacyStore((state) => state.actor);
  const privacyError = useLocationPrivacyStore((state) => state.error);
  const privacyScope = useRef<string | null | undefined>(undefined);
  // Android에서 '뒤로' 나가면 화면만 사라지고 스토어는 남는다. 다시 열 때 이전 상태로 Stack을 먼저 만들면 아래에서 복원을
  // 시작하는 순간 Stack이 내려가고, 링크로 받은 첫 화면이 함께 사라진다(SHARE-004).
  const [restoreStarted, setRestoreStarted] = useState(false);

  useEffect(() => {
    // 세션의 계정이 확인되면 프로필·약관과 위치 설정을 병렬로 조회한다.
    // 계정 확인 전에는 비회원 조회를 시작하지 않으며, 위치 이용은 auth 상태 검사로 계속 막는다.
    if (authStatus==='restoring' && !actor) return;
    // 같은 계정의 약관 완료·토큰 갱신은 GPS와 진행 중 길안내를 다시 초기화하지 않는다.
    if (privacyScope.current === actor) return;
    const mounted = privacyScope.current === undefined;
    privacyScope.current = actor;
    const privacy = useLocationPrivacyStore.getState();
    // 안내 중 이 화면만 다시 만들어졌으면 안내를 잇는다. 계정이 바뀐 것이면 멈추고 다시 읽는다.
    void (mounted ? privacy.restore(actor) : privacy.load(actor));
  },[actor,authStatus]);

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => registerGuideEvents(), []);

  useEffect(() => {
    if (authStatus !== 'signed_in' || !actor) return;
    return startPushTokenSync(actor);
  }, [authStatus, actor]);

  useEffect(() => {
    const timer = setTimeout(() => void checkStartupNotices(), 3000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    initialize();
    setRestoreStarted(true);
    loadMode();
    void useMapStore.getState().loadShowFavorites();
    const appKey = Constants.expoConfig?.extra?.kakaoNativeAppKey as string | undefined;
    if (appKey) {
      initializeKakaoSDK(appKey).catch((error) => {
        console.warn('Failed to initialize Kakao SDK', error);
      });
      // KNSDK 초기화는 길안내 진입 시 수행한다. 미사용 세션의 위치 구독을 막는다.
    }
  }, [initialize, loadMode]);

  if (!loaded) return null;
  if (!restoreStarted) return <ServiceLoadingScreen />;
  // 같은 1.2.8 테스트 바이너리라도 중지 브리지가 없는 앱에는 새 위치 기능을 열지 않는다.
  if (Platform.OS === 'ios' && nativeCapabilities.bridgeVersion < 2) return <ServiceResumeScreen storeUrl={APP_STORE_URL} />;
  // 기존 계정의 새 동의를 확인하기 전 지도 Stack·개인 기록 동기화를 마운트하지 않는다.
  // 모듈 import/Sentry 초기화까지 차단한다는 의미는 아니다.
  if (authStatus === 'restoring') {
    if (!restoreError) return <ServiceLoadingScreen />;
    return (
      <View style={{ flex: 1, backgroundColor: '#0A0A0A', justifyContent: 'center', padding: 28 }} onLayout={onReady}>
        <Text style={{ color: '#F5F5F2', fontSize: 18, lineHeight: 28 }}>{restoreError}</Text>
        <Pressable accessibilityRole="button" style={{ paddingVertical: 18 }}
          onPress={() => { void useAuthStore.getState().refreshOnboardingStatus(); }}>
          <Text style={{ color: '#F5F5F2', fontSize: 16 }}>다시 확인하기</Text>
        </Pressable>
      </View>
    );
  }
  if (authStatus !== 'needs_onboarding') {
    if (actor !== privacyActor || (!privacyReady && !privacyError)) return <ServiceLoadingScreen />;
    // 일시 중지한 이용자는 설정에서 직접 재시작할 수 있다. GPS 허용은 active일 때만 별도로 검사한다.
    const privacyConfirmed = privacyReady && privacyVersion === LOCATION_CONSENT_VERSION
      && (privacyStatus === 'active' || privacyStatus === 'paused');
    if (authStatus === 'needs_consent' || (!privacyBrowsing && !privacyConfirmed))
      return <LegalConsentScreen key={actor ?? 'guest'} needsLegal={authStatus === 'needs_consent'} onReady={onReady} />;
  }
  return <ActiveRootLayoutNav onReady={onReady} />;
}

function TrackedActiveRootLayout({ onReady }: { onReady?: () => void }) {
  return (
    <TrackingShell>
      <ActiveRootLayout onReady={onReady} />
    </TrackingShell>
  );
}

export default Sentry.wrap(TrackedActiveRootLayout);
