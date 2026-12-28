import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';

import { loadModule } from './helpers/loadModule';

// 실제 SDK로 확인한다. 2.119부터 전체 로그아웃은 서버 요청이 실패하면 기기의 세션을 지우지 않는다.
test('계정 삭제 뒤 로그아웃 요청이 실패해도 기기에 로그인이 남지 않는다', async () => {
  const saved = new Map<string, string>();
  const requests: string[] = [];
  const jwt = [{ alg: 'HS256', typ: 'JWT' }, { sub: 'test-user', exp: 4102444800 }]
    .map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.') + '.c2ln';
  saved.set('test-auth', JSON.stringify({
    access_token: jwt, refresh_token: 'test-refresh', token_type: 'bearer', expires_in: 3600, expires_at: 4102444800,
    user: { id: 'test-user', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-10-01' },
  }));
  const supabase = createClient('https://example.invalid', 'test-key', {
    auth: {
      storageKey: 'test-auth', autoRefreshToken: false, detectSessionInUrl: false,
      storage: {
        getItem: key => saved.get(key) ?? null,
        setItem: (key, value) => { saved.set(key, value); },
        removeItem: key => { saved.delete(key); },
      },
    },
    global: {
      fetch: async input => {
        const url = String(input);
        requests.push(url);
        if (url.includes('/functions/v1/delete-account')) return Response.json({ ok: true });
        throw new TypeError('Network request failed');
      },
    },
  });
  let recentLoginCleared = false;
  const { deleteAccount } = loadModule<{ deleteAccount: () => Promise<void> }>('lib/api/account.ts', {
    '@/lib/supabase': { supabase },
    '@/lib/recentLogin': { clearRecentLoginProvider: async () => { recentLoginCleared = true; } },
  });
  assert.ok((await supabase.auth.getSession()).data.session);
  await deleteAccount();
  assert.ok(requests.some(url => url.includes('/auth/v1/logout')), '서버에도 로그아웃을 알린다');
  assert.equal((await supabase.auth.getSession()).data.session, null);
  assert.equal(saved.has('test-auth'), false);
  assert.equal(recentLoginCleared, true);
});
