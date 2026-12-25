import Constants from 'expo-constants';

import KakaoNavi, { isKakaoNaviAvailable, supportsKakaoNaviFeature, type RoutePriority } from '@/modules/kakao-navi';
import { providerLocationAllowed, requireLocationUse, withLocationUse } from '@/stores/useLocationPrivacyStore';
import { coordToAddress } from '@/lib/api/kakaoLocal';
import { kakaoNaviProviderError } from '@/lib/kakaoRouteErrors';
import { ProviderError, rememberProviderFailure, requireProviderAvailable } from '@/lib/providerErrors';

/** 주소 조회가 늦을 때 안내 시작을 기다리게 하는 최대 시간. */
const ADDRESS_WAIT_MS = 1000;

type GoalAddress = { longitude: number; latitude: number; address?: string };
let addressLookup: { longitude: number; latitude: number; result: Promise<string | null> } | null = null;

/** 목적지에 주소가 없으면 좌표로 찾는다. 경로 미리보기에서 미리 불러 두면 안내를 시작할 때 기다리지 않는다. */
export function findGuideGoalAddress({ longitude, latitude, address }: GoalAddress): Promise<string | null> {
  if (address?.trim()) return Promise.resolve(address.trim());
  if (addressLookup?.longitude !== longitude || addressLookup.latitude !== latitude) {
    const lookup = { longitude, latitude, result: coordToAddress(latitude, longitude) };
    addressLookup = lookup;
    // 찾지 못했으면 다음에 다시 찾는다.
    void lookup.result.then((found) => { if (!found && addressLookup === lookup) addressLookup = null; });
  }
  return addressLookup.result;
}

/** 도착 표시에 쓸 주소를 네이티브에 맡긴다. 표시용이라 실패하거나 지원하지 않아도 길안내를 막지 않는다. */
export async function passGuideGoalAddress(goal: GoalAddress) {
  try {
    if (!KakaoNavi.setGuideGoalAddress) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const address = await Promise.race([
      findGuideGoalAddress(goal),
      new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), ADDRESS_WAIT_MS); }),
    ]);
    clearTimeout(timer);
    // 주소가 없어도 불러 이전 목적지의 주소를 지운다.
    await KakaoNavi.setGuideGoalAddress(address, goal.longitude, goal.latitude);
  } catch {
    // 주소 없이 안내한다.
  }
}

export async function startAndroidGuide(
  start: [number, number],
  goal: { longitude: number; latitude: number; name: string; address?: string },
  vias: number[],
  priority: RoutePriority,
): Promise<void> {
  const appKey = Constants.expoConfig?.extra?.kakaoNativeAppKey;
  if (typeof appKey !== 'string' || !appKey) {
    throw new ProviderError('kakao-navi', 'initialize', 'configuration', undefined, 'C101');
  }
  if (!KakaoNavi.startAndroidGuide || !supportsKakaoNaviFeature('android_live_guidance')) {
    throw new ProviderError('kakao-navi', 'initialize', 'configuration', undefined, 'UNSUPPORTED');
  }
  const startNative = KakaoNavi.startAndroidGuide.bind(KakaoNavi);
  await withLocationUse('navigation', 'kakao', async () => {
    await KakaoNavi.setLocationUseAllowed(true);
    if (!providerLocationAllowed('kakao')) throw new Error('카카오 위치 이용이 중지됐어요.');
    await passGuideGoalAddress(goal);
    await startNative(appKey, start, [goal.longitude, goal.latitude], goal.name, vias, priority);
  });
}

// iOS KNSDK lazy 초기화 — 앱 시작에서 하지 않는다. 초기화가 백그라운드 위치 구독을
// 켜서 길안내를 안 해도 앱이 백그라운드에서 계속 GPS 를 받는다(실측: locationd
// 로그 대조 실험, 밤새 배터리 소모 사례). 내비 진입(경로 미리보기) 시 최초
// 1회만 수행한다. 설정 실패는 세션 내 차단하고, 그 외 실패만 다음 진입에서 다시 시도한다.
let pending: Promise<void> | null = null;

export function ensureKakaoNaviReady(): Promise<void> {
  try {
    requireLocationUse();
    if (!supportsKakaoNaviFeature('location_privacy_stop')) throw new Error('앱을 업데이트해 주세요.');
    requireProviderAvailable('kakao-navi');
  } catch (error) {
    return Promise.reject(error);
  }
  if (!pending) {
    if (!isKakaoNaviAvailable()) {
      return Promise.reject(new ProviderError('kakao-navi', 'initialize', 'configuration', undefined, 'UNSUPPORTED'));
    }
    const appKey = Constants.expoConfig?.extra?.kakaoNativeAppKey as string | undefined;
    if (!appKey) {
      const failure = new ProviderError('kakao-navi', 'initialize', 'configuration', undefined, 'C101');
      rememberProviderFailure(failure);
      return Promise.reject(failure);
    }
    pending = Promise.resolve().then(() => withLocationUse('route','kakao',async () => {
      await KakaoNavi.setLocationUseAllowed(true);
      requireLocationUse();
      return KakaoNavi.initialize(appKey);
    }))
      .then((initialized) => {
        if (initialized !== true) throw new ProviderError('kakao-navi', 'initialize', 'invalid_response');
      })
      .catch((err) => {
        pending = null;
        const failure = kakaoNaviProviderError(err, 'initialize');
        rememberProviderFailure(failure);
        throw failure;
      });
  }
  return pending.then(() => withLocationUse('route','kakao',() => KakaoNavi.setLocationUseAllowed(true)));
}
