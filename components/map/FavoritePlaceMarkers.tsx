import PlaceMarkerTransition from '@/components/map/PlaceMarkerTransition';
import { GENERAL_MARKER_CIRCLE_FAV, GENERAL_MARKER_FAV, placeMarkerImage } from '@/constants/markerImages';
import {
  PLACE_MARKER_GLOBAL_Z_INDEX,
  markerCaption,
  markerCaptionColors,
} from '@/components/map/RegisteredPlaceMarkers';
import type { GeneralFavorite } from '@/lib/api/favorites';
import type { Place } from '@/types';

// 즐겨찾기 원형과 선택 핀을 같은 좌표에서 전환한다.
export default function FavoritePlaceMarkers({
  places,
  general,
  selectedPlaceId,
  swapFromPlaceId,
  morphOnMap,
  selectedGeneralId,
  operationalStatuses,
  dark,
  onTapPlace,
  onTapGeneral,
}: {
  places: Place[];
  general: GeneralFavorite[];
  selectedPlaceId: string | null;
  swapFromPlaceId?: string;
  morphOnMap?: boolean;
  selectedGeneralId: string | null;
  operationalStatuses: Record<string, string>;
  dark: boolean;
  onTapPlace: (place: Place) => void;
  onTapGeneral: (place: GeneralFavorite) => void;
}) {
  const common = {
    globalZIndex: PLACE_MARKER_GLOBAL_Z_INDEX,
    isForceShowIcon: true,
    isHideCollidedSymbols: true,
  };
  const circle = {
    ...common, width: 30, height: 30, zIndex: 50, isHideCollidedCaptions: true,
    anchor: { x: 0.5, y: 0.5 },
  };
  const pin = { ...common, width: 38, height: 44, zIndex: 100 };
  return (
    <>
      {/* 즐겨찾기는 높은 우선순위로 겹친 일반 마커보다 먼저 보인다. */}
      {places.map((place) => {
        const temporarilyClosed = operationalStatuses[place.id] === 'temporarily_closed';
        const coordinate = { latitude: place.latitude, longitude: place.longitude };
        const markerStyle = { favorite: true, temporarilyClosed };
        const caption = { ...markerCaptionColors(dark, temporarilyClosed),
          text: markerCaption(place.name, temporarilyClosed), textSize: 12 };
        return (
          <PlaceMarkerTransition
            key={place.id}
            appearId={place.id}
            selected={place.id === selectedPlaceId}
            animateSelection={!swapFromPlaceId || (place.id !== selectedPlaceId && place.id !== swapFromPlaceId)}
            morphOnMap={morphOnMap}
            circle={{ ...coordinate, ...circle, image: placeMarkerImage(place.category, markerStyle),
              caption: { ...caption, textSize: 13, minZoom: 8 }, onTap: () => onTapPlace(place) }}
            pin={{ ...coordinate, ...pin, image: placeMarkerImage(place.category, { ...markerStyle, pin: true }), caption }}
          />
        );
      })}
      {/* 등록되지 않은 일반 장소 즐겨찾기 — 카테고리가 없어 색으로 구분되지
          않는다(중립 회색 + 별). 탭하면 등록 장소 대신 임시 카드가 뜬다. */}
      {general.map((place) => {
        const coordinate = { latitude: place.latitude, longitude: place.longitude };
        const caption = { ...markerCaptionColors(dark), text: place.name, textSize: 13 };
        return (
          <PlaceMarkerTransition
            key={`fav-general-${place.id}`}
            appearId={`fav-general-${place.id}`}
            selected={place.id === selectedGeneralId}
            circle={{ ...coordinate, ...circle, image: GENERAL_MARKER_CIRCLE_FAV,
              caption: { ...caption, minZoom: 8 }, onTap: () => onTapGeneral(place) }}
            pin={{ ...coordinate, image: GENERAL_MARKER_FAV, width: 38, height: 44, zIndex: 100, caption }}
          />
        );
      })}
    </>
  );
}
