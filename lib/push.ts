import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { Platform } from 'react-native';

import { queryClient } from '@/lib/queryClient';
import { isServiceResumeNotification, isServiceResumeResponse } from '@/lib/serviceResumeNotification';
import { getNavigationNotificationData } from '@/lib/notificationNavigation';
import { focusPlaceOnMap, hasNaviInStack } from '@/lib/mapFocus';
import { useGuideSession } from '@/lib/guideSession';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationFocusStore, type NotificationFocusRequest } from '@/stores/useNotificationFocusStore';

export { registerPushToken } from '@/lib/pushTokens';

// 포그라운드에서도 알림 배너 표시 (기본은 무음 폐기). 길안내 중에는 배너가 회전 카드를 가리므로 알림창과 목록에만 쌓는다(NOTIFY-019).
Notifications.setNotificationHandler({
  handleNotification: async () => {
    const guiding = !!useGuideSession.getState().goal;
    return {
      shouldShowBanner: !guiding,
      shouldShowList: true,
      // Android는 소리를 끄면 expo-notifications가 알림을 무음으로 표시해 배너까지 뜨지 않는다(NOTIFY-016).
      shouldPlaySound: Platform.OS === 'android' && !guiding,
      shouldSetBadge: false,
    };
  },
});

// 활동 탭의 알림을 열고 누른 알림을 강조한다. 지도로 갈 때처럼 위에 쌓인 화면은 닫는다.
function openNotificationList(request: NotificationFocusRequest) {
  const { goal, preview } = useGuideSession.getState();
  // 경로 미리보기와 편집은 스택을 되감으면 사라진다. 그 위에 알림 화면을 열어 뒤로 가면 이어진다.
  if (preview || hasNaviInStack()) router.navigate('/notifications');
  // 안내 화면은 앱 화면을 모두 덮는다. 아래 화면을 바꾸지 않고, 안내 뒤 활동 탭을 처음 열 때 강조한다.
  else if (!goal) router.dismissTo('/courses');
  // 로그아웃 상태에서는 로그인 안내가 열린다. 나중에 다른 때 강조하지 않도록 남기지 않는다.
  useNotificationFocusStore.getState().setRequest(useAuthStore.getState().user ? request : null);
}

// 푸시의 data 페이로드(트리거가 심음)에 따라 해당 화면으로 이동
function routeFromNotification(
  data: Record<string, unknown>,
  content: { title?: string | null; body?: string | null },
): boolean {
  try {
    // 재개 알림은 루트가 스토어로 연결한다. 알림 목록으로 중복 이동하지 않는다.
    if (isServiceResumeNotification(data)) return false;
    if (
      (data.type === 'place_approved' || data.type === 'place_change_resolved') &&
      typeof data.placeId === 'string'
    ) {
      // 알림 목록과 같은 경로로 지도 인스턴스를 유지하고 이전 일반 장소 params를 비운다.
      focusPlaceOnMap(data.placeId, { source: 'notification' });
    } else if (data.type === 'course_approved' && typeof data.courseId === 'string') {
      router.push(`/course/${data.courseId}`);
    } else if (
      data.type === 'riding_guide_published' &&
      typeof data.guideId === 'string'
    ) {
      router.push(`/riding/${data.guideId}`);
    } else if (data.type === 'review_liked' && typeof data.placeId === 'string') {
      focusPlaceOnMap(data.placeId, { source: 'notification' });
    } else if (data.type === 'notice') {
      // 공지는 운영자가 data.url을 넣었으면 해당 앱 화면으로, 없으면 본문을
      // 확인할 수 있는 알림 목록으로 보낸다.
      if (typeof data.url === 'string' && /^\/(?!\/)/.test(data.url)) router.push(data.url as never);
      else openNotificationList(typeof data.notificationId === 'string'
        ? { id: data.notificationId } : { title: content.title, body: content.body });
    } else if (
      data.type === 'place_rejected' ||
      data.type === 'place_change_resolved' ||
      data.type === 'place_change_dismissed' ||
      data.type === 'course_rejected' ||
      data.type === 'riding_guide_rejected' ||
      data.type === 'feedback_reply'
    ) {
      // 반려·건의 답변은 이동할 상세 화면이 없다 — 알림 목록에서 해당 알림을 스크롤·강조
      openNotificationList(typeof data.notificationId === 'string' ? { id: data.notificationId } : {});
    } else return false;
    return true;
  } catch {
    // 내비게이션 준비 전 등 — 이동 실패는 치명적이지 않음
    return false;
  }
}

/** 알림을 눌러 앱을 켰을 때 열 장소. 지도가 첫 카메라를 정하기 전에 읽는다. */
export function getStartupNotificationPlaceId(): string | null {
  try {
    const response = Notifications.getLastNotificationResponse();
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || isServiceResumeResponse(response)) return null;
    const data = getNavigationNotificationData(response);
    return data && ['place_approved', 'place_change_resolved', 'review_liked'].includes(String(data.type)) &&
      typeof data.placeId === 'string' ? data.placeId : null;
  } catch {
    return null;
  }
}

/** 알림 탭 처리 등록 — cold start(알림으로 앱 실행)와 실행 중 탭 모두 커버 */
export function setupNotificationTapHandling(): () => void {
  let disposed = false;
  let responseSequence = 0;
  const handled = new Map<string, number>();
  function clearLastResponse(id: string) {
    const sequence = responseSequence;
    void Notifications.getLastNotificationResponseAsync().then((latest) => {
      if (!disposed && sequence === responseSequence && latest?.notification.request.identifier === id)
        return Notifications.clearLastNotificationResponseAsync();
    }).catch(() => {});
  }
  function handleResponse(resp: Notifications.NotificationResponse) {
    if (disposed || resp.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || isServiceResumeResponse(resp)) return;
    const id = resp.notification.request.identifier;
    if (!id) return;
    const now = Date.now();
    // 연속 중복 이벤트만 합친다. 나중에 같은 알림을 다시 누르면 새 상세 요청이다.
    for (const [key, at] of handled) if (now - at >= 1000) handled.delete(key);
    if (handled.has(id)) {
      // 중복 이벤트가 왔다고 마지막 응답 정리까지 취소해 오래된 탭을 남기지 않는다.
      clearLastResponse(id);
      return;
    }
    const data = getNavigationNotificationData(resp);
    if (!data || !routeFromNotification(data, resp.notification.request.content)) return;
    handled.set(id, now);
    // 초기 조회와 listener의 중복을 막고, 성공한 옛 응답을 다음 실행에서 재생하지 않는다.
    clearLastResponse(id);
  }
  const sub = Notifications.addNotificationResponseReceivedListener((resp) => {
    responseSequence++;
    handleResponse(resp);
  });
  void Notifications.getLastNotificationResponseAsync().then((resp) => {
    // 늦은 콜드 조회가 최신 웜 탭을 덮어쓰지 않는다.
    if (resp && responseSequence === 0) handleResponse(resp);
  }).catch(() => {});
  // 앱을 켜둔 채 푸시를 받은 경우 — 목록·뱃지가 바로 따라오게 캐시를 턴다
  const received = Notifications.addNotificationReceivedListener(() => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  });
  return () => {
    disposed = true;
    sub.remove();
    received.remove();
  };
}
