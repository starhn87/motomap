import type { ComponentProps } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import GlassButton from '@/components/ui/GlassButton';
import { useMapControlPress } from '@/hooks/useMapControlPress';

type Props = Omit<ComponentProps<typeof GlassButton>, 'onPressIn' | 'onPressOut' | 'pressFeedback'> & {
  containerStyle?: StyleProp<ViewStyle>;
};

export default function MapControlButton({ containerStyle, ...props }: Props) {
  const { animatedStyle, onPressIn, onPressOut } = useMapControlPress();

  return (
    <Animated.View pointerEvents="box-none" style={[containerStyle, animatedStyle]}>
      <GlassButton {...props} pressFeedback={false} onPressIn={onPressIn} onPressOut={onPressOut} />
    </Animated.View>
  );
}
