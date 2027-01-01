import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, View, FlatList, Pressable, RefreshControl, StyleSheet } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { memo, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { router } from 'expo-router';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import type { AppNotification } from '@/lib/api/notifications';
import { findFocusedNotification, getNotificationListDestination } from '@/lib/notificationNavigation';
import { focusPlaceOnMap } from '@/lib/mapFocus';
import { fetchPlaceById } from '@/hooks/usePlace';
import { queryClient } from '@/lib/queryClient';
import { queryKeys } from '@/lib/queryKeys';
import { toast } from '@/lib/toast';
import { useNotifications, useMarkAllRead } from '@/hooks/useNotifications';
import { registerPushToken } from '@/lib/push';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';
import EmptyState from '@/components/ui/EmptyState';
import HighlightPulse from '@/components/ui/HighlightPulse';
import Skeleton, { SkeletonContainer } from '@/components/ui/Skeleton';
import { useTabOcclusion } from '@/components/navigation/tabOcclusion';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationFocusStore } from '@/stores/useNotificationFocusStore';
import { useContentHeaderInset } from '@/components/navigation/headerInset';
import { useTrackHeaderScroll } from '@/components/navigation/headerScroll';
import SwipeDeleteRow from './SwipeDeleteRow';
import { useDeleteActivityNotification } from '@/hooks/useActivityActions';
import type { ActivityListProps } from './ActivityScreen';

export function NotificationSkeletonList() {
  const headerInset = useContentHeaderInset();
  return (
    <View style={[styles.list, { paddingTop: headerInset + 16 }]}>
      {Array.from({ length: 5 }).map((_, index) => (
        <SkeletonContainer key={index} style={styles.notificationSkeleton}>
          <Skeleton width={26} height={26} radius={13} />
          <View style={styles.notificationSkeletonBody}>
            <Skeleton width="52%" height={14} />
            <Skeleton width="94%" height={13} style={{ marginTop: 8 }} />
            <Skeleton width="72%" height={13} style={{ marginTop: 5 }} />
            <Skeleton width={52} height={11} style={{ marginTop: 9 }} />
          </View>
        </SkeletonContainer>
      ))}
    </View>
  );
}

// "3분 전", "2시간 전", "5일 전", 그 이상은 날짜
function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}시간 전`;
  const day = Math.floor(hour / 24);
  if (day < 7) return `${day}일 전`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}.${d.getDate()}`;
}

type NotificationDestination = NonNullable<ReturnType<typeof getNotificationListDestination>>;

// 탭 포커스만 바뀌면 스와이프 행과 카드 본문은 다시 그리지 않는다.
const NotificationRow = memo(function NotificationRow({ item, colors, unread, pulseKey, relativeTime, busy, opening, onOpen, onDelete }: {
  item: AppNotification;
  colors: (typeof Colors)[keyof typeof Colors];
  unread: boolean;
  pulseKey?: string;
  relativeTime: string;
  busy: boolean;
  opening: boolean;
  onOpen: (id: string, destination: NotificationDestination) => Promise<void>;
  onDelete: (id: string) => void;
}) {
  const destination = getNotificationListDestination(item.data);
  return (
    <SwipeDeleteRow label="알림 삭제" message="이 알림을 삭제할까요?" busy={busy}
      onDelete={() => onDelete(item.id)}>
      {confirmDelete =>
        <HighlightPulse
          pulseKey={pulseKey}
          delay={450}
          tint={colors.tint}
          borderRadius={14}>
          <Pressable
            accessibilityActions={[{ name: 'delete', label: '알림 삭제' }]}
            onAccessibilityAction={event => { if (event.nativeEvent.actionName === 'delete') confirmDelete(); }}
            accessible
            accessibilityRole={destination ? 'button' : undefined}
            accessibilityState={opening ? { busy: true, disabled: true } : undefined}
            disabled={opening}
            onPress={destination ? () => onOpen(item.id, destination) : undefined}
            style={({ pressed }) => [
              styles.item,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              destination && pressed && { opacity: 0.7 },
            ]}>
            <View style={styles.itemIcon}>
              {item.type === 'notice' ? (
                <Ionicons name="megaphone-outline" size={20} color={colors.tint} />
              ) : item.type === 'feedback_reply' ? (
                <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.tint} />
              ) : item.type.startsWith('course') || item.type.startsWith('riding_guide') ? (
                <MaterialCommunityIcons name="road-variant" size={20} color={colors.tint} />
              ) : (
                <Ionicons name="location-outline" size={20} color={colors.tint} />
              )}
            </View>
            <View style={styles.itemBody}>
              <View style={styles.itemHeader}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>
                  {item.title}
                </Text>
                {unread && (
                  <View style={[styles.unreadDot, { backgroundColor: colors.tint }]} />
                )}
              </View>
              {/* 알림 목록이 본문 전문을 볼 수 있는 유일한 곳 — 말줄임 없이 그대로 보여준다 */}
              <Text style={[styles.itemText, { color: colors.textSecondary }]}>
                {item.body}
              </Text>
              <Text style={[styles.itemTime, { color: colors.textSecondary }]}>
                {relativeTime}
              </Text>
            </View>
            {opening ? <ActivityIndicator size="small" color={colors.textSecondary} /> :
              destination && <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />}
          </Pressable>
      </HighlightPulse>}
    </SwipeDeleteRow>
  );
});

export default function NotificationsList({ active = true, scrollRef }: ActivityListProps) {
  const headerInset = useContentHeaderInset();
  const deletion = useDeleteActivityNotification();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const userId = useAuthStore(state => state.user?.id);
  const visible = active && !!userId;
  const bottomInset = useTabOcclusion();
  const { data: notifications, isLoading, isError, refetch } = useNotifications(visible);
  const pull = usePullToRefresh(refetch, userId);
  const trackHeaderScroll = useTrackHeaderScroll(visible, { hasContent: !!notifications?.length });
  const { mutate: markAllRead } = useMarkAllRead();
  // 들어온 순간 안 읽었던 알림들. 곧바로 읽음 처리하면 목록이 다시 조회되면서
  // 표시가 지워지므로, 이 화면에 머무는 동안은 이 스냅샷으로 새 알림을 표시한다.
  const [arrivedUnread, setArrivedUnread] = useState<Set<string> | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const placeRequest = useRef<{ notificationId: string } | null>(null);

  useEffect(() => {
    setOpeningId(null);
    return () => { placeRequest.current = null; };
  }, [visible, userId]);

  const openNotification = useCallback(async (notificationId: string, destination: NotificationDestination) => {
    if (destination.kind !== 'place') {
      placeRequest.current = null;
      setOpeningId(null);
      router.push(destination.path as never);
      return;
    }
    if (placeRequest.current?.notificationId === notificationId) return;
    const request = { notificationId };
    placeRequest.current = request;
    setOpeningId(notificationId);
    try {
      const place = await queryClient.fetchQuery({
        queryKey: queryKeys.places.detail(destination.id),
        queryFn: () => fetchPlaceById(destination.id),
      });
      if (placeRequest.current !== request) return;
      if (place) focusPlaceOnMap(destination.id, { source: 'notification', preview: true, place });
      else toast.info('현재 지도에서 볼 수 없는 장소예요');
    } catch {
      if (placeRequest.current === request) toast.error('장소를 불러오지 못했어요');
    } finally {
      if (placeRequest.current === request) {
        placeRequest.current = null;
        setOpeningId(null);
      }
    }
  }, []);

  const listRef = useRef<FlatList<AppNotification>>(null);
  useImperativeHandle(scrollRef, () => ({
    scrollToTop: () => listRef.current?.scrollToOffset({ offset: 0, animated: true }),
  }), []);

  // 푸시를 눌러 왔으면 목록을 새로 받은 뒤 그 알림으로 스크롤해 한 번 강조한다.
  // 그사이 직접 스크롤하거나 목록을 떠나면 그만둔다.
  const focusRequest = useNotificationFocusStore(state => state.request);
  const finishFocus = useNotificationFocusStore(state => state.finish);
  const [pulse, setPulse] = useState<{ id: string; key: string } | null>(null);
  const focusing = useRef<{ retry: (index: number, offset: number) => void; stop: () => void } | null>(null);
  useEffect(() => {
    if (!visible || !focusRequest) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      clearTimeout(timer);
      if (focusing.current !== current) return;
      focusing.current = null;
      finishFocus(focusRequest);
    };
    let attempts = 0;
    let missed = false;
    const reveal = (index: number, id: string) => {
      if (focusing.current !== current) return;
      missed = false;
      // 글이 길어도 제목부터 보이게 헤더 바로 아래에 맞춘다.
      listRef.current?.scrollToIndex({ index, viewPosition: 0, viewOffset: headerInset + 16, animated: true });
      if (missed && ++attempts < 8) {
        timer = setTimeout(() => reveal(index, id), 350);
        return;
      }
      setPulse({ id, key: String(Date.now()) });
      stop();
    };
    const current = {
      stop,
      // 가변 높이 카드라 아직 재지 않은 구간은 어림한 자리로 옮긴 뒤 다시 맞춘다.
      retry: (index: number, averageLength: number) => {
        missed = true;
        listRef.current?.scrollToOffset({ offset: averageLength * index, animated: true });
      },
    };
    focusing.current = current;
    setPulse(null);
    // 이미 보던 목록이면 새 알림도 표시하고 읽음 처리하도록 스냅샷을 새로 잡는다.
    setArrivedUnread(null);
    void refetch().then(({ data }) => {
      if (focusing.current !== current) return;
      const target = data && findFocusedNotification(data, focusRequest);
      if (!data || !target) { stop(); return; }
      // 새로 받은 목록이 그려진 뒤 옮긴다.
      timer = setTimeout(() => reveal(data.indexOf(target), target.id), 350);
    });
    return stop;
    // 요청마다 한 번만 실행한다. 헤더 높이가 바뀌어도 다시 끌고 가지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, focusRequest]);

  // 알림을 보러 온 사람에게 묻는 게 가장 맥락이 맞다. 이미 허용됐으면 창은 안 뜨고
  // 토큰만 갱신되며, 거부한 적 있으면 조용히 지나간다.
  useEffect(() => {
    if (visible) void registerPushToken(true);
  }, [visible, userId]);

  // 들어올 때마다 스냅샷을 새로 잡는다 — 화면이 재사용되면 이전 방문의 스냅샷이
  // 남아 새 알림에 점이 안 붙고 읽음 처리까지 건너뛴다(뱃지가 계속 남는다).
  useEffect(() => {
    if (visible) setArrivedUnread(null);
  }, [visible, userId]);

  // 화면에 들어오면 전부 읽음 처리 (뱃지 해소). 표시는 위 스냅샷이 맡는다.
  // 푸시를 눌러 왔으면 새 목록을 받은 뒤 처리한다. 먼저 하면 진행 중인 조회가 취소된다.
  useEffect(() => {
    if (!visible || arrivedUnread || !notifications || focusRequest) return;
    const unread = new Set(notifications.filter((n) => !n.readAt).map((n) => n.id));
    setArrivedUnread(unread);
    if (unread.size > 0) markAllRead();
  }, [visible, notifications, arrivedUnread, focusRequest, markAllRead]);

  const mutateDelete = deletion.mutate;
  const deleteFromList = useCallback((id: string) => {
    if (userId) mutateDelete({ id, userId });
  }, [mutateDelete, userId]);

  if (isLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <NotificationSkeletonList />
      </View>
    );
  }

  if (isError && !notifications?.length) {
    return <EmptyState title="알림을 불러오지 못했어요"
      actionLabel="다시 시도" onAction={() => { void refetch(); }} />;
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {!notifications?.length ? (
        <EmptyState
          icon={<Ionicons name="notifications-outline" size={44} color={colors.textSecondary} />}
          title="아직 알림이 없습니다"
          actionLabel="제보하러 가기"
          onAction={() => router.navigate('/submit')}
        />
      ) : (
        <FlatList
          contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
          onScroll={trackHeaderScroll} scrollEventThrottle={16}
          ref={listRef}
          onScrollBeginDrag={() => { focusing.current?.stop(); setPulse(null); }}
          data={notifications}
          ListHeaderComponent={isError ? <Text style={{ color: colors.textSecondary }}>최신 알림을 불러오지 못했어요.</Text> : null}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, { paddingTop: headerInset + 16, paddingBottom: 16 + bottomInset }]}
          scrollIndicatorInsets={{ top: headerInset }}
          refreshControl={<RefreshControl refreshing={pull.refreshing} onRefresh={pull.onRefresh} tintColor={colors.tint} />}
          onScrollToIndexFailed={info => focusing.current?.retry(info.index, info.averageItemLength)}
          renderItem={({ item }) => <NotificationRow item={item} colors={colors}
            unread={arrivedUnread?.has(item.id) ?? false}
            pulseKey={item.id === pulse?.id ? pulse.key : undefined}
            relativeTime={timeAgo(item.createdAt)} busy={deletion.isPending} opening={openingId === item.id}
            onOpen={openNotification} onDelete={deleteFromList} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  list: {
    padding: 16,
    gap: 10,
  },
  item: {
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
  },
  notificationSkeleton: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
  },
  notificationSkeletonBody: {
    flex: 1,
  },
  itemIcon: {
    width: 26,
    alignItems: 'center',
    marginTop: 2,
  },
  itemBody: {
    flex: 1,
    gap: 3,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  itemText: {
    fontSize: 13,
    lineHeight: 19,
  },
  itemTime: {
    fontSize: 11,
    marginTop: 2,
  },
});
