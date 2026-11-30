import { NaverMapMarkerOverlay, type NaverMapMarkerOverlayProps } from '@mj-studio/react-native-naver-map';

type Marker = NaverMapMarkerOverlayProps;

const PIN_ANCHOR = { x: 0.5, y: 1 };

// 같은 오버레이를 유지해 선택 순간 지도에서 원형과 핀을 겹쳐 갱신하지 않는다.
export default function PlaceMarkerTransition({ circle, pin, selected }: {
  circle: Marker;
  pin: Marker;
  selected: boolean;
}) {
  return <NaverMapMarkerOverlay {...(selected ? { ...pin, anchor: PIN_ANCHOR } : circle)} />;
}

// 지도 기본 POI는 SDK가 소유한다. 앱은 선택된 좌표의 핀만 추가한다.
export function SelectedPoiMarker({ marker }: { marker: Marker | null }) {
  if (!marker) return null;
  return <NaverMapMarkerOverlay {...marker} anchor={PIN_ANCHOR} />;
}
