import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync('node_modules/react-native-gesture-handler/apple/RNGestureHandler.mm', 'utf8');
const body = (signature: string) => source.slice(source.indexOf(signature)).split('\n}\n')[0];

// 홈 위에 다른 화면이 열리면 홈의 뷰가 회수되어 새 화면에 재사용된다. 제스처가 붙은 채라 홈 시트가 결과 시트의 끌기를 가로챘다.
test('iOS 제스처는 다른 화면이 재사용한 뷰에서 터치를 받지 않는다', () => {
  const receive = body('shouldReceiveTouch:(RNGHUITouch *)touch');
  assert.match(receive, /if \(\[self isAttachedToRecycledView:gestureRecognizer\.view\]\) \{\s*return NO;/);
  assert.ok(receive.indexOf('isAttachedToRecycledView') < receive.indexOf('RNGH_HIT_SLOP_IS_SET'), 'hitSlop 판단보다 먼저 본다');
  assert.match(body('- (BOOL)isAttachedToRecycledView:'), /return owner\.tag != self\.viewTag\.integerValue;/);
});
