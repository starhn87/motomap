import assert from 'node:assert/strict';
import test from 'node:test';
import { proposeGuidePoiPreview } from '@/lib/guidePreview';
import type { GuideGoal, GuidePreviewContext } from '@/lib/guideSession';
import type { NavTarget } from '@/lib/navigation';
import { loadModule } from './helpers/loadModule';

const goal: GuideGoal = { latitude: 37.55, longitude: 127.07, name: '기존 목적지' };
const selected = { latitude: 37.53, longitude: 127.04, name: '다음 정차 지점', placeId: 'place-id' };

function setup({ changeDuringOpen = false, failNavigation = false, androidNoticeOnly = false, denied = false, direct = false } = {}) {
  const restored: number[] = [];
  const pushed: string[] = [];
  const notices: string[] = [];
  const handoff: string[] = [];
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
      handoff.push('push');
      pushed.push(params.resume);
    } } },
    '@/modules/kakao-navi': { __esModule: true, default: {
      openGuidePreview: async () => {
        handoff.push('dismiss');
        if (changeDuringOpen) store.goal = { ...goal };
        return { token: 5, start: null, goal, vias: [], passedVias: [], priority: 0 };
      },
      prepareGuidePreview: direct ? async () => {
        handoff.push('prepare');
        return { token: 5, start: null, goal, vias: [], passedVias: [], priority: 0, awaitingPresentation: true };
      } : undefined,
      returnToGuide: async (token: number) => { restored.push(token); return true; },
      showGuideToast: androidNoticeOnly ? undefined : async (message: string) => { notices.push(message); },
      showGuideNotice: async (message: string) => { notices.push(message); },
    } },
    '@/lib/guidePreview': { proposeGuidePoiPreview },
    '@/lib/guideSession': { useGuideSession: { getState: () => store } },
    '@/stores/useLocationPrivacyStore': {
      providerLocationAllowed: () => !denied,
      useLocationPrivacyStore: { getState: () => ({ revision: 1 }) },
      withLocationUse: async (_purpose: string, _provider: string, work: () => Promise<void>) => work(),
    },
  });
  return { previewGuideLookup, store, pushed, restored, notices, handoff };
}

test('직접 전환 브리지는 길안내를 유지한 채 미리보기 라우트를 올린다', async () => {
  const f = setup({ direct: true });
  await f.previewGuideLookup(selected, true, goal, 1);
  assert.deepEqual(f.handoff, ['prepare', 'push']);
  assert.equal(f.store.preview?.snapshot.awaitingPresentation, true);
});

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

test('Android는 선택을 적용할 수 없는 이유를 안내 화면에 표시한다', async () => {
  const f = setup({ androidNoticeOnly: true, denied: true });
  await f.previewGuideLookup(selected, true, goal, 1);
  assert.deepEqual(f.pushed, []);
  assert.match(f.notices[0], /위치정보 이용 상태/);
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
