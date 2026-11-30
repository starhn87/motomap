import type { LocationRecipient } from '@/lib/locationPrivacy';
import { useAuthStore } from '@/stores/useAuthStore';
import { providerLocationAllowed, useLocationPrivacyStore } from '@/stores/useLocationPrivacyStore';

export function useProviderLocationAllowed(recipient: LocationRecipient): boolean {
  // 권한은 전달 범위와 현재 인증 주체가 일치할 때만 유효하다.
  useAuthStore((state) => state.status);
  useAuthStore((state) => state.session?.user.id ?? null);
  return useLocationPrivacyStore(() => providerLocationAllowed(recipient));
}
