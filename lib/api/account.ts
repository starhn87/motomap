import { supabase } from '@/lib/supabase';
import { clearRecentLoginProvider } from '@/lib/recentLogin';

export async function discardIncompleteOnboardingAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('discard-onboarding-account');
  if (error) throw error;
}

export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account');
  if (error) throw error;
  // 서버가 이미 모든 세션을 지웠다. 전체 로그아웃은 요청이 실패하면 기기에 로그인을 남기므로 이 기기에서 바로 지운다.
  await supabase.auth.signOut({ scope: 'local' });
  await clearRecentLoginProvider();
}
