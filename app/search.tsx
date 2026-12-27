import PointSearchModal, { type Point } from '@/components/search/PointSearchModal';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import CloseIcon from '@/components/ui/CloseIcon';
import {
  Alert,
  View,
  Pressable,
  StyleSheet,
  ScrollView,
  FlatList,
  Keyboard,
  Platform,
} from 'react-native';
import { Text, TextInput } from '@/components/ui/AppText';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { router, useFocusEffect, useNavigation, type NativeStackNavigationProp } from 'expo-router';
import type { ParamListBase } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { measure, scrollTo, useAnimatedReaction, useAnimatedRef, useSharedValue } from 'react-native-reanimated';

import Colors from '@/constants/Colors';
import { CATEGORIES } from '@/constants/categories';
import { useColorScheme } from '@/components/useColorScheme';
import {
  isSamePlace,
  searchAll,
  SEARCH_RADIUS_M,
} from '@/lib/api/search';
import { useSearchAnchor } from '@/hooks/useSearchAnchor';
import SearchPlaceIcon from '@/components/search/SearchPlaceIcon';
import { useFavoritePlaces } from '@/hooks/useFavorites';
import { favoriteMatcher, favoritesFirst, mergeFavoriteCandidates, isFavoritePoint } from '@/lib/favoriteMatching';
import { useRecommendedPlaces } from '@/hooks/usePlaces';
import { useAuthStore } from '@/stores/useAuthStore';
import type { KakaoLocalResult } from '@/lib/api/kakaoLocal';
import { externalPlaceAttribution, externalPlaceCounts, externalPlaceSource } from '@/lib/api/externalPlaces';
import { useMyPlacesStore, type MyPlaceSlot } from '@/stores/useMyPlacesStore';
import { openNavigation } from '@/lib/navigation';
import { toast } from '@/lib/toast';
import { formatDistance } from '@/constants/course';
import { haversine } from '@/lib/distance';
import { focusPlaceOnMap, focusPointOnMap } from '@/lib/mapFocus';
import { compactPlaceName, openExactPlace, resolveExactSearch, trackSearchResults } from '@/lib/exactPlaceSearch';
import { providerLocationAllowed } from '@/stores/useLocationPrivacyStore';
import { useMapStore } from '@/stores/useMapStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useVoiceSearch } from '@/hooks/useVoiceSearch';
import { createAnalyticsId, track } from '@/lib/analytics';
import Collapsible from '@/components/ui/Collapsible';
import { HEADER_CONTROL_SIZE, IOS_SEARCH_BAR } from '@/components/navigation/headerSpacing';
import Skeleton from '@/components/ui/Skeleton';
import {
  loadRecentSearches,
  addRecentSearch,
  clearRecentSearches,
  saveRecentSearches,
  recentKey,
  type RecentSearch,
} from '@/lib/recentSearches';
import type { Place, RidingGuideSearchResult } from '@/types';
import { useUnifiedPlaceSearch } from '@/hooks/useUnifiedPlaceSearch';
import GlassSurface from '@/components/ui/GlassSurface';
import GlassButton from '@/components/ui/GlassButton';
import BackIcon from '@/components/ui/BackIcon';
import AndroidSearchBar, { androidSearchInputStyle } from '@/components/search/AndroidSearchBar';

// 검색 전용 화면 — 입력 전에는 최근 검색·추천 목적지를 모아 보여주고,
// 2자 이상 입력하면 통합 검색 결과로 전환된다. 장소 선택은 지도 탭의
// focusPlaceId 파라미터(승인 푸시 딥링크와 같은 경로)로 전달한다.

// 최근 검색은 앞쪽만 보이고 나머지는 펼쳐서 본다.
const RECENT_PREVIEW_COUNT = 5;
// 첫 화면은 여러 조회를 이 시간까지만 함께 기다린다. 늦거나 끝나지 않는 조회가 최근 검색까지 가리지 않게 한다.
const LANDING_WAIT_MS = 1000;
// 엔터 뒤 이 시간 안에 정확히 하나로 정해지지 않으면 결과 지도를 열어 이어서 찾는다.
const EXACT_SEARCH_WAIT_MS = 1200;

// 최근 검색의 일반 장소가 그 사이 제보로 등록됐으면 등록 장소 항목으로 승격한다
async function promoteRegisteredKakao(list: RecentSearch[]): Promise<RecentSearch[] | null> {
  if (!list.some((e) => e.type === 'kakao')) return null;
  try {
    // query '' 는 전체 장소를 반환한다 (all_places + 클라 필터 구조)
    const { places } = await searchAll('');
    let changed = false;
    const next: RecentSearch[] = list.map((e) => {
      if (e.type !== 'kakao') return e;
      const match = places.find((p) =>
        isSamePlace(p, { name: e.name, latitude: e.latitude, longitude: e.longitude }),
      );
      if (!match) return e;
      changed = true;
      return { type: 'place', place: match };
    });
    if (!changed) return null;
    // 승격으로 기존 place 항목과 겹치면 앞선 것만 남긴다
    const seen = new Set<string>();
    return next.filter((e) => {
      const k = recentKey(e);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  } catch {
    return null;
  }
}

function SearchLandingSkeleton() {
  return (
    <View style={styles.landingSkeleton}>
      <View style={styles.landingPlaceRow}>
        <Skeleton width="48%" height={58} radius={12} />
        <Skeleton width="48%" height={58} radius={12} />
      </View>
      <Skeleton width="100%" height={70} radius={14} />
      <Skeleton width={90} height={16} style={{ marginTop: 18 }} />
      {Array.from({ length: 5 }).map((_, index) => (
        <View key={index} style={styles.landingRowSkeleton}>
          <Skeleton width={24} height={24} radius={12} />
          <View style={styles.landingRowBody}>
            <Skeleton width="55%" height={15} />
            <Skeleton width="78%" height={12} style={{ marginTop: 5 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

function SearchResultSkeleton({ borderColor }: { borderColor: string }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel="검색 결과 불러오는 중" accessibilityState={{ busy: true }}>
      {Array.from({ length: 5 }, (_, index) => (
        <View key={index} style={[styles.row, { borderBottomColor: borderColor }]}>
          <View style={styles.rowIconWrap}><Skeleton width={20} height={20} radius={10} /></View>
          <View style={styles.rowInfo}>
            <Skeleton width="55%" height={15} />
            <Skeleton width="75%" height={12} style={{ marginTop: 5 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export default function SearchScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const isAndroid = Platform.OS === 'android';
  const isIOS = Platform.OS === 'ios';
  const insets = useSafeAreaInsets();
  const user = useAuthStore((s) => s.user);

  const [query, setQuery] = useState('');
  const [favoritesSelected, setShowFavorites] = useState(false);
  const showFavorites = !!user && favoritesSelected;
  const userLocation = useMapStore((s) => s.userLocation);
  const inputRef = useRef<TextInput>(null);
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();

  // 엔터 뒤 장소를 정하는 중인 검색어. 입력을 바꾸거나 화면을 떠나면 비워 늦은 응답을 버린다.
  const openingRef = useRef<{ query: string } | null>(null);

  // 네이티브 화면이 열린 뒤 입력을 시작한다. 지도 전환 중 키보드 요청은 누락되거나 화면을 멈출 수 있다.
  useFocusEffect(
    useCallback(() => {
      let frame: number | undefined;
      const focusInput = () => {
        clearTimeout(fallback);
        if (frame != null) return;
        frame = requestAnimationFrame(() => inputRef.current?.focus());
      };
      // 딥링크처럼 전환 이벤트를 받지 못한 진입에서도 입력을 열어 준다.
      const fallback = setTimeout(focusInput, 450);
      const unsubscribe = navigation.addListener('transitionEnd', ({ data }) => {
        if (!data.closing) focusInput();
      });
      return () => {
        openingRef.current = null;
        unsubscribe();
        clearTimeout(fallback);
        if (frame != null) cancelAnimationFrame(frame);
      };
    }, [navigation]),
  );
  // 엔터·음성 인식이 공유하는 진입점 — 이름이 정확히 하나만 맞으면 그 장소를 바로 열고, 아니면 결과를 지도로 본다
  const openResults = async (text: string, method: 'typed' | 'voice' = 'typed') => {
    const q = text.trim();
    if (q.length < 2 || openingRef.current?.query === q) return;
    const searchId = createAnalyticsId('search');
    track.searchSubmitted({ search_id: searchId, method, source: 'search_screen', query: q });
    Keyboard.dismiss();
    openingRef.current = null;
    if (near && mayBeExact(q) && providerLocationAllowed('motomap')) {
      const opening = { query: q };
      openingRef.current = opening;
      const exact = await Promise.race([
        resolveExactSearch(q, near, hasSavedCandidate(q)).catch(() => null),
        new Promise<null>((resolve) => { setTimeout(() => resolve(null), EXACT_SEARCH_WAIT_MS); }),
      ]);
      if (openingRef.current !== opening) return;
      openingRef.current = null;
      if (exact) {
        trackSearchResults({ ...exact, searchId, source: 'search_screen', query: q });
        openExactPlace(exact.target, searchId, 'search_screen');
        return;
      }
    }
    router.push({
      pathname: '/search-results' as any,
      params: { query: q, searchId, source: 'search_screen' },
    });
  };

  // 음성 검색 — 인식된 말이 그대로 입력창에 들어가고, 끝나면 결과 지도로 넘어간다
  const { listening, toggle: toggleVoice } = useVoiceSearch((text, isFinal) => {
    setQuery(text);
    if (isFinal) void openResults(text, 'voice');
  });

  const [recent, setRecent] = useState<RecentSearch[]>([]);
  const [recentExpanded, setRecentExpanded] = useState(false);
  const [recentLoading, setRecentLoading] = useState(true);
  const recentEdited = useRef(false);
  // 지운 항목은 저장 목록에서 바로 빼고, 화면에서는 다 접힌 뒤에 뺀다.
  const [removingRecent, setRemovingRecent] = useState<ReadonlySet<string>>(new Set());
  const keptRecent = recent.filter((entry) => !removingRecent.has(recentKey(entry)));
  const previewRecent = new Set(keptRecent.slice(0, RECENT_PREVIEW_COUNT));
  // 접기 시작할 때 위에 남길 항목을 정해, 움직이는 동안 줄이 두 묶음 사이를 옮겨 다니지 않게 한다.
  const [foldedHead, setFoldedHead] = useState<ReadonlySet<string> | null>(null);
  // 펼친 동안에는 지우는 항목이 다 접힌 뒤에야 아래 묶음에서 한 줄이 올라온다.
  const recentHead = foldedHead ? recent.filter((entry) => foldedHead.has(recentKey(entry)))
    : recentExpanded ? recent.slice(0, RECENT_PREVIEW_COUNT)
    : recent.filter((entry) => previewRecent.has(entry) || removingRecent.has(recentKey(entry)));
  // 접을 때는 다 접힌 뒤에 나머지 항목을 화면에서 뺀다.
  const [recentTailShown, setRecentTailShown] = useState(false);
  const recentTail = recentExpanded || recentTailShown ? recent.filter((entry) => !recentHead.includes(entry)) : [];
  // 접힌 목록에 새로 들어오는 줄만 펼치며 나타낸다. 접히는 도중에 지웠다면 다 접힌 뒤에 들어온다.
  const fillingRecent = useRef(false);
  useEffect(() => {
    if (removingRecent.size === 0 && !recentTailShown) fillingRecent.current = false;
  }, [removingRecent, recentTailShown]);

  // 긴 목록을 접으면 '최근 검색' 제목이 화면 위로 사라진 채 끝난다. 접히는 만큼 함께 올려 제목에서 멈춘다.
  const landingScroll = useAnimatedRef<ScrollView>();
  const recentTitle = useAnimatedRef<View>();
  const tailProgress = useSharedValue(0);
  const followFold = useSharedValue(false);
  const foldStart = useSharedValue<{ title: number; hidden: number; progress: number } | null>(null);
  useAnimatedReaction(() => tailProgress.value, (progress, previous) => {
    if (!followFold.value || previous === null || progress === previous) return;
    if (!foldStart.value) {
      const screen = measure(landingScroll);
      const title = measure(recentTitle);
      if (!screen || !title) return;
      foldStart.value = { title: title.y, hidden: screen.pageY - title.pageY, progress: previous };
    }
    const { title, hidden, progress: from } = foldStart.value;
    if (hidden > 0) scrollTo(landingScroll, 0, title + hidden * progress / from, false);
  });
  const toggleRecent = () => {
    if (recentExpanded) {
      setFoldedHead(new Set(recent.filter((entry, index) => previewRecent.has(entry) || index < RECENT_PREVIEW_COUNT).map(recentKey)));
    }
    foldStart.value = null;
    followFold.value = recentExpanded;
    setRecentTailShown(true);
    setRecentExpanded((value) => !value);
  };
  const removeRecent = (key: string) => {
    recentEdited.current = true;
    fillingRecent.current = true;
    setRemovingRecent((current) => new Set(current).add(key));
    void saveRecentSearches(keptRecent.filter((entry) => recentKey(entry) !== key));
  };
  const dropRecent = (key: string) => {
    setRecent((current) => current.filter((entry) => recentKey(entry) !== key));
    if (recentExpanded) setFoldedHead(null);
    setRemovingRecent((current) => { const next = new Set(current); next.delete(key); return next; });
  };

  useEffect(() => {
    let cancelled = false;
    loadRecentSearches().then(async (list) => {
      if (cancelled) return;
      setRecentLoading(false);
      if (recentEdited.current) return;
      setRecent(list);
      const promoted = await promoteRegisteredKakao(list);
      // 조회 도중 바뀐 기록을 오래된 승격 결과로 덮지 않는다.
      if (!cancelled && !recentEdited.current && promoted) {
        setRecent(promoted);
        void saveRecentSearches(promoted);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const recordRecentSearch = useCallback((entry: RecentSearch) => {
    recentEdited.current = true;
    void addRecentSearch(entry);
  }, []);

  const clearRecent = () => {
    const clear = () => {
      recentEdited.current = true;
      setRecent([]);
      setRemovingRecent(new Set());
      setRecentExpanded(false);
      setRecentTailShown(false);
      setFoldedHead(null);
      tailProgress.value = 0;
      void clearRecentSearches();
    };
    if (!isIOS) {
      clear();
      return;
    }
    const { mode } = useThemeStore.getState();
    Alert.alert('최근 검색 기록을 지울까요?', '이 기기의 최근 검색 목록이 비워져요.', [
      { text: '취소', style: 'cancel' },
      { text: '지우기', style: 'destructive', onPress: clear },
    ], { userInterfaceStyle: mode === 'system' ? 'unspecified' : mode });
  };

  // 내 장소(집·회사) — 기기 로컬 저장. 탭하면 바로 길안내, 미저장이면 설정
  const myPlaces = useMyPlacesStore((s) => s.places);
  const myPlacesEnabled = useMyPlacesStore((s) => s.enabled);
  const myPlacesLoaded = useMyPlacesStore((s) => s.loaded);
  const loadMyPlaces = useMyPlacesStore((s) => s.load);
  const saveMyPlace = useMyPlacesStore((s) => s.save);
  useEffect(() => {
    void loadMyPlaces();
  }, [loadMyPlaces]);

  // 저장 안 된 슬롯을 탭하면 주소 검색으로 바로 설정한다. 변경·삭제는
  // 내 정보의 집·회사 메뉴에서 — 롱프레스 같은 숨은 동작은 두지 않는다.
  const [editingSlot, setEditingSlot] = useState<MyPlaceSlot | null>(null);

  useEffect(() => {
    if (!myPlacesEnabled) setEditingSlot(null);
  }, [myPlacesEnabled]);

  const handleMyPlace = (slot: MyPlaceSlot) => {
    if (!myPlacesEnabled) return;
    const saved = myPlaces[slot];
    if (!saved) {
      Keyboard.dismiss();
      setEditingSlot(slot);
      return;
    }
    Keyboard.dismiss();
    void openNavigation({
      name: saved.name,
      latitude: saved.latitude,
      longitude: saved.longitude,
      address: saved.address || undefined,
    });
  };

  const handleSlotSelect = (point: Point, address?: string) => {
    const slot = editingSlot;
    setEditingSlot(null);
    if (!myPlacesEnabled || !slot || point === 'current') return;
    void saveMyPlace(slot, {
      name: point.name,
      address: address ?? '',
      latitude: point.latitude,
      longitude: point.longitude,
    }).then(saved => {
      if (saved) toast.success(slot === 'home' ? '집을 저장했어요.' : '회사를 저장했어요.');
      else toast.error('저장하지 못했어요. 다시 시도해 주세요.');
    });
  };

  const trimmed = query.trim();
  const searching = trimmed.length >= 2;
  // 입력이 잠시 안정된 검색어만 서버로 보낸다. 이전 요청은 React Query의
  // AbortSignal로 취소되어 타이핑 중간 문자열이 결과 캐시에 남지 않는다.
  const { near, key: nearKey } = useSearchAnchor();
  const unifiedSearch = useUnifiedPlaceSearch({
    query: trimmed,
    near,
    nearKey,
    enabled: searching,
  });
  const searchTerm = unifiedSearch.debouncedQuery;
  const inlineSearchId = useMemo(
    () => (searchTerm.length >= 2 ? createAnalyticsId('search') : null),
    [searchTerm],
  );

  // 지금 보는 지도 주변을 우선 — 같은 "강릉 카페"라도 보고 있는 지역 것이 먼저
  const { data: favoriteData, isLoading: favoritesLoading } = useFavoritePlaces();
  const favorites = user ? favoriteData : undefined;
  const rawResults = unifiedSearch.data;
  const results = useMemo(() => rawResults ? { ...rawResults, ...mergeFavoriteCandidates(rawResults, favorites, query) } : undefined, [rawResults, favorites, query]);
  const kakaoOnly = results?.kakaoOnly ?? [];
  const isLoading = unifiedSearch.isSearching;
  const showResultSkeleton = isLoading && (unifiedSearch.isDebouncing || !rawResults);
  const isFavorite = favoriteMatcher(favorites);
  // 화면에 이미 나온 결과에 같은 이름이 없으면 기다리지 않고 결과 지도로 간다.
  const mayBeExact = (q: string) => isLoading || !results || searchTerm !== q ||
    [...results.places.map((place) => place.name), ...kakaoOnly.map((k) => k.placeName)]
      .some((name) => compactPlaceName(name) === compactPlaceName(q));
  const hasSavedCandidate = (q: string): Parameters<typeof resolveExactSearch>[2] => (places, external, center) => {
    const saved = mergeFavoriteCandidates({ places, kakaoOnly: external }, favorites, q, { center, radius: SEARCH_RADIUS_M });
    return saved.places.some((place) => isFavorite({ kind: 'place', place })) ||
      saved.kakaoOnly.some((k) => isFavorite({ kind: 'kakao', k }));
  };

  const { data: recommended, isLoading: recommendedLoading } = useRecommendedPlaces();
  const [landingWaited, setLandingWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLandingWaited(true), LANDING_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const landingLoading = recentLoading || (!landingWaited && (
    (myPlacesEnabled && !myPlacesLoaded) ||
    recommendedLoading ||
    (!!user && favoritesLoading)
  ));

  // 등록 장소가 0건이면 한 번 남긴다 — 카카오까지 0건일 때만 세면 거의 안 찍힌다
  // (카카오는 웬만한 문자열에 뭐라도 돌려준다). 정작 알고 싶은 건 우리 DB 가
  // 못 찾은 경우다. 함께 싣는 kakao_count 로 오타와 "제보할 곳"을 가른다.
  const reportedResults = useRef(new Set<string>());
  useEffect(() => {
    if (!searching || !inlineSearchId || isLoading || !results || results.failedSources?.length) return;
    const registered = results?.places.length ?? 0;
    const ridingGuides = results?.ridingGuides.length ?? 0;
    if (reportedResults.current.has(inlineSearchId)) return;
    // 타이핑 중간 문자열을 결과 조회·미검색어로 세지 않도록 잠시 안정된 뒤 기록한다.
    const timer = setTimeout(() => {
      if (reportedResults.current.has(inlineSearchId)) return;
      reportedResults.current.add(inlineSearchId);
      track.searchResultsViewed({
        search_id: inlineSearchId,
        source: 'search_screen',
        query: searchTerm,
        registered_count: registered,
        ...externalPlaceCounts(kakaoOnly),
        course_count: 0,
        riding_guide_count: ridingGuides,
        scope: near ? 'near' : 'all',
      });
      if (registered === 0) {
        track.searchNoResults({
          search_id: inlineSearchId,
          source: 'search_screen',
          query: searchTerm,
          ...externalPlaceCounts(kakaoOnly),
        });
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [
    searching,
    inlineSearchId,
    isLoading,
    results,
    results?.places.length,
    results?.ridingGuides.length,
    kakaoOnly.length,
    searchTerm,
    near,
  ]);

  const goToPlace = useCallback((place: Place, rank?: number) => {
    Keyboard.dismiss();
    if (rank !== undefined && inlineSearchId) {
      track.searchResultSelected({
        search_id: inlineSearchId,
        result_type: 'registered',
        rank,
        source: 'search_screen',
      });
    }
    recordRecentSearch({ type: 'place', place });
    // 지도 탭으로 돌아가 마지막 보던 화면에서 장소로 날아간다(딥링크가 복귀 후
    // 실행돼 이동이 눈에 보인다 — 감추지 않는 게 의도)
    focusPlaceOnMap(place.id, { source: 'search', place });
  }, [inlineSearchId, recordRecentSearch]);

  const goToKakaoPlace = useCallback(
    (
      name: string,
      address: string,
      latitude: number,
      longitude: number,
      phone?: string,
      providerId?: string,
      placeUrl?: string,
      rank?: number,
      generalPlaceId?: string,
      source?: 'kakao' | 'naver',
      category?: Pick<KakaoLocalResult, 'categoryGroupCode' | 'categoryName'>,
    ) => {
      Keyboard.dismiss();
      if (rank !== undefined && inlineSearchId) {
        track.searchResultSelected({
          search_id: inlineSearchId,
          result_type: externalPlaceSource({ source, placeUrl }),
          rank,
          source: 'search_screen',
        });
      }
      recordRecentSearch({
        type: 'kakao',
        name,
        address,
        latitude,
        longitude,
        phone,
        providerId,
        placeUrl,
        generalPlaceId,
        source,
      });
      focusPointOnMap({
        name,
        address,
        latitude,
        longitude,
        phone,
        providerId,
        placeUrl,
        generalPlaceId,
        categoryGroupCode: category?.categoryGroupCode,
        categoryName: category?.categoryName,
      });
    },
    [inlineSearchId, recordRecentSearch],
  );

  const goToRidingGuide = useCallback(
    (guideId: string, guideTitle: string, rank?: number) => {
      Keyboard.dismiss();
      if (rank !== undefined && inlineSearchId) {
        track.searchResultSelected({
          search_id: inlineSearchId,
          result_type: 'riding_guide',
          rank,
          source: 'search_screen',
        });
      }
      recordRecentSearch({ type: 'riding', id: guideId, name: guideTitle });
      router.push(`/riding/${guideId}`);
    },
    [inlineSearchId, recordRecentSearch],
  );

  const placeRow = (
    place: Place,
    keyPrefix: string,
    rank?: number,
  ) => {
    const cat = CATEGORIES[place.category];
    return (
      <Pressable
        key={`${keyPrefix}-${place.id}`}
        onPress={() => goToPlace(place, rank)}
        style={({ pressed }) => [
          styles.row,
          { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
        ]}>
        <View style={styles.rowIconWrap}><SearchPlaceIcon point={place} category={place.category} favorite={isFavorite({ kind: 'place', place })} /></View>
        <View style={styles.rowInfo}>
          <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>
            {place.name}
          </Text>
          <Text style={[styles.rowSub, { color: colors.textSecondary }]} numberOfLines={1}>
            {near
              ? // 정렬 기준(지도 중심)과 같은 기준으로 — 내 위치 거리를 쓰면
                // 목록이 뒤죽박죽으로 보인다(정렬은 지도, 숫자는 내 위치였던 버그)
                `${formatDistance(haversine(near, place) / 1000)}  ${place.address}`
              : place.address}
          </Text>
        </View>
        <Text style={[styles.rowBadge, { color: cat.color }]}>{isFavorite({ kind: 'place', place }) ? '즐겨찾기 ' : ''}{cat.label}</Text>
      </Pressable>
    );
  };

  const sectionTitle = (title: string, right?: React.ReactNode) => (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {right}
    </View>
  );

  const canClearQuery = query.length > 0 && !listening;
  const input = (
    <TextInput
      accessibilityLabel="장소, 라이딩 검색"
      ref={inputRef}
      style={[isAndroid ? androidSearchInputStyle : styles.input, isIOS && styles.iosInput, { color: colors.text }]}
      clearButtonMode={isIOS && !listening ? 'while-editing' : 'never'}
      placeholder={listening ? '듣고 있어요…' : '장소, 라이딩 검색'}
      placeholderTextColor={listening ? colors.tint : colors.textSecondary}
      value={query}
      onChangeText={text => { openingRef.current = null; setQuery(text); setShowFavorites(false); }}
      returnKeyType="search"
      onSubmitEditing={() => { void openResults(query); }}
    />
  );

  const recentRow = (entry: RecentSearch) => {
    const key = recentKey(entry);
    return (
      // 앞의 항목이 접히는 만큼 다음 항목이 펼쳐져 아래 내용이 튀지 않는다.
      <Collapsible key={key} open={!removingRecent.has(key)} animateIn={!recentExpanded && !recentTailShown && fillingRecent.current}
        onClosed={() => dropRecent(key)}>
      <Pressable
        onPress={() => {
          if (entry.type === 'place') goToPlace(entry.place);
          else if (entry.type === 'riding') goToRidingGuide(entry.id, entry.name);
          else
            goToKakaoPlace(
              entry.name,
              entry.address,
              entry.latitude,
              entry.longitude,
              entry.phone,
              entry.providerId,
              entry.placeUrl,
              undefined,
              entry.generalPlaceId,
              entry.source,
            );
        }}
        style={({ pressed }) => [
          styles.row,
          { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
        ]}>
        <View style={styles.rowIconWrap}>
          {entry.type === 'place' ? (
            <SearchPlaceIcon point={entry.place} category={entry.place.category} favorite={isFavorite({ kind: 'place', place: entry.place })} />
          ) : entry.type === 'riding' ? (
            <MaterialCommunityIcons name="road-variant" size={20} color={colors.tint} />
          ) : (
            <SearchPlaceIcon point={entry} favorite={isFavoritePoint(entry, favorites)} />
          )}
        </View>
        <View style={styles.rowInfo}>
          <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>
            {entry.type === 'place' ? entry.place.name : entry.name}
          </Text>
        </View>
        <Pressable
          hitSlop={8}
          onPress={() => removeRecent(key)}
          style={styles.removeButton}>
          <CloseIcon size={15} color={colors.textSecondary} />
        </Pressable>
      </Pressable>
      </Collapsible>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: isIOS ? IOS_SEARCH_BAR.top : insets.top }]}>
      {/* 검색 입력 바 */}
      {isAndroid ? (
        <AndroidSearchBar matchMap onBack={() => router.back()} onVoice={toggleVoice} listening={listening}
          onClear={canClearQuery ? () => { openingRef.current = null; setQuery(''); inputRef.current?.focus(); } : undefined}>
          {input}
        </AndroidSearchBar>
      ) : <View style={[styles.searchBarRow, isIOS && styles.iosSearchBarRow]}>
        {!isIOS && (
          <GlassButton accessibilityRole="button" accessibilityLabel="뒤로 가기" onPress={() => router.back()} style={styles.backButton}>
            <BackIcon size={24} color={colors.text} />
          </GlassButton>
        )}
        <GlassSurface style={[styles.inputContainer, isIOS && styles.iosInputContainer]}>
          {isIOS && <Ionicons name="search" size={16} color={colors.textSecondary} accessible={false} />}
          {input}
          {/* 인식 중에는 숨긴다 — 다음 중간 결과가 어차피 덮어써서 지운 게 무의미하다 */}
          {!isIOS && canClearQuery && (
            <Pressable accessibilityRole="button" accessibilityLabel="검색어 지우기" onPress={() => { openingRef.current = null; setQuery(''); }} style={styles.inputAction}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={listening ? '음성 검색 중지' : '음성 검색'} onPress={toggleVoice} style={[styles.inputAction, isIOS && styles.iosInputAction]}>
            <Ionicons
              name={listening ? 'mic' : 'mic-outline'}
              size={20}
              color={listening ? colors.tint : colors.textSecondary}
            />
          </Pressable>
        </GlassSurface>
        {isIOS && (
          <GlassButton accessibilityRole="button" accessibilityLabel="검색 닫기" onPress={() => {
            Keyboard.dismiss();
            router.back();
          }} style={styles.backButton}>
            {/* 지도의 길찾기 화살표(16×18pt)와 눈에 보이는 크기를 맞춘다. */}
            <CloseIcon size={24} color={colors.text} />
          </GlassButton>
        )}
      </View>}

      {(myPlacesEnabled || !!user) && <View style={[styles.myPlacesRow, isIOS && styles.iosMyPlacesRow]}>
        {myPlacesEnabled && (['home', 'work'] as const).map(slot => (
          <Pressable key={slot} accessibilityRole="button" onPress={() => handleMyPlace(slot)}
            style={({ pressed }) => [styles.myPlaceCard, isIOS && styles.iosMyPlaceCard, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
            <Ionicons name={slot === 'home' ? 'home' : 'business'} size={20} color={colors.tint} />
            <Text style={{ color: colors.text }}>{slot === 'home' ? '집' : '회사'}</Text>
          </Pressable>
        ))}
        {!!user && <Pressable accessibilityRole="button" accessibilityState={{ selected: showFavorites }}
          onPress={() => { Keyboard.dismiss(); setShowFavorites(value => !value); }}
          style={({ pressed }) => [styles.myPlaceCard, isIOS && styles.iosMyPlaceCard, { backgroundColor: showFavorites ? colors.tint : colors.surface, borderColor: showFavorites ? colors.tint : colors.border, opacity: pressed ? 0.7 : 1 }]}>
          <Ionicons name={showFavorites ? "star" : "star-outline"} size={20} color={showFavorites ? colors.background : colors.tint} />
          <Text style={{ color: showFavorites ? colors.background : colors.text, fontWeight: showFavorites ? '700' : '400' }}>즐겨찾기</Text>
          {!isIOS && showFavorites && <Ionicons name="checkmark" size={14} color={colors.background} />}
        </Pressable>}
      </View>}
      {showFavorites ? (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
          {favorites?.places.map(place => placeRow(place, 'favorite'))}
          {favorites?.general.map(place => (
            <Pressable key={place.id} style={[styles.row, { borderBottomColor: colors.border }]}
              onPress={() => goToKakaoPlace(place.name, place.address, place.latitude, place.longitude, place.phone, place.providerId, place.placeUrl, undefined, place.generalPlaceId)}>
              <SearchPlaceIcon point={place} favorite />
              <View style={styles.rowInfo}><Text style={[styles.rowName, { color: colors.text }]}>{place.name}</Text>
                <Text style={[styles.rowSub, { color: colors.textSecondary }]}>{place.address}</Text></View>
              <Text style={{ color: colors.textSecondary }}>즐겨찾기</Text>
            </Pressable>
          ))}
          {!favorites?.places.length && !favorites?.general.length && <Text style={{ padding: 20, color: colors.textSecondary }}>저장한 즐겨찾기가 없어요.</Text>}
        </ScrollView>
      ) : searching ? (
        // 검색 결과
        showResultSkeleton ? (
          <SearchResultSkeleton borderColor={colors.border} />
        ) : (
          <FlatList
            ListHeaderComponent={(unifiedSearch.isError || !!results?.failedSources?.length) ? (
              <View style={styles.searchIssue}>
                <Text style={[styles.searchIssueText, { color: colors.textSecondary }]}>
                  {unifiedSearch.isError || !(results?.places.length || kakaoOnly.length || results?.ridingGuides.length) ? '검색 결과를 불러오지 못했어요.' : '일부 결과를 불러오지 못했어요.'}
                </Text>
                <Pressable accessibilityRole="button" onPress={() => { void unifiedSearch.refetch(); }} style={styles.searchRetry}>
                  <Text style={{ color: colors.tint, fontWeight: '700' }}>다시 시도</Text>
                </Pressable>
              </View>
            ) : null}
            data={favoritesFirst([
              // 정렬은 searchAll 이 지도 중심(없으면 내 위치) 기준으로 이미 했다 —
              // 여기서 내 위치로 다시 정렬하면 "보고 있는 지역" 우선이 무효가 된다
              ...((results?.places ?? []).map((p) => ({ type: 'place' as const, data: p }))),
              ...(kakaoOnly.length
                ? [
                    { type: 'kakao-header' as const, data: null },
                    ...kakaoOnly.map((k) => ({ type: 'kakao' as const, data: k })),
                    { type: 'kakao-footer' as const, data: null },
                  ]
                : []),
              ...(results?.ridingGuides.map((guide) => ({
                type: 'riding' as const,
                data: guide,
              })) ?? []),
            ], item => item.type === 'place' ? isFavorite({ kind: 'place', place: item.data }) :
              item.type === 'kakao' ? isFavorite({ kind: 'kakao', k: item.data }) : false, item => item.type === 'place')}
            keyExtractor={(item, index) =>
              item.type === 'kakao'
                ? `kakao-${(item.data as KakaoLocalResult).placeName}-${index}`
                : item.type === 'kakao-header' || item.type === 'kakao-footer'
                  ? item.type
                  : `${item.type}-${(item.data as { id: string }).id}`
            }
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            // 키보드에 가린 아래 결과도 스크롤로 닿게 한다(iOS 인셋).
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={unifiedSearch.isError || results?.failedSources?.length ? null :
              <Text style={[styles.noResult, { color: colors.textSecondary }]}>
                검색 결과가 없습니다
              </Text>
            }
            renderItem={({ item, index }) =>
              item.type === 'kakao-header' ? (
                sectionTitle('일반 장소')
              ) : item.type === 'kakao-footer' ? (
                <Text style={[styles.kakaoAttribution, { color: colors.textSecondary }]}>
                  {externalPlaceAttribution(results?.kakaoOnly ?? [])}
                </Text>
              ) : item.type === 'kakao' ? (
                (() => {
                  const k = item.data as KakaoLocalResult;
                  return (
                    <Pressable
                      onPress={() =>
                        goToKakaoPlace(
                          k.placeName,
                          k.roadAddress || k.address,
                          k.latitude,
                          k.longitude,
                          k.phone,
                          k.providerId,
                          k.placeUrl,
                          index - 1,
                          k.generalPlaceId,
                          k.source,
                          k,
                        )
                      }
                      style={({ pressed }) => [
                        styles.row,
                        { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
                      ]}>
                      <View style={styles.rowIconWrap}><SearchPlaceIcon point={k} favorite={isFavorite({ kind: 'kakao', k })} /></View>
                      <View style={styles.rowInfo}>
                        <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>
                          {k.placeName}
                        </Text>
                        <Text style={[styles.rowSub, { color: colors.textSecondary }]} numberOfLines={1}>
                          {k.roadAddress || k.address}
                        </Text>
                      </View>
                      <Text style={[styles.rowBadge, { color: colors.textSecondary }]}>{isFavorite({ kind: 'kakao', k }) ? '즐겨찾기' : '일반'}</Text>
                    </Pressable>
                  );
                })()
              ) : item.type === 'place' ? (
                placeRow(item.data as Place, 'result', index)
              ) : (
                <Pressable
                  onPress={() =>
                    goToRidingGuide(
                      item.data.id,
                      item.data.title,
                      index - (kakaoOnly.length > 0 ? 2 : 0),
                    )
                  }
                  style={({ pressed }) => [
                    styles.row,
                    { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
                  ]}>
                  <View style={styles.rowIconWrap}>
                    <MaterialCommunityIcons name="map-marker-path" size={20} color={colors.tint} />
                  </View>
                  <View style={styles.rowInfo}>
                    <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>
                      {(item.data as RidingGuideSearchResult).title}
                    </Text>
                    <Text style={[styles.rowSub, { color: colors.textSecondary }]} numberOfLines={1}>
                      {(item.data as RidingGuideSearchResult).summary}
                    </Text>
                  </View>
                  <Text style={[styles.rowBadge, { color: colors.tint }]}>라이딩</Text>
                </Pressable>
              )
            }
          />
        )
      ) : landingLoading ? (
        <SearchLandingSkeleton />
      ) : (
        // 입력 전 — AI 추천 · 최근 검색 · 추천 목적지. 즐겨찾기는 위의 버튼으로 본다.
        <Animated.ScrollView
          ref={landingScroll}
          onScrollBeginDrag={() => { followFold.value = false; }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={styles.listContent}>

          <Pressable
            accessibilityRole={isAndroid ? 'button' : undefined}
            accessibilityLabel={isAndroid ? 'AI에게 추천받기' : undefined}
            onPress={() => {
              Keyboard.dismiss();
              router.push('/chat');
            }}
            style={({ pressed }) => [
              styles.aiBanner,
              isAndroid && styles.androidAiBanner,
              { backgroundColor: colors.surface, borderColor: colors.tint, opacity: pressed ? 0.7 : 1 },
            ]}>
            <MaterialCommunityIcons name="robot-outline" size={isAndroid ? 22 : 26} color={colors.tint} />
            <View style={styles.rowInfo}>
              <Text style={[styles.rowName, isAndroid && styles.androidAiBannerLabel, { color: colors.text }]}>
                AI에게 추천받기
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={isAndroid ? 18 : 20} color={colors.tint} />
          </Pressable>

          {recent.length > 0 && (
            <>
              <View ref={recentTitle} collapsable={false}>
              <Collapsible open={keptRecent.length > 0}>{sectionTitle(
                '최근 검색',
                <Pressable
                  hitSlop={8}
                  onPress={clearRecent}>
                  <Text style={[styles.sectionAction, { color: colors.textSecondary }]}>
                    지우기
                  </Text>
                </Pressable>,
              )}</Collapsible>
              </View>
              {recentHead.map(recentRow)}
              {recentTail.length > 0 && (
                <Collapsible open={recentExpanded} progress={tailProgress} onClosed={() => { setRecentTailShown(false); setFoldedHead(null); }}>
                  {recentTail.map(recentRow)}
                </Collapsible>
              )}
              {recent.length > RECENT_PREVIEW_COUNT && (
                <Collapsible open={keptRecent.length > RECENT_PREVIEW_COUNT}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: recentExpanded }}
                  onPress={toggleRecent}
                  style={({ pressed }) => [styles.recentToggle, { opacity: pressed ? 0.7 : 1 }]}>
                  <Text style={[styles.sectionAction, { color: colors.textSecondary }]}>
                    {recentExpanded ? '접기' : `펼치기 (${Math.max(1, keptRecent.length - RECENT_PREVIEW_COUNT)})`}
                  </Text>
                  <Ionicons
                    name={recentExpanded ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={colors.textSecondary}
                  />
                </Pressable>
                </Collapsible>
              )}
            </>
          )}

          {(recommended?.recent.length ?? 0) > 0 && (
            <>
              {sectionTitle('새로 추가')}
              {recommended!.recent.slice(0, 5).map((p) => placeRow(p, 'new'))}
            </>
          )}

          {(recommended?.topRated.length ?? 0) > 0 && (
            <>
              {sectionTitle('평점 좋은 장소')}
              {recommended!.topRated.slice(0, 5).map((p) => placeRow(p, 'top'))}
            </>
          )}
        </Animated.ScrollView>
      )}


      <PointSearchModal
        visible={myPlacesEnabled && editingSlot !== null}
        confirmSlot={editingSlot}
        allowCurrent={false}
        title={editingSlot === 'home' ? '집 설정' : '회사 설정'}
        onClose={() => setEditingSlot(null)}
        onSelect={handleSlotSelect}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  rowIconWrap: {
    width: 24,
    alignItems: 'center',
  },
  container: {
    flex: 1,
  },
  searchBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 8,
  },
  // 지도 화면의 검색 바와 같은 위치와 폭(SEARCH-046)
  iosSearchBarRow: { paddingTop: 0, paddingHorizontal: IOS_SEARCH_BAR.side, gap: IOS_SEARCH_BAR.gap },
  backButton: {
    width: HEADER_CONTROL_SIZE, height: HEADER_CONTROL_SIZE, borderRadius: HEADER_CONTROL_SIZE / 2, alignItems: 'center', justifyContent: 'center',
  },
  inputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    paddingHorizontal: 12,
    height: 44,
  },
  iosInputContainer: {
    paddingRight: 0,
    minHeight: 44,
    height: 'auto',
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  // 44pt로 고정하면 테두리 두께가 더해져 지도 화면의 바보다 높아진다. 바의 높이를 그대로 채운다.
  iosInput: {
    alignSelf: 'stretch',
    paddingVertical: 8,
  },
  iosInputAction: { height: 'auto', alignSelf: 'stretch' },
  inputAction: {
    width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
  },
  listContent: {
    paddingBottom: 40,
  },
  searchIssue: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 2, flexDirection: 'row', alignItems: 'center', gap: 12 },
  searchIssueText: { flex: 1, fontSize: 13 },
  searchRetry: { minHeight: 48, justifyContent: 'center' },
  noResult: {
    padding: 24,
    textAlign: 'center',
    fontSize: 14,
  },
  myPlacesRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 12,
    marginBottom: 12,
  },
  iosMyPlacesRow: { marginBottom: 0 },
  iosMyPlaceCard: { justifyContent: 'center' },
  myPlaceCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  myPlaceIcon: {
    fontSize: 18,
  },
  myPlaceLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  myPlaceSub: {
    fontSize: 11,
    marginTop: 1,
  },
  kakaoAttribution: {
    fontSize: 11,
    textAlign: 'right',
    paddingVertical: 8,
    paddingRight: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  sectionAction: {
    fontSize: 13,
    fontWeight: '600',
  },
  recentToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  rowInfo: {
    flex: 1,
  },
  rowName: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  rowSub: {
    fontSize: 12,
  },
  rowBadge: {
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 8,
  },
  removeButton: {
    padding: 4,
    marginLeft: 8,
  },
  aiBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 6,
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  androidAiBanner: {
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  androidAiBannerLabel: {
    marginBottom: 0,
  },
  landingSkeleton: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  landingPlaceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  landingRowSkeleton: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  landingRowBody: {
    flex: 1,
  },
});
