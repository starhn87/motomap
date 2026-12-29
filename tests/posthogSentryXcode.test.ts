import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const { separateScripts } = createRequire(import.meta.url)('../plugins/withPostHogSentryXcode.js') as {
  separateScripts: (project: string) => string;
};
const path = (script: string) => '`\\"$NODE_BINARY\\" --print \\"' + script + '\\"`';
const [sentry, posthog, rn] = ["'/scripts/sentry-xcode.sh'", "join('posthog-xcode.sh')", "'/scripts/react-native-xcode.sh'"].map(path);
// 두 플러그인이 실제로 만드는 줄과 같은 따옴표 배치다.
const joined = `/bin/sh \\"${sentry}\\" \\"${posthog} \\"${rn}\\"\\"\\n`;
const separated = `/bin/sh \\"${sentry}\\" \\"${posthog}\\" \\"${rn}\\"\\n`;

test('Sentry와 PostHog가 함께 감싼 JS 묶음 단계는 스크립트를 각각의 인자로 넘긴다', () => {
  assert.equal(separateScripts(joined), separated);
  assert.equal(separateScripts(separated), separated, '다시 실행해도 그대로다');
  assert.equal(separateScripts('sentry-xcode.sh'), 'sentry-xcode.sh');
  assert.throws(() => separateScripts('sentry-xcode.sh posthog-xcode.sh'), /찾지 못했다/);
  // 셸이 실제로 나누는 인자 수를 센다.
  const line = JSON.parse(`"${separated}"`).replace('/bin/sh', 'set --') + 'echo $#';
  const words = spawnSync('/bin/sh', ['-c', line], { encoding: 'utf8', env: { ...process.env, NODE_BINARY: '/bin/echo' } });
  assert.equal(words.stdout.trim(), '3');
});

test('설치된 Sentry 스크립트가 앞 인자의 스크립트를 실제로 실행한다', () => {
  const dir = mkdtempSync(join(tmpdir(), 'motomap xcode-'));
  try {
    const script = join(dir, 'posthog-xcode.sh');
    writeFileSync(script, '#!/bin/sh\necho "묶음 실행 $#"\n');
    chmodSync(script, 0o755);
    const run = (...args: string[]) => spawnSync('/bin/bash', ['node_modules/@sentry/react-native/scripts/sentry-xcode.sh', ...args], {
      encoding: 'utf8', env: { ...process.env, SENTRY_DISABLE_AUTO_UPLOAD: 'true', CONFIGURATION: 'Release', DERIVED_FILE_DIR: dir, PROJECT_DIR: dir },
    });
    assert.match(run(script, 'react-native-xcode.sh').stdout, /묶음 실행 0/);
    assert.notEqual(run(`${script} react-native-xcode.sh`).status, 0, '이어 붙이면 실행되지 않는다');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
