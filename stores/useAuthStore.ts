import { create } from 'zustand';
import * as Sentry from '@sentry/react-native';
import { supabase } from '@/lib/supabase';
import { confirmAuthStorageMigration } from '@/lib/authStorage';
import {
  isJwtIssuedAtFutureError,
  JWT_FUTURE_RETRY_DELAYS_MS,
  withRestoreResponse,
} from '@/lib/authRestoreError';
import { queryClient } from '@/lib/queryClient';
import { identifyUser, resetUser } from '@/lib/analytics';
import { captureHandledException } from '@/lib/errorTracking';
import { signOutWithPushTokenCleanup } from '@/lib/pushTokens';
import { hasCurrentLegalConsent } from '@/lib/legalConsent';
import type { User, Session } from '@supabase/supabase-js';

export type AuthStatus =
  | 'restoring'
  | 'signed_out'
  | 'needs_onboarding'
  | 'needs_consent'
  | 'signed_in';

interface AuthStore {
  user: User | null;
  session: Session | null;
  status: AuthStatus;
  restoreError: string | null;
  initialize: () => Promise<void>;
  refreshOnboardingStatus: () => Promise<void>;
  syncProfileNickname: (nickname: string) => void;
  signOut: (scope?: 'global' | 'local') => Promise<void>;
}

let authSubscription: { unsubscribe: () => void } | null = null;
let sessionRevision = 0;

type AuthRestoreStage = 'initialize' | 'session' | 'profile' | 'auth_state_change';

/**
 * Supabase의 PostgREST 오류는 Error가 아닌 { code, details, hint, message }
 * 객체다. 그대로 captureException 하면 Sentry 제목이 "Object captured..."로
 * 뭉개지므로 Error로 정규화하고 진단 필드는 별도 컨텍스트에 보존한다.
 */
function captureAuthRestoreError(error: unknown, stage: AuthRestoreStage) {
  const structured =
    error && typeof error === 'object'
      ? error as Record<string, unknown>
      : null;
  const message =
    error instanceof Error
      ? error.message
      : typeof structured?.message === 'string'
        ? structured.message
        : String(error);
  const normalized = error instanceof Error ? error : new Error(message);
  const code = typeof structured?.code === 'string' ? structured.code : null;
  const response = typeof structured?.httpStatus === 'number' && typeof structured.restoreRequest === 'string'
    ? { http_status: String(structured.httpStatus), restore_request: structured.restoreRequest }
    : null;

  if (!(error instanceof Error)) {
    normalized.name = code ? `AuthRestoreError(${code})` : 'AuthRestoreError';
  }

  Sentry.withScope((scope) => {
    scope.setTag('area', 'auth_restore');
    scope.setTag('auth_restore_stage', stage);
    if (code) scope.setTag('error_code', code);
    if (response) scope.setTags(response);
    if (structured) {
      scope.setContext('auth_restore_error', {
        code,
        details: typeof structured.details === 'string' ? structured.details : null,
        hint: typeof structured.hint === 'string' ? structured.hint : null,
      });
    }
    Sentry.captureException(normalized);
  });
  // details·hint 는 행 값을 담을 수 있어 PostHog에는 단계와 코드만 남긴다.
  captureHandledException(normalized, {
    area: 'auth_restore',
    auth_restore_stage: stage,
    ...(code ? { error_code: code } : {}),
    ...response,
  });
}

function setAuthRestoreFailure(
  set: (partial: Partial<AuthStore>) => void,
  error: unknown,
  stage: AuthRestoreStage,
) {
  captureAuthRestoreError(error, stage);
  set({
    status: 'restoring',
    restoreError: '계정 정보를 불러오지 못했습니다.',
  });
}

function syncSentryUser(user: User | null) {
  if (user) {
    Sentry.setUser({ id: user.id, email: user.email });
  } else {
    Sentry.setUser(null);
  }
}

/**
 * 소셜 identity를 연결하면 Supabase Auth의 이름·사진이 새 제공자 값으로 바뀔 수
 * 있다. 모토맵 profiles에 저장된 값이 있으면 그것을 정본으로 유지하고, 저장된
 * 값이 없을 때만 Auth 제공자 메타데이터를 그대로 쓴다.
 */
function withProfileMetadata(
  user: User,
  profile: { nickname?: unknown; avatar_url?: unknown },
): User {
  const nickname = typeof profile.nickname === 'string' ? profile.nickname.trim() : '';
  const avatarUrl = typeof profile.avatar_url === 'string' ? profile.avatar_url.trim() : '';
  const metadata = user.user_metadata ?? {};
  const hasNicknameChange = Boolean(nickname && metadata.name !== nickname);
  const hasAvatarChange = Boolean(avatarUrl && metadata.avatar_url !== avatarUrl);

  if (!hasNicknameChange && !hasAvatarChange) return user;

  return {
    ...user,
    user_metadata: {
      ...metadata,
      ...(hasNicknameChange ? { name: nickname } : {}),
      ...(hasAvatarChange ? { avatar_url: avatarUrl } : {}),
    },
  };
}

function setResolvedUser(
  set: (partial: Partial<AuthStore>) => void,
  user: User,
  session: Session | null,
) {
  set({
    user,
    session: session ? { ...session, user } : session,
  });
}

async function resolveSession(
  session: Session | null,
  set: (partial: Partial<AuthStore>) => void,
) {
  const revision = ++sessionRevision;

  if (!session) {
    syncSentryUser(null);
    resetUser();
    set({
      session: null,
      user: null,
      status: 'signed_out',
      restoreError: null,
    });
    return;
  }

  syncSentryUser(session.user);
  set({
    session,
    user: null,
    status: 'restoring',
    restoreError: null,
  });

  const fetchProfile = () => supabase
    .from('profiles')
    .select('onboarding_completed_at, nickname, avatar_url')
    .eq('id', session.user.id)
    .maybeSingle();

  try {
    let profileResult = await fetchProfile();
    for (const delayMs of JWT_FUTURE_RETRY_DELAYS_MS) {
      if (!isJwtIssuedAtFutureError(profileResult.error)) break;
      if (revision !== sessionRevision) return;

      Sentry.addBreadcrumb({
        category: 'auth.restore',
        level: 'warning',
        message: 'JWT 발급·검증 서버 시각 불일치로 프로필 조회 재시도',
        data: { delay_ms: delayMs },
      });
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      if (revision !== sessionRevision) return;
      profileResult = await fetchProfile();
    }

    const { data, error, status } = profileResult;
    if (revision !== sessionRevision) return;
    if (error) throw withRestoreResponse(error, 'profile', status);

    await confirmAuthStorageMigration();
    // 저장소 정리 중 로그아웃·계정 전환이 일어나면 이전 세션을 반영하지 않는다.
    if (revision !== sessionRevision) return;

    const complete = Boolean(data?.onboarding_completed_at);
    const consented = complete ? await hasCurrentLegalConsent() : false;
    if (revision !== sessionRevision) return;
    const resolvedUser = withProfileMetadata(session.user, data ?? {});
    const resolvedSession = resolvedUser === session.user
      ? session
      : { ...session, user: resolvedUser };
    if (complete && consented) identifyUser(resolvedUser.id);
    set({
      session: resolvedSession,
      user: complete && consented ? resolvedUser : null,
      status: !complete ? 'needs_onboarding' : consented ? 'signed_in' : 'needs_consent',
      restoreError: null,
    });
  } catch (error) {
    // 오래된 요청의 예외도 새 인증 상태와 Sentry를 오염시키지 않는다.
    if (revision !== sessionRevision) return;
    setAuthRestoreFailure(set, error, 'profile');
  }
}

async function restoreCurrentSession(set: (partial: Partial<AuthStore>) => void) {
  const revision = sessionRevision;
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (revision !== sessionRevision) return;
    if (error) throw error;
    await resolveSession(session, set);
  } catch (error) {
    if (revision !== sessionRevision) return;
    setAuthRestoreFailure(set, error, 'session');
  }
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  user: null,
  session: null,
  status: 'restoring',
  restoreError: null,
  initialize: async () => {
    try {
      authSubscription?.unsubscribe();
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        // 시작 복원은 아래 getSession이 맡는다. 초기 알림이 같은 조회를 다시 시작하면
        // 먼저 끝난 프로필 응답까지 무효화해 두 번째 응답을 기다리게 된다.
        if (event === 'INITIAL_SESSION') return;
        const current = get();
        if (
          (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') &&
          session &&
          current.status === 'signed_in' &&
          current.user?.id === session.user.id
        ) {
          sessionRevision++;
          // 토큰 갱신이 소셜 제공자 메타데이터를 다시 보내더라도 현재 세션에
          // 반영해 둔 모토맵 닉네임과 프로필 사진을 덮어쓰지 않는다.
          const refreshedUser = withProfileMetadata(
            session.user,
            {
              nickname: current.user.user_metadata?.name,
              avatar_url: current.user.user_metadata?.avatar_url,
            },
          );
          syncSentryUser(refreshedUser);
          setResolvedUser(set, refreshedUser, session);
          return;
        }
        void resolveSession(session, set).catch((error) => {
          setAuthRestoreFailure(set, error, 'auth_state_change');
        });
      });
      authSubscription = data.subscription;

      await restoreCurrentSession(set);
    } catch (error) {
      setAuthRestoreFailure(set, error, 'initialize');
    }
  },
  refreshOnboardingStatus: async () => {
    await restoreCurrentSession(set);
  },
  syncProfileNickname: (nickname) => {
    const current = get();
    if (!current.user) return;
    const resolvedUser = withProfileMetadata(current.user, { nickname });
    if (resolvedUser === current.user) return;
    setResolvedUser(set, resolvedUser, current.session);
  },
  signOut: async (scope = 'global') => {
    const expectedActor = get().session?.user.id ?? null;
    await signOutWithPushTokenCleanup(async () => {
      const { error } = await supabase.auth.signOut({ scope });
      if (error) throw error;
    }, expectedActor);
    const currentActor = get().session?.user.id ?? null;
    if (currentActor && currentActor !== expectedActor) return;
    // SDK 이벤트가 오기 전에도 진행 중인 복원 요청을 무효화한다.
    sessionRevision++;
    // 계정 전환 시 이전 사용자의 캐시(즐겨찾기·주행·리뷰 등)가 노출되지 않도록 비움
    queryClient.clear();
    syncSentryUser(null);
    resetUser();
    set({
      user: null,
      session: null,
      status: 'signed_out',
      restoreError: null,
    });
  },
}));
