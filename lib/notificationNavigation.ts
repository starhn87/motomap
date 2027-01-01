import type { AppNotification } from './api/notifications';
import type { NotificationFocusRequest } from '@/stores/useNotificationFocusStore';
import { getNotificationResponsePayloads, isServiceResumeResponse, type ResumeResponse } from './serviceResumeNotification';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId = (value: unknown): value is string => typeof value === 'string' && UUID.test(value);
const listTypes = new Set([
  'place_rejected', 'place_change_resolved', 'place_change_dismissed',
  'course_rejected', 'riding_guide_rejected', 'feedback_reply', 'notice',
]);

/** 상세가 없는 알림은 목록으로 보낸다. 모르는 타입에서 새 이동 경로를 만들지 않는다. */
export function getNavigationNotificationData(response: ResumeResponse): Record<string, unknown> | null {
  // 원문 쪽이 재개 알림이면 일반 알림으로도 처리하지 않는다.
  if (isServiceResumeResponse(response)) return null;
  return getNotificationResponsePayloads(response).find((data) => {
    if (data.type === 'place_approved' || data.type === 'review_liked') return validId(data.placeId);
    if (data.type === 'course_approved') return validId(data.courseId);
    if (data.type === 'riding_guide_published') return validId(data.guideId);
    return typeof data.type === 'string' && listTypes.has(data.type);
  }) ?? null;
}

/** 누른 푸시의 알림. ID가 있으면 ID만 보고, 없는 공지는 제목과 본문이 같은 것 중 가장 최근 것을 고른다. */
export function findFocusedNotification(rows: AppNotification[], request: NotificationFocusRequest) {
  if (request.id) return rows.find((row) => row.id === request.id);
  return rows
    .filter((row) => row.type === 'notice' && row.title === request.title && row.body === request.body)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
}

/** 활동 탭에서 상세를 열 수 있는 행만 이동 동작을 제공한다. */
export function getNotificationListDestination(data: AppNotification['data']) {
  if (validId(data?.placeId)) return { kind: 'place' as const, id: data.placeId };
  if (validId(data?.courseId)) return { kind: 'course' as const, path: `/course/${data.courseId}` as const };
  if (validId(data?.guideId)) return { kind: 'guide' as const, path: `/riding/${data.guideId}` as const };
  if (typeof data?.url === 'string' && data.url.startsWith('/') && !data.url.startsWith('//')) {
    return { kind: 'link' as const, path: data.url };
  }
  return null;
}
