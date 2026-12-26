import { approxMeters } from '@/lib/distance';

const normalizePlaceName = (name: string) => name.replace(/\s/g, '').toLowerCase();

type MapNamedPoint = { name: string; latitude: number; longitude: number };

export function findPlaceAtMapSymbol<T extends MapNamedPoint>(
  symbol: { caption: string; latitude: number; longitude: number },
  places: readonly T[],
): T | undefined {
  const name = normalizePlaceName(symbol.caption.normalize('NFKC'));
  if (!name) return;
  // 같은 건물에 다른 상호도 있을 수 있으므로 이름과 좌표를 함께 확인한다.
  let nearest: T | undefined;
  let limit = 30;
  for (const place of places) {
    if (normalizePlaceName(place.name.normalize('NFKC')) !== name) continue;
    const distance = approxMeters(symbol, place);
    if (distance >= limit) continue;
    nearest = place;
    limit = distance;
  }
  return nearest;
}

// 등록 장소와 외부 일반 장소가 같은 곳인지 — 이름(정규화) 일치 + 좌표 근접.
// 제보 폼이 외부 좌표를 그대로 쓰므로 20m 이내는 이름이 조금 달라도 동일 장소다.
export function isSamePlace(
  place: { name: string; latitude: number; longitude: number },
  external: { name: string; latitude: number; longitude: number },
): boolean {
  const distance = approxMeters(place, external);
  if (distance > 150) return false;
  if (distance < 20) return true;
  const placeName = normalizePlaceName(place.name);
  const externalName = normalizePlaceName(external.name);
  return (
    externalName === placeName ||
    externalName.includes(placeName) ||
    placeName.includes(externalName)
  );
}

/** 안정 ID 없는 건물 결과는 같은 좌표의 다른 상호와 합치지 않는다. */
export function isSameExternalPlace(
  place: { name: string; latitude: number; longitude: number },
  external: { placeName: string; latitude: number; longitude: number; source?: string },
): boolean {
  if (external.source === 'naver' &&
      normalizePlaceName(place.name.normalize('NFKC')) !== normalizePlaceName(external.placeName.normalize('NFKC'))) return false;
  return isSamePlace(place, { ...external, name: external.placeName });
}

/**
 * 경로 지점이나 지도 글자가 등록 장소와 같은 곳이면 그 장소. ID가 없고 좌표가 조금 다를 수 있어 이름을 함께 본다.
 * 이름이 같으면 150m, 한쪽 이름이 다른 쪽에 들어 있으면 50m까지다. '집'처럼 짧은 이름은 옆 가게 이름에도 들어 있어
 * 완전히 같을 때만 보고, 'OO휴게소 주유소'가 떨어진 'OO휴게소'로 바뀌지 않게 한다.
 * sameSpotMeters 안이면 이름이 달라도 같은 곳이다. 같은 건물의 다른 가게를 가르려면 0을 준다.
 */
export function findRegisteredPlace<T extends MapNamedPoint & { id: string }>(
  point: MapNamedPoint & { placeId?: string },
  places: readonly T[],
  sameSpotMeters = 10,
): T | undefined {
  const byId = point.placeId && places.find((place) => place.id === point.placeId);
  if (byId) return byId;
  let nearest: T | undefined;
  let nearestDistance = Infinity;
  for (const place of places) {
    const distance = approxMeters(point, place);
    if (distance > 150 || distance >= nearestDistance) continue;
    if (distance >= sameSpotMeters) {
      const name = normalizePlaceName(point.name.normalize('NFKC'));
      const placeName = normalizePlaceName(place.name.normalize('NFKC'));
      const related = distance <= 50 && Math.min(name.length, placeName.length) >= 4 &&
        (name.includes(placeName) || placeName.includes(name));
      if (name !== placeName && !related) continue;
    }
    nearest = place;
    nearestDistance = distance;
  }
  return nearest;
}
