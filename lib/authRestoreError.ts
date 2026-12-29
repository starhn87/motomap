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

/**
 * 본문이 빈 실패 응답은 message도 code도 없어 원인을 알 수 없다(AUTH-012).
 * 어느 요청이 어떤 HTTP 상태로 실패했는지만 붙이고 주소·본문·헤더는 담지 않는다.
 */
export function withRestoreResponse(
  error: unknown,
  restoreRequest: 'profile' | 'legal_consent',
  httpStatus: number,
): unknown {
  return Object.assign(Object(error), { restoreRequest, httpStatus });
}
