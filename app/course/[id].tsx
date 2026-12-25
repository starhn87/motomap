import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import EmptyState from '@/components/ui/EmptyState';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import { useLegacyCourseGuide } from '@/hooks/useRidingGuides';

export default function LegacyCourseLinkScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const colors = Colors[useColorScheme() ?? 'light'];
  const {
    data: ridingGuideId,
    isLoading,
    isError,
    refetch,
  } = useLegacyCourseGuide(typeof id === 'string' ? id : null);

  if (ridingGuideId) {
    return <Redirect href={{ pathname: '/riding/[id]', params: { id: ridingGuideId, replaced: '1' } }} />;
  }
  return (
    <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.background }}>
      {isLoading ? (
        <ActivityIndicator color={colors.tint} accessibilityLabel="라이딩 추천 확인 중" />
      ) : isError ? (
        <EmptyState
          title="연결된 라이딩 추천을 확인하지 못했어요"
          actionLabel="다시 시도"
          onAction={() => { void refetch(); }}
        />
      ) : (
        <EmptyState
          title="이 링크에서 열 수 있는 콘텐츠가 없어요"
          actionLabel="지도로 돌아가기"
          onAction={() => router.dismissTo('/')}
        />
      )}
    </View>
  );
}
