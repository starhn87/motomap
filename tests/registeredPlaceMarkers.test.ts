import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

interface MarkerElement {
  type: string | ((props: Record<string, unknown>) => MarkerElement);
  props: Record<string, unknown>;
  key: string;
}

const { default: renderMarkers } = loadModule<{
  default: (props: { places: { id: string }[]; selectedPlaceId: string | null;
    operationalStatuses: Record<string, string>; dark: boolean; onTap: () => void }) => MarkerElement[];
}>('components/map/RegisteredPlaceMarkers.tsx', {
  react: { memo: (component: unknown) => component },
  'react/jsx-runtime': { jsx: (type: unknown, props: unknown, key: string) => ({ type, props, key }) },
  '@mj-studio/react-native-naver-map': { NaverMapMarkerOverlay: 'Marker' },
  '@/constants/markerImages': { MARKER_IMAGES_CIRCLE: {} },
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
  assert.deepEqual(markerKeys(renderMarkers({ ...props, places: [c, b, a], selectedPlaceId: 'b' })),
    markerKeys(before).filter((id) => id !== 'b'));
});

test('새 등록 마커는 이미지가 준비된 뒤 다시 어두워지는 페이드 없이 그린다', () => {
  const markers = renderMarkers({ places: [{ id: 'open' }, { id: 'closed' }], selectedPlaceId: null,
    operationalStatuses: { closed: 'temporarily_closed' }, dark: false, onTap: () => {} });
  for (const marker of markers) {
    assert.ok(typeof marker.type === 'function');
    const overlay = marker.type(marker.props);
    assert.equal(overlay.type, 'Marker');
    assert.equal(overlay.props.alpha, marker.key === 'closed' ? 0.52 : 1);
  }
});
