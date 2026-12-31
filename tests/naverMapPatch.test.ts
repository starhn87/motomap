import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../node_modules/@mj-studio/react-native-naver-map/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), 'utf8');
const android = 'android/src/main/java/com/mjstudio/reactnativenavermap/';

// 설치된 소스의 patch 누락을 검사한다. codegen·컴파일·실기기 검증을 대체하지 않는다.
test('네이버 양 플랫폼 SDK가 같은 검토 버전에 고정된다', () => {
  assert.equal(JSON.parse(read('package.json')).version, '2.9.1');
  assert.match(read('mj-studio-react-native-naver-map.podspec'), /"NMapsMap", "3\.24\.0"/);
  assert.match(read('android/gradle.properties'), /^NaverMap_sdkVersion=3\.24\.0$/m);
});

test('심벌 탭의 JS spec·콜백과 iOS/Android 이벤트 연결을 보존한다', () => {
  assert.match(read('src/spec/RNCNaverMapViewNativeComponent.ts'), /onTapSymbol\?: DirectEventHandler/);
  assert.match(read('src/component/NaverMapView.tsx'), /onTapSymbol=\{onTapSymbolProp \? onTapSymbol : undefined\}/);
  assert.match(read('ios/RNCNaverMapViewImpl.mm'), /emitter->onTapSymbol/);
  assert.match(read(`${android}mapview/RNCNaverMapView.kt`), /setOnSymbolClickListener/);
  assert.match(read(`${android}mapview/RNCNaverMapViewManager.kt`), /registerDirectEvent\(this, NaverMapSymbolTapEvent.EVENT_NAME\)/);
  assert.match(read(`${android}event/NaverMapSymbolTapEvent.kt`), /EVENT_NAME = "topTapSymbol"/);
});

test('Android 지도 첫 프레임은 마운트 시점의 야간 모드와 바탕을 사용한다', () => {
  const manager = read(`${android}mapview/RNCNaverMapViewManager.kt`);
  const options = manager.slice(manager.indexOf('NaverMapOptions().apply'), manager.indexOf('return super.createViewInstance'));
  assert.match(options, /getBoolean\("isNightModeEnabled", false\)/);
  assert.match(options, /nightModeEnabled\(true\)/);
  assert.match(options, /backgroundColor\(NaverMap.DEFAULT_BACKGROUND_COLOR_DARK\)/);
  assert.match(options, /backgroundResource\(NaverMap.DEFAULT_BACKGROUND_DRWABLE_DARK\)/);
});

test('Android 지도 로고는 위치가 바뀔 때만 옮기고 닫히는 화면에서 앱을 끄지 않는다', () => {
  const manager = read(`${android}mapview/RNCNaverMapViewManager.kt`);
  const align = manager.slice(manager.indexOf('override fun setLogoAlign'), manager.indexOf('override fun setLogoMargin'));
  assert.match(align, /getAbsoluteGravity\(it\.uiSettings\.logoGravity, direction\) == gravity\) return@withMap/);
  assert.match(align, /try \{\s*it\.uiSettings\.logoGravity = gravity\s*\} catch \(_: IllegalStateException\)/);
});

test('Android 지도는 닫히는 전환 중에도 부모 연결을 지키도록 하위 뷰를 하나씩 뗀다', () => {
  for (const file of ['RNCNaverMapView.kt', 'RNCNaverMapViewWrapper.kt']) {
    const source = read(`${android}mapview/${file}`);
    assert.match(source, /while \(childCount > 0\) removeViewAt\(childCount - 1\)/);
    assert.doesNotMatch(source, /^\s*removeAllViews\(\)/m);
  }
});

test('Android 지도 마커는 화면이 닫히거나 지도에서 떼면 스스로 움직이던 콜백을 멈춘다', () => {
  const marker = read(`${android}overlay/marker/RNCNaverMapMarker.kt`);
  const body = (name: string) => marker.slice(marker.indexOf(`override fun ${name}`)).split(/\n  }\n/)[0];
  assert.match(body('removeFromMap'), /appear\?\.finishIfRunning\(\)\s*overlay\.map = null/);
  assert.match(body('onDropViewInstance'), /appear\?\.stop\(\)/);
  assert.match(body('removeFromMap'), /glide\?\.stop\(\)\s*swell\?\.settle\(\)/);
  assert.match(body('onDropViewInstance'), /glide\?\.stop\(\)\s*swell\?\.stop\(\)/);
  for (const name of ['Glide', 'Swell', 'Appear']) {
    assert.match(read(`${android}overlay/marker/RNCNaverMapMarker${name}.kt`), /fun stop\(\) \{\s*running = false\s*Choreographer\.getInstance\(\)\.removeFrameCallback\(this\)/);
  }
});

test('Android 지도 마커의 등장 효과는 불투명도만 바꾸고 이미 지도에 있던 마커에는 재생하지 않는다', () => {
  const marker = read(`${android}overlay/marker/RNCNaverMapMarker.kt`);
  assert.match(marker, /if \(hasBeenOnMap && appear == null\) return/);
  assert.match(marker, /if \(imageLoading\) 0f else requestedAlpha \* \(appear\?\.progress \?: 1f\)/);
  assert.equal(marker.match(/setOverlayAlpha\(/g)?.length, 2, '불투명도를 정하는 곳은 하나다');
  assert.doesNotMatch(read(`${android}overlay/marker/RNCNaverMapMarkerAppear.kt`), /width|height|scale/i);
});

test('iOS 지도 마커의 등장 효과는 불투명도만 바꾸고 처음 받은 속성으로만 한 번 재생한다', () => {
  const marker = read('ios/Overlay/Marker/RNCNaverMapMarker.mm');
  const body = (name: string) => marker.slice(marker.indexOf(name)).split(/\n}\n/)[0];
  assert.match(body('- (void)applyAlpha'), /waitingForImage \? 0 : _requestedAlpha \* _appearProgress/);
  assert.equal(marker.match(/\.alpha = |setAlpha:/g)?.length, 1, '불투명도를 정하는 곳은 하나다');
  assert.match(body('- (void)updateProps'), /if \(next\.appear\.duration <= 0\) \{\s*\[self finishAppear\];\s*\} else if \(!_hasReceivedProps\)/);
  assert.match(body('- (void)startAppearIfReady'), /_appearProgress >= 1 \|\| _imageLoading \|\| !_inner\.mapView\) return/);
  assert.doesNotMatch(body('- (void)advanceAppear'), /width|height|scale/i);
});

test('iOS 지도 마커는 이미지가 바뀌거나 지도에서 떼이거나 사라지면 등장 효과를 끝내고 화면 주기 콜백을 지운다', () => {
  const marker = read('ios/Overlay/Marker/RNCNaverMapMarker.mm');
  const body = (name: string) => marker.slice(marker.indexOf(name)).split(/\n}\n/)[0];
  for (const name of ['- (void)setImage', '- (void)insertReactSubview', '- (void)willRemoveFromMap']) assert.match(body(name), /finishAppearIfRunning/);
  assert.match(body('- (void)invalidate'), /finishAppear\]/);
  assert.match(body('+ (void)stopAppearLinkIfIdle'), /\[appearLink invalidate\];\s*appearLink = nil/);
  assert.match(marker, /weakObjectsHashTable/);
  // 뷰를 재사용하지 않아 앞 마커의 재생 상태가 남지 않는다.
  assert.match(marker, /\+ \(bool\)shouldBeRecycled \{\s*return NO;/);
  const map = read('ios/RNCNaverMapViewImpl.mm');
  assert.match(map, /marker\.mapView = self\.mapView;\s*\[static_cast<RNCNaverMapMarker\*>\(subview\) didAddToMap\]/);
  assert.match(map, /willRemoveFromMap\];\s*marker\.mapView = nil/);
});

test('등장 효과의 기능 이름은 두 플랫폼 모듈과 JS가 같다', () => {
  for (const file of ['index.ts', 'ios/KakaoNaviModule.swift', 'android/src/main/java/expo/modules/kakaonavi/KakaoNaviModule.kt']) {
    assert.match(readFileSync(new URL(`../modules/kakao-navi/${file}`, import.meta.url), 'utf8'), /['"]map_marker_appear['"]/);
  }
});

test('내 위치 아이콘은 두 플랫폼에서 터치 리스너를 떼 아래의 장소가 눌리게 한다', () => {
  assert.match(read('src/spec/RNCNaverMapMarkerNativeComponent.ts'), /isTapThrough\?: WithDefault<boolean, false>/);
  assert.match(read('src/component/NaverMapMarkerOverlay.tsx'), /isTapThrough=\{isTapThrough\}/);
  assert.match(read(`${android}overlay/marker/RNCNaverMapMarker.kt`), /onClickListener = if \(value\) null else tapListener/);
  assert.match(read('ios/Overlay/Marker/RNCNaverMapMarker.mm'), /if \(_isTapThrough\) \{\s*_inner\.touchHandler = nil;\s*return;/);
  assert.match(readFileSync(new URL('../components/map/UserLocationMarker.tsx', import.meta.url), 'utf8'), /^\s+isTapThrough$/m);
});
