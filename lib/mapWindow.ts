export interface MapCenter {
  latitude: number;
  longitude: number;
  zoom: number;
  region?: {
    // 네이버 지도 SDK의 region 좌표는 중심이 아니라 남서쪽 모서리다.
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  };
}

interface Coordinate {
  latitude: number;
  longitude: number;
}

// 마커를 붙여 두는 창. 한 손가락으로 한 번 끌어 닿는 곳(화면의 약 0.7배)까지 미리 붙여, 끄는 동안 가장자리가 비지 않는다.
// 카메라가 멈출 때만 이 창을 갱신한다.
export const MAP_WINDOW_OVERSCAN = 2.5;
// 위험 정보와 추천 장소를 서버에서 받는 범위. 마커 창보다 좁게 두어 요청이 커지지 않게 한다.
export const MAP_QUERY_OVERSCAN = 1.5;

const METERS_PER_LATITUDE_DEGREE = 111_320;

function longitudeMetersPerDegree(latitude: number): number {
  return METERS_PER_LATITUDE_DEGREE * Math.cos((latitude * Math.PI) / 180);
}

export function mapRenderWindowRadius(center: MapCenter): number | null {
  const region = center.region;
  if (!region || region.latitudeDelta <= 0 || region.longitudeDelta <= 0) return null;

  const halfHeight = (region.latitudeDelta / 2) * METERS_PER_LATITUDE_DEGREE;
  const regionCenterLatitude = region.latitude + region.latitudeDelta / 2;
  const halfWidth =
    (region.longitudeDelta / 2) * longitudeMetersPerDegree(regionCenterLatitude);
  return Math.hypot(halfHeight, halfWidth) * MAP_QUERY_OVERSCAN;
}

export function mapRenderWindowContains(center?: MapCenter | null, overscan = MAP_WINDOW_OVERSCAN): (coordinate: Coordinate) => boolean {
  const region = center?.region;
  if (!region || region.latitudeDelta <= 0 || region.longitudeDelta <= 0) return () => true;

  // region.latitude/longitude는 남서쪽 모서리다. 이를 그대로 중심으로 쓰면
  // 실제 화면의 북쪽·동쪽 일부가 여유를 둔 창에서도 빠진다.
  const regionCenterLatitude = region.latitude + region.latitudeDelta / 2;
  const regionCenterLongitude = region.longitude + region.longitudeDelta / 2;
  const latitudeMargin = (region.latitudeDelta * overscan) / 2;
  const longitudeMargin = (region.longitudeDelta * overscan) / 2;
  return (coordinate) => (
    Math.abs(coordinate.latitude - regionCenterLatitude) <= latitudeMargin &&
    Math.abs(coordinate.longitude - regionCenterLongitude) <= longitudeMargin
  );
}

export function isInMapRenderWindow(coordinate: Coordinate, center?: MapCenter | null): boolean {
  return mapRenderWindowContains(center)(coordinate);
}
