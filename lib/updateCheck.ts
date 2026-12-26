import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { getStoreUrl } from '@/constants/app';
import {
  compareVersions,
  fetchAppCompatibilityPolicy,
  fetchStoreVersion,
  type AppCompatibilityPolicy,
} from '@/lib/appCompatibility';
import { getInstalledAppVersion } from '@/lib/appVersion';
import { appAlert } from '@/lib/dialog';

// 스토어 업데이트 안내 — 새 네이티브 버전이 출시되면 구버전 사용자는 OTA 를
// 더 못 받는다(runtime 분리). 앱 시작 때 플랫폼의 배포 버전을 조회해
// 한 번만 안내한다. 조회·안내가 앱 시작을 방해하면 안 되니 실패는 전부 무시.

// 이미 안내한 스토어 버전 — 같은 버전으로 매 실행 조르지 않는다
const PROMPTED_KEY = Platform.OS === 'android' ? 'store-update-prompted:android' : 'store-update-prompted';

async function promptUpdateOnce(
  version: string,
  message: string,
  storeUrl: string,
): Promise<void> {
  if ((await AsyncStorage.getItem(PROMPTED_KEY)) === version) return;
  await AsyncStorage.setItem(PROMPTED_KEY, version);
  appAlert('새로운 업데이트가 있어요', message, [
    { text: '업데이트', onPress: () => void Linking.openURL(storeUrl) },
    { text: '나중에', style: 'cancel' },
  ]);
}

/** 최소 지원 버전은 닫을 수 없는 안내, 권장 버전은 한 번만 알린다. */
async function checkCompatibilityPolicy(
  current: string,
  policy: AppCompatibilityPolicy | null,
): Promise<'blocked' | 'prompted' | 'none'> {
  if (!policy) return 'none';
  if (compareVersions(current, policy.minimumSupportedVersion) < 0) {
    appAlert(
      '업데이트가 필요해요',
      policy.updateMessage,
      [{
        text: Platform.OS === 'android' ? 'Google Play에서 업데이트' : 'App Store에서 업데이트',
        onPress: () => void Linking.openURL(policy.storeUrl),
      }],
      { dismissible: false },
    );
    return 'blocked';
  }
  if (compareVersions(current, policy.recommendedVersion) < 0) {
    await promptUpdateOnce(
      policy.recommendedVersion,
      policy.updateMessage,
      policy.storeUrl,
    );
    return 'prompted';
  }
  return 'none';
}

/** 스토어에 더 새 버전이 있는지 확인하고, 처음 감지했을 때 업데이트를 안내한다. */
async function checkStoreUpdate(
  current: string,
  policy: AppCompatibilityPolicy | null,
): Promise<void> {
  try {
    const latest = Platform.OS === 'android' ? policy?.latestVersion : await fetchStoreVersion();
    if (!latest || compareVersions(latest, current) <= 0) return;
    await promptUpdateOnce(
      latest,
      `모토맵 ${latest} 버전이 나왔어요.`,
      getStoreUrl(Platform.OS),
    );
  } catch {
    // 네트워크 실패 등 — 다음 실행에 다시 시도된다
  }
}

/** 앱 시작 후 한 번 호출 — 필수·권장 업데이트를 먼저 보고, 없으면 스토어 새 버전을 알린다. */
export async function checkStartupNotices(): Promise<void> {
  if (__DEV__) return;
  const current = getInstalledAppVersion();
  if (!current) return;
  const policy = await fetchAppCompatibilityPolicy();
  if ((await checkCompatibilityPolicy(current, policy)) !== 'none') return;
  await checkStoreUpdate(current, policy);
}
