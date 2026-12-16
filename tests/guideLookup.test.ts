import assert from 'node:assert/strict';
import test from 'node:test';
import { proposeGuidePoiPreview } from '@/lib/guidePreview';
import type { GuideGoal, GuidePreviewContext } from '@/lib/guideSession';
import type { NavTarget } from '@/lib/navigation';
import { loadModule } from './helpers/loadModule';

const goal: GuideGoal = { latitude: 37.55, longitude: 127.07, name: '기존 목적지' };
const selected = { latitude: 37.53, longitude: 127.04, name: '다음 정차 지점', placeId: 'place-id' };

function setup({ changeDuringOpen = false, failNavigation = false } = {}) {
  const restored: number[] = [];
  const pushed: string[] = [];
  const store = {
    goal,
    preview: null as GuidePreviewContext | null,
    setPreview(value: GuidePreviewContext | null) { store.preview = value; },
  };
  const { previewGuideLookup } = loadModule<{
    previewGuideLookup(point: NavTarget, via: boolean, goal: GuideGoal, revision: number): Promise<void>;
  }>('lib/guideLookup.ts', {
    'expo-router': { router: { push: ({ params }: { params: { resume: string } }) => {
      if (failNavigation) throw new Error('preview rejected');
      pushed.push(params.resume);
    } } },
    '@/modules/kakao-navi': { __esModule: true, default: {
      openGuidePreview: async () => {
        if (changeDuringOpen) store.goal = { ...goal };
        return { token: 5, start: null, goal, vias: [], passedVias: [], priority: 0 };
      },
      returnToGuide: async (token: number) => { restored.push(token); return true; },
      showGuideToast: async () => {},
    } },
    '@/lib/guidePreview': { proposeGuidePoiPreview },
    '@/lib/guideSession': { useGuideSession: { getState: () => store } },
    '@/stores/useLocationPrivacyStore': {
      providerLocationAllowed: () => true,
      useLocationPrivacyStore: { getState: () => ({ revision: 1 }) },
      withLocationUse: async (_purpose: string, _provider: string, work: () => Promise<void>) => work(),
    },
  });
  return { previewGuideLookup, store, pushed, restored };
}

test('검색에서 고른 장소의 식별자를 보존하고 확인 전에는 현재 목적지를 바꾸지 않는다', async () => {
  const f = setup();
  await f.previewGuideLookup(selected, false, goal, 1);
  assert.equal(f.store.goal, goal);
  assert.equal(f.store.preview?.snapshot.goal.placeId, selected.placeId);
  assert.equal(f.store.preview?.snapshot.goalReplaced, true);
  assert.deepEqual(f.pushed, ['5']);
});

test('주유소 경유는 기존 목적지를 유지하고 첫 경유지에서 미리보기를 시작한다', async () => {
  const f = setup();
  await f.previewGuideLookup(selected, true, goal, 1);
  assert.equal(f.store.preview?.snapshot.goal, goal);
  assert.equal(f.store.preview?.snapshot.vias[0].name, selected.name);
  assert.equal(f.store.preview?.snapshot.addedViaPlace?.placeId, selected.placeId);
  assert.deepEqual(f.pushed, ['5']);
});

for (const failure of [{ changeDuringOpen: true }, { failNavigation: true }]) {
  test(`선택 처리 중 안내 전환 실패 시 기존 안내를 복원한다 (${Object.keys(failure)[0]})`, async () => {
    const f = setup(failure);
    await f.previewGuideLookup(selected, false, goal, 1);
    assert.equal(f.store.preview, null);
    assert.deepEqual(f.restored, [5]);
    assert.deepEqual(f.pushed, []);
  });
}
