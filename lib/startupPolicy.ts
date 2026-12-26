import releasePolicy from '@/config/release-policy.json';
import { requireEnv } from '@/lib/env';

const POLICY_URL = `${requireEnv(process.env.EXPO_PUBLIC_SUPABASE_URL, 'EXPO_PUBLIC_SUPABASE_URL')}/rest/v1/app_compatibility_policy`;
const API_KEY = requireEnv(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY, 'EXPO_PUBLIC_SUPABASE_ANON_KEY');
const POLICY_DEADLINE_MS = 3000;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

/** 서버가 답하면 객체다. 이 플랫폼의 정책 행이 없으면 minimumVersion만 null이다. */
export interface StartupPolicy {
  minimumVersion: string | null;
}

/**
 * 앱을 열기 전에 최소 지원 버전을 확인한다. 연결하지 못하면 null이다.
 * 로그인 복원을 앞당기지 않도록 supabase 클라이언트 대신 공개 키로 직접 읽는다(PERF-013).
 */
export async function fetchStartupPolicy(
  platform: string,
  fetcher: typeof fetch = fetch,
  deadlineMs: number = POLICY_DEADLINE_MS,
): Promise<StartupPolicy | null> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(null);
    }, deadlineMs);
  });
  const request = async () =>
    (await requestPolicy(platform, fetcher, controller.signal)) ??
    (controller.signal.aborted ? null : requestPolicy(platform, fetcher, controller.signal));
  try {
    // 두 번의 시도를 합쳐 한도를 넘기지 않는다.
    return await Promise.race([request(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

async function requestPolicy(
  platform: string, fetcher: typeof fetch, signal: AbortSignal,
): Promise<StartupPolicy | null> {
  try {
    const response = await fetcher(
      `${POLICY_URL}?platform=eq.${encodeURIComponent(platform)}&select=minimum_supported_version`,
      { headers: { Accept: 'application/json', apikey: API_KEY }, cache: 'no-store', signal },
    );
    if (!response.ok) return null;
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) return null;
    if (rows.length === 0) return { minimumVersion: null };
    const minimum: unknown = rows[0]?.minimum_supported_version;
    return typeof minimum === 'string' && VERSION_PATTERN.test(minimum) ? { minimumVersion: minimum } : null;
  } catch {
    return null;
  }
}

/** 정수형 마케팅 버전만 비교한다. 식별할 수 없는 버전은 통과시키지 않는다. */
export function isVersionAtLeast(current: string | null, minimum: string): boolean {
  if (!current || !VERSION_PATTERN.test(current) || !VERSION_PATTERN.test(minimum)) return false;
  const currentParts = current.split('.').map(Number);
  const minimumParts = minimum.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (currentParts[index] !== minimumParts[index]) {
      return currentParts[index] > minimumParts[index];
    }
  }
  return true;
}

export function resolveServiceGate(
  installedVersion: string | null,
  platform: string,
  remoteMinimum?: string | null,
): 'update' | 'check-update' {
  const policy = platform === 'android' ? releasePolicy.android : releasePolicy;
  if (!isVersionAtLeast(installedVersion, policy.minimumSupportedVersion)) return 'update';
  if (remoteMinimum && !isVersionAtLeast(installedVersion, remoteMinimum)) return 'update';
  return 'check-update';
}
