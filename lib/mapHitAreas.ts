export interface MapHitArea {
  x: number;
  y: number;
  /** 지도에 그린 마커의 zIndex. 겹치면 큰 쪽이 위에 보인다. */
  zIndex: number;
}

export const MAP_HIT_SIZE = 44;
// 원형 마커 그림은 30pt지만 가장자리가 투명해, 흰 테두리까지의 반지름은 약 13pt다.
const MARKER_RADIUS = 13;

/** 누른 자리에 실제로 보이는 마커를 고른다. 아이콘 밖을 눌렀으면 가장 가까운 마커다. */
export function hitAreaAt<T extends MapHitArea>(areas: readonly T[], touch: { x: number; y: number }): T | undefined {
  const near = areas
    .filter(area => Math.abs(area.x - touch.x) <= MAP_HIT_SIZE / 2 && Math.abs(area.y - touch.y) <= MAP_HIT_SIZE / 2)
    .map(area => ({ area, distance: Math.hypot(area.x - touch.x, area.y - touch.y) }))
    .sort((a, b) => a.distance - b.distance);
  const onIcon = near.filter(item => item.distance <= MARKER_RADIUS).sort((a, b) => b.area.zIndex - a.area.zIndex);
  return (onIcon[0] ?? near[0])?.area;
}
