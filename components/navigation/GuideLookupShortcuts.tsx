import { useState, type ComponentProps } from 'react';
import GuideShortcuts, { type GuideLookupShortcut } from './GuideShortcuts';
import { supportsKakaoNaviFeature } from '@/modules/kakao-navi';

export default function GuideLookupShortcuts({ hidden, setInlineLookup, lookupLeftInset = 0, lookupRightInset = 0,
  ...props }: ComponentProps<typeof GuideShortcuts> & {
  hidden?: boolean;
  setInlineLookup?: (open: boolean) => Promise<void> | undefined;
  lookupLeftInset?: number;
  lookupRightInset?: number;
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
    {!hidden && <GuideShortcuts {...props}
      edgeInset={props.edgeInset + (props.horizontal ? lookupLeftInset : lookupRightInset)}
      disabled={props.disabled || mode !== null} onPress={press} />}
    {Overlay && mode && <Overlay key={mode} mode={mode} landscape={!!props.horizontal}
      night={props.nextTurnNight ?? props.dark}
      inline={!!setInlineLookup} onDismiss={() => {
        setMode(null);
        return setInlineLookup?.(false);
      }} />}
  </>;
}
