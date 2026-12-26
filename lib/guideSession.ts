import { create } from 'zustand';

import type { GuidePreviewSnapshot, RoutePriority } from '@/modules/kakao-navi';

// 진행 중인 길안내의 맥락. 안내 화면이 뜨면 /navi 화면은 지도로 빠져
// 언마운트되므로, 종료·메뉴 이벤트 처리(lib/guideEvents)가 여기서 맥락을 읽는다.
export interface GuideGoal {
  /** 같은 목적지의 경로 편집·재개가 공유하는 세션 메모리 방문 정체성 */
  visitIdentity?: object;
  latitude: number;
  longitude: number;
  name: string;
  /** 도착 카드에 보일 주소. 이미 알고 있을 때만 있다 */
  address?: string;
  /** 등록 장소면 도착 후 리뷰 연결에 쓴다 */
  placeId?: string;
  /** 일반 장소면 도착 기록과 리뷰를 같은 장소에 연결한다 */
  generalPlaceId?: string;
  /** 코스 안내면 도착 후 코스 리뷰로 잇는다 */
  courseId?: string;
}

export interface GuideViaPlace {
  latitude: number;
  longitude: number;
  placeId: string;
}

/** 네이티브 안내는 경유지 좌표만 안다. 핀 시트와 경로 편집에 보일 이름을 따로 남긴다. */
export type GuideViaName = { latitude: number; longitude: number; name: string };

export type GuideShortcut = 'fuel' | 'search' | 'voice';

export interface GuidePreviewContext {
  snapshot: GuidePreviewSnapshot;
  edit: 'goal' | 'vias' | null;
  returnPending: boolean;
  shortcut?: GuideShortcut;
}

interface GuideSessionStore {
  preview: GuidePreviewContext | null;
  setPreview: (preview: GuidePreviewContext | null) => void;
  requestGuideReturn: (token: number) => void;
  goal: GuideGoal | null;
  priority: RoutePriority;
  /** 이 라이딩의 경유지 중 등록 장소들 — 도착 시 장소별 라이딩 횟수에 함께 센다 */
  viaPlaces: GuideViaPlace[];
  viaNames: GuideViaName[];
  start: (goal: GuideGoal, priority: RoutePriority, viaPlaces?: GuideViaPlace[], vias?: (GuideViaName | null)[]) => void;
  /** 안내 중 목적지 변경(근처 장소) — 도착 판정·리뷰 연결이 새 목적지를 본다 */
  changeGoal: (goal: GuideGoal) => void;
  clear: () => void;
}

export const useGuideSession = create<GuideSessionStore>((set) => ({
  preview: null,
  setPreview: (preview) => set({ preview }),
  requestGuideReturn: (token) => set((state) => state.preview?.snapshot.token === token
    ? { preview: { ...state.preview, returnPending: true } } : {}),
  goal: null,
  priority: 0,
  viaPlaces: [],
  viaNames: [],
  start: (goal, priority, viaPlaces = [], vias = []) => set({ goal: { ...goal, visitIdentity: goal.visitIdentity ?? {} }, priority, viaPlaces,
    viaNames: vias.flatMap((via) => via ? [{ latitude: via.latitude, longitude: via.longitude, name: via.name }] : []) }),
  changeGoal: (goal) => set({ goal: { ...goal, visitIdentity: {} } }),
  clear: () => set({ goal: null, priority: 0, viaPlaces: [], viaNames: [], preview: null }),
}));
