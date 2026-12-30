import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (name: string) => readFileSync(`modules/kakao-navi/android/src/main/java/expo/modules/kakaonavi/${name}.kt`, 'utf8');

test('안내 중 메인 화면만 다시 만들어지면 새 화면을 안내에 연결한 뒤 안내로 돌아간다', () => {
  const module = read('KakaoNaviModule');
  const entered = module.match(/OnActivityEntersForeground \{[\s\S]*?\n    \}/)?.[0] ?? '';
  assert.ok(entered.indexOf('followMain(appContext.currentActivity)') > 0);
  assert.ok(entered.indexOf('followMain(') < entered.indexOf('restoreFromLauncher()'));
  // 안내 화면도 RN의 현재 화면이 되므로 메인 화면과 같은 종류일 때만 바꾼다.
  assert.match(module, /activity\.javaClass == mainClass && activity !== appActivity\.get\(\)/);
});

test('메인 화면의 포커스가 늦어도 안내를 닫기 전까지 이어서 다시 연다', () => {
  const detach = read('KakaoGuideActivity').match(/fun detach\([\s\S]*?\n  \}/)?.[0] ?? '';
  const [, from, to, step] = detach.match(/for \(delay in ([\d_]+)L\.\.([\d_]+)L step ([\d_]+)L\) handler\.postDelayed\(\{ restoreFromLauncher\(\) \}, delay\)/) ?? [];
  const close = Number(detach.match(/postDelayed\(closeOrphanedGuide, ([\d_]+)\)/)?.[1].replace('_', ''));
  const last = Number(to?.replace('_', ''));
  assert.ok(Number(from) <= 100 && Number(step) <= 100 && last < close && last >= close - 200);
});
