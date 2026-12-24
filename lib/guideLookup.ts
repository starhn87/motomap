import { router } from 'expo-router';
import KakaoNavi from '@/modules/kakao-navi';
import { proposeGuidePoiPreview } from '@/lib/guidePreview';
import { useGuideSession, type GuideGoal } from '@/lib/guideSession';
import type { NavTarget } from '@/lib/navigation';
import { providerLocationAllowed, useLocationPrivacyStore, withLocationUse } from '@/stores/useLocationPrivacyStore';

let handingOff: object | null = null;

async function showLookupNotice(message: string) {
  await (KakaoNavi.showGuideToast?.(message) ?? KakaoNavi.showGuideNotice(message)).catch(() => {});
}

export async function previewGuideLookup(target: NavTarget, via: boolean, goal: GuideGoal | null, revision: number) {
  const current = () => goal && goal === useGuideSession.getState().goal
    && revision === useLocationPrivacyStore.getState().revision && providerLocationAllowed('kakao');
  if (handingOff || useGuideSession.getState().preview) return;
  if (!current()) {
    await showLookupNotice('현재 안내와 위치정보 이용 상태를 확인해 주세요.');
    return;
  }
  const request = {};
  handingOff = request;
  let token: number | undefined;
  try {
    await withLocationUse('navigation', 'kakao', async () => {
      if (!current() || useGuideSession.getState().preview) return;
      const snapshot = await (KakaoNavi.prepareGuidePreview?.() ?? KakaoNavi.openGuidePreview());
      token = snapshot.token;
      if (!current()) {
        await KakaoNavi.returnToGuide(token);
        token = undefined;
        return;
      }
      const proposed = proposeGuidePoiPreview(snapshot, target, via, !!goal?.courseId);
      const place = { address: target.address, placeId: target.placeId, generalPlaceId: target.generalPlaceId };
      useGuideSession.getState().setPreview({
        snapshot: via ? { ...proposed, addedViaPlace: place }
          : { ...proposed, goal: { ...proposed.goal, ...place } },
        edit: null, returnPending: false,
      });
      router.push({ pathname: '/navi', params: { resume: String(snapshot.token) } });
      token = undefined;
      if (handingOff === request) handingOff = null;
    });
  } catch (error) {
    if (token !== undefined) {
      useGuideSession.getState().setPreview(null);
      await KakaoNavi.returnToGuide(token).catch(() => false);
    }
    if (current()) await showLookupNotice(error instanceof Error && error.message === 'via_limit'
      ? '경유지를 더 추가할 수 없어요.' : '경로 미리보기를 열지 못했어요. 다시 시도해 주세요.');
  } finally {
    if (handingOff === request) handingOff = null;
  }
}
