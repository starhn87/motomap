# 앱 서체

## TYPE-001 — 앱이 소유한 글자에는 Pretendard를 사용한다

- 날짜: 2026-11-04
- 상태: 활성(로컬 native41 설치·선택/설정 UI 검증, 외부 배포 전)
- 관련 구현: `components/ui/AppText.tsx`, `lib/typography.ts`, `app.config.js`,
  `components/ui/NativeSettingsGroup.tsx`, `components/ui/NativeChoiceControl.tsx`

### 배경과 결정

기존 앱은 시스템 서체였다. 사용자 요청으로 Pretendard1.3.9를 네이티브에 미리 등록한다.
`assets/fonts/sources.json`의 공식 릴리스 원본·해시와 SIL OFL1.1 고지를 유지한다.
라이선스 본문의 내용은 유지하고 배포 파일의 행 끝 공백만 정리한다.
원본9굵기100–900은 합계14,078,480bytes(압축 전)이며, 실제 IPA 증가량은 새 빌드 후 측정한다.
가변 TTF보다 크지만 플랫폼별 굵기 매칭의 모호함 없이 현재100–900 사용을 보존하기 위해
정적 OTF를 선택했다. 임의 서브셋·이름 변경·CDN 다운로드는 하지 않는다.

RN Text/Input은 명시적인 공용 래퍼를 사용하고 기존 이벤트·ref·크기·굵기·접근성 배율을
유지한다. RN 내부 기본값·Text.render를 덮거나 UIKit 폰트를 전역 swizzle하지 않는다.
네이티브 SwiftUI 행은 등록된 PostScript명과 Dynamic Type 기준을 사용하고 UIKit 세그먼트와
탭 라벨은 등록된 family를 지정한다. 등록 여부를 확인해 구 설치본은 시스템 폴백을 유지한다.
앱 시작 시 별도 비동기 폰트 로딩이나 최소 스플래시 지연을 추가하지 않는다.

앱이 만든 길안내 도착/위험/주유소 조작부는 등록한 서체와 UIFontMetrics로 Dynamic Type을
유지한다. 앱 소유 하단 WebView는 같은 버전 원본 WOFF2 세 굵기를 로컬 resource bundle에
포함한다. 기존 bundle 디렉터리 read access 안에서만 읽으며 원격 폰트·추가 네트워크·
파일 접근 범위 확대를 하지 않는다. CocoaPods 리소스는 bundle 루트로 복사하므로 CSS는
파일 이름으로 참조하고 CSP는 로컬 font-src 'self'만 추가한다. `Resources/Fonts/sources.json`에 별도 원본·해시를 기록한다.

OS가 소유하는 시스템 메뉴·키보드·알림·공유/사진 선택기, 외부 지도·내비 SDK가 그리는
지명·안내 글자는 공개 API 경계 안에서 시스템/SDK 서체를 유지한다. 글꼴 아이콘의 fontFamily는
변경하지 않는다. 새 앱 소유 화면은 `AppText`를 사용한다. OFL 원문은 앱 설정의 ‘서체 라이선스’
화면에도 포함해 앱과 함께 배포한다.

### 검증과 재검토

새 native41 빌드에서 한글/영문/숫자·장소명2줄·약관·입력 커서/조합·굵기·큰 글자·탭 라벨과
지도/시트 레이아웃을 확인한다. 이전 바이너리의 폴백과 원본 해시는 소스 검사로 확인한다.
새 기기 검증 전에는 서체 적용·성능·최종 다운로드 크기를 확인했다고 기록하지 않는다. 소스 검증에서 타입·523개
JS 테스트·릴리스 계약·diff와 production iOS JS export를 통과했다. 네이티브 앱 빌드는 아직이다.


2026-11-04 후속: source71cee95의 native41을 빌드·무선 설치하고9OTF/3WOFF2 원본과
UIAppFonts 등록을 산출물에서 확인했다. 활동/제보/설정 캡처와 라이선스 화면을 확인했다.
두 XCUITest는 통과했지만 큰 글자/VoiceOver·길안내 WebView 실화면은 별도 확인 대상이다.
자세한 검증 범위와 자동화 애니메이션 대기 한계는 release-compatibility.md를 따른다.

## TYPE-002 — 좁은 Android 화면에서 앱 글자의 iOS 대비 비율을 맞춘다

다산생태공원 상세의 22sp/pt 제목은 기본 시스템 배율에서 Galaxy S22와 iPhone
시뮬레이터 모두 글자 높이 58픽셀이었다. 같은 3배 해상도에서 화면 폭이 각각
1080px와 1206px여서 Galaxy에서 제목과 주소가 화면 대비 약 12% 더 컸다.

Android 앱 텍스트의 기본 크기는 iPhone 16의 393pt를 기준으로 좁은 창에서만
최대 10% 줄인다. 명시한 줄 높이도 같은 비율로 맞추고, 12 이하의 작은 라벨과
본문의 최소 가독성을 유지한다. 운영체제의 글자 확대, 아이콘, SDK가 그리는
지도·길안내 글자에는 이 보정을 적용하지 않는다. Android 길안내의 별도 RN 화면도
같은 기준을 적용한다. 제보 유형과 검색창은 기존 iOS의 기본 글자 크기부터 맞춘다.

### 2026-12-14 후속 — Android 글자 크기의 기본 오차를 보정한다

화면 폭 약 393, 시스템 글자 배율 1과 동일한 Pretendard로 비교했다. 11~22 앱 텍스트는
Android에서 같은 문구가 약 1 논리 픽셀 더 넓었고, 일부 크기와 입력창은 1픽셀 더 높았다.
React Native Android는 글자 크기를 물리 픽셀로 바꿀 때 올림한다. Android 앱 글자의
기본 크기를 2% 보정하고 좁은 화면을 포함한 전체 보정 상한은 기존 10%를 유지한다.
12 이하 라벨에는 화면 폭 보정을 겹치지 않는다. OS의 글자 배율과 아이콘·지도 SDK
글자는 기존 기준을 사용한다.

## TYPE-003 — 앱을 켠 채 글자 크기를 바꿔도 글자가 잘리지 않게 한다

- 날짜: 2026-12-27
- 상태: 활성 — 사용자 요청 / iOS 26.5 시뮬레이터 확인, 실기기와 길안내 화면 확인 전
- 관련: `components/ui/AppText.tsx`, `index.js`, `components/activity/ActivityScreen.tsx`,
  `components/search/SearchEntry.tsx`, `components/map/CategoryFilter.tsx`, `lib/typographySizing.ts`

iPhone에서 앱을 켠 채 글자 크기를 키우면 홈, 검색, 활동, 내 정보, 설정 제목, 장소 상세의 글자가 모두 옛 크기의 칸에서
잘렸다. 새로 켜면 정상이었다. 입력창과 네이티브 설정 행은 문제가 없었고 탭 이름은 원래 커지지 않는다.

- **원인:** React Native 0.86은 배율이 바뀌면 글자를 새로 잰다. 실제로 새 크기의 배치 이벤트까지 왔다. 그러나 새로 잰 값은
  React가 들고 있는 노드에 남지 않아, 이어지는 React 커밋이 옛 크기로 잰 글자를 되돌린다.
- **고친 방법:** iOS의 `AppText`는 배율을 `key`로 써서 바뀔 때만 다시 마운트한다. 배율은 `AppTypographyProvider` 한 곳에서만
  구독한다. 입력창은 입력과 포커스를 지키려고 다시 마운트하지 않는다. 따로 뜨는 iOS 길안내 화면도 Provider로 감싼다.
- **확대 한도:** 자리가 정해진 홈의 검색창, 카테고리, `추천 장소`, `고급휘발유만`은 1.5배에서 멈춘다. 일반 설정의 가장 큰
  글자(1.353배)까지는 그대로 커진다. 기본 글자 크기의 모양은 같다.
- **실패한 방법:** `maxFontSizeMultiplier`를 배율에 맞춰 바꿔 다시 재게 했더니 늘 한 단계 전 크기로 잘렸다. React Native의 글자
  치수 저장 키에 이 값이 없어 옛 한도로 잰 값을 다시 쓴다. 이 값은 고정된 한도로만 쓴다.
- **Android:** 다시 마운트하지 않는다. 확대 한도 1.5배는 Android에도 적용된다.

재검토 조건: React Native가 새로 잰 글자를 React 노드에 남기거나 저장 키에 확대 한도를 넣으면 `key`를 없앤다. 홈 검색창의
문구를 늘리면 320pt 폭에서 1.5배가 들어가는지 다시 잰다.
