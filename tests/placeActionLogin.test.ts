import assert from 'node:assert/strict';
import test from 'node:test';

import type { Place } from '../types';
import { loadModule } from './helpers/loadModule';

function setup() {
  let auth = { status: 'signed_out' };
  let notify: ((state: { session: { user: { id: string } } | null }) => void) | undefined;
  const routes: string[] = [];
  const actions = loadModule<typeof import('../lib/placeActionLogin')>('lib/placeActionLogin.ts', {
    'expo-router': { router: { push: (path: string) => routes.push(path) } },
    '@/stores/useAuthStore': {
      useAuthStore: {
        getState: () => auth,
        subscribe: (listener: typeof notify) => {
          notify = listener;
          return () => { notify = undefined; };
        },
      },
    },
  });
  return {
    actions, routes,
    setActor(actor: string | null) {
      auth = { status: actor ? 'restoring' : 'signed_out' };
      notify?.({ session: actor ? { user: { id: actor } } : null });
    },
  };
}

test('로그인과 약관 전환을 거친 뒤 요청한 장소 동작을 한 번만 이어 간다', () => {
  const { actions, routes, setActor } = setup();
  const action = { kind: 'report', place: { id: 'place-a' } as Place } as const;
  actions.openPlaceActionLogin(action);
  actions.openPlaceActionLogin({ kind: 'favorite', place: { id: 'place-b' } as Place });
  assert.deepEqual(routes, ['/place-action-login']);
  assert.equal(actions.takePlaceLoginAction('me'), null);
  setActor('me');
  assert.equal(actions.getPlaceLoginAction(), action);
  assert.equal(actions.takePlaceLoginAction('someone-else'), null);
  assert.equal(actions.takePlaceLoginAction('me'), action);
  assert.equal(actions.takePlaceLoginAction('me'), null);
});

test('뒤로 가기, 로그인 중 로그아웃, 계정 변경은 장소 동작을 폐기한다', () => {
  for (const cancel of ['back', 'logout', 'switch']) {
    const { actions, setActor } = setup();
    const action = { kind: 'favorite', place: { id: 'place-a' } as Place } as const;
    actions.openPlaceActionLogin(action);
    setActor('me');
    if (cancel === 'back') actions.cancelPlaceLogin(action);
    else setActor(cancel === 'logout' ? null : 'someone-else');
    setActor('me');
    assert.equal(actions.getPlaceLoginAction(), null);
    assert.equal(actions.takePlaceLoginAction('me'), null);
  }
});
