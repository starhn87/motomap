import { useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import GuideShortcuts, { type GuideLookupShortcut, type GuideScreenShortcut } from './GuideShortcuts';
import { getKakaoNaviCapabilities, supportsKakaoNaviFeature } from '@/modules/kakao-navi';

export default function GuideLookupShortcuts({ hidden, setInlineLookup, lookupLeftInset = 0, lookupRightInset = 0,
  lookupBottomInset = 0, children,
  ...props }: Omit<ComponentProps<typeof GuideShortcuts>, 'onPress'> & {
  hidden?: boolean;
  onPress: (action: GuideLookupShortcut) => void;
  setInlineLookup?: (open: boolean) => Promise<void> | undefined;
  lookupLeftInset?: number;
  lookupRightInset?: number;
  lookupBottomInset?: number;
  children?: ReactNode;
}) {
  const [mode, setMode] = useState<GuideScreenShortcut | null>(null);
  const supportsLookup = supportsKakaoNaviFeature('guide_lookup_overlay');
  const showWeather = supportsLookup && getKakaoNaviCapabilities().bridgeVersion >= 125;
  const press = (action: GuideScreenShortcut) => {
    if (supportsLookup && (action !== 'weather' || showWeather)) {
      void setInlineLookup?.(true);
      setMode(action);
    } else if (action !== 'weather') props.onPress(action);
  };
  const dismiss = () => {
    setMode(null);
    return setInlineLookup?.(false);
  };
  // 상세 화면은 사용자가 열 때 불러온다.
  const LookupOverlay: typeof import('./GuideLookupOverlay').default | null = mode && mode !== 'weather'
    ? require('./GuideLookupOverlay').default : null;
  const WeatherOverlay: typeof import('./GuideWeatherOverlay').default | null = mode === 'weather'
    ? require('./GuideWeatherOverlay').default : null;
  return <>
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill,
      { left: lookupLeftInset, right: lookupRightInset, bottom: lookupBottomInset }]}>
      {!hidden && <GuideShortcuts {...props} showWeather={showWeather} disabled={props.disabled || mode !== null} onPress={press} />}
      {children}
    </View>
    {LookupOverlay && mode && mode !== 'weather' && <LookupOverlay key={mode} mode={mode} landscape={!!props.horizontal}
      night={props.nextTurnNight ?? props.dark}
      inline={!!setInlineLookup} onDismiss={dismiss} />}
    {WeatherOverlay && <WeatherOverlay landscape={!!props.horizontal} inline={!!setInlineLookup} onDismiss={dismiss} />}
  </>;
}
