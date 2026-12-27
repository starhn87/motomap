import { createContext, forwardRef, useContext, type ReactNode } from 'react';
import {
  Platform, StyleSheet, Text as NativeText, TextInput as NativeTextInput, useWindowDimensions,
  type StyleProp, type TextProps, type TextInputProps, type TextStyle,
} from 'react-native';
import { APP_FONT_STYLE } from '@/lib/typography';
import { fitTextToAndroidWidth, getAndroidTypographyScale } from '@/lib/typographySizing';

const TypographyScaleContext = createContext(1);
const FontScaleContext = createContext<number | undefined>(undefined);

export function AppTypographyProvider({ children }: { children: ReactNode }) {
  const { width, fontScale } = useWindowDimensions();
  const scale = Platform.OS === 'android' ? getAndroidTypographyScale(width) : 1;
  return (
    <TypographyScaleContext.Provider value={scale}>
      <FontScaleContext.Provider value={Platform.OS === 'ios' ? fontScale : undefined}>{children}</FontScaleContext.Provider>
    </TypographyScaleContext.Provider>
  );
}

// iOS는 앱을 켠 채 글자 크기를 바꾸면 모든 글자를 새로 재지만, 곧바로 이어지는 React 커밋이 옛 크기로 잰 글자를
// 되돌려 놓아 큰 글자가 옛 칸에서 잘린다. 배율이 바뀔 때만 이 값을 key로 써서 글자를 다시 마운트한다(TYPE-003).
export function useFontScaleKey() {
  return useContext(FontScaleContext);
}

export function useAppTypographyScale() {
  return useContext(TypographyScaleContext);
}

export function useAppTypographyStyle(style: StyleProp<TextStyle>, allowFontScaling?: boolean) {
  const scale = useAppTypographyScale();
  if (scale === 1 || allowFontScaling === false) return undefined;
  const text = StyleSheet.flatten(style);
  // 명시된 기본 크기만 보정하고 OS 글자 확대와 중첩 텍스트의 상속은 유지한다.
  return fitTextToAndroidWidth(text?.fontSize, text?.lineHeight, scale);
}

export type Text = NativeText;
export const Text = forwardRef<NativeText, TextProps>((props, ref) => {
  const adjusted = useAppTypographyStyle(props.style, props.allowFontScaling);
  return <NativeText key={useFontScaleKey()} {...props} ref={ref} style={[APP_FONT_STYLE, props.style, adjusted]} />;
});
Text.displayName = 'AppText';

export type TextInput = NativeTextInput;
export const TextInput = forwardRef<NativeTextInput, TextInputProps>((props, ref) => {
  const adjusted = useAppTypographyStyle(props.style, props.allowFontScaling);
  return <NativeTextInput {...props} ref={ref} style={[APP_FONT_STYLE, props.style, adjusted]} />;
});
TextInput.displayName = 'AppTextInput';
