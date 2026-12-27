import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/loadModule';

type Clone = { __serializableRef: true; kind: string };

function setup(platform: 'android' | 'ios') {
  const cache = new Map<object, unknown>();
  const flag = Symbol('flag');
  const clone = (kind: string) => (): Clone => ({ __serializableRef: true, kind });
  class FakeWeakRef { constructor(readonly target: object) {} deref() { return this.target; } }
  const { createSerializable } = loadModule<{ createSerializable: (value: unknown, persist?: boolean) => Clone }>(
    'node_modules/react-native-worklets/src/memory/serializable.native.ts', {
      'react-native': { Platform: { OS: platform } },
      '../debug/errors': {}, '../debug/jsVersion': {}, '../debug/logger': {},
      '../runtimeKind': { getRuntimeKind: () => 1, RuntimeKind: { ReactNative: 1 } },
      '../workletFunction': { isWorkletFunction: (value: { __workletHash?: number }) => !!value?.__workletHash },
      '../WorkletsModule/NativeWorklets': { WorkletsModule: {
        createSerializableNumber: clone('number'), createSerializableString: clone('string'),
        createSerializableUndefined: clone('undefined'), createSerializableObject: clone('object'),
        createSerializableArray: clone('array'), createSerializableWorklet: clone('worklet'),
        createSerializableNonWorkletFunction: clone('function'),
      } },
      './isSynchronizable': { isSynchronizable: () => false },
      './serializableMappingCache': { serializableMappingFlag: flag, serializableMappingCache: {
        set: (key: object, value?: unknown) => { cache.set(key, value ?? flag); }, get: (key: object) => cache.get(key),
      } },
    }, { WeakRef: FakeWeakRef, Object, __DEV__: false });
  const weak = (value: object) => cache.get(value) instanceof FakeWeakRef;
  return { createSerializable, weak };
}

const worklet = (closure: object) => Object.assign(() => {}, { __workletHash: 1, __closure: closure });

test('Android에서 JS 함수를 담은 애니메이션 함수와 객체는 캐시가 붙잡지 않는다', () => {
  const { createSerializable, weak } = setup('android');
  const onChange = () => {};
  const inner = worklet({ onChange });
  const outer = worklet({ inner });
  const handlers = { outer };
  const list = [inner];
  [outer, handlers, list].forEach(value => createSerializable(value));
  for (const value of [inner, outer, handlers, list]) assert.equal(weak(value), true);
  assert.equal(createSerializable(outer), createSerializable(outer), '살아 있는 동안에는 같은 복제본을 쓴다');
});

test('JS 함수가 없거나 화면 처리 쪽에 값을 유지해야 하는 것은 전처럼 붙잡는다', () => {
  const { createSerializable, weak } = setup('android');
  const plain = worklet({ size: 1 });
  const kept = { onChange: () => {} };
  createSerializable(plain);
  createSerializable(kept, true);
  assert.equal(weak(plain), false);
  assert.equal(weak(kept), false);
});

test('iOS의 캐시 방식은 바뀌지 않는다', () => {
  const { createSerializable, weak } = setup('ios');
  const outer = worklet({ onChange: () => {} });
  createSerializable(outer);
  assert.equal(weak(outer), false);
});
