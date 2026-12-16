import { approxMeters } from '@/lib/distance';

type Point = { latitude: number; longitude: number };
type Segment = { from: Point; to: Point; distance: number; start: number };
const SEARCH_AHEAD = 30_000;
const SEARCH_STEP = 7_500;
const MAX_OFFSET = 1_500;

function interpolate({ from, to }: Segment, fraction: number): Point {
  return {
    latitude: from.latitude + fraction * (to.latitude - from.latitude),
    longitude: from.longitude + fraction * (to.longitude - from.longitude),
  };
}

function project(point: Point, segment: Segment) {
  const dx = (segment.to.longitude - segment.from.longitude) * 88_000;
  const dy = (segment.to.latitude - segment.from.latitude) * 111_000;
  const x = (point.longitude - segment.from.longitude) * 88_000;
  const y = (point.latitude - segment.from.latitude) * 111_000;
  const fraction = Math.max(0, Math.min(1, (x * dx + y * dy) / segment.distance ** 2));
  return { along: segment.start + fraction * segment.distance, offset: approxMeters(point, interpolate(segment, fraction)) };
}

export function guideFuelCorridor(polyline: number[], location: Point, remaining?: number) {
  const segments: Segment[] = [];
  let total = 0;
  for (let i = 2; i + 1 < polyline.length; i += 2) {
    const from = { longitude: polyline[i - 2], latitude: polyline[i - 1] };
    const to = { longitude: polyline[i], latitude: polyline[i + 1] };
    const distance = approxMeters(from, to);
    if (!Number.isFinite(distance)) return null;
    if (distance === 0) continue;
    segments.push({ from, to, distance, start: total });
    total += distance;
  }
  // 남은 거리를 함께 비교해 돌아오는 경로가 교차하거나 같은 도로를 지날 때 분기한다.
  const expected = remaining !== undefined && remaining >= 0 ? total - remaining : undefined;
  let origin = { along: 0, offset: Infinity };
  let best = Infinity;
  for (const segment of segments) {
    const projected = project(location, segment);
    const score = projected.offset + (expected === undefined ? 0 : 0.2 * Math.min(1000, Math.abs(projected.along - expected)));
    if (score < best) {
      best = score;
      origin = projected;
    }
  }
  if (origin.offset > MAX_OFFSET) return null;
  const end = Math.min(total, origin.along + SEARCH_AHEAD);
  const next = segments.filter(segment => segment.start < end && segment.start + segment.distance > origin.along);
  if (next.length === 0) return null;
  const centers: Point[] = [];
  let index = 0;
  for (let distance = origin.along; ; distance = Math.min(distance + SEARCH_STEP, end)) {
    while (index < next.length - 1 && distance > next[index].start + next[index].distance) index += 1;
    const edge = next[index];
    centers.push(interpolate(edge, (distance - edge.start) / edge.distance));
    if (distance >= end) break;
  }
  return {
    centers,
    distanceToStation(point: Point) {
      let nearest = { along: 0, offset: Infinity };
      for (const segment of next) {
        const projected = project(point, segment);
        if (projected.offset < nearest.offset) nearest = projected;
      }
      return nearest.offset <= MAX_OFFSET && nearest.along >= origin.along && nearest.along <= end
        ? nearest.along - origin.along + nearest.offset
        : null;
    },
  };
}
