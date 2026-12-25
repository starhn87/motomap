import { useEffect, useRef, useState } from 'react';
import { Keyboard, StyleSheet } from 'react-native';
import { PortalProvider } from '@gorhom/portal';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import PointSearchModal from '@/components/search/PointSearchModal';
import GuideFuelPanel from './GuideFuelPanel';
import KakaoNavi, { type GuideLookupContext } from '@/modules/kakao-navi';
import { previewGuideLookup } from '@/lib/guideLookup';
import { useGuideSession } from '@/lib/guideSession';
import { loadRecentSearches, recentKey, recentTargets, saveRecentSearches } from '@/lib/recentSearches';
import { queryClient } from '@/lib/queryClient';
import type { NavTarget } from '@/lib/navigation';
import { useMyPlacesStore } from '@/stores/useMyPlacesStore';
import { useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';
import type { GuideLookupShortcut } from './GuideShortcuts';
import { guideControlColor } from './guideControlColor';

export default function GuideLookupOverlay({ mode, landscape, night, inline, onDismiss }: {
  mode: GuideLookupShortcut; landscape: boolean; night: boolean;
  inline: boolean; onDismiss: () => Promise<void> | undefined;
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
  const canAddVia = !!original.current.goal && !original.current.goal.courseId && (context?.viaCount ?? 0) < 3;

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

  const finish = () => {
    if (!closing.current || finished.current) return;
    finished.current = true;
    const choice = pending.current;
    const dismissed = onDismiss();
    if (choice) void Promise.resolve(dismissed).then(() =>
      previewGuideLookup(choice.target, choice.via, original.current.goal, original.current.revision));
  };

  const close = (target?: NavTarget, via = false) => {
    if (closing.current) return;
    closing.current = true;
    pending.current = target ? { target, via } : null;
    setVisible(false);
    Keyboard.dismiss();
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

  // 이 화면은 앱 루트 밖에서 그려진다. ‘지도에서 선택’의 장소 상세가 쓰는 상위 요소를 여기서도 갖춘다.
  return <PortalProvider shouldAddRootHost={false}><QueryClientProvider client={queryClient}>
    <SafeAreaProvider initialMetrics={inline ? undefined : initialWindowMetrics} style={inline ? styles.inline : undefined}>
      {mode !== 'fuel' ? <PointSearchModal visible={visible} allowCurrent={false} allowSaved recents={recents}
        guideShortcut={mode} guideSearchCenter={context?.location} guideCanAddVia={canAddVia}
        guideActionColor={guideControlColor(night)}
        guideLandscape={landscape} guideInline={inline}
        onClose={() => close()} onDismiss={finish} onRemoveRecent={point => { void removeRecent(point); }}
        onSelect={(point, _address, via) => { if (point !== 'current') close(point, via); }} />
        : <GuideFuelPanel visible={visible} landscape={landscape} inline={inline} context={context}
          canAddVia={canAddVia} actionColor={guideControlColor(night)}
          onContextRetry={() => setAttempt(value => value + 1)} onClose={() => close()} onDismiss={finish}
          onSelect={(station, via) => close({ name: station.name, latitude: station.latitude, longitude: station.longitude, address: station.address }, via)} />}
    </SafeAreaProvider>
  </QueryClientProvider></PortalProvider>;
}

const styles = StyleSheet.create({
  inline: { ...StyleSheet.absoluteFill, zIndex: 10, elevation: 10 },
});
