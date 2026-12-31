import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { NaverMapMarkerOverlay, type NaverMapMarkerOverlayProps } from '@mj-studio/react-native-naver-map';
import { useReducedMotion } from 'react-native-reanimated';
import { supportsKakaoNaviFeature } from '@/modules/kakao-navi';

// 이미지가 준비되는 시점은 지도 마커만 안다. JS는 새로 생긴 마커인지만 알리고 재생은 네이티브가 한다(MAP-101).
const APPEAR = supportsKakaoNaviFeature('map_marker_appear') ? { duration: 180 } : undefined;

export interface MarkerAppearScope {
  shown: Set<string>;
  /** 지도를 잠시 내리는 동안에는 보이던 마커를 잊지 않아 돌아왔을 때 다시 재생하지 않는다. */
  keep: boolean;
}

export const MarkerAppearContext = createContext<MarkerAppearScope | null>(null);

/** 지도마다 하나. 지금 보이는 마커를 기억해 별 표시나 가격이 바뀌어 다시 만들어진 마커를 새 마커와 구분한다. */
export function useMarkerAppearScope(keep = false): MarkerAppearScope {
  const [scope] = useState<MarkerAppearScope>(() => ({ shown: new Set(), keep }));
  scope.keep = keep;
  return scope;
}

export function useMarkerAppear(id: string | undefined, selected: boolean) {
  const scope = useContext(MarkerAppearContext);
  const reduceMotion = useReducedMotion();
  const [isNew] = useState(() => !!scope && !!id && !scope.shown.has(id));
  useLayoutEffect(() => {
    if (!scope || !id) return;
    scope.shown.add(id);
    return () => { if (!scope.keep) scope.shown.delete(id); };
  }, [scope, id]);
  // 재생 중에 선택하면 속성이 빠지고, 네이티브는 바로 다 보인 상태로 끝낸다.
  return isNew && !selected && !reduceMotion ? APPEAR : undefined;
}

export function AppearingMarker({ appearId, selected = false, ...marker }: NaverMapMarkerOverlayProps & {
  appearId: string; selected?: boolean;
}) {
  return <NaverMapMarkerOverlay {...marker} appear={useMarkerAppear(appearId, selected)} />;
}
