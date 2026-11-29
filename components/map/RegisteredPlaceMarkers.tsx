import { memo } from 'react';
import { NaverMapMarkerOverlay } from '@mj-studio/react-native-naver-map';

import { placeMarkerImage } from '@/constants/markerImages';
import type { Place } from '@/types';

// 네이버 기본 심벌(-100,000~100,000)보다 위, 내 위치(300,000)보다 아래다.
// 등록 장소 아이콘은 줌별 충돌 재판정에서도 숨지 않고 네이티브 POI를 가린다.
export const PLACE_MARKER_GLOBAL_Z_INDEX = 200_000;
export function markerCaptionColors(dark: boolean, temporarilyClosed = false) {
  const opacity = temporarilyClosed ? '85' : '';
  return {
    color: (dark ? '#F9FAFB' : '#111827') + opacity,
    haloColor: (dark ? '#111827' : '#FFFFFF') + opacity,
  };
}

export function markerCaption(name: string, temporarilyClosed: boolean): string {
  return temporarilyClosed ? `임시 휴업 · ${name}` : name;
}

const RegisteredPlaceMarkers = memo(function RegisteredPlaceMarkers({
  places,
  selectedPlaceId,
  operationalStatuses,
  dark,
  onTap,
}: {
  places: Place[];
  selectedPlaceId: string | null;
  operationalStatuses: Record<string, string>;
  dark: boolean;
  onTap: (place: Place) => void;
}) {
  return places
    .filter((place) => place.id !== selectedPlaceId)
    // 거리순이 바뀌어도 기존 오버레이를 지도에서 떼었다 붙이지 않도록 순서를 고정한다.
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((place) => (
      <RegisteredPlaceMarker
        key={place.id}
        place={place}
        temporarilyClosed={operationalStatuses[place.id] === 'temporarily_closed'}
        dark={dark}
        onTap={onTap}
      />
    ));
});

// 선택 핀이 바뀌어도 나머지 네이티브 마커에는 새 props를 보내지 않는다.
const RegisteredPlaceMarker = memo(function RegisteredPlaceMarker({
  place,
  temporarilyClosed,
  dark,
  onTap,
}: {
  place: Place;
  temporarilyClosed: boolean;
  dark: boolean;
  onTap: (place: Place) => void;
}) {
  return (
    <NaverMapMarkerOverlay
      latitude={place.latitude}
      longitude={place.longitude}
      image={placeMarkerImage(place.category, { temporarilyClosed })}
      width={30}
      height={30}
      anchor={{ x: 0.5, y: 0.5 }}
      globalZIndex={PLACE_MARKER_GLOBAL_Z_INDEX}
      zIndex={10}
      isForceShowIcon
      isHideCollidedSymbols
      isHideCollidedCaptions
      caption={{
        text: markerCaption(place.name, temporarilyClosed),
        textSize: 12,
        minZoom: 8,
        ...markerCaptionColors(dark, temporarilyClosed),
      }}
      onTap={() => onTap(place)}
    />
  );
});

export default RegisteredPlaceMarkers;
