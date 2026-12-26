import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Location from 'expo-location';

import { useMapStore } from '@/stores/useMapStore';
import { useGuideSession } from '@/lib/guideSession';
import { toast } from '@/lib/toast';
import { getOrRequestLocationPermission, shouldTrackUserLocation, startUserLocationTracking, type TrackingStatus } from '@/lib/userLocationTracking';
import { LocationUsageLimitError } from '@/lib/locationPrivacy';
import { useLocationPrivacyStore, locationUseAllowed, withLocationUse } from '@/stores/useLocationPrivacyStore';

// 홈의 첫 지도를 바로 열 수 있는 최근 위치. 이보다 오래되거나 넓으면 정확한 위치를 잠깐 기다린다(MAP-094).
const RECENT_LOCATION_MS = 10 * 60_000;
const RECENT_LOCATION_ACCURACY_M = 1000;
// 조용할 때 확인하는 위치. 이보다 늦거나 오래된 답은 버린다.
const CHECK_LIMIT_MS = 15_000;

type Coordinates = { latitude: number; longitude: number };
/** 홈이 첫 지도를 열기 전에 위치를 기다리는 동안의 신호 */
export type HomeStartup = {
  /** 오래된 위치 — 정확한 위치를 제때 받지 못하면 첫 지도의 중심으로만 쓴다 */
  fallback: (location: Coordinates) => void;
  /** 위치를 더 기다리지 않는다 */
  release: () => void;
};

function isRecent({ timestamp, coords }: Location.LocationObject): boolean {
  return Date.now() - timestamp <= RECENT_LOCATION_MS && (coords.accuracy ?? Infinity) <= RECENT_LOCATION_ACCURACY_M;
}

/**
 * 현재 위치 한 번. 단발 조회와 정밀한 연속 조회를 함께 시작해 먼저 온 최근 위치를 쓴다(MAP-094).
 * iOS의 단발 조회는 마지막 위치가 1분쯤 지나면 10초를 꽉 채워 답하고, 연속 조회는 같은 위치를 바로 준다. Android의 단발 조회는
 * 와이파이·기지국 위치를 못 얻으면 GPS가 잡혀 있어도 답하지 않는다. 연속 조회가 준 오래된 위치는 onOld로만 알리고 계속 기다린다.
 */
async function firstPosition(options: Location.LocationOptions, onOld: (position: Location.LocationObject) => void): Promise<Location.LocationObject> {
  const single = Location.getCurrentPositionAsync(options);
  let watch: Location.LocationSubscription | undefined;
  let done = false;
  const streamed = new Promise<Location.LocationObject>((resolve) => {
    // 위치 켜기 창은 단발 조회만 띄운다.
    Location.watchPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }, (position) => {
      if (isRecent(position)) resolve(position);
      else if (!done) onOld(position);
    }).then((subscription) => { if (done) subscription.remove(); else watch = subscription; }, () => {});
  });
  try {
    return await Promise.race([single, streamed]);
  } finally {
    done = true;
    watch?.remove();
    single.catch(() => {});
  }
}

/** 지금 위치 한 번. 휴대폰이 기억하던 옛 위치는 이동의 근거로 쓰지 않는다. */
async function checkPosition(): Promise<Location.LocationObject> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('위치 확인이 늦음')), CHECK_LIMIT_MS); });
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }), limit,
    ]);
    if (Date.now() - position.timestamp > CHECK_LIMIT_MS) throw new Error('오래된 위치');
    return position;
  } finally { clearTimeout(timer); }
}

/**
 * 포그라운드 위치 권한을 얻어 현재 위치를 추적해 스토어에 반영하고,
 * 기기 heading(방위)을 반환한다. 캐시된 마지막 위치를 먼저 반영해 초기 표시를 앞당긴다.
 *
 * 안내 중에는 전부 멈춘다. 안내 화면은 OverFullScreen 이라 지도 탭이 뷰 계층에
 * 남아 살아 있는데, 그동안 KNSDK 가 자기 GPS 로 주행을 끌고 간다 — 우리 구독은
 * 쓰이지도 않으면서 위치·나침반 콜백마다 리렌더를 일으켜 발열만 보탠다.
 * 지도 마커의 방위는 수신 품질과 작은 각도 변화를 걸러서 표시한다.
 */
export function useUserLocation(enabled = true, trackHeading = true, retry = 0, homeStartup?: HomeStartup, onFailure?: (failed: true) => void, statusRef?: { current: TrackingStatus }) {
  const setUserLocation = useMapStore((s) => s.setUserLocation);
  const [heading, setHeading] = useState(0);
  const guiding = useGuideSession((s) => !!s.goal);
  const [appState, setAppState] = useState(AppState.currentState);
  const revision = useLocationPrivacyStore((s) => s.revision);
  const promptedRetry = useRef<number | null>(null);
  const tracking = shouldTrackUserLocation(enabled && locationUseAllowed(), appState, guiding);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', setAppState);
    setAppState(AppState.currentState);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // 지도 인스턴스·카메라는 보존하되 가려진 지도와 비활성 앱의 센서는 정리한다.
    if (!tracking) return;
    // Android의 '위치 켜기' 창은 앱을 잠깐 비활성으로 만든다. 닫은 뒤 자동으로 다시 추적할 때도
    // 띄우면 창이 끝없이 반복되므로, 처음과 내 위치 버튼을 눌렀을 때만 허용한다(NAV-201).
    const mayShowUserSettingsDialog = promptedRetry.current !== retry;
    promptedRetry.current = retry;
    const currentLease = () => locationUseAllowed() && revision === useLocationPrivacyStore.getState().revision;
    const assertLease = () => { if (!currentLease()) throw new Error('위치 이용이 중지됐어요.'); };
    let stopped = false;
    let mayPromptWatch = mayShowUserSettingsDialog;
    let current: Promise<Location.LocationObject>;
    const stop = startUserLocationTracking(
      {
        requestPermission: async () => {
          const permission = await getOrRequestLocationPermission(Location.getForegroundPermissionsAsync, () => {
            assertLease();
            homeStartup?.release();
            // 권한창도 앱을 비활성으로 만들어 추적을 다시 시작하므로 다음 차례에 물을 수 있게 둔다.
            promptedRetry.current = null;
            return Location.requestForegroundPermissionsAsync();
          });
          assertLease();
          if (permission.status !== 'granted') {
            homeStartup?.release();
            onFailure?.(true);
            return permission;
          }
          // 권한창을 닫으며 추적이 새로 시작됐으면 이 차례는 위치를 조회하지 않는다.
          if (stopped) return permission;
          // OS 권한 자체는 위치 접근이 아니다. 실제 위치 조회 전에만 확인자료를 기록한다.
          // 완료 응답은 기다리지 않는다. 기다리면 늦은 만큼(최대 8초) 첫 지도와 내 위치가 멈춘다.
          return new Promise<typeof permission>((resolve, reject) => { withLocationUse('map', 'naver', async () => {
            // 이용 기록을 남긴 직후 조회한다.
            const useOld = (position: Location.LocationObject) => {
              if (homeStartup && !stopped && currentLease()) {
                homeStartup.fallback({ latitude: position.coords.latitude, longitude: position.coords.longitude });
              }
            };
            current = firstPosition({ mayShowUserSettingsDialog }, useOld);
            current.catch(() => {});
            // 캐시 조회 실패는 최신 위치 조회를 막지 않는다.
            const cached = await Location.getLastKnownPositionAsync().catch(() => null);
            if (cached && !stopped && currentLease()) {
              if (homeStartup && !isRecent(cached)) useOld(cached);
              else setUserLocation({ latitude: cached.coords.latitude, longitude: cached.coords.longitude });
            }
            resolve(permission);
          }).catch(reject); });
        },
        current: () => { assertLease(); return current; },
        watchPosition: async (callback, onError) => {
          assertLease();
          const sub = await Location.watchPositionAsync(
            { accuracy: Location.Accuracy.High, distanceInterval: 10, mayShowUserSettingsDialog: mayPromptWatch }, callback, onError,
          );
          // 끊긴 구독을 다시 만들 때는 위치 켜기 창을 띄우지 않는다.
          mayPromptWatch = false;
          if (!currentLease()) sub.remove();
          return sub;
        },
        check: async () => { assertLease(); return checkPosition(); },
        canRetry: (error) => currentLease() && !(error instanceof LocationUsageLimitError),
        watchHeading: async (callback) => {
          assertLease();
          const sub = await Location.watchHeadingAsync(callback);
          if (!currentLease()) sub.remove();
          return sub;
        },
      },
      (coords) => { if (currentLease()) setUserLocation(coords); },
      (value) => { if (currentLease()) setHeading(value); },
      (error) => {
        if (!currentLease()) return;
        homeStartup?.release();
        // 길찾기는 내 위치 버튼이 없어 알림 대신 하단 카드에서 알린다(NAV-201).
        if (onFailure) {
          onFailure(true);
          return;
        }
        if (error instanceof LocationUsageLimitError) {
          toast.info(error.message, '잠시 후 내 위치 버튼을 눌러 주세요.');
          return;
        }
        toast.info('현재 위치를 찾지 못했어요', '잠시 후 내 위치 버튼을 눌러 주세요.');
      },
      trackHeading,
      (status) => { if (statusRef) statusRef.current = status; },
    );
    return () => { stopped = true; stop(); };
  }, [setUserLocation, tracking, trackHeading, revision, retry, homeStartup, onFailure, statusRef]);

  return { heading, tracking };
}
