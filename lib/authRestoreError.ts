export const JWT_FUTURE_RETRY_DELAYS_MS = [1000, 3000] as const;

export function isJwtIssuedAtFutureError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  const structured = error as Record<string, unknown>;
  return (
    structured.code === 'PGRST303' &&
    typeof structured.message === 'string' &&
    structured.message.toLowerCase().includes('jwt issued at future')
  );
}

type RestoreResponse = { restore_request: 'profile' | 'legal_consent'; http_status: string };

// 오류에 값을 써 넣으면 확장할 수 없는 객체에서 TypeError가 나 원래 오류를 잃는다.
const restoreResponses = new WeakMap<object, RestoreResponse>();

/**
 * 본문이 빈 실패 응답은 message도 code도 없어 원인을 알 수 없다(AUTH-012).
 * 어느 요청이 어떤 HTTP 상태로 실패했는지만 연결하고 주소·본문·헤더는 담지 않는다.
 */
export function withRestoreResponse(
  error: unknown,
  restoreRequest: RestoreResponse['restore_request'],
  httpStatus: number,
): unknown {
  // 객체는 그대로 돌려주고, 본문이 JSON 문자열·숫자였던 오류만 객체로 감싼다.
  const target: object = Object(error);
  restoreResponses.set(target, { restore_request: restoreRequest, http_status: String(httpStatus) });
  return target;
}

export function getRestoreResponse(error: unknown): RestoreResponse | undefined {
  return error && typeof error === 'object' ? restoreResponses.get(error) : undefined;
}
