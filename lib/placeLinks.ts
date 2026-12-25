// 공유 장소 링크를 로딩 화면 없이 지도로 잇는다(SHARE-004). 앱 시작 초기에 읽히는 +native-intent 가
// 쓰므로 지도·분석 모듈을 import 하지 않는다. 지도가 떠 있는 동안에만 여는 함수를 등록한다.
let openOnMap: ((placeId: string) => void) | null = null;
let held: string | null = null;

export function setPlaceLinkHandler(handler: ((placeId: string) => void) | null) {
  openOnMap = handler;
}

/**
 * 시작 화면이나 동의 화면처럼 아직 지도가 없을 때 받은 링크를 지도가 뜰 때까지 맡는다. 이때는 화면 스택도 없어
 * 라우터에 넘기면 사라진다.
 */
export function holdPlaceLink(placeId: string) {
  held = placeId;
}

/** 맡아 둔 장소 — 지도가 첫 위치를 정할 때 읽는다. */
export function getHeldPlaceLink(): string | null {
  return held;
}

/** 지도가 화면에 나타난 뒤 한 번만 꺼낸다. 지도를 만드는 도중에 옮기면 라우터가 요청을 버린다. */
export function takeHeldPlaceLink(): string | null {
  const placeId = held;
  held = null;
  return placeId;
}

/** 지도가 살아 있으면 그 지도에서 바로 열고 true, 아니면 false. */
export function openPlaceLink(placeId: string): boolean {
  if (!openOnMap) return false;
  // 더 새로운 링크를 열었으면 맡아 둔 것은 버린다.
  held = null;
  openOnMap(placeId);
  return true;
}

export function placeIdFromLink(link: string): string | null {
  const id = /^(?:ridemap:\/\/\/?|https:\/\/motomap\.kr\/)place\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(link)?.[1];
  if (!id) return null;
  try { return decodeURIComponent(id).trim() || null; } catch { return null; }
}
