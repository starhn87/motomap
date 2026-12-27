import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { ANDROID_TOP_CONTROL_GAP, HEADER_CONTROL_SIZE, IOS_SEARCH_BAR, searchBarTop } from '../components/navigation/headerSpacing';
import { getSearchResultsSheetSnapPoints, SEARCH_AREA_BUTTON_OFFSET } from '../lib/searchResultsLayout';

test('검색 결과 최대 확장은 재검색 버튼 아래에 12dp 이상을 남긴다', () => {
  for (const [height, inset, buttonHeight] of [
    [844, 59, 36], [780, 24, 36], [932, 59, 44], [667, 20, 72], [320, 59, 50],
  ]) {
    const buttonBottom = searchBarTop('android', inset) + SEARCH_AREA_BUTTON_OFFSET + buttonHeight;
    const points = getSearchResultsSheetSnapPoints(height, 20, buttonBottom);
    assert.ok(height - points[2] >= buttonBottom + 12);
    assert.ok(points[2] <= height * 0.85);
    assert.ok(points[0] < points[1] && points[1] < points[2]);
  }
});

test('적은 결과는 칩이 없는 헤더 높이에 맞추고 많은 결과는 중간 높이를 제한한다', () => {
  assert.equal(getSearchResultsSheetSnapPoints(844, 2, 157)[1], 184);
  assert.equal(getSearchResultsSheetSnapPoints(844, 50, 157)[1], 380);
});

test('화면이나 재검색 버튼의 실측 크기가 바뀌면 최대 높이도 맞춘다', () => {
  const first = getSearchResultsSheetSnapPoints(844, 20, 157);
  const largerText = getSearchResultsSheetSnapPoints(844, 20, 197);
  const smallerContainer = getSearchResultsSheetSnapPoints(800, 20, 157);
  assert.equal(first[2] - largerText[2], 40);
  assert.equal(first[2] - smallerContainer[2], 44);
});

test('결과 지도의 검색 바는 지도와 검색 화면의 바와 같은 자리와 높이를 쓰고 재검색 버튼은 그 아래 8pt에 둔다', () => {
  for (const inset of [20, 47, 59, 62]) assert.equal(searchBarTop('ios', inset), IOS_SEARCH_BAR.top);
  assert.equal(searchBarTop('android', 24), 24 + ANDROID_TOP_CONTROL_GAP);
  assert.equal(SEARCH_AREA_BUTTON_OFFSET, HEADER_CONTROL_SIZE + 8);
  const source = readFileSync('app/search-results.tsx', 'utf8');
  assert.match(source, /top: queryBarTop,/);
  // 큰 글자에서도 바 안의 검색어가 잘리지 않고 결과 없는 화면의 상단이 밀리지 않는다.
  for (const style of ['queryText', 'statusQuery']) assert.match(source, new RegExp(`<Text maxFontSizeMultiplier=\\{FONT_SCALE_LIMIT\\} style=\\{\\[styles\\.${style},`));
  // 안내가 화면보다 길어지면 상단과 겹치지 않고 스크롤된다.
  assert.equal(source.match(/<ScrollView alwaysBounceVertical=\{false\} contentContainerStyle=\{styles\.statusContent\}>\s*<EmptyState/g)?.length, 3);
  // 결과가 없거나 실패한 화면의 상단도 바와 같은 자리에 있다.
  assert.match(source, /paddingTop: queryBarTop,/);
  assert.match(source, /statusHeader: \{[^}]*paddingHorizontal: SEARCH_BAR_SIDE,/);
  assert.match(source, /statusBackButton: \{\s+width: HEADER_CONTROL_SIZE,\s+height: HEADER_CONTROL_SIZE,/);
  assert.match(source, /queryBar: \{[^}]*height: HEADER_CONTROL_SIZE,\s+borderRadius: HEADER_CONTROL_SIZE \/ 2,/);
});
