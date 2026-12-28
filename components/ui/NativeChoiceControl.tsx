import { useLayoutEffect, useRef } from 'react';
import { I18nManager, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { APP_FONT_FAMILY } from '@/lib/typography';
import { nativeUI, NativeSegmentedControl } from '@/lib/nativeUI';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';

export type ChoiceOption<T extends string> = { value: T; label: string; accessibilityLabel?: string };

// 호출부가 기존 UI 폴백을 소유한다. 실제 선택값·방문 이력도 호출부에 남긴다.
export default function NativeChoiceControl<T extends string>({ value, options, label, presentation, onChange, enabled = true }: {
  value: T;
  options: readonly ChoiceOption<T>[];
  label: string;
  presentation: 'menu' | 'segmented';
  onChange: (value: T) => void;
  enabled?: boolean;
}) {
  const scheme = useColorScheme() ?? 'light';
  const { fontScale } = useWindowDimensions();
  const latestSelection = useRef(value);
  const segmentWidth = useRef(0);
  useLayoutEffect(() => { latestSelection.current = value; }, [value]);
  const select = (option: ChoiceOption<T> | undefined) => {
    // 다음 React 렌더 전에 두 선택이 들어와도 마지막 네이티브 이벤트를 기준으로 비교한다.
    if (!enabled || !option || option.value === latestSelection.current) return;
    latestSelection.current = option.value;
    onChange(option.value);
  };
  if (presentation === 'segmented' && NativeSegmentedControl) {
    // UIKit의 드래그와 접근성 입력은 유지하고, 값 변경을 보내지 않은 짧은 탭도 처리한다.
    const tap = Gesture.Tap().enabled(enabled).maxDistance(8).cancelsTouchesInView(false).runOnJS(true)
      .onEnd(({ x }, success) => {
        const width = segmentWidth.current;
        if (!success || x < 0 || x >= width) return;
        const index = Math.floor(x / width * options.length);
        select(options[I18nManager.isRTL ? options.length - 1 - index : index]);
      });
    return <GestureDetector gesture={tap}>
      {/* 부모가 가로 배치여도 0으로 줄지 않게 폭을 직접 정한다. */}
      <View collapsable={false} style={{ width: '100%' }} onLayout={event => { segmentWidth.current = event.nativeEvent.layout.width; }}>
        <NativeSegmentedControl
          accessibilityLabel={label}
          accessibilityHint={options.filter(option => option.accessibilityLabel).map(option => option.accessibilityLabel).join('. ') || undefined}
          testID={`native-choice-${label}`}
          values={options.map(option => option.label)}
          selectedIndex={options.findIndex(option => option.value === value)} appearance={scheme} enabled={enabled}
          style={{ width: '100%', height: Math.max(44, Math.round(36 * fontScale)) }}
          fontStyle={{ fontFamily: APP_FONT_FAMILY ? 'Pretendard-Medium' : undefined, fontSize: 15 * fontScale, fontWeight: '500', color: Colors[scheme].text }}
          activeFontStyle={{ fontFamily: APP_FONT_FAMILY ? 'Pretendard-SemiBold' : undefined, fontSize: 15 * fontScale, fontWeight: '600', color: Colors[scheme].text }}
          onChange={event => select(options[event.nativeEvent.selectedSegmentIndex])} />
      </View>
    </GestureDetector>;
  }
  if (!nativeUI) return null;
  const { Host, Picker, Text, HStack, Image, Menu } = nativeUI.views;
  const { accessibilityIdentifier, accessibilityLabel, accessibilityValue, accessibilityHidden, disabled, font, controlSize, frame, contentShape, shapes, foregroundStyle, buttonStyle, labelsHidden, pickerStyle, tag } = nativeUI.modifiers;
  const menuWidth = Math.max(72, Math.ceil(56 * fontScale) + 16);
  const menuHeight = Math.max(32, Math.ceil(24 * fontScale));
  if (presentation === 'menu') return <Host colorScheme={scheme} ignoreSafeArea="container"
    style={{ width: menuWidth, height: menuHeight }}>
    <Menu label={<HStack spacing={4} modifiers={[frame({ width: menuWidth }), frame({ minHeight: menuHeight }), contentShape(shapes.rectangle())]}>
      <Text modifiers={[font({ family: APP_FONT_FAMILY ? 'Pretendard-Medium' : undefined, size: 13, textStyle: 'caption' }), foregroundStyle(Colors[scheme].text)]}>
        {options.find(option => option.value === value)?.label ?? ''}
      </Text>
      <Image systemName="chevron.down" size={10} color={Colors[scheme].textSecondary} modifiers={[accessibilityHidden()]} />
    </HStack>} modifiers={[buttonStyle('plain'), controlSize('mini'), disabled(!enabled),
      accessibilityIdentifier(`native-choice-${label}`), accessibilityLabel(label), accessibilityValue(options.find(option => option.value === value)?.label ?? '')]}>
      <Picker label={label} selection={value} onSelectionChange={(selected: T) => select(options.find(option => option.value === selected))} modifiers={[pickerStyle('inline'), labelsHidden()]}>
        {options.map(option => <Text key={option.value} modifiers={[tag(option.value)]}>{option.label}</Text>)}
      </Picker>
    </Menu>
  </Host>;
  return <Host colorScheme={scheme} seedColor={Colors[scheme].text} ignoreSafeArea="container"
    matchContents={{ vertical: true }}
    style={{ width: '100%', minHeight: 44 }}>
    <Picker label={label} selection={value}
      onSelectionChange={(selected: T) => select(options.find(option => option.value === selected))}
      modifiers={[pickerStyle(presentation), labelsHidden(), frame({ minHeight: 44 }),
        accessibilityIdentifier(`native-choice-${label}`), disabled(!enabled)]}>
      {options.map(option => <Text key={option.value}
        modifiers={[tag(option.value), ...(option.accessibilityLabel ? [accessibilityLabel(option.accessibilityLabel)] : [])]}>
        {option.label}
      </Text>)}
    </Picker>
  </Host>;
}
