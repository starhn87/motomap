import { useRevealKeyboardInput } from '@/hooks/useRevealKeyboardInput';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
  BottomSheetTextInput,
  type BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import type { BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import {
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text, useAppTypographyStyle } from '@/components/ui/AppText';
import { APP_FONT_STYLE } from '@/lib/typography';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import AndroidReportReasonRow from '@/components/report/AndroidReportReasonRow';
import {
  PLACE_CHANGE_REASONS,
  submitPlaceChangeReport,
  type PlaceChangeReason,
} from '@/lib/api/placeChangeReports';
import { registerPushToken } from '@/lib/push';
import { toast } from '@/lib/toast';
import type { PlaceOperationalStatus } from '@/types';

interface Props {
  visible: boolean;
  placeId: string;
  placeName: string;
  operationalStatus?: PlaceOperationalStatus;
  onClose: () => void;
}

const SNAP_POINTS = ['85%'];

export default function PlaceChangeReportSheet({
  visible,
  placeId,
  placeName,
  operationalStatus,
  onClose,
}: Props) {
  const inputTypography = useAppTypographyStyle(styles.input);
  const scrollRef = useRef<BottomSheetScrollViewMethods>(null);
  const keyboardInput = useRevealKeyboardInput(scrollRef);
  const { bottom } = useSafeAreaInsets();
  const bottomSheetRef = useRef<BottomSheet>(null);
  const requestedVisibleRef = useRef(visible);
  const closingIntentRef = useRef(false);
  requestedVisibleRef.current = visible;
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [reason, setReason] = useState<PlaceChangeReason | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const reasons = PLACE_CHANGE_REASONS.filter((option) =>
    operationalStatus === 'temporarily_closed'
      ? option.key !== 'temporarily_closed'
      : option.key !== 'reopened',
  );

  const resetForm = () => {
    setReason(null);
    setDescription('');
  };

  // 닫힌 인스턴스를 계속 유지해 아래 스와이프·취소·제출 완료가 모두 같은
  // 바텀시트 닫힘 전환을 탄다. 부모 상태는 애니메이션이 끝난 뒤에만 닫는다.
  useLayoutEffect(() => {
    if (visible) {
      // 새 열기 요청은 진행 중이던 과거 닫힘보다 항상 최신이다.
      closingIntentRef.current = false;
      bottomSheetRef.current?.snapToIndex(0);
    } else {
      bottomSheetRef.current?.close();
    }
  }, [visible]);

  // 시트가 내려가기 시작할 때 부모의 열림 상태를 먼저 해제한다. 시트가 거의
  // 사라져 아래 버튼이 다시 눌릴 때까지 true가 남으면 true→true라 재열림
  // 요청이 유실된다. 컴포넌트는 계속 마운트되어 닫힘 애니메이션에는 영향 없다.
  const handleSheetAnimate = (_fromIndex: number, toIndex: number) => {
    if (toIndex === -1 && requestedVisibleRef.current) {
      closingIntentRef.current = true;
      onClose();
    }
  };

  const handleSheetClosed = () => {
    // 이전 닫힘이 끝나기 전에 새 열기 요청이 들어온 경우, 오래된 완료 이벤트가
    // 새 요청을 이기지 않도록 즉시 첫 스냅으로 되돌린다.
    if (requestedVisibleRef.current && !closingIntentRef.current) {
      bottomSheetRef.current?.snapToIndex(0);
    } else {
      closingIntentRef.current = false;
      resetForm();
    }
  };

  const handleClose = () => {
    if (submitting) return;
    Keyboard.dismiss();
    bottomSheetRef.current?.close();
  };

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        // 닫힌 위치가 화면 높이의 소수점 때문에 -0.9999…로 계산되기도 한다. -1로 두면 투명한 배경이 닫힌 뒤에도 터치를 막는다(MAP-092).
        disappearsOnIndex={-0.99}
        opacity={0.4}
        pressBehavior={submitting ? 'none' : 'close'}
      />
    ),
    [submitting],
  );

  const handleSubmit = async () => {
    Keyboard.dismiss();
    if (!reason) {
      toast.info('달라진 정보를 선택해주세요.');
      return;
    }
    setSubmitting(true);
    try {
      await submitPlaceChangeReport({ placeId, reason, description });
      // 승인·반려 결과를 받을 맥락이 분명한 시점에 알림 권한을 확인한다.
      // 내부에서 실패를 삼키므로 제보 접수 결과에는 영향을 주지 않는다.
      await registerPushToken(true);

      toast.success('장소 정보를 제보했어요.', '확인 후 반영할게요.');
      bottomSheetRef.current?.close();
    } catch (error: any) {
      toast.error('제보하지 못했어요.', error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      ref={bottomSheetRef}
      index={-1}
      animateOnMount={false}
      snapPoints={SNAP_POINTS}
      enableDynamicSizing={false}
      enablePanDownToClose={!submitting}
      enableBlurKeyboardOnGesture
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      onAnimate={handleSheetAnimate}
      onClose={handleSheetClosed}
      backdropComponent={renderBackdrop}
      backgroundStyle={{
        backgroundColor: colors.surfaceElevated,
        borderColor: colors.border,
        borderWidth: 1,
        borderBottomWidth: 0,
        borderRadius: 24,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.border }}
      containerStyle={styles.sheetContainer}>
      <BottomSheetScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.sheetContent,
          Platform.OS === 'android' && { paddingBottom: Math.max(36, bottom + 12) },
        ]}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        bounces={false}
        showsVerticalScrollIndicator={false}>
          <Text style={[styles.title, { color: colors.text }]}>장소 정보 제보</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={2}>
            {placeName}
          </Text>

          <View style={styles.reasonList} accessibilityRole={Platform.OS === 'android' ? 'radiogroup' : undefined}>
            {reasons.map((option) => {
              const selected = reason === option.key;
              if (Platform.OS === 'android') {
                return (
                  <AndroidReportReasonRow key={option.key} label={option.label} description={option.description}
                    selected={selected} disabled={submitting} onPress={() => setReason(option.key)} />
                );
              }
              return (
                <Pressable
                  key={option.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    setReason(option.key);
                  }}
                  style={({ pressed }) => [
                    styles.reasonItem,
                    {
                      backgroundColor: selected ? colors.tint + '14' : colors.surface,
                      borderColor: selected ? colors.tint : colors.border,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}>
                  <MaterialIcons
                    name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                    size={21}
                    color={selected ? colors.tint : colors.textSecondary}
                  />
                  <View style={styles.reasonCopy}>
                    <Text style={[styles.reasonLabel, { color: colors.text }]}>
                      {option.label}
                    </Text>
                    {!!option.description && (
                      <Text style={[styles.reasonDescription, { color: colors.textSecondary }]}>
                        {option.description}
                      </Text>
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <BottomSheetTextInput
            onFocus={keyboardInput.onFocus}
            accessibilityLabel="제보 상세 내용 (선택)"
            style={[
              APP_FONT_STYLE,
              styles.input,
              inputTypography,
              {
                backgroundColor: colors.surface,
                color: colors.text,
                borderColor: colors.border,
              },
            ]}
            placeholder="확인한 내용을 알려주세요 (선택)"
            placeholderTextColor={colors.textSecondary}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={3}
            maxLength={500}
            textAlignVertical="top"
          />

          <Text style={[styles.notice, { color: colors.textSecondary }]}>
            운영자가 확인한 뒤 반영해요.
          </Text>

          <View style={styles.buttons}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting }}
              onPress={handleClose}
              disabled={submitting}
              style={({ pressed }) => [
                styles.cancelButton,
                { borderColor: colors.border, opacity: pressed || submitting ? 0.6 : 1 },
              ]}>
              <Text style={[styles.cancelText, { color: colors.text }]}>취소</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={submitting ? '제보 중' : '제보하기'}
              accessibilityState={{ disabled: submitting, busy: submitting }}
              onPress={handleSubmit}
              disabled={submitting}
              style={({ pressed }) => [
                styles.submitButton,
                { backgroundColor: colors.tint, opacity: pressed || submitting ? 0.6 : 1 },
              ]}>
              <Text style={[styles.submitText, { color: colors.background }]}>
                {submitting ? '제보 중...' : '제보하기'}
              </Text>
            </Pressable>
          </View>
      </BottomSheetScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    zIndex: 40,
  },
  sheetContent: {
    padding: 20,
    paddingBottom: 36,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 5,
    marginBottom: 18,
    fontSize: 14,
    lineHeight: 20,
  },
  reasonList: {
    gap: 8,
  },
  reasonItem: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reasonCopy: {
    flex: 1,
    gap: 2,
  },
  reasonLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  reasonDescription: {
    fontSize: 12,
  },
  input: {
    minHeight: 82,
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  notice: {
    marginTop: 10,
    fontSize: 12,
    lineHeight: 18,
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 18,
  },
  cancelButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  submitButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
