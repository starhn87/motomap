import { supabase } from '@/lib/supabase';
import type { PlaceRow } from '@/lib/api/places';
import { ProviderError } from '@/lib/providerErrors';

let retryAfter = 0;

export async function searchIndexedPlaces(
  query: string,
  near: { latitude: number; longitude: number } | undefined,
  nearOnly: boolean,
  signal?: AbortSignal,
): Promise<PlaceRow[] | undefined> {
  if (query.length < 2 || query.length > 150 || Date.now() < retryAfter) return;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(abort, 3000);
  try {
    const body = { query, near, nearOnly };
    const { data, error } = await supabase.functions.invoke<{ places: PlaceRow[] }>('registered-place-search', {
      body, signal: controller.signal,
    });
    if (signal?.aborted) throw new ProviderError('supabase', 'search', 'cancelled');
    if (!error && Array.isArray(data?.places) && data.places.every(row => row.approved === true && typeof row.id === 'string' &&
      typeof row.name === 'string' && Number.isFinite(row.latitude) && Number.isFinite(row.longitude))) return data.places;
    // 일시 오류나 호출 제한 중에는 매 키워드가 장애 경로를 반복하지 않게 한다.
    retryAfter = Date.now() + 15_000;
  } catch (error) {
    if (signal?.aborted) throw error;
    retryAfter = Date.now() + 15_000;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
