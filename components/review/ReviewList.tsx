import { APP_FONT_STYLE } from '@/lib/typography';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import BikeIcon from '@/components/ui/BikeIcon';
import {
  View,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Text, useAppTypographyStyle } from '@/components/ui/AppText';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { Image as RNImage } from 'expo-image';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { useState, useEffect, useMemo } from 'react';

import Colors, { semantic } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToggleReviewLike, useUpdateReview, useDeleteReview, type useReviews } from '@/hooks/useReviews';
import { useBlockedIds, useBlockUser } from '@/hooks/useBlocks';
import { pickImages, uploadImage } from '@/lib/uploadImage';
import { toast } from '@/lib/toast';
import { appAlert } from '@/lib/dialog';
import { simpleConfirmation } from '@/components/ui/simpleConfirmation';
import { nativeUI } from '@/lib/nativeUI';
import ReportSheet from '@/components/report/ReportSheet';
import ImageViewer from '@/components/ui/ImageViewer';
import HighlightPulse from '@/components/ui/HighlightPulse';
import Skeleton, { SkeletonContainer } from '@/components/ui/Skeleton';
import StarRating from './StarRating';
import PhotoDragList from './PhotoDragList';
import type { ReviewTarget } from '@/lib/api/reviews';
import type { Review } from '@/types';

interface ReviewPhotoItem {
  url: string;
  review: Review;
  indexInReview: number;
}

type ViewerState =
  | { kind: 'avatar'; photos: string[]; index: number }
  | { kind: 'reviews'; items: ReviewPhotoItem[]; index: number };

function ReviewActionsMenu({ isOwner, onEdit, onDelete, onReport, onBlock }: {
  isOwner: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onReport: () => void;
  onBlock: () => void;
}) {
  const scheme = useColorScheme() ?? 'light';
  if (!nativeUI) return null;
  const { Host, Menu, Image, Button } = nativeUI.views;
  const { accessibilityLabel, buttonStyle, contentShape, frame, rotationEffect, shapes } = nativeUI.modifiers;
  return (
    <Host colorScheme={scheme} ignoreSafeArea="container" style={{ width: 44, height: 44 }}>
      <Menu label={<Image systemName="ellipsis" size={17} color={Colors[scheme].textSecondary}
        modifiers={[rotationEffect(90), frame({ width: 44, height: 44 }), contentShape(shapes.rectangle())]} />}
        modifiers={[buttonStyle('plain'), accessibilityLabel('리뷰 더보기')]}>
        {isOwner ? <>
          <Button label="수정" systemImage="pencil" onPress={onEdit} />
          <Button label="삭제" systemImage="trash" role="destructive" onPress={onDelete} />
        </> : <>
          <Button label="신고" systemImage="flag" onPress={onReport} />
          <Button label="차단" systemImage="hand.raised" role="destructive" onPress={onBlock} />
        </>}
      </Menu>
    </Host>
  );
}

export function ReviewListSkeleton() {
  return (
    <View style={styles.container}>
      {[0, 1].map((index) => (
        <SkeletonContainer key={index} style={styles.reviewSkeleton}>
          <View style={styles.reviewSkeletonHeader}>
            <Skeleton width={28} height={28} radius={14} />
            <View style={styles.reviewSkeletonUser}>
              <Skeleton width="42%" height={13} />
              <Skeleton width={76} height={11} style={{ marginTop: 5 }} />
            </View>
            <Skeleton width={72} height={14} />
          </View>
          <Skeleton width="92%" height={13} style={{ marginTop: 12 }} />
          <Skeleton width="68%" height={13} style={{ marginTop: 6 }} />
          <Skeleton width={64} height={11} style={{ marginTop: 12 }} />
        </SkeletonContainer>
      ))}
    </View>
  );
}

function ReviewPhotoOverlay({ review }: { review: Review }) {
  return (
    <View pointerEvents="none" style={styles.photoOverlay}>
      <View style={styles.photoOverlayHeader}>
        <Text style={styles.photoOverlayName} numberOfLines={1}>
          {review.userName}
        </Text>
        <Text style={styles.photoOverlayStars}>
          {'★'.repeat(review.rating)}
          {'☆'.repeat(Math.max(0, 5 - review.rating))}
        </Text>
      </View>
      {!!review.bikeModel && <Text style={styles.photoOverlayBike} numberOfLines={1}>{review.bikeModel}</Text>}
      {review.content ? (
        <Text style={styles.photoOverlayContent} numberOfLines={3}>
          {review.content}
        </Text>
      ) : null}
    </View>
  );
}

interface Props {
  onInputFocus?: () => void;
  target: ReviewTarget;
  reviewQuery: ReturnType<typeof useReviews>;
  allowWriting: boolean;
  /** 이 리뷰로 스크롤·강조 — key(nonce)가 바뀔 때마다 다시 반짝인다 */
  highlight?: { id: string; key: string } | null;
  /** 강조 대상 리뷰 카드의 y(리스트 루트 기준)를 부모에 보고 — 스크롤 목표 계산용 */
  onHighlightLayout?: (y: number) => void;
}

export default function ReviewList({ target, reviewQuery, allowWriting, highlight, onHighlightLayout, onInputFocus }: Props) {
  const inputTypography = useAppTypographyStyle(styles.editInput);
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const user = useAuthStore((s) => s.user);
  const showNativeMenu = !!user && !!nativeUI;
  const {
    data: reviewPages,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = reviewQuery;
  const reviews = useMemo(() => reviewPages?.pages.flat(), [reviewPages]);
  const { mutate: toggleLike } = useToggleReviewLike(target);

  // 내 리뷰에서 진입한 강조 대상이 아직 안 실린 페이지에 있으면 찾을 때까지 더 받는다
  useEffect(() => {
    if (!highlight || !reviews || isFetchingNextPage || !hasNextPage) return;
    if (!reviews.some((r) => r.id === highlight.id)) void fetchNextPage();
  }, [highlight?.id, reviews, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const { mutateAsync: updateReview } = useUpdateReview(target);
  const { mutateAsync: removeReview } = useDeleteReview(target);
  const blockedIds = useBlockedIds();
  const { mutateAsync: blockUserFn } = useBlockUser();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(0);
  const [editContent, setEditContent] = useState('');
  const [editPhotos, setEditPhotos] = useState<string[]>([]);
  const [editPicking, setEditPicking] = useState(false);
  // 사진 업로드 포함 저장 전 과정을 잠가 연타 중복 저장을 막는다
  const [savingEdit, setSavingEdit] = useState(false);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);

  const visibleReviews = useMemo(
    () => reviews?.filter((review) => !blockedIds.has(review.userId)),
    [reviews, blockedIds],
  );
  const reviewPhotoItems = useMemo<ReviewPhotoItem[]>(
    () =>
      visibleReviews?.flatMap((review) =>
        review.photos.map((url, indexInReview) => ({ url, review, indexInReview })),
      ) ?? [],
    [visibleReviews],
  );
  const viewerReviewItems = viewer?.kind === 'reviews' ? viewer.items : null;
  const viewerPhotos = useMemo(
    () =>
      viewerReviewItems
        ? viewerReviewItems.map((item) => item.url)
        : viewer?.kind === 'avatar'
          ? viewer.photos
          : [],
    [viewer, viewerReviewItems],
  );

  if (isLoading) {
    return <ReviewListSkeleton />;
  }

  if (!visibleReviews?.length) {
    return (
      <Text style={[styles.empty, { color: colors.textSecondary }]}>
        {!allowWriting ? '아직 리뷰가 없어요.'
          : user ? '첫 리뷰를 남겨보세요.'
          : '로그인하고 첫 리뷰를 남겨보세요.'}
      </Text>
    );
  }

  const handleBlock = (userId: string, userName: string) => {
    appAlert(
      `${userName} 차단`,
      '이 사용자의 리뷰가 더 이상 표시되지 않습니다.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '차단',
          style: 'destructive',
          onPress: async () => {
            try {
              await blockUserFn(userId);
            } catch (error: any) {
              toast.error('차단에 실패했습니다.', error.message);
            }
          },
        },
      ]
    );
  };

  const handleLike = (review: { id: string; likedByMe: boolean }) => {
    if (!user) {
      toast.info('로그인이 필요합니다.');
      return;
    }
    toggleLike({ id: review.id, liked: review.likedByMe });
  };

  const handleEdit = (review: any) => {
    setEditingId(review.id);
    setEditRating(review.rating);
    setEditContent(review.content);
    setEditPhotos(review.photos ?? []);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditRating(0);
    setEditContent('');
    setEditPhotos([]);
  };

  const handleAddEditPhotos = async () => {
    if (editPicking) return;
    const remaining = 5 - editPhotos.length;
    if (remaining <= 0) {
      toast.info('사진은 최대 5장까지입니다.');
      return;
    }
    setEditPicking(true);
    try {
      const uris = await pickImages(remaining);
      if (uris.length > 0) {
        setEditPhotos((prev) => [...prev, ...uris]);
      }
    } finally {
      setEditPicking(false);
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (savingEdit) return;
    if (editRating === 0) {
      toast.info('별점을 선택해주세요.');
      return;
    }
    setSavingEdit(true);
    try {
      const finalPhotos: string[] = [];
      for (const photo of editPhotos) {
        if (photo.startsWith('http')) {
          finalPhotos.push(photo);
        } else {
          const url = await uploadImage(photo, `reviews/${target.kind}-${target.id}`);
          finalPhotos.push(url);
        }
      }
      const previousDraft = {
        rating: editRating,
        content: editContent,
        photos: editPhotos,
      };
      const updatePromise = updateReview({
        id,
        rating: editRating,
        content: editContent.trim(),
        photos: finalPhotos,
      });
      handleCancelEdit();
      try {
        await updatePromise;
      } catch (error) {
        setEditingId(id);
        setEditRating(previousDraft.rating);
        setEditContent(previousDraft.content);
        setEditPhotos(previousDraft.photos);
        throw error;
      }
    } catch (error: any) {
      toast.error('수정에 실패했습니다.', error.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = (id: string) => {
    simpleConfirmation('리뷰 삭제', '정말 삭제하시겠습니까?', {
      text: '삭제',
      style: 'destructive',
      onPress: async () => {
        try {
          await removeReview(id);
        } catch (error: any) {
          toast.error('삭제에 실패했습니다.', error.message);
        }
      },
    });
  };

  return (
    <View style={styles.container}>
      {!user && allowWriting && (
        <Text style={{ color: colors.textSecondary }}>리뷰를 작성하려면 로그인해 주세요.</Text>
      )}
      {visibleReviews.map((review) => {
        const isOwner = user?.id === review.userId;
        const isEditing = isOwner && editingId === review.id;

        const isHighlight = highlight?.id === review.id;
        return (
          <HighlightPulse
            key={review.id}
            pulseKey={isHighlight ? highlight!.key : undefined}
            // 시트 확장(~200ms 후 시작) + 스크롤(950ms 후 시작)이 끝난 뒤 반짝
            delay={1400}
            tint={colors.tint}
            borderRadius={12}
            onLayout={isHighlight ? (e) => onHighlightLayout?.(e.nativeEvent.layout.y) : undefined}
            style={[
              styles.reviewItem,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.reviewHeader}>
              <View style={styles.reviewUser}>
                {review.avatarUrl ? (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      setViewer({ kind: 'avatar', photos: [review.avatarUrl!], index: 0 })
                    }>
                    <RNImage source={{ uri: review.avatarUrl }} style={styles.avatarImage} />
                  </TouchableOpacity>
                ) : (
                  <View style={[styles.avatar, { backgroundColor: colors.tint }]}>
                    <Text style={[styles.avatarText, { color: colors.background }]}>
                      {review.userName.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                )}
                <View>
                  <Text style={[styles.userName, { color: colors.text }]}>
                    {review.userName}
                  </Text>
                  {review.bikeModel ? (
                    <View style={styles.bikeBadgeRow}>
                      <BikeIcon size={15} color={colors.tint} />
                      <Text style={[styles.bikeBadge, { color: colors.tint }]}>{review.bikeModel}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
              {!isEditing && (
                <StarRating rating={review.rating} size={14} readonly />
              )}
            </View>

            {isEditing ? (
              <View style={styles.editForm}>
                <StarRating rating={editRating} onRate={setEditRating} size={24} />
                <BottomSheetTextInput
                  onFocus={onInputFocus}
                  style={[
                    APP_FONT_STYLE,
                    styles.editInput,
                    inputTypography,
                    {
                      backgroundColor: colors.surfaceElevated,
                      color: colors.text,
                      borderColor: colors.border,
                    },
                  ]}
                  value={editContent}
                  onChangeText={setEditContent}
                  multiline
                  numberOfLines={2}
                />
                <PhotoDragList
                  uris={editPhotos}
                  onChange={setEditPhotos}
                  onAdd={handleAddEditPhotos}
                  max={5}
                  loading={editPicking}
                />
                <View style={styles.editButtons}>
                  <TouchableOpacity activeOpacity={0.7} onPress={handleCancelEdit} style={styles.cancelButton}>
                    <Text style={[styles.cancelText, { color: colors.textSecondary }]}>취소</Text>
                  </TouchableOpacity>
                  <TouchableOpacity activeOpacity={0.7}
                    onPress={() => handleSaveEdit(review.id)}
                    disabled={savingEdit}
                    style={[
                      styles.saveButton,
                      { backgroundColor: colors.tint, opacity: savingEdit ? 0.6 : 1 },
                    ]}>
                    {savingEdit ? (
                      <ActivityIndicator size="small" color={colors.background} />
                    ) : (
                      <Text style={[styles.saveText, { color: colors.background }]}>저장</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <>
                {review.content ? (
                  <Text style={[styles.reviewContent, { color: colors.text }]}>
                    {review.content}
                  </Text>
                ) : null}
                {review.photos.length > 0 && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.reviewPhotos}>
                    {review.photos.map((url, i) => (
                      <TouchableOpacity
                        key={`${url}-${i}`}
                        activeOpacity={0.7}
                        onPress={() => {
                          const index = reviewPhotoItems.findIndex(
                            (item) =>
                              item.review.id === review.id && item.indexInReview === i,
                          );
                          setViewer({
                            kind: 'reviews',
                            items: reviewPhotoItems,
                            index: Math.max(0, index),
                          });
                        }}>
                        <RNImage source={{ uri: url }} style={styles.reviewPhoto} />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}
                <View style={styles.reviewFooter}>
                  <View style={styles.footerLeft}>
                    <Text style={[styles.reviewDate, { color: colors.textSecondary }]}>
                      {new Date(review.createdAt).toLocaleDateString('ko-KR')}
                    </Text>
                    {showNativeMenu ? null : isOwner ? (
                      <View style={styles.actions}>
                        <TouchableOpacity activeOpacity={0.7} onPress={() => handleEdit(review)}>
                          <Text style={[styles.actionText, { color: colors.tint }]}>수정</Text>
                        </TouchableOpacity>
                        <TouchableOpacity activeOpacity={0.7} onPress={() => handleDelete(review.id)}>
                          <Text style={[styles.actionText, { color: semantic.danger }]}>삭제</Text>
                        </TouchableOpacity>
                      </View>
                    ) : user ? (
                      <View style={styles.actions}>
                        <TouchableOpacity activeOpacity={0.7} onPress={() => setReportingId(review.id)}>
                          <Text style={[styles.actionText, { color: colors.textSecondary }]}>신고</Text>
                        </TouchableOpacity>
                        <TouchableOpacity activeOpacity={0.7} onPress={() => handleBlock(review.userId, review.userName)}>
                          <Text style={[styles.actionText, { color: colors.textSecondary }]}>차단</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.footerRight}>
                    {isOwner ? (
                      // 내 리뷰는 누를 수 없으니 받은 수만, 0이면 감춘다
                      review.likeCount > 0 && (
                        <View style={styles.likeButton}>
                          <MaterialCommunityIcons name="thumb-up" size={15} color={colors.textSecondary} />
                          <Text style={[styles.likeCount, { color: colors.textSecondary }]}>
                            {review.likeCount}
                          </Text>
                        </View>
                      )
                    ) : (
                      <TouchableOpacity activeOpacity={0.7}
                        onPress={() => handleLike(review)}
                        hitSlop={8}
                        style={styles.likeButton}>
                        <MaterialCommunityIcons
                          name={review.likedByMe ? 'thumb-up' : 'thumb-up-outline'}
                          size={15}
                          color={review.likedByMe ? colors.tint : colors.textSecondary}
                        />
                        {review.likeCount > 0 && (
                          <Text
                            style={[
                              styles.likeCount,
                              { color: review.likedByMe ? colors.tint : colors.textSecondary },
                            ]}>
                            {review.likeCount}
                          </Text>
                        )}
                      </TouchableOpacity>
                    )}
                    {showNativeMenu && (
                      <ReviewActionsMenu isOwner={isOwner}
                        onEdit={() => handleEdit(review)}
                        onDelete={() => handleDelete(review.id)}
                        onReport={() => setReportingId(review.id)}
                        onBlock={() => handleBlock(review.userId, review.userName)}
                      />
                    )}
                  </View>
                </View>
              </>
            )}
          </HighlightPulse>
        );
      })}

      {hasNextPage && (
        <TouchableOpacity activeOpacity={0.7}
          onPress={() => void fetchNextPage()}
          disabled={isFetchingNextPage}
          style={[
            styles.moreButton,
            { borderColor: colors.border, opacity: isFetchingNextPage ? 0.6 : 1 },
          ]}>
          {isFetchingNextPage ? (
            <ActivityIndicator size="small" color={colors.tint} />
          ) : (
            <Text style={[styles.moreText, { color: colors.text }]}>리뷰 더 보기</Text>
          )}
        </TouchableOpacity>
      )}

      <ReportSheet
        visible={!!reportingId}
        onClose={() => setReportingId(null)}
        targetType="review"
        targetId={reportingId ?? ''}
      />
      <ImageViewer
        visible={!!viewer}
        photos={viewerPhotos}
        initialIndex={viewer?.index ?? 0}
        onClose={() => setViewer(null)}
        renderFooter={
          viewerReviewItems
            ? (index) => {
                const review = viewerReviewItems[index]?.review;
                return review ? <ReviewPhotoOverlay review={review} /> : null;
              }
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  photoOverlay: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  photoOverlayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  photoOverlayName: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  photoOverlayBike: { color: '#D4D4D8', fontSize: 12, marginTop: 4 },
  photoOverlayStars: {
    color: '#FACC15',
    fontSize: 13,
  },
  photoOverlayContent: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    lineHeight: 19,
  },
  moreButton: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  moreText: { fontSize: 14, fontWeight: '600' },
  container: { gap: 10 },
  reviewSkeleton: { padding: 14 },
  reviewSkeletonHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reviewSkeletonUser: { flex: 1 },
  empty: { fontSize: 13, textAlign: 'center', marginVertical: 16 },
  reviewItem: { padding: 14, borderRadius: 12, borderWidth: 1 },
  reviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reviewUser: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  avatarText: { fontSize: 12, fontWeight: '700' },
  userName: { fontSize: 13, fontWeight: '600' },
  reviewContent: { fontSize: 13, lineHeight: 19, marginBottom: 6 },
  reviewPhotos: { marginBottom: 8 },
  reviewPhoto: { width: 80, height: 80, borderRadius: 8, marginRight: 6 },
  footerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  footerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  likeButton: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  likeCount: { fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
  reviewFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewDate: { fontSize: 11 },
  bikeBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bikeBadge: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  actions: { flexDirection: 'row', gap: 12 },
  actionText: { fontSize: 12, fontWeight: '600' },
  editForm: { gap: 10 },
  editInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    minHeight: 50,
    textAlignVertical: 'top',
  },
  editButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  cancelButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  cancelText: { fontSize: 13, fontWeight: '600' },
  saveButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveText: { fontSize: 13, fontWeight: '600' },
});
