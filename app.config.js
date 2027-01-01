const fs = require('node:fs');
const releasePolicy = require('./config/release-policy.json');
const posthogErrorTracking = require('./config/posthog-error-tracking.json');
const { probeConfigPlugins } = require('./config/errorTrackingProbe.cjs');
// iOS 아카이브는 선택 심볼 업로드의 자격이 없어도 생성한다.
const skipIosPostHogSymbols = process.env.EAS_BUILD_PLATFORM === 'ios' && (
  !process.env.POSTHOG_CLI_API_KEY
  || !/^\d+$/.test(process.env.POSTHOG_CLI_PROJECT_ID ?? '')
  || process.env.POSTHOG_CLI_HOST !== posthogErrorTracking.cliHost
  || process.env.EXPO_PUBLIC_POSTHOG_HOST !== posthogErrorTracking.ingestionHost
);
const kakaoAndroidR8Rules = fs.readFileSync(require.resolve('./config/kakao-android-r8.pro'), 'utf8');
// 창 호환 처리가 라이브러리의 호출부로 인라인되지 않게 유지한다.
const systemBarsR8Rules = `
-keepclassmembers,allowobfuscation class androidx.core.view.WindowCompat {
    public static void enableEdgeToEdge(android.view.Window);
}
`;
// AGP 9의 R8은 클래스를 유지해도 기본 생성자를 지운다. 이름으로 찾아 만드는 두 곳은 생성자까지 유지한다.
// Realm: 없으면 카카오내비 초기화가 C000으로 실패해 길안내가 시작되지 않는다. Glide: 매니페스트로 등록한 모듈이다.
const reflectionR8Rules = `
-keep class * extends io.realm.internal.RealmProxyMediator { <init>(); }
-keep class * implements com.bumptech.glide.module.GlideModule { <init>(); }
`;
const pretendardFonts = [
  'Thin', 'ExtraLight', 'Light', 'Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold', 'Black',
].map((name, index) => ({ path: `./assets/fonts/Pretendard-${name}.otf`, weight: (index + 1) * 100 }));
// 운영 중단처럼 구버전까지 즉시 막아야 하는 비상 OTA에만 사용한다. 일반 빌드와
// OTA에서는 비워 두어 release-policy.json이 계속 단일 기준이 되게 한다.
const emergencyRuntimeVersion = process.env.MOTOMAP_EMERGENCY_RUNTIME_VERSION;
// 로컬 Release도 EAS와 같은 프로필을 명시해야 내부 채널로 서명·생성된다.
const internalTestFlight = process.env.EAS_BUILD_PROFILE === 'internal-testflight';
if (emergencyRuntimeVersion) {
  releasePolicy.appVersion = emergencyRuntimeVersion;
}

// 저장소가 공개되어 있어 Firebase 설정 파일은 밖에 두고 경로만 받는다. 없으면 Android 푸시가 조용히 꺼지므로 스토어용 빌드는 멈춘다.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
if (process.env.EAS_BUILD_PLATFORM === 'android' && /^(production|internal-play)/.test(process.env.EAS_BUILD_PROFILE ?? '')
  && !(googleServicesFile && fs.existsSync(googleServicesFile))) {
  throw new Error('GOOGLE_SERVICES_JSON이 없어 Android 푸시 알림이 동작하지 않습니다.');
}

export default {
  expo: {
    name: '모토맵',
    slug: 'ridemap',
    // 1.2.8: Expo 57 네이티브 조합은 구버전 OTA와 분리한다.
    version: releasePolicy.appVersion,
    runtimeVersion: {
      policy: 'appVersion',
    },
    updates: {
      url: 'https://u.expo.dev/46277971-d460-4e19-82eb-df05f18ff9f7',
      // 차분 다운로드 지원만 켠다. 서비스 게이트·적용 시점은 기존 정책을 유지한다.
      enableBsdiffPatchSupport: true,
      ...(internalTestFlight
        ? { requestHeaders: { 'expo-channel-name': 'internal-testflight' } }
        : {}),
    },
    orientation: 'portrait',
    icon: './assets/images/icon-v2.png',
    scheme: 'ridemap',
    userInterfaceStyle: 'automatic',
    splash: {
      image: './assets/images/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#0A0A0A',
    },
    ios: {
      supportsTablet: false,
      icon: './assets/images/icon-v2.png',
      usesAppleSignIn: true,
      associatedDomains: ['applinks:motomap.kr'],
      infoPlist: {
        // 일반 화면의 세로 제한은 Expo AppDelegate 구독자가 유지한다.
        UISupportedInterfaceOrientations: [
          'UIInterfaceOrientationPortrait',
          'UIInterfaceOrientationPortraitUpsideDown',
          'UIInterfaceOrientationLandscapeLeft',
          'UIInterfaceOrientationLandscapeRight',
        ],
        CFBundleDevelopmentRegion: 'ko',
        CFBundleLocalizations: ['ko'],
        NSLocationWhenInUseUsageDescription:
          '라이딩 중 현재 위치를 표시하고 주변 장소를 찾기 위해 위치 정보가 필요합니다.',
        NSPhotoLibraryUsageDescription:
          '리뷰에 사진을 첨부하기 위해 사진 라이브러리 접근 권한이 필요합니다.',
        // KNSDK(카카오내비)는 초기화 시 백그라운드 위치 업데이트를 켠다.
        // 이 항목이 없으면 CoreLocation 이 즉시 예외를 던지며 앱이 죽는다
        // ("Invalid parameter not satisfying: !stayUp || CLClientIsBackgroundable").
        UIBackgroundModes: ['location'],
        NSLocationAlwaysAndWhenInUseUsageDescription:
          '길안내 중 화면이 꺼져 있어도 경로를 안내하기 위해 위치 정보가 필요합니다.',
        // KNSDK 의 위치 모듈(KMLocationSDK)이 CoreMotion 을 참조한다 — 실사용
        // 여부와 무관하게 문구가 없으면 ITMS-90683 으로 업로드가 거절된다(실측).
        NSMotionUsageDescription:
          '주행·정지 상태를 감지해 길안내 중 위치 정확도를 높이기 위해 동작 정보를 사용합니다.',
        // KNSDK 요구사항. 지도 타일 등 일부 리소스가 평문으로 오기 때문에
        // 이 예외가 없으면 경로는 받아와도 화면이 비어 있다.
        NSAppTransportSecurity: {
          NSExceptionDomains: {
            'kakao.com': {
              NSExceptionAllowsInsecureHTTPLoads: true,
              NSExceptionRequiresForwardSecrecy: false,
              NSIncludesSubdomains: true,
              NSTemporaryExceptionMinimumTLSVersion: 'TLSv1.0',
            },
          },
        },
        ITSAppUsesNonExemptEncryption: false,
      },
      bundleIdentifier: 'com.ridemap.app',
    },
    android: {
      ...(googleServicesFile ? { googleServicesFile } : {}),
      version: emergencyRuntimeVersion ?? releasePolicy.android.appVersion,
      package: 'com.ridemap.app',
      adaptiveIcon: {
        foregroundImage: './assets/images/android-adaptive-foreground.png',
        backgroundColor: '#0A0A0A',
      },
      predictiveBackGestureEnabled: false,
      blockedPermissions: ['android.permission.READ_PHONE_STATE'],
      permissions: [
        'ACCESS_FINE_LOCATION',
        'ACCESS_COARSE_LOCATION',
      ],
    },
    web: {
      bundler: 'metro',
      output: 'static',
      favicon: './assets/images/favicon.png',
    },
    plugins: [
      'expo-router',
      ['expo-font', {
        ios: { fonts: pretendardFonts.map(font => font.path) },
        android: { fonts: [{ fontFamily: 'Pretendard', fontDefinitions: pretendardFonts }] },
      }],
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          resizeMode: 'contain',
          backgroundColor: '#0A0A0A',
          // Expo 57에서도 기존 전체 화면 바이크 이미지의 크기·배치를 유지한다.
          ios: { enableFullScreenImage_legacy: true },
          // Android 마스크 안에서 바이크가 화면 너비의 절반에 가깝게 보인다.
          android: { image: './assets/images/android-splash-bike.png', imageWidth: 288 },
        },
      ],
      [
        'expo-secure-store',
        {
          // 인증 토큰은 Keychain에 저장하지만 생체 인증 잠금은 사용하지 않는다.
          // 쓰지 않는 Face ID 권한 문구가 바이너리에 포함되지 않게 한다.
          faceIDPermission: false,
        },
      ],
      'expo-apple-authentication',
      [
        'expo-web-browser',
        {
          experimentalLauncherActivity: false,
        },
      ],
      './plugins/withKNSDKDynamicFrameworks',
      [
        'expo-image-picker',
        {
          photosPermission: '리뷰에 사진을 첨부하기 위해 사진 라이브러리 접근 권한이 필요합니다.',
        },
      ],
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            '라이딩 중 현재 위치를 표시하고 주변 장소를 찾기 위해 위치 정보가 필요합니다.',
        },
      ],
      [
        'expo-speech-recognition',
        {
          microphonePermission:
            '장갑을 낀 채로도 검색할 수 있도록 음성 검색에 마이크를 사용합니다.',
          speechRecognitionPermission:
            '말한 내용을 검색어로 바꾸기 위해 음성 인식을 사용합니다.',
        },
      ],
      [
        '@mj-studio/react-native-naver-map',
        {
          client_id: process.env.NAVER_MAP_CLIENT_ID,
        },
      ],
      [
        '@react-native-kakao/core',
        {
          nativeAppKey: process.env.KAKAO_NATIVE_APP_KEY,
          android: {
            authCodeHandlerActivity: true,
            forwardKakaoLinkIntentFilterToMainActivity: false,
            followChannelHandlerActivity: false,
          },
          ios: {
            handleKakaoOpenUrl: true,
            naviApplicationQuerySchemes: true,
          },
        },
      ],
      [
        'expo-build-properties',
        {
          android: {
            minSdkVersion: 26,
            enableMinifyInReleaseBuilds: true,
            extraProguardRules: `${kakaoAndroidR8Rules}
${systemBarsR8Rules}${reflectionR8Rules}`,
            extraMavenRepos: [
              'https://repository.map.naver.com/archive/maven',
              // 카카오 SDK(com.kakao.sdk:*)는 Maven Central 이 아니라 카카오 전용
              // 저장소에만 있다. @react-native-kakao 는 mavenCentral 만 선언하므로 필수.
              'https://devrepo.kakao.com/nexus/content/groups/public/',
              'https://devrepo.kakaomobility.com/repository/kakao-mobility-android-knsdk-public/',
              'https://devrepo.kakaomobility.com/repository/kakao-mobility-android-locationsdk-release/',
            ],
          },
        },
      ],
      './plugins/withAndroidGradleMemory',
      './plugins/withAndroidSystemBars',
      [
        'expo-notifications',
        {
          icon: './assets/images/notification-icon.png',
          color: '#0A0A0A',
          // 서버 메시지에 채널이 없으면 쓰는 채널. lib/pushTokens.ts가 같은 ID로 만든다.
          defaultChannel: 'expo_notifications_fallback_notification_channel',
        },
      ],
      // 다크 모드에서는 시스템이 검은색을 중간 회색으로 바꿔 바이크가 흐려진다. 더 밝은 회색을 직접 정한다.
      ['./plugins/withNotificationNightColor', { color: '#E0E0E0' }],
      [
        '@sentry/react-native',
        {
          organization: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
        },
      ],
      [
        'posthog-react-native/expo',
        {
          uploadNativeSymbols: !skipIosPostHogSymbols && (posthogErrorTracking.includeSource
            ? { includeSource: true }
            : posthogErrorTracking.uploadNativeSymbols),
          skipOnConflict: posthogErrorTracking.skipOnConflict,
          releaseMode: posthogErrorTracking.releaseMode,
        },
      ],
      './plugins/withPostHogSentryXcode',
      ...probeConfigPlugins(),
    ],
    extra: {
      kakaoNativeAppKey: process.env.KAKAO_NATIVE_APP_KEY,
      compatibility: {
        nativeBridgeVersion: releasePolicy.nativeBridgeVersion,
        apiContractVersion: releasePolicy.apiContractVersion,
      },
      eas: {
        projectId: '46277971-d460-4e19-82eb-df05f18ff9f7',
      },
    },
    owner: 'ridemapper',
    experiments: {
      typedRoutes: true,
      inlineModules: { watchedDirectories: ['./native/android'] },
    },
  },
};
