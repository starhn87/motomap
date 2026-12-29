import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { Script } from 'node:vm';

const root = new URL('../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const rules = read('config/kakao-android-r8.pro');
const config = new Script(read('app.config.js').replace('export default', 'module.exports ='))
  .runInNewContext({
    require: createRequire(new URL('../app.config.js', import.meta.url)),
    module: { exports: {} },
    process: { env: {} },
  }) as {
    expo: {
      plugins: (string | [string, { android?: { extraProguardRules?: string; enableMinifyInReleaseBuilds?: boolean } }])[];
    };
  };

function androidBuildProperties() {
  const plugin = config.expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === 'expo-build-properties');
  assert.ok(Array.isArray(plugin));
  return plugin[1].android;
}

test('카카오 R8 규칙은 공식 enum 필드 keep과 직렬화 어노테이션을 포함한다', () => {
  for (const rule of [
    '-keep class com.kakao.sdk.**.model.* { <fields>; }',
    '-keep class com.kakao.sdk.**.model.** { <fields>; }',
    '-keepclassmembers enum com.kakao.sdk.** {',
    'public static ** valueOf(java.lang.String);',
    '-keepattributes RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,AnnotationDefault,Signature,InnerClasses,EnclosingMethod',
    '-keep class * extends com.google.gson.TypeAdapter',
    '-keep interface com.kakao.sdk.**.*Api',
  ]) {
    assert.equal(rules.includes(rule), true, rule);
  }
});

test('Android 릴리스는 공통 카카오 규칙을 적용하고 R8을 실행한다', () => {
  const android = androidBuildProperties();
  const extraRules = android?.extraProguardRules;
  assert.ok(extraRules);
  assert.ok(extraRules.startsWith(rules));
  assert.match(extraRules,
    /-keepclassmembers,allowobfuscation class androidx\.core\.view\.WindowCompat \{\s*public static void enableEdgeToEdge\(android\.view\.Window\);/);
  // AGP 9부터 -keep class만으로는 기본 생성자가 남지 않는다. 지워지면 카카오내비 초기화가 실패한다.
  assert.match(extraRules, /-keep class \* extends io\.realm\.internal\.RealmProxyMediator \{ <init>\(\); \}/);
  assert.match(extraRules, /-keep class \* implements com\.bumptech\.glide\.module\.GlideModule \{ <init>\(\); \}/);
  assert.ok(config.expo.plugins.includes('./plugins/withAndroidSystemBars'));
  assert.equal(android?.enableMinifyInReleaseBuilds, true);
});
