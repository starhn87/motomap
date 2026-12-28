import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import LoginPrompt from '@/components/auth/LoginPrompt';
import { cancelPlaceLogin, getPlaceLoginAction } from '@/lib/placeActionLogin';

export default function PlaceActionLoginScreen() {
  const navigation = useNavigation();
  const router = useRouter();
  const [action] = useState(getPlaceLoginAction);

  useEffect(() => {
    if (!action) {
      router.replace('/');
      return;
    }
    // 뒤로 나갈 때만 취소한다. 로그인·약관 전환으로 화면이 잠깐 내려갈 때는 오지 않는다.
    // 정리 함수가 이 이벤트보다 먼저 실행되므로 구독 해제를 한 박자 미룬다.
    const unsubscribe = navigation.addListener('removed', () => cancelPlaceLogin(action));
    return () => queueMicrotask(unsubscribe);
  }, [action, navigation, router]);

  if (!action) return null;
  return <LoginPrompt message={action.kind === 'report'
    ? '로그인하고 이 장소의 정보를 제보하세요.'
    : '로그인하고 이 장소를 즐겨찾기에 저장하세요.'} />;
}
