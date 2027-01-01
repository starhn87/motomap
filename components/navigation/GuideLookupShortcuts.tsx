import { useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import GuideShortcuts, { type GuideLookupShortcut } from './GuideShortcuts';
import { supportsKakaoNaviFeature } from '@/modules/kakao-navi';

export default function GuideLookupShortcuts({ hidden, arrived = false, setInlineLookup, lookupLeftInset = 0, lookupRightInset = 0,
  lookupBottomInset = 0, children,
  ...props }: ComponentProps<typeof GuideShortcuts> & {
  hidden?: boolean;
  arrived?: boolean;
  setInlineLookup?: (open: boolean) => Promise<void> | undefined;
  lookupLeftInset?: number;
  lookupRightInset?: number;
  lookupBottomInset?: number;
  children?: ReactNode;
}) {
  const [mode, setMode] = useState<GuideLookupShortcut | null>(null);
  const press = (action: GuideLookupShortcut) => {
    if (supportsKakaoNaviFeature('guide_lookup_overlay')) {
      void setInlineLookup?.(true);
      setMode(action);
    } else props.onPress(action);
  };
  // 검색 화면 모듈은 안내 시작 때 로드할 필요가 없다.
  const Overlay: typeof import('./GuideLookupOverlay').default | null = mode ? require('./GuideLookupOverlay').default : null;
  return <>
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill,
      { left: lookupLeftInset, right: lookupRightInset, bottom: lookupBottomInset }]}>
      {!hidden && <GuideShortcuts {...props} disabled={props.disabled || mode !== null} onPress={press} />}
      {children}
    </View>
    {Overlay && mode && <Overlay key={mode} mode={mode} landscape={!!props.horizontal}
      night={props.nextTurnNight ?? props.dark}
      arrived={arrived} inline={!!setInlineLookup} onDismiss={() => {
        setMode(null);
        return setInlineLookup?.(false);
      }} />}
  </>;
}
