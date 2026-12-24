import { approxMeters } from '@/lib/distance';

interface Coordinate { latitude: number; longitude: number }
interface Camera extends Coordinate { zoom: number }
/** 지도 뷰 크기와, 그 위를 덮는 상단 버튼·하단 바의 높이(dp) */
interface Viewport { width: number; height: number; top: number; bottom: number }

// 네이버 지도는 줌 0에서 세계 전체가 512dp인 웹 메르카토르다.
const WORLD_DP = 512;
const PIN_MARGIN = 40;
// 이보다 먼 결과는 기준 위치와 한 화면에 담지 않고 결과 쪽으로 옮긴다(결과 지도의 20km와 같은 범위).
const NEAR_BASE_METERS = 20_000;
const FAR_RESULT_ZOOM = 15;

const project = ({ latitude, longitude }: Coordinate) => {
  const sin = Math.sin((latitude * Math.PI) / 180);
  return {
    x: ((longitude + 180) / 360) * WORLD_DP,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * WORLD_DP,
  };
};
const unproject = (x: number, y: number): Coordinate => ({
  latitude: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD_DP))) * 180) / Math.PI,
  longitude: (x / WORLD_DP) * 360 - 180,
});

/** 지금 화면에 보이는 결과가 있으면 null, 없으면 가장 가까운 결과가 보이는 카메라를 돌려준다. */
export function cameraForNearestResult(camera: Camera, view: Viewport, results: readonly Coordinate[]): Camera | null {
  if (!results.length) return null;
  const center = project(camera);
  const scale = 2 ** camera.zoom;
  const visible = results.some(result => {
    const point = project(result);
    const x = (point.x - center.x) * scale + view.width / 2;
    const y = (point.y - center.y) * scale + view.height / 2;
    return x >= 0 && x <= view.width && y >= view.top && y <= view.height - view.bottom;
  });
  if (visible) return null;

  const nearest = results.reduce((a, b) => (approxMeters(camera, b) < approxMeters(camera, a) ? b : a));
  const target = project(nearest);
  const base = approxMeters(camera, nearest) <= NEAR_BASE_METERS ? center : target;
  const fit = (available: number, distance: number) => Math.log2(Math.max(available - PIN_MARGIN * 2, 1) / distance);
  const zoom = base === target ? FAR_RESULT_ZOOM : Math.min(camera.zoom,
    fit(view.width, Math.abs(target.x - base.x)), fit(view.height - view.top - view.bottom, Math.abs(target.y - base.y)));
  // 위아래로 가려진 높이가 다른 만큼 중심을 옮겨 가려지지 않은 영역 가운데에 둔다.
  const shift = (view.bottom - view.top) / 2 / 2 ** zoom;
  return { ...unproject((base.x + target.x) / 2, (base.y + target.y) / 2 + shift), zoom };
}
