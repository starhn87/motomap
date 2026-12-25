import Constants from 'expo-constants';

import { holdPlaceLink, openPlaceLink, placeIdFromLink } from '@/lib/placeLinks';

/**
 * 카카오 SDK 복귀 URL은 인증 SDK에 맡기고 화면 이동으로 처리하지 않는다.
 * 공유 장소는 로딩 화면을 거치지 않게, 켜진 앱에서는 떠 있는 지도에서 열고 콜드 스타트는 지도의 첫 화면으로 바꾼다.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  const placeId = placeIdFromLink(path);
  if (placeId) {
    // 초기 URL은 여러 번 읽힐 수 있어 같은 요청이 같은 키를 갖게 한다.
    if (initial) return `/?focusPlaceId=${encodeURIComponent(placeId)}&focusTs=link&focusSource=share`;
    if (!openPlaceLink(placeId)) holdPlaceLink(placeId);
    return null;
  }
  const nativeKey = Constants.expoConfig?.extra?.kakaoNativeAppKey;
  if (typeof nativeKey !== 'string' || !/^[a-f0-9]{32}$/i.test(nativeKey)) return path;

  try {
    const url = new URL(path);
    if (url.protocol === `kakao${nativeKey.toLowerCase()}:` && url.hostname === 'oauth' &&
        (url.pathname === '' || url.pathname === '/') && !url.username && !url.password && !url.port) {
      return null;
    }
  } catch { /* SDK 콜백이 아닌 경로는 기존 라우터가 처리한다. */ }
  return path;
}
