import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import PointSearchModal from '@/components/search/PointSearchModal';
import GuideFuelPanel from './GuideFuelPanel';
import KakaoNavi, { type GuideLookupContext } from '@/modules/kakao-navi';
import { previewGuideLookup } from '@/lib/guideLookup';
import { useGuideSession, type GuideShortcut } from '@/lib/guideSession';
import { loadRecentSearches, recentKey, recentTargets, saveRecentSearches } from '@/lib/recentSearches';
import { queryClient } from '@/lib/queryClient';
import type { NavTarget } from '@/lib/navigation';
import { useMyPlacesStore } from '@/stores/useMyPlacesStore';
import { useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';

export default function GuideLookupOverlay({ mode, landscape, leadingInset, onDismiss }: {
  mode: GuideShortcut; landscape: boolean; leadingInset?: number; onDismiss: () => void;
}) {
  const [context, setContext] = useState<GuideLookupContext | null>();
  const [recents, setRecents] = useState<NavTarget[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(true);
  const original = useRef({
    goal: useGuideSession.getState().goal,
    revision: useLocationPrivacyStore.getState().revision,
  });
  const closing = useRef(false);
  const finished = useRef(false);
  const pending = useRef<{ target: NavTarget; via: boolean } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!visible) return;
    let disposed = false;
    setContext(undefined);
    void KakaoNavi.getGuideLookupContext?.(mode === 'fuel')
      .then(value => { if (!disposed) setContext(value); })
      .catch(() => { if (!disposed) setContext(null); });
    return () => { disposed = true; };
  }, [mode, attempt, visible]);

  useEffect(() => {
    if (mode === 'fuel') return;
    let disposed = false;
    void useMyPlacesStore.getState().load();
    void loadRecentSearches().then(entries => {
      if (!disposed) setRecents(recentTargets(entries).map(row => row.target));
    }).catch(() => {});
    return () => { disposed = true; };
  }, [mode]);

  useEffect(() => () => { clearTimeout(closeTimer.current); }, []);

  const finish = () => {
    if (!closing.current || finished.current) return;
    finished.current = true;
    clearTimeout(closeTimer.current);
    const choice = pending.current;
    onDismiss();
    if (choice) void previewGuideLookup(choice.target, choice.via, original.current.goal, original.current.revision);
  };

  const close = (target?: NavTarget, via = false) => {
    if (closing.current) return;
    closing.current = true;
    pending.current = target ? { target, via } : null;
    Keyboard.dismiss();
    setVisible(false);
    // Android Modal은 onDismiss를 보내지 않는다. 닫힘 전환 후 안내 창에서 경로를 연다.
    if (Platform.OS === 'android') closeTimer.current = setTimeout(finish, 400);
  };

  const removeRecent = async (point: NavTarget) => {
    const entries = await loadRecentSearches();
    const matches = recentTargets(entries).find(({ target }) =>
      target.latitude === point.latitude && target.longitude === point.longitude && target.name === point.name);
    if (!matches) return;
    const next = entries.filter(entry => recentKey(entry) !== recentKey(matches.entry));
    await saveRecentSearches(next);
    setRecents(recentTargets(next).map(row => row.target));
  };

  return <QueryClientProvider client={queryClient}>
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      {mode !== 'fuel' ? <PointSearchModal visible={visible} allowCurrent={false} allowSaved recents={recents}
        guideShortcut={mode} guideSearchCenter={context?.location} guideLandscape={landscape} guideLeadingInset={leadingInset}
        onClose={() => close()} onDismiss={finish} onRemoveRecent={point => { void removeRecent(point); }}
        onSelect={point => { if (point !== 'current') close(point); }} />
        : <GuideFuelPanel visible={visible} landscape={landscape} leadingInset={leadingInset} context={context}
          canAddVia={context != null && context.viaCount < 3 && !!original.current.goal && !original.current.goal.courseId}
          onContextRetry={() => setAttempt(value => value + 1)} onClose={() => close()} onDismiss={finish}
          onSelect={(station, via) => close({ name: station.name, latitude: station.latitude, longitude: station.longitude }, via)} />}
    </SafeAreaProvider>
  </QueryClientProvider>;
}
