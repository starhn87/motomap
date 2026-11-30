import { NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';

import PlaceMarkerTransition from '@/components/map/PlaceMarkerTransition';
import { GENERAL_MARKER_CIRCLE, GENERAL_MARKER_CIRCLE_FAV, GENERAL_MARKER_FAV } from '@/constants/markerImages';

interface Props {
  latitude: number;
  longitude: number;
  /** 선택 전 상태 — 원형(지름 30, 중앙 앵커). 핀은 선택된 마커에만 쓴다. */
  circle?: boolean;
  favorite?: boolean;
  onTap?: () => void;
}

// 일반 장소(검색·지도 탭) 임시 마커 — 카테고리 마커와 같은 스타일의 중립색.
// 검색 결과의 선택 핀은 원형 아래 끝을 유지하며 커지고, 단독 핀은 꼬리 끝이 좌표다.
export default function TempPlaceMarker({ latitude, longitude, circle, favorite, onTap }: Props) {
  const marker = { latitude, longitude, zIndex: 90, onTap };
  const pin = { ...marker, image: favorite ? GENERAL_MARKER_FAV : require('@/assets/images/markers/general.png'), width: 32, height: 37 };
  if (circle !== undefined) {
    return <PlaceMarkerTransition selected={!circle}
      circle={{ ...marker, image: favorite ? GENERAL_MARKER_CIRCLE_FAV : GENERAL_MARKER_CIRCLE,
        width: 30, height: 30, anchor: { x: 0.5, y: 0.5 } }}
      pin={pin} />;
  }
  return (
    <NaverMapMarkerOverlay
      {...pin}
      anchor={{ x: 0.5, y: 1 }}
    />
  );
}
