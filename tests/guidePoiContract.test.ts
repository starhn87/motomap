import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const ios = readFileSync('modules/kakao-navi/ios/KakaoNaviModule.swift', 'utf8');
const android = readFileSync('modules/kakao-navi/android/src/main/java/expo/modules/kakaonavi/KakaoNaviModule.kt', 'utf8');

// openGuidePoi는 플랫폼을 가리지 않고 부르므로 한쪽에만 있으면 장소를 눌러도 반응이 없거나 오류가 난다(NAV-212).
test('길안내 지도의 장소 선택은 두 플랫폼이 같은 이벤트, 함수, 기능 이름을 제공한다', () => {
  for (const [name, source] of [['ios', ios], ['android', android]]) {
    assert.match(source, /Events\([^)]*"onGuidePoiTap"/, name);
    for (const feature of ['guide_poi_tap', 'guide_poi_sheet_update', 'guide_route_editing']) {
      assert.ok(source.includes(`"${feature}"`), `${name} ${feature}`);
    }
    for (const call of ['showGuidePoiOptions', 'updateGuidePoiOptions', 'showGuideToast', 'prepareGuidePreview', 'openGuidePreview', 'returnToGuide']) {
      assert.ok(source.includes(`AsyncFunction("${call}")`), `${name} ${call}`);
    }
  }
});

// SDK 창을 막은 채 시트를 열 수 없으면 경유지 핀이 무반응이 되므로 셋이 함께 있어야 한다(NAV-214).
test('경유지 핀은 두 플랫폼이 이벤트, 함수, 기능 이름을 함께 제공한다', () => {
  for (const [name, source] of [['ios', ios], ['android', android]]) {
    assert.match(source, /Events\([^)]*"onGuideViaTap"/, name);
    assert.ok(source.includes('"guide_via_tap"'), name);
    assert.ok(source.includes('AsyncFunction("showGuideViaOptions")'), name);
  }
});

test('선택지 문구는 두 플랫폼이 같다', () => {
  const sheets = [
    readFileSync('modules/kakao-navi/ios/KNNaviPresenter.m', 'utf8'),
    readFileSync('modules/kakao-navi/android/src/main/java/expo/modules/kakaonavi/GuidePoi.kt', 'utf8'),
  ];
  for (const source of sheets) for (const label of ['목적지로 설정', '경유지로 추가', '경유지 삭제']) assert.ok(source.includes(`"${label}"`));
});
