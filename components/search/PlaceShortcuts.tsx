import Ionicons from '@expo/vector-icons/Ionicons';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/AppText';
import { useColorScheme } from '@/components/useColorScheme';
import Colors from '@/constants/Colors';
import type { MyPlaceSlot } from '@/stores/useMyPlacesStore';

/** 집, 회사, 즐겨찾기 버튼 한 줄. 검색 화면과 길찾기 화면이 함께 쓴다(SEARCH-053). */
export default function PlaceShortcuts({ places, favorites, favoritesSelected, onPlace, onFavorites, style }: {
  places: boolean;
  favorites: boolean;
  favoritesSelected: boolean;
  onPlace: (slot: MyPlaceSlot) => void;
  onFavorites: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = Colors[useColorScheme() ?? 'light'];
  if (!places && !favorites) return null;
  return (
    <View style={[styles.row, style]}>
      {places && (['home', 'work'] as const).map(slot => (
        <Pressable key={slot} accessibilityRole="button" onPress={() => onPlace(slot)}
          style={({ pressed }) => [styles.card, { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
          <Ionicons name={slot === 'home' ? 'home' : 'business'} size={20} color={colors.tint} />
          <Text style={{ color: colors.text }}>{slot === 'home' ? '집' : '회사'}</Text>
        </Pressable>
      ))}
      {favorites && <Pressable accessibilityRole="button" accessibilityState={{ selected: favoritesSelected }} onPress={onFavorites}
        style={({ pressed }) => [styles.card, { backgroundColor: favoritesSelected ? colors.tint : colors.surface, borderColor: favoritesSelected ? colors.tint : colors.border, opacity: pressed ? 0.7 : 1 }]}>
        <Ionicons name={favoritesSelected ? 'star' : 'star-outline'} size={20} color={favoritesSelected ? colors.background : colors.tint} />
        <Text style={{ color: favoritesSelected ? colors.background : colors.text, fontWeight: favoritesSelected ? '700' : '400' }}>즐겨찾기</Text>
        {Platform.OS !== 'ios' && favoritesSelected && <Ionicons name="checkmark" size={14} color={colors.background} />}
      </Pressable>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
