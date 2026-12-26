import { requireOptionalNativeModule } from 'expo';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type ViewProps } from 'react-native';

import Colors, { androidLightControl } from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

// 모듈이 없는 옛 바이너리에서는 GlassView 모듈 자체를 평가하지 않는다.
// OS 번호만으로 추측하지 않고 컴파일·런타임 API 가용성을 함께 확인한다.
const native = Platform.OS === 'ios' ? requireOptionalNativeModule<{
  isLiquidGlassAvailable?: boolean;
  isGlassEffectAPIAvailable?: boolean;
}>('ExpoGlassEffect') : null;
const NativeGlass = native?.isLiquidGlassAvailable === true && native.isGlassEffectAPIAvailable === true
  ? (require('expo-glass-effect') as typeof import('expo-glass-effect')).GlassView : null;

/** 조작 요소의 바탕만 Glass로 그린다. 자식의 터치·접근성·배치는 바꾸지 않는다. */
const CIRCLE_OVERSCAN = 2;

type Props = Omit<ViewProps, 'children'> & {
  interactive?: boolean;
  homeMap?: boolean;
  fallbackStyle?: ViewProps['style'];
  circleDiameter?: number;
  glassEffectStyle?: 'regular' | 'clear';
  /** 휴대폰 테마와 상관없이 색이 고정된 화면에서만 지정한다. */
  colorScheme?: 'light' | 'dark';
  children?: ReactNode | ((nativeGlass: boolean) => ReactNode);
};

export default function GlassSurface({ style, children, interactive = false, glassEffectStyle = 'regular', homeMap = false, fallbackStyle, circleDiameter, colorScheme, ...props }: Props) {
  const systemScheme = useColorScheme() ?? 'light';
  const scheme = colorScheme ?? systemScheme;
  const colors = Colors[scheme];
  // 접근성 설정 조회 전에도 불투명 배경으로 안전하게 시작한다.
  const [reduceTransparency, setReduceTransparency] = useState(true);
  useEffect(() => {
    if (!NativeGlass) return;
    let alive = true;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', value => {
      changed = true;
      if (alive) setReduceTransparency(value);
    });
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => {
      if (alive && !changed) setReduceTransparency(value);
    }).catch(() => { /* 설정을 읽지 못하면 불투명 표면을 유지한다. */ });
    return () => { alive = false; subscription.remove(); };
  }, []);
  const glass = !!NativeGlass && !reduceTransparency;
  const content = typeof children === 'function' ? children(glass) : children;
  const circle = circleDiameter === undefined ? undefined
    : { width: circleDiameter, height: circleDiameter, borderRadius: circleDiameter / 2 };
  const surfaceStyle = [styles.surface, style, circle,
    { backgroundColor: glass ? 'transparent' : colors.surfaceElevated,
      borderColor: glass ? 'transparent' : colors.border },
    Platform.OS === 'android' && scheme === 'light' && !homeMap && androidLightControl];
  // 실제 버튼을 효과의 contentView에 넣어 UIKit이 터치를 추적하게 한다.
  if (glass && NativeGlass) {
    const effectProps = { colorScheme: scheme, glassEffectStyle, isInteractive: interactive };
    if (circle) {
      // 유리 몸체가 원의 가장자리까지 채워지도록 조금 넓게 그리고 외곽만 원으로 자른다.
      return <View {...props} collapsable={false} style={[style, circle, styles.circleClip]}>
        <NativeGlass {...effectProps} style={[styles.circleEffect, { borderRadius: circle.borderRadius + CIRCLE_OVERSCAN }]}>
          <View pointerEvents="box-none" style={styles.circleContent}>{content}</View>
        </NativeGlass>
      </View>;
    }
    return <NativeGlass {...props} {...effectProps} style={surfaceStyle}>{content}</NativeGlass>;
  }
  return <View {...props} style={[surfaceStyle, fallbackStyle]}>{content}</View>;
}

const styles = StyleSheet.create({
  surface: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  circleClip: { borderCurve: 'circular', overflow: 'hidden' },
  circleEffect: {
    position: 'absolute',
    top: -CIRCLE_OVERSCAN,
    right: -CIRCLE_OVERSCAN,
    bottom: -CIRCLE_OVERSCAN,
    left: -CIRCLE_OVERSCAN,
  },
  circleContent: {
    position: 'absolute',
    top: CIRCLE_OVERSCAN,
    right: CIRCLE_OVERSCAN,
    bottom: CIRCLE_OVERSCAN,
    left: CIRCLE_OVERSCAN,
  },
});
