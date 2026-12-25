import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { coordToAddress } from '@/lib/api/kakaoLocal';
import { fetchPlaceById } from '@/hooks/usePlace';
import { track } from '@/lib/analytics';
import { queryKeys } from '@/lib/queryKeys';
import type { Place } from '@/types';
import type { TempPlace } from '@/components/map/TempPlaceSheet';

// 지도 탭이 라우트 파라미터로 받는 진입 요청들을 소비한다.
// - focusPlaceId: 검색·푸시·내 리뷰에서 온 "이 장소를 선택·포커스"
//   (focusTs 로 같은 장소 연속 선택도 구분, focusReviewId 는 리뷰 강조)
// - kakao*: 검색의 일반 장소(카카오 로컬) — DB 에 없는 임시 목적지 핀
export function useMapDeepLinks({
  mapReady,
  isMapFocused,
  isMapPresented,
  onFollow,
  onSelectPlace,
  onSelectPoint,
  clearSelection,
  onInstantOpen,
}: {
  mapReady: boolean;
  /** 스택 아래에서 분리된 네이티브 지도에는 카메라 명령을 보내지 않는다 */
  isMapFocused: boolean;
  /** native-stack 전환이 끝나고 직전 지도 프레임이 실제로 노출된 상태 */
  isMapPresented: boolean;
  /** 안내 종료 직후 "내 위치 따라가기" 시작 — 지도 탭이 카메라 추적을 맡는다 */
  onFollow: () => void;
  /** DB 장소 포커스 — 지도 이동·시트 오픈까지 담당하는 기존 선택 핸들러 */
  onSelectPlace: (place: Place) => void;
  /** 카카오 일반 장소 포커스 — 바텀시트를 제외한 가시 지도 영역에 맞춘다 */
  onSelectPoint: (place: TempPlace) => void;
  /** 카카오 임시 핀을 띄우기 전 기존 장소 선택 해제 */
  clearSelection: () => void;
  /** 방금 보던 장소로 돌아온 요청 — 시트를 여는 움직임 없이 바로 보인다 */
  onInstantOpen: () => void;
}) {
  const queryClient = useQueryClient();
  const { focusPlaceId, focusTs, focusSource, focusInstant, focusReviewId, kakaoName, kakaoAddress, kakaoLat, kakaoLng, kakaoPhone, kakaoId, kakaoUrl, kakaoCategoryCode, kakaoCategoryName, generalPlaceId, followTs } =
    useLocalSearchParams<{
      focusPlaceId?: string;
      focusTs?: string;
      focusSource?: string;
      focusInstant?: string;
      focusReviewId?: string;
      kakaoName?: string;
      kakaoAddress?: string;
      kakaoLat?: string;
      kakaoLng?: string;
      kakaoPhone?: string;
      kakaoId?: string;
      kakaoUrl?: string;
      kakaoCategoryCode?: string;
      kakaoCategoryName?: string;
      generalPlaceId?: string;
      followTs?: string;
    }>();

  // 안내 종료 직후 "내 위치 따라가기" (lib/mapFocus.followMyLocationOnMap).
  // ⚠️ setLocationTrackingMode('Follow')를 쓰면 안 된다 — SDK 위치 오버레이가
  // 켜져 커스텀 내 위치 마커와 별개의 유령 마커가 뜬다(실기기 영상으로 확정).
  // 카메라 추적은 지도 탭(onFollow)이 커스텀 마커 체계 위에서 직접 한다.
  const handledFollowRef = useRef<string | null>(null);
  useEffect(() => {
    if (!followTs || !mapReady || !isMapFocused || !isMapPresented) return;
    if (handledFollowRef.current === followTs) return;
    handledFollowRef.current = followTs;
    onFollow();
  }, [followTs, mapReady, isMapFocused, isMapPresented, onFollow]);

  const [highlightReview, setHighlightReview] = useState<{
    id: string; key: string; kind: 'place' | 'general';
  } | null>(null);

  // 검색의 "일반 장소"(카카오 로컬) 선택 — DB 에 없는 임시 목적지
  const [tempPlace, setTempPlace] = useState<TempPlace | null>(null);
  const handledKakaoRef = useRef<string | null>(null);
  const movedKakaoRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!kakaoName || !kakaoLat || !kakaoLng || !isMapFocused) return;
    const presented = mapReady && isMapPresented;
    // 제보에서 보던 장소로 돌아오면 지도가 그대로라 전환을 기다리지 않고 시트부터 보인다.
    if (!presented && focusInstant !== '1') return;
    const key = `${kakaoName}-${focusTs ?? ''}`;
    if (presented && movedKakaoRef.current !== key) {
      movedKakaoRef.current = key;
      onSelectPoint({ name: kakaoName, address: kakaoAddress ?? '', latitude: Number(kakaoLat), longitude: Number(kakaoLng) });
    }
    if (handledKakaoRef.current === key) return;
    handledKakaoRef.current = key;
    const place: TempPlace = {
      name: kakaoName,
      address: kakaoAddress ?? '',
      latitude: Number(kakaoLat),
      longitude: Number(kakaoLng),
      phone: kakaoPhone || undefined,
      providerId: kakaoId || undefined,
      placeUrl: kakaoUrl || undefined,
      categoryGroupCode: kakaoCategoryCode || undefined,
      categoryName: kakaoCategoryName || undefined,
      generalPlaceId: generalPlaceId || undefined,
    };
    clearSelection();
    setHighlightReview(focusReviewId ? { id: focusReviewId, key, kind: 'general' } : null);
    if (focusInstant === '1') onInstantOpen();
    setTempPlace(place);
    // 주소 없이 오는 경우가 있다(미리보기의 기본 POI 탭) — 역지오코딩으로 채운다
    if (!place.address) {
      void coordToAddress(place.latitude, place.longitude).then((address) => {
        if (!address) return;
        setTempPlace((prev) =>
          prev && prev.name === place.name && prev.latitude === place.latitude
            ? { ...prev, address }
            : prev,
        );
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kakaoName, kakaoAddress, kakaoLat, kakaoLng, kakaoPhone, kakaoId, kakaoUrl, generalPlaceId, focusReviewId, focusTs, focusInstant, mapReady, isMapFocused, isMapPresented]);

  // 앱을 켠 공유 링크는 지도 라우트로 바로 들어온다. 켜진 앱의 링크는 focusPlaceOnMap 이 기록한다.
  const trackedLinkRef = useRef(false);
  useEffect(() => {
    if (focusSource !== 'share' || !focusPlaceId || trackedLinkRef.current) return;
    trackedLinkRef.current = true;
    track.placeViewed({ place_id: focusPlaceId, source: 'share' });
  }, [focusSource, focusPlaceId]);

  const handledFocusIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!focusPlaceId || !mapReady || !isMapFocused || !isMapPresented) return;
    const focusKey = `${focusPlaceId}-${focusTs ?? ''}`;
    if (handledFocusIdRef.current === focusKey) return;
    let cancelled = false;
    (async () => {
      // usePlace 와 같은 캐시 키 — 미리보기가 push 전에 심어 두면 왕복이 없다
      const place = await queryClient.ensureQueryData({
        queryKey: queryKeys.places.detail(focusPlaceId),
        queryFn: () => fetchPlaceById(focusPlaceId),
      });
      if (!cancelled) handledFocusIdRef.current = focusKey;
      if (place && !cancelled) {
        setTempPlace(null);
        setHighlightReview(focusReviewId ? { id: focusReviewId, key: focusKey, kind: 'place' } : null);
        onSelectPlace(place);
      }
    })().catch(() => {
      // 조회 실패는 삭제와 구분한다. 다음 포커스 복귀 때 다시 시도할 수 있다.
      if (!cancelled && handledFocusIdRef.current === focusKey) handledFocusIdRef.current = null;
    });
    return () => {
      cancelled = true;
    };
  }, [focusPlaceId, focusTs, focusReviewId, mapReady, isMapFocused, isMapPresented, onSelectPlace, queryClient]);

  return {
    tempPlace,
    setTempPlace,
    highlightReview,
    setHighlightReview,
  };
}
