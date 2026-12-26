import { useState, useEffect } from 'react';
import CloseIcon from '@/components/ui/CloseIcon';
import GlassButton from '@/components/ui/GlassButton';
import {
  Modal,
  View,
  FlatList,
  Pressable,
  StyleSheet,
} from 'react-native';
import { Text, TextInput } from '@/components/ui/AppText';
import Skeleton from '@/components/ui/Skeleton';

import Ionicons from '@expo/vector-icons/Ionicons';

import Colors from '@/constants/Colors';
import { useColorScheme } from '@/components/useColorScheme';
import type { KakaoLocalResult } from '@/lib/api/kakaoLocal';
import { searchExternalPlacesPage, externalPlaceAttribution } from '@/lib/api/externalPlaces';
import { friendlyProviderError } from '@/lib/providerErrors';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSelect: (result: KakaoLocalResult) => void;
}

// 상호·주소로 검색해 좌표까지 확보하는 모달. 장소·위험 제보에서 공용.
export default function AddressSearchModal({ visible, onClose, onSelect }: Props) {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<KakaoLocalResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // 입력 디바운스 — 타이핑을 멈추면(300ms) 자동으로 검색한다.
  useEffect(() => {
    const q = query.trim();
    setSearchError(null);
    if (!visible || q.length < 2) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      searchExternalPlacesPage(query, undefined, { signal: controller.signal }).then((page) => {
        if (controller.signal.aborted) return;
        setResults(page.results);
        setSearchError(!page.failedSources?.length ? null
          : page.results.length ? '일부 결과를 불러오지 못했어요.' : '검색 결과를 불러오지 못했어요.');
        setSearched(true);
      }).catch((error) => {
        if (controller.signal.aborted) return;
        setResults([]);
        setSearchError(friendlyProviderError(error));
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, 300);
    return () => { clearTimeout(t); controller.abort(); };
  }, [query, visible]);

  const reset = () => {
    setQuery('');
    setResults([]);
    setSearched(false);
    setLoading(false);
    setSearchError(null);
  };

  const handleSelect = (item: KakaoLocalResult) => {
    onSelect(item);
    reset();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}>
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>주소 검색</Text>
          <GlassButton compact accessibilityRole="button" accessibilityLabel="주소 검색 닫기"
            style={{ width: 44, height: 44, borderRadius: 22 }} onPress={() => { reset(); onClose(); }} hitSlop={10}>
            <CloseIcon size={22} color={colors.text} />
          </GlassButton>
        </View>

        <View
          style={[
            styles.inputRow,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <TextInput
            style={[styles.input, { color: colors.text }]}
            placeholder="상호 또는 주소 (예: 카페 모토라드)"
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={setQuery}
            autoFocus
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>

        {loading ? (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="주소 검색 결과 불러오는 중"
            accessibilityState={{ busy: true }}>
            {Array.from({ length: 5 }, (_, index) => (
              <View key={index} style={[styles.resultRow, { borderBottomColor: colors.border }]}>
                <Skeleton width="55%" height={15} />
                <Skeleton width="75%" height={13} style={{ marginTop: 3 }} />
              </View>
            ))}
          </View>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(item, i) => `${item.placeName}-${i}`}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            ListHeaderComponent={results.length && searchError ? (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>{searchError}</Text>
            ) : null}
            ListFooterComponent={results.length ? (
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
                {externalPlaceAttribution(results)}
              </Text>
            ) : null}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: colors.textSecondary }]}>
                {searchError ?? (searched ? '검색 결과가 없습니다.' : '상호나 주소를 입력하세요.')}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => handleSelect(item)}
                style={({ pressed }) => [
                  styles.resultRow,
                  { borderBottomColor: colors.border, opacity: pressed ? 0.7 : 1 },
                ]}>
                <Text style={[styles.resultName, { color: colors.text }]}>{item.placeName}</Text>
                <Text style={[styles.resultAddr, { color: colors.textSecondary }]}>
                  {item.roadAddress || item.address}
                </Text>
              </Pressable>
            )}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: { fontSize: 18, fontWeight: '700' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
  },
  empty: { textAlign: 'center', marginTop: 40, fontSize: 14 },
  resultRow: { paddingVertical: 14, borderBottomWidth: 1 },
  resultName: { fontSize: 15, fontWeight: '600', marginBottom: 3 },
  resultAddr: { fontSize: 13 },
});
