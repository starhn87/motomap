import { useState, type ComponentProps } from 'react';
import GuideShortcuts, { type GuideLookupShortcut } from './GuideShortcuts';
import { supportsKakaoNaviFeature } from '@/modules/kakao-navi';

export default function GuideLookupShortcuts({ lookupLeadingInset, ...props }: ComponentProps<typeof GuideShortcuts> & {
  lookupLeadingInset?: number;
}) {
  const [mode, setMode] = useState<GuideLookupShortcut | null>(null);
  const press = (action: GuideLookupShortcut) => {
    if (supportsKakaoNaviFeature('guide_lookup_overlay')) {
      setMode(action);
    } else props.onPress(action);
  };
  // 검색 화면 모듈은 안내 시작 때 로드할 필요가 없다.
  const Overlay: typeof import('./GuideLookupOverlay').default | null = mode ? require('./GuideLookupOverlay').default : null;
  return <>
    <GuideShortcuts {...props} disabled={props.disabled || mode !== null} onPress={press} />
    {Overlay && mode && <Overlay key={mode} mode={mode} landscape={!!props.horizontal}
      leadingInset={lookupLeadingInset} night={props.nextTurnNight ?? props.dark} onDismiss={() => setMode(null)} />}
  </>;
}
