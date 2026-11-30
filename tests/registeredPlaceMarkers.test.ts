import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

interface MarkerElement {
  type: string | ((props: Record<string, unknown>) => MarkerElement);
  props: Record<string, unknown>;
  key: string;
}

const markerImages = loadModule<{ placeMarkerImage: (category: string, options?: {
  pin?: boolean; favorite?: boolean; temporarilyClosed?: boolean;
}) => string }>('constants/markerImages.ts', {}, {
  require: (name: string) => {
    assert.ok(existsSync(new URL(`../${name.slice(2)}`, import.meta.url)), name);
    return name;
  },
});

const { default: renderMarkers } = loadModule<{
  default: (props: { places: { id: string; category?: string }[]; selectedPlaceId: string | null;
    operationalStatuses: Record<string, string>; dark: boolean; onTap: () => void }) => MarkerElement[];
}>('components/map/RegisteredPlaceMarkers.tsx', {
  react: { memo: (component: unknown) => component },
  'react/jsx-runtime': { jsx: (type: unknown, props: unknown, key: string) => ({ type, props, key }) },
  '@/components/map/PlaceMarkerTransition': { __esModule: true, default: 'Transition' },
  '@/constants/markerImages': markerImages,
});

test('카메라 이동으로 거리순이 달라져도 같은 지도 마커의 상대 순서는 유지한다', () => {
  const a = { id: 'a' };
  const b = { id: 'b' };
  const c = { id: 'c' };
  const newPlace = { id: 'new' };
  const props = { selectedPlaceId: null, operationalStatuses: {}, dark: false, onTap: () => {} };
  const before = renderMarkers({ ...props, places: [b, a, c] });
  const after = renderMarkers({ ...props, places: [c, newPlace, b, a] });
  const markerKeys = (markers: { key: string }[]) => Array.from(markers, (marker) => marker.key);

  assert.deepEqual(markerKeys(after).filter((id) => id !== 'new'), markerKeys(before));
  assert.ok(markerKeys(after).includes('new'));
  const selected = renderMarkers({ ...props, places: [c, b, a], selectedPlaceId: 'b' });
  assert.deepEqual(markerKeys(selected), markerKeys(before));
  assert.equal(selected.find(marker => marker.key === 'b')!.props.selected, true);
});

test('새 등록 마커는 이미지가 준비된 뒤 다시 어두워지는 페이드 없이 그린다', () => {
  const markers = renderMarkers({ places: [{ id: 'open', category: 'cafe' }, { id: 'closed', category: 'cafe' }], selectedPlaceId: null,
    operationalStatuses: { closed: 'temporarily_closed' }, dark: false, onTap: () => {} });
  for (const marker of markers) {
    assert.ok(typeof marker.type === 'function');
    const overlay = marker.type(marker.props);
    assert.equal(overlay.type, 'Transition');
    assert.equal(overlay.props.selected, false);
    const image = marker.key === 'closed' ? 'cafe_circle_dimmed.png' : 'cafe_circle.png';
    assert.equal((overlay.props.circle as { image: string }).image, `@/assets/images/markers/${image}`);
  }
});

test('임시 휴업 핀과 즐겨찾기도 같은 모양의 흐린 자산을 선택한다', () => {
  for (const [pin, favorite, variant] of [
    [true, false, ''], [true, true, '_fav'], [false, true, '_circle_fav'],
  ] as const) {
    assert.equal(markerImages.placeMarkerImage('cafe', { pin, favorite, temporarilyClosed: true }),
      `@/assets/images/markers/cafe${variant}_dimmed.png`);
  }
});
