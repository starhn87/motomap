import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (name: string) => readFileSync(`node_modules/react-native-gesture-handler/${name}`, 'utf8');

// 홈 위에 다른 화면이 열리면 홈의 뷰가 회수되어 새 화면에 재사용된다. 제스처가 붙은 채라 홈 시트가 결과 시트의 끌기를 가로챘다.
// 3.5.1의 공식 수정(#4717)으로 patch를 없앴다. Expo SDK 58의 매핑인 3.3으로 내리면 되살아나므로 막는다.
test('gesture-handler는 회수된 뷰에서 제스처를 떼는 공식 수정을 포함한다', () => {
  const manager = read('apple/RNGestureHandlerManager.mm');
  const reattach = manager.slice(manager.indexOf('- (void)reattachHandlersIfNeeded')).split('\n}\n')[0];
  assert.match(reattach, /viewForReactTag:viewTag\] == handler\.taggedView/);
  assert.match(reattach, /\[handler unbindFromView\]/);
  const mounted = read('apple/RNGestureHandlerModule.mm');
  assert.match(mounted, /didMountComponentsWithRootTag:\(NSInteger\)rootTag\s*\{[^}]*reattachHandlersIfNeeded/);
});
