import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

const { formatSeconds } = loadModule<{ formatSeconds: (seconds: number) => string }>('lib/api/directions.ts', {
  '@/lib/env': { requireEnv: () => '' },
  '@/stores/useLocationPrivacyStore': {},
  '@/lib/providerErrors': {},
}, { process: { env: {} } });

test('예상 시간은 60분을 시간으로 올려 쓴다', () => {
  assert.equal(formatSeconds(20), '0분');
  assert.equal(formatSeconds(59 * 60 + 29), '59분');
  assert.equal(formatSeconds(59 * 60 + 30), '1시간');
  assert.equal(formatSeconds(3600 + 60 * 5), '1시간 5분');
  assert.equal(formatSeconds(3600 + 59 * 60 + 29), '1시간 59분');
  assert.equal(formatSeconds(3600 + 59 * 60 + 40), '2시간');
});
