// 안드로이드 상단 버튼의 테두리와 상태바 사이 여백.
export const ANDROID_TOP_CONTROL_GAP = 8;
export const HEADER_CONTROL_SIZE = 44;
// 지도와 검색 화면은 검색 바가 같은 자리에 있어야 오갈 때 움직이지 않는다.
export const SEARCH_BAR_SIDE = 16;
export const IOS_SEARCH_BAR = { top: 60, side: SEARCH_BAR_SIDE, gap: 10 };

/** 지도, 검색, 검색 결과 지도가 함께 쓰는 검색 바의 위치. */
export function searchBarTop(os: string, topInset: number) {
  return os === 'ios' ? IOS_SEARCH_BAR.top : topInset + ANDROID_TOP_CONTROL_GAP;
}

// 내 정보 탭의 64dp 헤더는 44dp 버튼 아래에 10dp가 남는다.
export const ANDROID_BOTTOM_CONTROL_GAP = 10;
export const ANDROID_STACK_HEADER_HEIGHT = ANDROID_TOP_CONTROL_GAP + HEADER_CONTROL_SIZE + ANDROID_BOTTOM_CONTROL_GAP;
