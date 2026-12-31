import { memo } from 'react';

import PlaceMarkerTransition from '@/components/map/PlaceMarkerTransition';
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
  return temporarilyClosed ? `${name} (임시 휴업)` : name;
}

const RegisteredPlaceMarkers = memo(function RegisteredPlaceMarkers({
  places,
  selectedPlaceId,
  swapFromPlaceId,
  morphOnMap,
  operationalStatuses,
  dark,
  onTap,
}: {
  places: Place[];
  selectedPlaceId: string | null;
  swapFromPlaceId?: string;
  morphOnMap?: boolean;
  operationalStatuses: Record<string, string>;
  dark: boolean;
  onTap: (place: Place) => void;
}) {
  return places
    .slice()
    // 거리순이 바뀌어도 기존 오버레이를 지도에서 떼었다 붙이지 않도록 순서를 고정한다.
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((place) => (
      <RegisteredPlaceMarker
        key={place.id}
        place={place}
        selected={place.id === selectedPlaceId}
        animateSelection={!swapFromPlaceId || (place.id !== selectedPlaceId && place.id !== swapFromPlaceId)}
        morphOnMap={morphOnMap}
        temporarilyClosed={operationalStatuses[place.id] === 'temporarily_closed'}
        dark={dark}
        onTap={onTap}
      />
    ));
});

// 선택 핀이 바뀌어도 나머지 네이티브 마커에는 새 props를 보내지 않는다.
const RegisteredPlaceMarker = memo(function RegisteredPlaceMarker({
  place,
  selected,
  animateSelection,
  morphOnMap,
  temporarilyClosed,
  dark,
  onTap,
}: {
  place: Place;
  selected: boolean;
  animateSelection: boolean;
  morphOnMap?: boolean;
  temporarilyClosed: boolean;
  dark: boolean;
  onTap: (place: Place) => void;
}) {
  const common = {
    latitude: place.latitude,
    longitude: place.longitude,
    globalZIndex: PLACE_MARKER_GLOBAL_Z_INDEX,
    isForceShowIcon: true,
    isHideCollidedSymbols: true,
  };
  const caption = { text: markerCaption(place.name, temporarilyClosed), textSize: 12, ...markerCaptionColors(dark, temporarilyClosed) };
  return <PlaceMarkerTransition appearId={place.id} selected={selected} animateSelection={animateSelection} morphOnMap={morphOnMap}
    circle={{ ...common, image: placeMarkerImage(place.category, { temporarilyClosed }), width: 30, height: 30,
      anchor: { x: 0.5, y: 0.5 }, zIndex: 10, isHideCollidedCaptions: true, caption: { ...caption, minZoom: 8 },
      onTap: () => onTap(place) }}
    pin={{ ...common, image: placeMarkerImage(place.category, { pin: true, temporarilyClosed }),
      width: 38, height: 44, zIndex: 100, caption }}
  />;
});

export default RegisteredPlaceMarkers;
