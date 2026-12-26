import { useRef, useState } from 'react';
import CloseIcon from '@/components/ui/CloseIcon';
import GlassButton from '@/components/ui/GlassButton';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import { ActivityIndicator, Modal, Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView as InsetView } from 'react-native-safe-area-context';
import { Text } from '@/components/ui/AppText';
import { LEGAL_DOCS, type LegalDocType } from '@/constants/legal';
import { acceptCurrentLegalDocuments } from '@/lib/legalConsent';
import { LOCATION_CONSENT_VERSION, LOCATION_PROVIDERS, LOCATION_PROVIDER_DETAILS, RECIPIENT_LABELS,
  type LocationRecipient } from '@/lib/locationPrivacy';
import { useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';
import { useAuthStore } from '@/stores/useAuthStore';

const TYPES: LegalDocType[] = ['terms', 'privacy', 'location'];
const IS_ANDROID = Platform.OS === 'android';
const SELECTABLE_PROVIDERS = LOCATION_PROVIDERS.filter(provider => provider !== 'tmap');
const DocumentSafeArea = IS_ANDROID ? InsetView : SafeAreaView;

export default function LegalConsentScreen({ needsLegal = true, showProvidersInline = false, onReady, onComplete }:
  { needsLegal?: boolean; showProvidersInline?: boolean; onReady?: () => void; onComplete?: () => void }) {
  const state = useLocationPrivacyStore();
  // 이 화면은 항상 어둡다. iPhone의 유리 버튼은 바탕이 비치므로 버튼도 어두운 모양으로 고정한다.
  const systemScheme = useColorScheme() ?? 'light';
  const closeScheme = IS_ANDROID ? systemScheme : 'dark';
  const [agreed, setAgreed] = useState<Partial<Record<LegalDocType, boolean>>>(() => ({
    location: showProvidersInline && state.ready && state.status === 'active' && state.version === LOCATION_CONSENT_VERSION,
  }));
  // 기존 TMAP 선택을 재저장할 때 빼면 과거 이용 내역까지 지워진다.
  const [providers, setProviders] = useState<LocationRecipient[]>(() => state.version === LOCATION_CONSENT_VERSION
    ? state.providers.filter(p => p !== 'naver') : [...SELECTABLE_PROVIDERS]);
  const visibleProviders = SELECTABLE_PROVIDERS.filter(provider => providers.includes(provider));
  const [historyAllowed, setHistoryAllowed] = useState(() => state.historyAllowed);
  const [providersExpanded, setProvidersExpanded] = useState(false);
  const [viewing, setViewing] = useState<LegalDocType | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const types = needsLegal ? TYPES : ['location'] as const;
  const accepted = types.every(type => agreed[type]);
  // 안드로이드 화면에서는 현재 사용하는 제공자만 표시하되 기존 동의 선택은 보존한다.

  async function accept() {
    if (!accepted || submitting.current) return;
    submitting.current = true; setLoading(true); setError('');
    const actor = state.actor;
    const session = useAuthStore.getState().session;
    try {
      if (actor !== (useAuthStore.getState().session?.user.id ?? null)) throw new Error('계정이 변경됐어요. 다시 확인해 주세요.');
      // 저장은 별도 선택이다. 전달 범위만 편집할 때는 기존 기록 선택을 유지한다.
      await state.consent(true, true, showProvidersInline ? state.historyAllowed : historyAllowed && !!actor, providers);
      if (actor !== (useAuthStore.getState().session?.user.id ?? null)) throw new Error('계정이 변경됐어요. 다시 확인해 주세요.');
      if (needsLegal) {
        if (!session || session.user.id !== actor) throw new Error('로그인 상태를 다시 확인해 주세요.');
        await acceptCurrentLegalDocuments({access_token:session.access_token,user:{id:session.user.id}});
        if (actor !== (useAuthStore.getState().session?.user.id ?? null)) throw new Error('계정이 변경됐어요. 다시 확인해 주세요.');
        await useAuthStore.getState().refreshOnboardingStatus();
      }
      onComplete?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : '동의를 저장하지 못했어요. 다시 시도해 주세요.');
    } finally { submitting.current = false; setLoading(false); }
  }
  async function browse() {
    if (submitting.current) return;
    submitting.current = true; setLoading(true); setError('');
    try {
      if (needsLegal) {
        await useAuthStore.getState().signOut('local');
        await useLocationPrivacyStore.getState().load(null);
      }
      useLocationPrivacyStore.getState().browse();
    } catch { setError('처리하지 못했어요. 다시 시도해 주세요.'); }
    finally { submitting.current = false; setLoading(false); }
  }

  const providerChoices = <>
    <Text style={styles.documentTitle}>위치 전달 범위</Text>
    <Text style={styles.body}>선택한 전달 범위에 동의해 주세요. 선택하지 않은 서비스에는 위치를 보내지 않아요.</Text>
    {SELECTABLE_PROVIDERS.map(provider => <View key={provider} style={styles.provider}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: providers.includes(provider), disabled: loading }} disabled={loading}
        style={styles.agreement} onPress={() => setProviders(old => old.includes(provider) ? old.filter(p => p !== provider) : [...old, provider])}>
        <View style={[styles.checkbox, providers.includes(provider) && styles.checked]}>{providers.includes(provider) && <Text style={styles.checkmark}>✓</Text>}</View>
        <Text style={styles.label}>{RECIPIENT_LABELS[provider]}</Text>
      </Pressable><Text style={styles.body}>{LOCATION_PROVIDER_DETAILS[provider]}</Text>
    </View>)}
  </>;

  const submitLabel = showProvidersInline ? '동의하고 저장' : '동의하고 시작하기';

  return <InsetView style={styles.screen} onLayout={onReady}>
    <ScrollView contentContainerStyle={styles.content}>
      {!showProvidersInline && <Text style={styles.title}>모토맵 시작하기</Text>}
      <Text style={styles.body}>필요한 동의를 확인해 주세요. 설정에서 언제든 바꿀 수 있어요.</Text>
      {types.map(type => {
        const label = type === 'terms' ? '만 14세 이상, 이용약관 동의'
          : type === 'privacy' ? '개인정보 처리방침 동의'
          : needsLegal ? '위치정보 이용과 전달 동의' : '만 14세 이상, 위치 이용과 전달 동의';
        return <View key={type} style={[styles.row, IS_ANDROID && styles.androidRow]}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={IS_ANDROID ? label : undefined}
            accessibilityState={{ checked: !!agreed[type], disabled: loading }} disabled={loading}
            style={[styles.agreement, IS_ANDROID && styles.androidAgreement]}
            onPress={() => setAgreed(old => ({ ...old, [type]: !old[type] }))}>
            <View pointerEvents={IS_ANDROID ? 'none' : undefined} style={[styles.checkbox, agreed[type] && styles.checked]}>
              {agreed[type] && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text pointerEvents={IS_ANDROID ? 'none' : undefined} style={styles.label}>{label}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`${LEGAL_DOCS[type].title} 보기`}
            style={styles.viewLink} onPress={() => setViewing(type)}><Text style={styles.link}>보기</Text></Pressable>
        </View>;
      })}
      {showProvidersInline ? providerChoices : <>
        <Text style={styles.body}>현재 위치는 네이버 지도에 표시하고 선택한 기능에 사용해요.{'\n'}
          {visibleProviders.length ? `위치 전달: ${visibleProviders.map(provider => RECIPIENT_LABELS[provider]).join(', ')}` : '선택한 추가 전달 대상이 없어요.'}
        </Text>
        {state.actor && <>
          <Pressable accessibilityRole="checkbox" accessibilityLabel="방문과 주행 기록 저장 (선택)"
            accessibilityState={{ checked: historyAllowed, disabled: loading }}
            disabled={loading} style={styles.agreement}
            onPress={() => setHistoryAllowed(old => !old)}>
            <View style={[styles.checkbox, historyAllowed && styles.checked]}>{historyAllowed && <Text style={styles.checkmark}>✓</Text>}</View>
            <Text style={styles.label}>방문과 주행 기록 저장 (선택)</Text>
          </Pressable>
          <Text style={styles.body}>방문한 장소와 주행 기록을 저장해요. 선택하지 않아도 길안내를 이용할 수 있어요.</Text>
        </>}
        <Pressable accessibilityRole="button" accessibilityLabel="기능별 위치 전달 선택"
          accessibilityState={{ expanded: providersExpanded, disabled: loading }} disabled={loading}
          style={styles.scopeButton} onPress={() => setProvidersExpanded(old => !old)}>
          <Text style={styles.link}>기능별 위치 전달 선택</Text>
          <Text style={styles.link}>{providersExpanded ? '접기' : '보기'}</Text>
        </Pressable>
        {providersExpanded && providerChoices}
      </>}
      <Pressable accessibilityRole="button" accessibilityLabel={submitLabel} disabled={!accepted || loading}
        accessibilityState={{ disabled: !accepted || loading, busy: loading }}
        onPress={() => void accept()} style={({ pressed }) => [styles.button, (!accepted || loading || pressed) && styles.dimmed]}>
        {loading ? <ActivityIndicator size="small" color="#0A0A0A" /> : <Text style={styles.buttonText}>{submitLabel}</Text>}
      </Pressable>
      {!onComplete && <Pressable accessibilityRole="button" disabled={loading} style={styles.browse} onPress={() => void browse()}>
        <Text style={styles.link}>{needsLegal ? '로그아웃하고 둘러보기' : '현재 위치 없이 둘러보기'}</Text>
      </Pressable>}
      {!!state.error && <Text style={styles.error}>{state.error}</Text>}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!state.ready && <Pressable accessibilityRole="button" style={styles.browse} disabled={loading}
        onPress={() => { void state.load(state.actor); }}><Text style={styles.link}>다시 확인하기</Text></Pressable>}
    </ScrollView>
    <Modal visible={viewing !== null} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setViewing(null)}>
      <DocumentSafeArea style={styles.screen}>
        <View style={styles.documentHeader}>
          <Text accessibilityRole="header" style={styles.documentTitle}>{viewing && LEGAL_DOCS[viewing].title}</Text>
          <GlassButton compact colorScheme={closeScheme} accessibilityRole="button" accessibilityLabel="약관 문서 닫기"
            style={{ width: 44, height: 44, borderRadius: 22 }} onPress={() => setViewing(null)}>
            <CloseIcon size={22} color={Colors[closeScheme].text} />
          </GlassButton>
        </View>
        <ScrollView key={viewing} contentContainerStyle={styles.content}>
          {viewing === 'location' && !showProvidersInline && providerChoices}
          <Text style={styles.body}>{viewing && LEGAL_DOCS[viewing].content}</Text>
        </ScrollView>
      </DocumentSafeArea>
    </Modal>
  </InsetView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0A0A0A' }, content: { padding: 24, paddingBottom: 40, gap: 18 },
  title: { color: '#F5F5F2', fontWeight: '700', fontSize: 25, lineHeight: 34 }, body: { color: '#C4C5C8', fontSize: 14, lineHeight: 22 },
  scopeButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, agreement: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12 },
  androidRow: { gap: 0 }, androidAgreement: { paddingRight: 8 },
  checkbox: { width: 24, height: 24, borderWidth: 1.5, borderColor: '#8E8E93', borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: '#F5F5F2', borderColor: '#F5F5F2' }, checkmark: { color: '#0A0A0A', fontSize: 17, fontWeight: '700' },
  label: { flex: 1, color: '#F5F5F2', fontSize: 14, lineHeight: 21 }, provider: { gap: 6 },
  viewLink: { minHeight: 48, minWidth: 44, justifyContent: 'center', alignItems: 'center' }, link: { color: '#C4C5C8', fontSize: 14 },
  documentHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 24 },
  documentTitle: { flex: 1, color: '#F5F5F2', fontWeight: '700', fontSize: 18, lineHeight: 26 }, error: { color: '#F5F5F2', fontSize: 14, lineHeight: 22 },
  button: { minHeight: 54, borderRadius: 14, backgroundColor: '#F5F5F2', alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: '#0A0A0A', fontSize: 16, fontWeight: '700' }, dimmed: { opacity: 0.5 }, browse: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
});
