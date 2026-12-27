import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ComponentProps, ReactNode } from 'react';
import { I18nManager, Pressable, StyleSheet, View } from 'react-native';

import Colors, { androidLightControl } from '@/constants/Colors';
import { ANDROID_TOP_CONTROL_GAP, HEADER_CONTROL_SIZE, SEARCH_BAR_SIDE } from '@/components/navigation/headerSpacing';
import { useColorScheme } from '@/components/useColorScheme';

type SearchAction = {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  label: string;
  onPress: () => void;
  selected?: boolean;
};

function IconAction({ icon, label, onPress, selected }: SearchAction) {
  const scheme = useColorScheme() ?? 'light';
  const colors = Colors[scheme];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.action, { opacity: pressed ? 0.7 : 1 }]}>
      <MaterialIcons name={icon} size={24} color={selected ? colors.tint : colors.text} />
    </Pressable>
  );
}

export default function AndroidSearchBar({ children, onBack, backLabel = '뒤로 가기', onClear, onVoice, listening, matchMap = false }: {
  children: ReactNode;
  onBack: () => void;
  backLabel?: string;
  onClear?: () => void;
  onVoice: () => void;
  listening: boolean;
  /** 지도 화면의 검색 바와 같은 자리와 높이로 그린다. */
  matchMap?: boolean;
}) {
  const scheme = useColorScheme() ?? 'light';
  const backgroundColor = scheme === 'light' ? androidLightControl.backgroundColor : Colors.dark.surfaceMuted;
  return (
    <View style={[styles.bar, matchMap && styles.mapBar, { backgroundColor }]}>
      <IconAction icon={I18nManager.isRTL ? 'arrow-forward' : 'arrow-back'} label={backLabel} onPress={onBack} />
      {children}
      {!!onClear && <IconAction icon="close" label="검색어 지우기" onPress={onClear} />}
      <IconAction icon={listening ? 'mic' : 'mic-none'} label={listening ? '음성 검색 중지' : '음성 검색'}
        onPress={onVoice} selected={listening} />
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    flex: 1,
    minHeight: 48,
    minWidth: 0,
    paddingHorizontal: 4,
    paddingVertical: 0,
    fontSize: 15,
    includeFontPadding: false,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderRadius: 24,
    marginHorizontal: 12,
    marginVertical: 6,
    paddingHorizontal: 4,
  },
  // 바깥 여백까지 더한 높이는 기본 바와 같아 아래 내용은 움직이지 않는다. 48dp 버튼은 위아래로 2dp씩 넘친다.
  mapBar: {
    height: HEADER_CONTROL_SIZE,
    minHeight: 0,
    borderRadius: HEADER_CONTROL_SIZE / 2,
    marginHorizontal: SEARCH_BAR_SIDE,
    marginVertical: ANDROID_TOP_CONTROL_GAP,
  },
  action: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export const androidSearchInputStyle = styles.input;
