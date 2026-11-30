import { useEffect } from 'react';

import { useToggleFavorite, useToggleGeneralFavorite } from '@/hooks/useFavorites';
import { focusPlaceOnMap, focusPointOnMap } from '@/lib/mapFocus';
import { takePlaceLoginAction } from '@/lib/placeActionLogin';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/stores/useAuthStore';

function showFavoriteError(error: Error) {
  toast.error('즐겨찾기 처리에 실패했습니다.', error.message);
}

export default function ResumePlaceLoginAction() {
  const userId = useAuthStore((state) => state.user?.id);
  const { mutate: favorite } = useToggleFavorite();
  const { mutate: generalFavorite } = useToggleGeneralFavorite();

  useEffect(() => {
    if (!userId) return;
    const action = takePlaceLoginAction(userId);
    if (!action) return;

    if (action.kind === 'generalFavorite') {
      focusPointOnMap(action.place);
      generalFavorite({ place: action.place, on: true }, { onError: showFavoriteError });
    } else {
      focusPlaceOnMap(action.place.id, { place: action.place, placeChangeReport: action.kind === 'report' });
      if (action.kind === 'favorite') {
        favorite({ placeId: action.place.id, on: true }, { onError: showFavoriteError });
      }
    }
  }, [userId, favorite, generalFavorite]);

  return null;
}
