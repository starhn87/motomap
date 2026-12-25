// 공유 장소 링크를 로딩 화면 없이 지도로 잇는다(SHARE-004). 앱 시작 초기에 읽히는 +native-intent 가
// 쓰므로 지도·분석 모듈을 import 하지 않는다. 지도가 떠 있는 동안에만 여는 함수를 등록한다.
let openOnMap: ((placeId: string) => void) | null = null;

export function setPlaceLinkHandler(handler: ((placeId: string) => void) | null) {
  openOnMap = handler;
}

/** 지도가 살아 있으면 그 지도에서 바로 열고 true, 아니면 false. */
export function openPlaceLink(placeId: string): boolean {
  if (!openOnMap) return false;
  openOnMap(placeId);
  return true;
}

export function placeIdFromLink(link: string): string | null {
  const id = /^(?:ridemap:\/\/\/?|https:\/\/motomap\.kr\/)place\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(link)?.[1];
  if (!id) return null;
  try { return decodeURIComponent(id).trim() || null; } catch { return null; }
}
