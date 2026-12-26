import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const swift = readFileSync('node_modules/expo-location/ios/LocationModule.swift', 'utf8');

// iOS 위치 서비스가 답하지 않으면 상태 읽기가 끝나지 않는다. 공용 대기열에서 읽으면 로그인과 서버 요청까지 함께 멈춘다.
test('expo-location은 위치 상태를 전용 대기열에서 읽고, 고친 소스로 빌드한다', () => {
  for (const name of ['getProviderStatusAsync', 'getLastKnownPositionAsync', 'removeWatchAsync', 'hasServicesEnabledAsync',
    'getForegroundPermissionsAsync', 'requestForegroundPermissionsAsync']) {
    const body = swift.slice(swift.indexOf(`AsyncFunction("${name}")`)).split('\n\n    ')[0];
    const whole = swift.slice(swift.indexOf(`AsyncFunction("${name}")`)).split(/\n {4}\}/)[1];
    assert.ok(body && whole?.startsWith('.runOnQueue(locationQueue)'), name);
  }
  assert.equal(swift.match(/\n\s+try ensureForegroundLocationPermissions\(appContext\)/g)?.length, 2, '전용 대기열에서 도는 두 함수 안에만 남는다');
  // 미리 컴파일된 모듈을 쓰면 patch가 앱에 들어가지 않는다.
  const { expo } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.deepEqual(expo.autolinking.ios.buildFromSource, ['ExpoLocation']);
});
