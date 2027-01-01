import Ionicons from '@expo/vector-icons/Ionicons';
import CloseIcon from '@/components/ui/CloseIcon';
import GlassButton from '@/components/ui/GlassButton';
import GlassSurface from '@/components/ui/GlassSurface';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text, TextInput } from '@/components/ui/AppText';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import AndroidSearchBar, { androidSearchInputStyle } from '@/components/search/AndroidSearchBar';
import SearchPlaceIcon from '@/components/search/SearchPlaceIcon';
import Collapsible from '@/components/ui/Collapsible';
import type { RecentRemoval } from '@/hooks/useRecentTargets';
import MapPickerModal from '@/components/map/MapPickerModal';
import GuideLookupSheet, { GUIDE_LOOKUP_ORIENTATIONS } from '@/components/navigation/GuideLookupSheet';
import { favoriteMatcher, favoritesFirst, mergeFavoriteCandidates, isFavoritePoint } from '@/lib/favoriteMatching';
import { CATEGORIES } from '@/constants/categories';
import { useMyPlacesStore, type MyPlaceSlot } from '@/stores/useMyPlacesStore';
import { DialogCard } from '@/components/ui/DialogHost';
import type { AppDialog } from '@/lib/dialog';
import { createMyPlaceConfirmation } from '@/lib/myPlaceConfirmation';
import { useAuthStore } from '@/stores/useAuthStore';
import { useFavoritePlaces } from '@/hooks/useFavorites';
import { searchKakaoLocal, type KakaoLocalResult } from '@/lib/api/kakaoLocal';
import { haversine } from '@/lib/distance';
import { formatMeters } from '@/lib/api/directions';
import type { GuideShortcut } from '@/lib/guideSession';
import { externalPlaceAttribution, externalPlaceCounts, externalPlaceSource } from '@/lib/api/externalPlaces';
import { getSearchAnchor } from '@/hooks/useSearchAnchor';
import { searchUnifiedPlaces } from '@/lib/api/search';
import type { NavTarget } from '@/lib/navigation';
import type { Place } from '@/types';
import { useVoiceSearch } from '@/hooks/useVoiceSearch';
import { providerLocationAllowed } from '@/stores/useLocationPrivacyStore';
import { PostHogMaskView } from 'posthog-react-native';

import { createAnalyticsId, track } from '@/lib/analytics';
import { ensureGeneralPlace } from '@/lib/api/generalPlaces';
import { addRecentSearch } from '@/lib/recentSearches';

/** 길찾기 지점 — 좌표 있는 목적지 또는 '현재 위치' */
export type Point = NavTarget | 'current';

// 검색 화면과 같은 재료: 등록 장소(카테고리 구분)를 앞에, 카카오 일반 장소를
// 뒤에 — 이미 등록된 곳은 일반 목록에서 뺀다.
type ResultItem = { kind: 'place'; place: Place } | { kind: 'kakao'; k: KakaoLocalResult };

// 리플레이에서 가릴지를 조건으로 가르는 래퍼. PostHogMaskView 는 무조건 가리므로
// 그대로 쓸 수 없고, 레이아웃이 깨지지 않게 flex 를 이어준다.
function Mask({ masked, children }: { masked: boolean; children: React.ReactNode }) {
  if (!masked) return <>{children}</>;
  return <PostHogMaskView style={{ flex: 1 }}>{children}</PostHogMaskView>;
}

// 지점을 고르는 모달. 입력 전에는 현재 위치·집·회사·최근 검색을 보여주고,
// 입력하면 등록 장소 + 카카오 로컬 검색 결과로 바뀐다. 길찾기·미리보기의
// 지점 선택과 집/회사 '설정'(검색·설정 화면)이 함께 쓴다.
export default function PointSearchModal({
  visible,
  allowCurrent,
  allowSaved = false,
  recents = [],
  title,
  onClose,
  onSelect,
  confirmSlot,
  draftKey,
  guideShortcut,
  guideSearchCenter,
  guideCanAddVia,
  guideActionColor,
  guideLandscape,
  guideInline,
  guideChoosing,
  onDismiss,
  recentRemoval,
}: {
  visible: boolean;
  allowCurrent: boolean;
  /** 집·회사·최근 검색 제안을 보여줄지 (집/회사 '설정' 모달에서는 숨김) */
  allowSaved?: boolean;
  recents?: (NavTarget & { address?: string })[];
  title?: string;
  onClose: () => void;
  onSelect: (point: Point, address?: string, via?: boolean) => void;
  /** 집·회사 설정에만 확인을 요구한다. 일반 출발/도착 선택에는 적용하지 않는다. */
  confirmSlot?: MyPlaceSlot | null;
  /** 지정한 길찾기 행의 입력만 이 모달 인스턴스 안에 보관한다. 영구 저장하지 않는다. */
  draftKey?: string;
  guideShortcut?: GuideShortcut;
  guideSearchCenter?: { latitude: number; longitude: number } | null;
  guideCanAddVia?: boolean;
  guideActionColor?: string;
  guideLandscape?: boolean;
  guideInline?: boolean;
  /** 검색어를 적었거나 지도·음성·확인창으로 지점을 고르는 중인지 알려 준다. */
  guideChoosing?: RefObject<boolean>;
  onDismiss?: () => void;
  recentRemoval?: RecentRemoval;
}) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isAndroid = Platform.OS === 'android';
  const overlay = guideLandscape !== undefined;
  const fuel = guideShortcut === 'fuel';
  const fuelLatitude = fuel ? guideSearchCenter?.latitude : undefined;
  const fuelLongitude = fuel ? guideSearchCenter?.longitude : undefined;
  const { top } = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const myPlacesEnabled = useMyPlacesStore((s) => s.enabled);
  const myPlaces = useMyPlacesStore((s) => s.places);
  const [query, setQuery] = useState('');
  const draftQueries = useRef(new Map<string, string>());
  // iOS의 일반 지점 검색은 지도를 이 모달 안의 층으로 띄운다. 모달이 하나라 고른 뒤 함께 닫혀도
  // 검은 화면이 남지 않고, 검색 목록이 다시 보이지 않는다(SEARCH-043).
  const mapLayer = !isAndroid && !overlay;
  const pickingRef = useRef(false);
  // Android는 지도와 이 창이 따로 내려가 고른 뒤 검색 목록이 비친다. 고른 순간 지도 아래에서 목록을 비운다.
  const [pickedOnMap, setPickedOnMap] = useState(false);
  // 길안내 위의 시트는 지도가 따로 모달이다. 고른 지점은 지도 모달이 완전히 내려간 뒤에 넘긴다. iOS에서 두 모달이
  // 함께 닫히는 도중 다음 화면으로 넘어가면 검은 화면이 남는다. onDismiss가 오지 않아도 잃지 않게 타이머로 받친다.
  const pendingMapPick = useRef<(() => void) | null>(null);
  const finishMapPick = () => {
    const pick = pendingMapPick.current;
    pendingMapPick.current = null;
    pick?.();
  };
  const [selectionConfirmation, setSelectionConfirmation] = useState<AppDialog | null>(null);
  const selectPoint = (selected: Point, address?: string) => {
    // 어디서 골랐든 이미 아는 주소를 지점에 실어 도착 카드까지 가져간다.
    const point = selected === 'current' || !address ? selected : { ...selected, address };
    if (guideCanAddVia !== undefined && point !== 'current') {
      Keyboard.dismiss();
      const apply = (via: boolean) => {
        setSelectionConfirmation(null);
        onSelect(point, address, via);
      };
      setSelectionConfirmation({
        title: point.name,
        message: guideCanAddVia ? address : '현재 경로에는 경유지를 더 추가할 수 없어요.',
        maskMessage: true,
        buttons: [
          { text: '경유지로', disabled: !guideCanAddVia, onPress: () => apply(true) },
          { text: '도착지로', onPress: () => apply(false) },
          { text: '취소', style: 'cancel', onPress: () => setSelectionConfirmation(null) },
        ],
      });
      return;
    }
    if (!confirmSlot || point === 'current') {
      onSelect(point, address);
      return;
    }
    const owner = user?.id;
    if (!owner) return;
    Keyboard.dismiss();
    setSelectionConfirmation(createMyPlaceConfirmation(
      confirmSlot,
      { ...point, address: address ?? '' },
      () => {
        setSelectionConfirmation(null);
        if (useAuthStore.getState().user?.id === owner) onSelect(point, address);
      },
      () => setSelectionConfirmation(null),
    ));
  };
  const closeConfirmation = () => {
    selectionConfirmation?.buttons.find((button) => button.style === 'cancel')?.onPress?.();
  };
  const [results, setResults] = useState<ResultItem[]>([]);
  // 목록은 새 응답이 올 때까지 이전 결과를 남겨 둔다. 지도에는 지금 검색어의 결과만 넘긴다.
  const [resultsQuery, setResultsQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchIssue, setSearchIssue] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestAbort = useRef<AbortController | null>(null);
  const requestSequence = useRef(0);
  const activeSearch = useRef<{ query: string; id: string } | null>(null);

  const getSearchSession = (text: string) => {
    const normalized = text.trim();
    if (activeSearch.current?.query !== normalized) {
      activeSearch.current = { query: normalized, id: createAnalyticsId('search') };
    }
    return activeSearch.current;
  };

  // 즐겨찾기에서 고르기 — 별 버튼으로 켜면 제안 자리에 즐겨찾기 목록이 뜬다.
  // 지도 탭과 같은 쿼리 키라 이미 받아둔 목록이 있으면 즉시 보인다.
  const user = useAuthStore((s) => s.user);
  const [showFavList, setShowFavList] = useState(false);
  const [mapPicking, setMapPicking] = useState(false);
  const { data: favorites } = useFavoritePlaces(visible && allowSaved);
  // 등록 장소와 일반 장소를 함께 보여준다. 일반 즐겨찾기는 모양이 카카오 결과와
  // 같아서(이름·주소·좌표·전화) 그 행을 그대로 재사용한다.
  const favItems = useMemo<ResultItem[]>(
    () => [
      ...(favorites?.places ?? []).map((place) => ({ kind: 'place' as const, place })),
      ...(favorites?.general ?? []).map((f) => ({
        kind: 'kakao' as const,
        k: {
          placeName: f.name,
          address: f.address,
          roadAddress: f.address,
          latitude: f.latitude,
          longitude: f.longitude,
          phone: f.phone ?? '',
          providerId: f.providerId,
          placeUrl: f.placeUrl,
          generalPlaceId: f.generalPlaceId,
        },
      })),
    ],
    [favorites],
  );
  const canShowFav = allowSaved && favItems.length > 0;
  const hasQuickActions = allowCurrent || canShowFav
    || (allowSaved && myPlacesEnabled && !!(myPlaces.home || myPlaces.work));
  const isFavorite = favoriteMatcher(favorites);
  const candidates = mergeFavoriteCandidates({ places: results.flatMap(item => item.kind === 'place' ? [item.place] : []),
    kakaoOnly: results.flatMap(item => item.kind === 'kakao' ? [item.k] : []) }, favorites, query);
  const rankedResults = fuel ? results : favoritesFirst<ResultItem>([...candidates.places.map(place => ({ kind: 'place' as const, place })),
    ...candidates.kakaoOnly.map(k => ({ kind: 'kakao' as const, k }))], isFavorite, item => item.kind === 'place');

  const handleChange = (text: string) => {
    if (visible && draftKey && allowSaved && !confirmSlot) draftQueries.current.set(draftKey, text);
    setQuery(text);
    setSearchIssue(null);
    const sequence = ++requestSequence.current;
    requestAbort.current?.abort();
    const keyword = text.trim() || (fuel ? '주유소' : '');
    if (keyword) setShowFavList(false); // 검색을 시작하면 즐겨찾기 목록은 접는다
    if (debounce.current) clearTimeout(debounce.current);
    if (!keyword) {
      setResults([]);
      setSearching(false);
      activeSearch.current = null;
      return;
    }
    if (fuel) {
      setResults([]);
      activeSearch.current = null;
      if (!guideSearchCenter || !providerLocationAllowed('kakao')) {
        setSearching(false);
        setSearchIssue(guideSearchCenter ? '위치정보 이용 상태를 확인해 주세요.' : '현재 위치를 확인하고 있어요.');
        return;
      }
      setSearching(true);
    }
    debounce.current = setTimeout(async () => {
      setSearching(true);
      const controller = new AbortController();
      requestAbort.current = controller;
      try {
        if (fuel && guideSearchCenter) {
          if (!providerLocationAllowed('kakao')) {
            setSearchIssue('위치정보 이용 상태를 확인해 주세요.');
            return;
          }
          const stations = await searchKakaoLocal(keyword, guideSearchCenter, {
            signal: controller.signal, categoryGroupCode: 'OL7', radius: 5000, sort: 'distance',
          });
          if (sequence !== requestSequence.current || !providerLocationAllowed('kakao')) return;
          setResults(stations.filter(station => !(/충전소|LPG/i.test(station.placeName) && !/주유소/.test(station.placeName)) &&
            haversine(guideSearchCenter, station) <= 5000).map(k => ({ kind: 'kakao', k })));
          return;
        }
        const session = getSearchSession(text);
        // 지금 보는 지도(없으면 내 위치) 주변 우선 — 통합 검색과 같은 기준
        const near = guideShortcut ? guideSearchCenter ?? undefined : getSearchAnchor().near;
        const unified = await searchUnifiedPlaces(text, near, {
          signal: controller.signal,
        });
        const places = unified.places;
        const kakaoOnly = unified.kakaoOnly;
        if (sequence !== requestSequence.current) return;
        setResultsQuery(text);
        setResults([
          ...places.map((place) => ({ kind: 'place' as const, place })),
          ...kakaoOnly.map((k) => ({ kind: 'kakao' as const, k })),
        ]);
        if (unified.failedSources?.some((source) => source !== 'ridingGuides')) {
          setSearchIssue(places.length || kakaoOnly.length ? '일부 결과를 불러오지 못했어요.' : '검색 결과를 불러오지 못했어요.');
          return;
        }
        const isMyPlaceSetup = !allowSaved;
        track.searchResultsViewed({
          search_id: session.id,
          source: 'point_modal',
          query: isMyPlaceSetup ? undefined : session.query,
          registered_count: places.length,
          ...externalPlaceCounts(kakaoOnly),
          course_count: 0,
          scope: near ? 'near' : 'all',
        });
        if (places.length === 0) {
          track.searchNoResults({
            search_id: session.id,
            source: 'point_modal',
            query: isMyPlaceSetup ? undefined : session.query,
            ...externalPlaceCounts(kakaoOnly),
          });
        }
      } catch {
        if (controller.signal.aborted) return;
        if (sequence === requestSequence.current) {
          setResults([]);
          setSearchIssue('검색 결과를 불러오지 못했어요.');
        }
      } finally {
        if (sequence === requestSequence.current) setSearching(false);
      }
    }, 300);
  };

  const selectSearchResult = async (item: ResultItem, rank: number) => {
    const selectionSequence = requestSequence.current;
    const session = activeSearch.current;
    if (session) {
      track.searchResultSelected({
        search_id: session.id,
        result_type: item.kind === 'place' ? 'registered' : externalPlaceSource(item.k),
        rank,
        source: 'point_modal',
      });
    }
    if (item.kind === 'place') {
      if (overlay) void addRecentSearch({ type: 'place', place: item.place });
      selectPoint(
        {
          name: item.place.name,
          latitude: item.place.latitude,
          longitude: item.place.longitude,
          placeId: item.place.id,
        },
        item.place.address,
      );
    } else {
      let generalPlaceId = item.k.generalPlaceId;
      if (!generalPlaceId && user && allowSaved && !fuel && guideCanAddVia === undefined) {
        try {
          generalPlaceId = (
            await ensureGeneralPlace({
              name: item.k.placeName,
              address: item.k.roadAddress || item.k.address,
              latitude: item.k.latitude,
              longitude: item.k.longitude,
              phone: item.k.phone || undefined,
              providerId: item.k.providerId,
              placeUrl: item.k.placeUrl,
            })
          ).id;
        } catch {
          // 장소 연결 실패가 지점 선택 자체를 막으면 안 된다.
        }
      }
      // 저장용 장소 연결을 기다리는 동안 다른 필드를 열었다면 이전 선택을 적용하지 않는다.
      if (selectionSequence !== requestSequence.current) return;
      if (overlay) void addRecentSearch({
        type: 'kakao', name: item.k.placeName, address: item.k.roadAddress || item.k.address,
        latitude: item.k.latitude, longitude: item.k.longitude, generalPlaceId,
        providerId: item.k.providerId, placeUrl: item.k.placeUrl, source: item.k.source,
      });
      selectPoint(
        {
          name: item.k.placeName,
          latitude: item.k.latitude,
          longitude: item.k.longitude,
          generalPlaceId,
        },
        item.k.roadAddress || item.k.address,
      );
    }
  };

  // 음성 검색 — 인식된 말을 그대로 검색어로 태운다(디바운스·결과 처리는 동일)
  const { listening, toggle: toggleVoice, stop: stopVoice } = useVoiceSearch((text, isFinal) => {
    if (!visible) return;
    handleChange(text);
    // allowSaved 가 false 인 유일한 경우가 집·회사 설정이다(호출부 3곳 확인:
    // search·directions·navi). 민감 장소라 검색어는 계측에 싣지 않는다.
    const isMyPlaceSetup = !allowSaved;
    if (isFinal && text.trim()) {
      const session = getSearchSession(text);
      track.searchSubmitted({
        search_id: session.id,
        method: 'voice',
        source: 'point_modal',
        query: isMyPlaceSetup ? undefined : text.trim(),
      });
    }
  }, overlay || guideShortcut === 'voice' ? setSearchIssue : undefined);

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    requestAbort.current?.abort();
    requestSequence.current += 1;
    stopVoice();
    if (overlay && !visible) return;
    setSelectionConfirmation(null);
    pickingRef.current = false;
    if (visible) setPickedOnMap(false);
    // 지도에서 고르고 닫는 중이면 지도를 띄운 채 함께 내려간다.
    if (visible || overlay) setMapPicking(false);
    setResults([]);
    setResultsQuery('');
    setShowFavList(false);
    setSearching(false);
    setSearchIssue(null);
    activeSearch.current = null;
    // 결과는 다시 조회해 현재 검색 기준점과 공급자 상태를 반영한다.
    const draft = visible && allowSaved && !confirmSlot && draftKey
      ? draftQueries.current.get(draftKey) ?? ''
      : '';
    if (visible || !fuel) handleChange(fuel ? '' : draft);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
      requestAbort.current?.abort();
      requestSequence.current += 1;
    };
    // 입력마다 effect를 재실행하면 타이핑을 지우므로 열림·대상 변경에만 복원한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, draftKey, allowSaved, confirmSlot, guideShortcut, fuelLatitude, fuelLongitude]);

  useEffect(() => {
    if (guideChoosing) guideChoosing.current = !!query.trim() || listening || mapPicking ||
      !!selectionConfirmation || !!pendingMapPick.current;
  }, [guideChoosing, query, listening, mapPicking, selectionConfirmation]);

  useEffect(() => () => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, [visible]);

  const focusAndroidInput = () => {
    // Android Modal의 onShow 직후에는 창이 IME 포커스를 얻기 전일 수 있다.
    focusTimer.current = setTimeout(() => {
      focusTimer.current = null;
      inputRef.current?.focus();
    }, 240);
  };

  const handleShow = () => {
    if (guideShortcut === 'voice') {
      void toggleVoice().catch(() => {
        stopVoice();
        setSearchIssue('음성 검색을 시작하지 못했어요.');
      });
    } else if (overlay && !fuel) {
      inputRef.current?.focus();
    } else if (isAndroid && !fuel) {
      focusAndroidInput();
    }
  };

  const searchLabel = overlay ? '도착지 입력' : title ? `${title}: 장소, 주소 검색` : '장소, 주소 검색';
  const input = (
    <TextInput
      ref={inputRef}
      value={query}
      onChangeText={handleChange}
      placeholder={listening ? '듣고 있어요…' : searchLabel}
      placeholderTextColor={listening ? colors.tint : colors.textSecondary}
      accessibilityLabel={searchLabel}
      autoFocus={!overlay && !isAndroid && !fuel && guideShortcut !== 'voice'}
      disableFullscreenUI={isAndroid && overlay}
      returnKeyType={overlay ? 'search' : undefined}
      style={[isAndroid ? androidSearchInputStyle : styles.searchInput, { color: colors.text }]}
    />
  );
  const searchProgress = searching && (
    <ActivityIndicator size="small" color={colors.textSecondary} accessibilityLabel="검색 중" />
  );
  // 인식 중에는 다음 음성 결과가 입력을 덮어쓰므로 지우기 버튼을 숨긴다.
  const canClearQuery = query.length > 0 && !listening;
  const clearQuery = () => handleChange('');

  const content = (
      <View style={[styles.modal, { backgroundColor: colors.background, paddingTop: overlay ? 0 : isAndroid ? top : 60 }]}>
        <View style={{ flex: 1, opacity: pickedOnMap ? 0 : 1 }} accessibilityElementsHidden={!!selectionConfirmation}
          importantForAccessibility={selectionConfirmation ? 'no-hide-descendants' : 'auto'}>
        {isAndroid ? (
          <AndroidSearchBar backLabel="지점 검색 취소" onBack={onClose}
            onClear={canClearQuery ? clearQuery : undefined} onVoice={toggleVoice} listening={listening}>
            {input}
            {searchProgress}
          </AndroidSearchBar>
        ) : (
          <View style={styles.modalHeader}>
            <GlassSurface style={styles.searchBox}>
              <Ionicons name="search" size={16} color={colors.textSecondary} />
              {input}
              {searchProgress}
              {canClearQuery && (
                <Pressable
                  accessibilityLabel="검색어 지우기"
                  accessibilityRole="button"
                  onPress={clearQuery}
                  style={styles.iconButton}>
                  <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                </Pressable>
              )}
              <Pressable
                accessibilityLabel={listening ? '음성 검색 중지' : '음성 검색'}
                accessibilityRole="button"
                accessibilityState={{ selected: listening }}
                onPress={toggleVoice}
                style={[styles.iconButton, styles.iconButtonEnd]}>
                <Ionicons
                  name={listening ? 'mic' : 'mic-outline'}
                  size={18}
                  color={listening ? colors.tint : colors.textSecondary}
                />
              </Pressable>
            </GlassSurface>
            <GlassButton
              accessibilityRole="button"
              accessibilityLabel="지점 검색 닫기"
              onPress={onClose}
              onAccessibilityTap={overlay ? onClose : undefined}
              style={styles.modalCloseButton}>
              <CloseIcon size={22} color={colors.text} />
            </GlassButton>
          </View>
        )}

        {/* 집·회사를 정하는 중이면 결과 목록에 사는 곳 주소가 그대로 뜬다.
            리플레이는 화면을 통째로 찍으므로 목록째 가린다. */}
        {allowSaved && !fuel && (
          <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); stopVoice(); setMapPicking(true); }}
            style={[styles.resultRow, { borderBottomColor: colors.border }]}>
            <Ionicons name="map-outline" size={20} color={colors.tint} />
            <Text style={[styles.resultName, { color: colors.text }]}>지도에서 선택</Text>
          </Pressable>
        )}
        <Mask masked={!allowSaved}>
        <FlatList
          data={showFavList ? favItems : rankedResults}
          keyExtractor={(item, i) =>
            item.kind === 'place' ? `place-${item.place.id}` : `kakao-${item.k.generalPlaceId ?? item.k.providerId ?? `${item.k.latitude}:${item.k.longitude}:${item.k.placeName}`}`
          }
          keyboardShouldPersistTaps={confirmSlot ? 'always' : 'handled'}
          // 키보드에 가린 아래 결과도 스크롤로 닿게 하고(iOS 인셋), 끌면 키보드를 내린다.
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="on-drag"
          ListEmptyComponent={fuel && !searching && !searchIssue ? (
            <Text style={[styles.searchIssue, { color: colors.textSecondary }]}>5km 안에서 주유소를 찾지 못했어요.</Text>
          ) : null}
          ListHeaderComponent={
            fuel ? (
              <View style={styles.searchIssue}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>{title}</Text>
                <Text style={{ color: colors.textSecondary }}>{searchIssue ?? '현재 위치에서 가까운 순서 | 직선거리'}</Text>
                {searchIssue && guideSearchCenter && (
                  <Pressable accessibilityRole="button" onPress={() => handleChange(query)} style={styles.searchRetry}>
                    <Text style={{ color: colors.tint, fontWeight: '700' }}>다시 시도</Text>
                  </Pressable>
                )}
              </View>
            ) : searchIssue ? (
              <View style={[styles.searchIssue, styles.searchIssueRow]}>
                <Text style={{ flex: 1, color: colors.textSecondary }}>{searchIssue}</Text>
                {!!query.trim() && (
                  <Pressable accessibilityRole="button" onPress={() => handleChange(query)} style={styles.searchRetry}>
                    <Text style={{ color: colors.tint, fontWeight: '700' }}>다시 시도</Text>
                  </Pressable>
                )}
              </View>
            ) : query.trim() ? null : (
              <>
                {/* 바로가기 한 줄 — 현재 위치·집·회사·즐겨찾기.
                    앞의 셋은 누르면 바로 선택되고, 즐겨찾기만 목록을 편다. */}
                {(!isAndroid || hasQuickActions) && <View style={[styles.quickRow, { borderBottomColor: colors.border }]}>
                  {allowCurrent && (
                    <Pressable
                      accessibilityRole="button"
                      style={styles.quickItem}
                      onPress={() => selectPoint('current')}>
                      <View style={[styles.quickIcon, { backgroundColor: colors.surfaceMuted }]}>
                        <Ionicons name="locate" size={20} color={colors.tint} />
                      </View>
                      <Text style={[styles.quickLabel, { color: colors.text }]}>현위치</Text>
                    </Pressable>
                  )}
                  {allowSaved && myPlacesEnabled &&
                    (
                      [
                        ['home', 'home', '집'],
                        ['work', 'business', '회사'],
                      ] as const
                    ).map(([slot, icon, label]) => {
                      const saved = myPlaces[slot];
                      if (!saved) return null;
                      return (
                        <Pressable
                          key={slot}
                          accessibilityRole="button"
                          style={styles.quickItem}
                          onPress={() =>
                            selectPoint(
                              {
                                name: saved.name,
                                latitude: saved.latitude,
                                longitude: saved.longitude,
                              },
                              saved.address,
                            )
                          }>
                          <View style={[styles.quickIcon, { backgroundColor: colors.surfaceMuted }]}>
                            <Ionicons name={icon} size={20} color={colors.tint} />
                          </View>
                          {/* 장소명은 민감 정보라 라벨만 보여준다 */}
                          <Text style={[styles.quickLabel, { color: colors.text }]}>{label}</Text>
                        </Pressable>
                      );
                    })}
                  {canShowFav && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: showFavList }}
                      style={styles.quickItem}
                      onPress={() => setShowFavList((v) => !v)}>
                      <View
                        style={[
                          styles.quickIcon,
                          { backgroundColor: showFavList ? '#FACC15' : colors.surfaceMuted },
                        ]}>
                        <Ionicons
                          name={showFavList ? 'star' : 'star-outline'}
                          size={20}
                          color={showFavList ? '#FFFFFF' : colors.tint}
                        />
                      </View>
                      <Text style={[styles.quickLabel, { color: colors.text }]}>즐겨찾기</Text>
                    </Pressable>
                  )}
                </View>}
                {allowSaved &&
                  !showFavList &&
                  recents.map((r) => (
                    <Collapsible key={`${r.name}-${r.longitude}-${r.latitude}`} open={!recentRemoval?.isRemoving(r)}
                      onClosed={() => recentRemoval?.drop(r)}>
                    <View style={[styles.recentRow, { borderBottomColor: colors.border }]}>
                    <Pressable accessibilityRole="button" onPress={() => selectPoint(r, r.address)}
                      style={[styles.resultRow, styles.recentTarget, !!recentRemoval && styles.recentTargetRemovable]}>
                      <SearchPlaceIcon point={r} favorite={isFavoritePoint(r, favorites)} size={16}
                        fallback={<Ionicons name="time-outline" size={16} color={colors.textSecondary} />} />
                      <View style={styles.resultTexts}>
                        <Text
                          style={[styles.resultName, { color: colors.text }]}
                          numberOfLines={1}>
                          {r.name}
                        </Text>
                        {!!r.address && (
                          <Text
                            style={[styles.resultAddress, { color: colors.textSecondary }]}
                            numberOfLines={1}>
                            {r.address}
                          </Text>
                        )}
                      </View>
                    </Pressable>
                    {recentRemoval && <Pressable accessibilityRole="button" accessibilityLabel={`${r.name} 삭제`}
                      style={({ pressed }) => [styles.recentRemove, { opacity: pressed ? 0.7 : 1 }]} onPress={() => recentRemoval.remove(r)}>
                      <CloseIcon size={15} color={colors.textSecondary} />
                    </Pressable>}
                    </View>
                    </Collapsible>
                  ))}
              </>
            )
          }
          ListFooterComponent={
            !showFavList && results.some((r) => r.kind === 'kakao') ? (
              <Text style={[styles.kakaoAttribution, { color: colors.textSecondary }]}>
                {externalPlaceAttribution(results.flatMap((r) => r.kind === 'kakao' ? [r.k] : []))}
              </Text>
            ) : null
          }
          renderItem={({ item, index }) => (
            item.kind === 'place' ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void selectSearchResult(item, index)}
                style={[styles.resultRow, { borderBottomColor: colors.border }]}>
                <SearchPlaceIcon point={item.place} category={item.place.category} favorite={isFavorite(item)} size={16} />
                <View style={styles.resultTexts}>
                  <Text style={[styles.resultName, { color: colors.text }]} numberOfLines={1}>
                    {item.place.name}
                  </Text>
                  {!!item.place.address && (
                    <Text
                      style={[styles.resultAddress, { color: colors.textSecondary }]}
                      numberOfLines={1}>
                      {item.place.address}
                    </Text>
                  )}
                </View>
                <Text style={[styles.resultBadge, { color: CATEGORIES[item.place.category].color }]}>
                  {isFavorite(item) ? '즐겨찾기 ' : ''}{CATEGORIES[item.place.category].label}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => void selectSearchResult(item, index)}
                style={[styles.resultRow, { borderBottomColor: colors.border }]}>
                <SearchPlaceIcon point={item.k} favorite={isFavorite(item)} size={16} />
                <View style={styles.resultTexts}>
                  <Text style={[styles.resultName, { color: colors.text }]} numberOfLines={1}>
                    {item.k.placeName}
                  </Text>
                  <Text
                    style={[styles.resultAddress, { color: colors.textSecondary }]}
                    numberOfLines={1}>
                    {item.k.roadAddress || item.k.address}
                  </Text>
                </View>
                <Text style={[styles.resultBadge, { color: colors.textSecondary }]}>
                  {fuel && guideSearchCenter ? formatMeters(haversine(guideSearchCenter, item.k)) : isFavorite(item) ? '즐겨찾기' : '일반'}
                </Text>
              </Pressable>
            )
          )}
        />
        </Mask>
        </View>
        <MapPickerModal layer={mapLayer} visible={mapLayer ? mapPicking : visible && mapPicking} allowPlaces confirmLabel={title}
          searchResults={query.trim() && resultsQuery === query ? rankedResults : undefined}
          initial={guideSearchCenter ?? getSearchAnchor().near}
          supportedOrientations={overlay ? [...GUIDE_LOOKUP_ORIENTATIONS] : undefined}
          onClose={() => setMapPicking(false)}
          onDismiss={finishMapPick}
          onPick={point => {
            const { searchResult } = point;
            const pick = searchResult
              ? () => selectSearchResult({ kind: 'kakao', k: searchResult }, rankedResults.findIndex(item => item.kind === 'kakao' && item.k === searchResult))
              : () => selectPoint({ name: point.name ?? point.address ?? '지도에서 선택한 위치',
              latitude: point.latitude, longitude: point.longitude, placeId: point.placeId, generalPlaceId: point.generalPlaceId }, point.address ?? undefined);
            if (!overlay) {
              // 고른 뒤에도 지도를 그대로 두고, 부르는 쪽이 이 창을 닫을 때 함께 내려간다.
              if (pickingRef.current) return;
              pickingRef.current = true;
              if (isAndroid) setPickedOnMap(true);
              void Promise.resolve(pick()).finally(() => { pickingRef.current = false; });
              return;
            }
            pendingMapPick.current = () => void pick();
            setMapPicking(false);
            if (Platform.OS === 'ios') setTimeout(finishMapPick, 700);
            else finishMapPick();
          }} />
        {selectionConfirmation && (
          <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
            <DialogCard dialog={selectionConfirmation}
              actionColor={guideActionColor}
              onPress={(button) => button?.onPress?.()} onDismiss={closeConfirmation} />
          </View>
        )}
      </View>
  );
  const requestClose = selectionConfirmation ? closeConfirmation : onClose;
  if (overlay) {
    return <GuideLookupSheet visible={visible} landscape={guideLandscape} inline={guideInline}
      onClose={requestClose} onShow={handleShow} onDismiss={onDismiss}>{content}</GuideLookupSheet>;
  }
  return (
    <Modal
      visible={visible}
      animationType="slide"
      // 전체 화면 모달은 아래 화면을 창에서 떼어내, 덮인 동안 미리보기를 붙일 수 없다(NAV-209).
      presentationStyle="overFullScreen"
      statusBarTranslucent={isAndroid}
      onShow={handleShow}
      onDismiss={onDismiss}
      onRequestClose={requestClose}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  modal: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  searchIssue: { paddingHorizontal: 20, paddingTop: 16 },
  searchIssueRow: { minHeight: 52, paddingTop: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  searchRetry: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
  recentRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  recentTarget: { flex: 1, borderBottomWidth: 0 },
  recentTargetRemovable: { paddingRight: 0 },
  recentRemove: { alignSelf: 'stretch', justifyContent: 'center', paddingHorizontal: 16 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 22,
    borderWidth: 0,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  // 아이콘 18 + 좌우 9 = 폭 36, 높이는 검색바 전체(44) — 터치 영역을 44pt에 맞춘다.
  // 좌우 -4 마진은 박스 gap(8)을 상쇄해(8 − 4 − 4 = 0) 이웃 버튼과 터치 영역이 겹치지 않게
  // 맞닿게 한다. 그 결과 지우기·마이크 아이콘 간격은 기존 8에서 18로 넓어진다.
  iconButton: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    paddingHorizontal: 9,
    marginHorizontal: -4,
  },
  // 마지막 버튼은 박스 오른쪽 패딩(12) 안으로 확장해 아이콘의 오른쪽 여백을 유지한다
  iconButtonEnd: {
    marginRight: -9,
  },
  modalCloseButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 0 },
  quickRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // 고정 폭 — 집·회사 미설정이나 비로그인으로 항목이 줄어도 왼쪽부터 차곡차곡
  quickItem: {
    width: 72,
    alignItems: 'center',
    gap: 6,
  },
  quickIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultTexts: {
    flex: 1,
    gap: 2,
  },
  resultName: {
    fontSize: 15,
    fontWeight: '500',
  },
  resultAddress: {
    fontSize: 13,
  },
  resultBadge: {
    fontSize: 12,
    fontWeight: '600',
  },
  kakaoAttribution: {
    fontSize: 11,
    textAlign: 'right',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
});
