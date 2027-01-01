import { create } from 'zustand';

/** 누른 푸시. 공지는 서버가 notificationId를 넣지 않아 제목과 본문으로 찾는다. */
export type NotificationFocusRequest = { id?: string; title?: string | null; body?: string | null };

// 같은 알림을 다시 눌러도 새 객체라 다시 강조된다. 목록이 보이면 한 번 쓰고 비운다.
export const useNotificationFocusStore = create<{
  request: NotificationFocusRequest | null;
  setRequest: (request: NotificationFocusRequest | null) => void;
  /** 그사이 다른 알림을 눌렀으면 새 요청은 남긴다 */
  finish: (request: NotificationFocusRequest) => void;
}>((set) => ({
  request: null,
  setRequest: (request) => set({ request }),
  finish: (request) => set((state) => (state.request === request ? { request: null } : state)),
}));
