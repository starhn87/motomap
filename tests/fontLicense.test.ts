import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

const license = JSON.parse(readFileSync('assets/fonts/license.json', 'utf8')) as { text: string };

function render(os: string) {
  const jsx = (type: unknown, props: any) => ({ type, props });
  const { default: Screen } = loadModule<{ default: () => any }>('app/font-license.tsx', {
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Text: 'Text', ScrollView: 'ScrollView', Platform: { OS: os } },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) },
    '@/constants/Colors': { __esModule: true, default: { light: {} } },
    '@/components/useColorScheme': { useColorScheme: () => 'light' },
    '@/assets/fonts/license.json': { __esModule: true, default: license },
  });
  return [Screen().props.children].flat(2).map((node: any) => node.props as { selectable: boolean; children: string });
}

test('Android 라이선스 전문은 줄바꿈을 선택할 수 없고 모든 글줄은 계속 선택할 수 있다', () => {
  const lines = render('android');
  for (const line of lines) {
    assert.doesNotMatch(line.children, /\n/);
    assert.equal(line.selectable, line.children.trim() !== '');
  }
  assert.equal(lines.map((line) => line.children === ' ' ? '' : line.children).join('\n'), license.text);
});

test('iOS 라이선스 전문은 한 번에 이어서 선택할 수 있다', () => {
  const blocks = render('ios');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].children, license.text);
  assert.equal(blocks[0].selectable, true);
});
