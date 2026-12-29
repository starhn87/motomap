import { Platform, ScrollView } from 'react-native';
import { Text } from '@/components/ui/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import license from '@/assets/fonts/license.json';

// Android는 줄바꿈만 선택된 채 다시 길게 누르면 너비가 0인 끌기 그림을 만들다 앱이 꺼진다(TYPE-004).
// 줄마다 글자를 나눠 줄바꿈이 선택되지 않게 한다.
const BLOCKS = Platform.OS === 'android' ? license.text.split(/\r\n|\r|\n/) : [license.text];

export default function FontLicenseScreen() {
  const colors = Colors[useColorScheme() ?? 'light'];
  const insets = useSafeAreaInsets();
  return <ScrollView style={{ flex: 1, backgroundColor: colors.background }}
    contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24 }}>
    {BLOCKS.map((text, index) => (
      <Text key={index} selectable={!!text.trim()} style={{ color: colors.text, fontSize: 14, lineHeight: 22 }}>{text || ' '}</Text>
    ))}
  </ScrollView>;
}
