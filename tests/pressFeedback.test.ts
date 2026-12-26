import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const sources = ['app', 'components'].flatMap(dir => (readdirSync(new URL(dir, root), { recursive: true }) as string[])
  .filter(name => name.endsWith('.tsx')).map(name => ({ name: `${dir}/${name}`, code: readFileSync(new URL(`${dir}/${name}`, root), 'utf8') })));

test('누르는 동안의 표시는 두 OS 모두 같은 흐려짐이고 회색 물결을 쓰지 않는다', () => {
  assert.ok(sources.length > 100);
  for (const { name, code } of sources) {
    assert.ok(!/android_ripple|TouchableNativeFeedback|TouchableHighlight/.test(code), `${name}: 회색 물결`);
    const values = [
      ...code.matchAll(/\bpressed(?: && !?\w+)* \? (0\.\d+)/g),
      ...code.matchAll(/\bpressed && \{ opacity: (0\.\d+)/g),
      ...code.matchAll(/^ {2}(?:pressed|controlPressed): \{\s*opacity: (0\.\d+)/gm),
      ...code.matchAll(/activeOpacity=\{(0\.\d+)\}/g),
    ].map(match => match[1]);
    assert.deepEqual(values.filter(value => value !== '0.7'), [], name);
  }
});
