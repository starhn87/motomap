// 도착 직전에는 거리 글자의 잦은 변경을 줄인다.
export function formatRemainingDistanceParts(meters: number): { value: string; unit: 'm' | 'km' } {
  if (meters >= 1000) return { value: (meters / 1000).toFixed(1), unit: 'km' };
  if (meters === 0) return { value: '0', unit: 'm' };
  const step = meters <= 100 ? 5 : 20;
  return { value: String(Math.max(step, Math.floor(meters / step) * step)), unit: 'm' };
}
