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
    return navigation.addListener('beforeRemove', () => cancelPlaceLogin(action));
  }, [action, navigation, router]);

  if (!action) return null;
  return <LoginPrompt message={action.kind === 'report'
    ? '로그인하고 이 장소의 정보를 제보하세요.'
    : '로그인하고 이 장소를 즐겨찾기에 저장하세요.'} />;
}
