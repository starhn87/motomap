import { router, type Href } from 'expo-router';

import type { GeneralPlaceInput } from '@/lib/api/generalPlaces';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Place } from '@/types';

type PlaceLoginAction =
  | { kind: 'favorite' | 'report'; place: Place }
  | { kind: 'generalFavorite'; place: GeneralPlaceInput };

let pending: {
  action: PlaceLoginAction;
  actor: string | null;
  unsubscribe: () => void;
} | null = null;

export function getPlaceLoginAction() {
  return pending?.action ?? null;
}

export function cancelPlaceLogin(action: PlaceLoginAction) {
  if (pending?.action !== action) return;
  pending.unsubscribe();
  pending = null;
}

export function openPlaceActionLogin(action: PlaceLoginAction) {
  if (pending || useAuthStore.getState().status !== 'signed_out') return;
  // 로그인·약관 전환 중 지도 Stack이 내려가도 같은 장소를 복원하도록 메모리에만 둔다.
  const unsubscribe = useAuthStore.subscribe(({ session }) => {
    if (pending?.action !== action) return;
    const actor = session?.user.id ?? null;
    if (!pending.actor) pending.actor = actor;
    else if (pending.actor !== actor) cancelPlaceLogin(action);
  });
  pending = { action, actor: null, unsubscribe };
  router.push('/place-action-login' as Href);
}

export function takePlaceLoginAction(actor: string) {
  if (!pending || pending.actor !== actor) return null;
  const { action } = pending;
  cancelPlaceLogin(action);
  return action;
}
