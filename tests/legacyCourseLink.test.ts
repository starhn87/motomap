import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

type Element = { type: string; props: Record<string, any> };

function setup(lookup: { data?: string | null; isLoading?: boolean; isError?: boolean }) {
  const mapReturns: string[] = [];
  let retries = 0;
  const jsx = (type: string, props: Element['props']) => ({ type, props });
  const { default: legacyLink } = loadModule<{ default: () => Element }>('app/course/[id].tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', ActivityIndicator: 'Progress' },
    'expo-router': {
      Redirect: 'Redirect', useLocalSearchParams: () => ({ id: 'old-course' }),
      router: { dismissTo: (url: string) => mapReturns.push(url) },
    },
    '@/components/ui/EmptyState': { default: 'EmptyState', __esModule: true },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/constants/Colors': { default: { light: {} }, __esModule: true },
    '@/hooks/useRidingGuides': { useLegacyCourseGuide: (courseId: string) => {
      assert.equal(courseId, 'old-course');
      return { ...lookup, refetch: () => { retries++; } };
    } },
  });
  return { element: legacyLink(), mapReturns, retries: () => retries };
}

test('과거 링크는 연결된 라이딩 추천만 연다', () => {
  const { element } = setup({ data: 'riding-guide-1' });
  assert.equal(element.type, 'Redirect');
  assert.equal(element.props.href.pathname, '/riding/[id]');
  assert.equal(element.props.href.params.id, 'riding-guide-1');
  assert.equal(element.props.href.params.replaced, '1', '로딩 화면에 이어 한 번 더 밀려 들어오지 않는다');
});

test('연결 없거나 조회 실패한 과거 링크는 기존 화면을 열지 않는다', () => {
  const missing = setup({ data: null });
  const unavailable = missing.element.props.children;
  assert.equal(unavailable.type, 'EmptyState');
  unavailable.props.onAction();
  assert.deepEqual(missing.mapReturns, ['/']);

  const failed = setup({ isError: true });
  const retry = failed.element.props.children;
  assert.equal(retry.type, 'EmptyState');
  retry.props.onAction();
  assert.equal(failed.retries(), 1);
});

test('최근 검색에서 예전 코스 항목만 숨긴다', async () => {
  const stored = [{ type: 'course', id: 'old-course', name: '예전 기록' },
    { type: 'riding', id: 'riding-guide-1', name: '라이딩 추천' },
    { type: 'kakao', name: '카페', latitude: 37, longitude: 127 }];
  const { loadRecentSearches } = loadModule<{ loadRecentSearches: () => Promise<unknown> }>('lib/recentSearches.ts', {
    '@react-native-async-storage/async-storage': { default: { getItem: async () => JSON.stringify(stored) }, __esModule: true },
  });
  assert.equal(JSON.stringify(await loadRecentSearches()), JSON.stringify(stored.slice(1)));
});
