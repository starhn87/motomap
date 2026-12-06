import { Platform, StyleSheet } from 'react-native';

import { Text } from '@/components/ui/AppText';

import { formatRemainingDistanceParts } from '@/lib/guideDistance';
import { APP_FONT_STYLE } from '@/lib/typography';

export default function GuideSummaryMetrics({ seconds, meters, color }: {
  seconds: number;
  meters: number;
  color: string;
}) {
  const totalMinutes = Math.ceil(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const distance = formatRemainingDistanceParts(meters);
  const textProps = {
    numberOfLines: 1,
    maxFontSizeMultiplier: 1.15,
    adjustsFontSizeToFit: true,
    style: [styles.value, { color }],
  };

  return <>
    <Text {...textProps}>
      {hours > 0 && <>{hours}<Text style={styles.unit}>시간</Text></>}
      {(hours === 0 || minutes > 0) && <>
        {hours > 0 && Platform.OS === 'android' ? ' ' : null}{minutes}<Text style={styles.unit}>분</Text>
      </>}
    </Text>
    <Text {...textProps}>
      {distance.value}<Text style={styles.unit}>{distance.unit}</Text>
    </Text>
  </>;
}

const styles = StyleSheet.create({
  value: { ...APP_FONT_STYLE, fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.6, flexShrink: 1, includeFontPadding: false },
  unit: { ...APP_FONT_STYLE, fontSize: 18, fontWeight: '600', letterSpacing: 0 },
});
