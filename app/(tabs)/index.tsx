import { useCallback, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { useNavigation } from 'expo-router';
import MapHome from '@/components/map/MapHome';
import { withNativeTabScreen } from '@/components/navigation/NativeTabScreen';

// 지도 탭 — 화면 본체는 MapHome. 경로 미리보기의 오버레이(place-preview)와
// 같은 컴포넌트를 쓰기 때문에 지도 기능은 두 곳에서 항상 동일하다.
function MapTab() {
  const root = useNavigation('/');
  const subscribe = useCallback((notify: () => void) => root.addListener('state', notify), [root]);
  const isPreviewInStack = () => {
    if (Platform.OS !== 'ios') return false;
    const state = root.getState();
    return !!state && state.routes.some((route, i) => i <= state.index && route.name === 'navi');
  };
  // 미리보기 위에 장소 상세를 다시 열어도 뒤에 있는 홈 지도는 쉬게 한다.
  const suspendMap = useSyncExternalStore(subscribe, isPreviewInStack, () => false);
  return <MapHome suspendMap={suspendMap} />;
}

export default withNativeTabScreen(MapTab);
