import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import policy from '../config/release-policy.json';

test('릴리스 정합성은 통과하고 후보 표시가 있을 때만 OTA 검사를 차단한다', () => {
  const source = execFileSync('node',['scripts/check-release-compatibility.mjs'],{encoding:'utf8'});
  assert.ok(source.includes(`app ${policy.appVersion}, native ${policy.nativeBridgeVersion}, api ${policy.apiContractVersion}`));
  for (const [platform, candidate] of [
    [null, policy.unreleasedCandidateVersion || policy.android.unreleasedCandidateVersion],
    ['ios', policy.unreleasedCandidateVersion],
    ['android', policy.android.unreleasedCandidateVersion],
  ] as const) {
    const args = ['scripts/check-release-compatibility.mjs', '--ota'];
    if (platform) args.push(`--platform=${platform}`);
    const ota = spawnSync('node', args, { encoding: 'utf8' });
    assert.equal(ota.status, candidate ? 1 : 0);
    if (candidate) assert.match(ota.stderr, /미출시 네이티브 후보에는 OTA를 발행하지 않습니다/);
  }
});

test('Android 네이티브 변경에는 iOS 후보 예외를 적용하지 않는다', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'motomap-release-candidate-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  for (const file of [
    'scripts/check-release-compatibility.mjs', 'config/release-notes.json',
    'app.config.js', 'package.json', 'package-lock.json',
    'modules/kakao-navi/ios/KakaoNaviModule.swift',
    'modules/kakao-navi/android/src/main/java/expo/modules/kakaonavi/KakaoNaviModule.kt',
    'docs/domain-decisions/release-compatibility.md',
    'docs/app-store-listing.md', 'docs/app-store-submission.md', 'docs/submission-checklist.md',
  ]) {
    const destination = join(cwd, file);
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(file, destination);
  }

  const releasePolicyPath = join(cwd, 'config/release-policy.json');
  const releasedAndroid = {
    ...policy,
    unreleasedCandidateVersion: policy.appVersion,
    android: { ...policy.android, unreleasedCandidateVersion: null },
  };
  writeFileSync(releasePolicyPath, JSON.stringify(releasedAndroid));
  const git = (...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('add', 'config/release-policy.json', 'app.config.js');
  git('-c', 'user.name=Release test', '-c', 'user.email=release-test@example.invalid',
    '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Release policy fixture');
  const env = { ...process.env, BASE_SHA: git('rev-parse', 'HEAD') };
  const check = () => spawnSync('node', ['scripts/check-release-compatibility.mjs'], { cwd, env, encoding: 'utf8' });
  assert.equal(check().status, 0);

  const androidPlugin = 'plugins/androidSystemBars.gradle';
  mkdirSync(join(cwd, 'plugins'));
  writeFileSync(join(cwd, androidPlugin), '// Android native change\n');
  git('add', androidPlugin);
  const androidChange = check();
  assert.equal(androidChange.status, 1);
  assert.match(androidChange.stderr, /android 네이티브 경계가 바뀌었지만 appVersion이 올라가지 않았습니다/);
  assert.doesNotMatch(androidChange.stderr, /ios 네이티브 경계/);

  git('reset', '-q', 'HEAD', '--', androidPlugin);
  const iosFile = 'native/ios/Fixture.swift';
  mkdirSync(join(cwd, dirname(iosFile)), { recursive: true });
  writeFileSync(join(cwd, iosFile), '// iOS native change\n');
  git('add', iosFile);
  assert.equal(check().status, 0);
  git('reset', '-q', 'HEAD', '--', iosFile);

  writeFileSync(join(cwd, 'app.config.js'), '\n// Shared native change\n', { flag: 'a' });
  const sharedChange = check();
  assert.equal(sharedChange.status, 1);
  assert.match(sharedChange.stderr, /android 네이티브 경계/);
  assert.doesNotMatch(sharedChange.stderr, /ios 네이티브 경계/);
});
