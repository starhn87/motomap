import { ProviderError, friendlyProviderError } from '@/lib/providerErrors';

/** 설치한 KNSDK 브리지가 전달하는 코드만 허용한다. 원문 메시지는 읽지 않는다. */
export function kakaoNaviErrorCode(error: unknown): string | undefined {
  if (error instanceof ProviderError) return error.vendorCode;
  const raw = (error as { code?: unknown } | null)?.code;
  return typeof raw === 'string'
    ? raw.match(/^E_KNSDK_(?:INIT|ROUTE|DEST|RESUME_(?:TRIP|APPLY))_([CG]\d{3}|\d{5})$/)?.[1]
    : undefined;
}

export function kakaoNaviProviderError(error: unknown, operation: string): ProviderError {
  if (error instanceof ProviderError) return error;
  const code = kakaoNaviErrorCode(error);
  // C103은 인증뿐 아니라 연결 실패도 포함한다. 메시지 추측으로 영구 차단하지 않는다.
  const kind = code === 'C101' || code === 'G401' ? 'configuration'
    : code === 'G504' ? 'timeout'
    : code === 'C020' || code === 'C103' || code === 'C104' || /^G5\d{2}$/.test(code ?? '')
      ? 'temporary'
    : code === 'G400' || /^20\d{3}$/.test(code ?? '') ? 'invalid_request'
    : 'invalid_response';
  return new ProviderError('kakao-navi', operation, kind, undefined, code);
}

/** KNSDK의 reject 코드에서 경로 실패 숫자만 꺼낸다. 메시지는 분기에 사용하지 않는다. */
export function routeErrorCode(error: unknown): number | null {
  if (error instanceof ProviderError) {
    const pattern = error.provider === 'kakao-directions' ? /^\d{1,3}$/ : /^\d{5}$/;
    return pattern.test(error.vendorCode ?? '') ? Number(error.vendorCode) : null;
  }
  const raw = (error as { code?: unknown } | null)?.code;
  const match = typeof raw === 'string' ? raw.match(/_(\d+)$/) : null;
  return match ? Number(match[1]) : null;
}

/** 경유지가 도로에 붙지 않는 오류 — KNSDK 20412, 카카오 다중 경유지 API 101 */
export function isUnlinkedViaError(error: unknown): boolean {
  const code = routeErrorCode(error);
  return code === 20412 || code === 101;
}

export function canFallbackToCourseStart(error: unknown): boolean {
  const code = routeErrorCode(error);
  return code === 20410 || code === 20412 || code === 20413 || code === 1 || code === 101 || code === 102;
}

/** 공급자 원문을 노출하지 않는 길안내 오류 안내. */
export function friendlyRouteError(error: unknown, knCode?: string | null): string {
  const rawCode = (error as {code?:unknown} | null)?.code;
  if (rawCode === 'GUIDE_LOCATION_PERMISSION') return '위치 권한에서 정확한 위치를 켜 주세요.';
  // 원문/좌표를 읽지 않고 재안내에서 정의한 단계 코드만 안내한다.
  if (rawCode === 'E_KNSDK_RESUME_GPS') return '현재 위치를 찾지 못했어요. 잠시 후 다시 시도해 주세요.';
  if (rawCode === 'E_KNSDK_RESUME_STATE') return '안내 상태가 바뀌었어요. 길안내에서 다시 선택해 주세요.';
  if (rawCode === 'E_KNSDK_RESUME_TIMEOUT') return '경로 변경이 늦어져 멈췄어요. 다시 시도해 주세요.';
  if (rawCode === 'E_KNSDK_RESUME_CANCELLED') return '경로 변경을 취소했어요.';
  if (rawCode === 'E_KNSDK_RESUME_UNAVAILABLE') return '이 버전에서는 안내 중에 경로를 바꿀 수 없어요.';
  const code = knCode ? Number(knCode) : routeErrorCode(error);
  if (code === 20413) {
    return '자동차 전용도로 없이 갈 수 있는 길이 없어요.';
  }
  if (code === 20412 || code === 101) {
    return '경유지가 도로와 이어지지 않아요.';
  }
  if (code === 104) return '출발지와 도착지가 너무 가까워요.';
  if (code === 1) return '이륜차로 갈 수 있는 길이 없어요.';
  const failure = kakaoNaviProviderError(error, 'route');
  if (failure.vendorCode === 'UNSUPPORTED') return '이 기기에서는 길안내를 쓸 수 없어요.';
  if (failure.kind === 'configuration' || failure.kind === 'rate_limited') return friendlyProviderError(failure);
  if (typeof rawCode === 'string' && /^E_KNSDK_RESUME_TRIP_(?:[CG]\d{3}|\d{5}|UNKNOWN)$/.test(rawCode)) {
    return '새 경로를 만들지 못했어요. 목적지나 경유지를 바꿔 주세요.';
  }
  if (typeof rawCode === 'string' && /^E_KNSDK_RESUME_APPLY_(?:[CG]\d{3}|\d{5}|UNKNOWN)$/.test(rawCode)) {
    return '새 경로로 바꾸지 못했어요. 다시 시도해 주세요.';
  }
  return '경로를 불러오지 못했어요.';
}
