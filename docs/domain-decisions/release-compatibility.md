# 릴리스와 버전 호환성

앱 바이너리, OTA, 네이티브 브리지와 백엔드가 서로 다른 시점에 배포되더라도 기존
사용자의 핵심 기능과 데이터를 지키기 위한 결정 기록이다.

관련 구현:

- `config/release-policy.json`, `config/release-notes.json`
- `lib/appVersion.ts`, `lib/appCompatibility.ts`, `lib/updateCheck.ts`
- `modules/kakao-navi/`, `scripts/check-release-compatibility.mjs`
- `public.app_compatibility_policy`

## 현재 계약

- 현재 앱 버전: **1.3.4**
- 공식 지원 직전 버전: **1.2.10**
- 원격 최소 실행 버전: **1.2.4**

- 네이티브 브리지 계약: **65**
- 백엔드 API 계약: **1**

## 2026-12-03 Android 지도 첫 프레임 테마 후보 — 1.3.4 / native65

네이버 지도 Android 래퍼에서 초기 야간 모드와 바탕을 적용하려면 새 바이너리가 필요하다.
앱과 Expo 런타임은 1.3.4, 백엔드 API 계약은 1이다.

## 2026-12-03 Android GPS 안내 토스트 후보 — 1.3.4 / native64

지도 하단 배치와 카카오 SDK의 GPS 배너를 바꾸려면 새 Android 바이너리가 필요하다.
앱과 Expo 런타임은 1.3.4, 백엔드 API 계약은 1이다.

## 2026-12-03 Android 길안내 하단 바 후보 — 1.3.4 / native63

SDK 지도 아래에 안내 바 영역을 확보하려면 새 Android 바이너리가 필요하다. 앱과 Expo
런타임은 1.3.4, 백엔드 API 계약은 1이다.

## 2026-12-02 Android 복귀 카메라 가감속 후보 — 1.3.4 / native62

현재 위치로 복귀하는 한 번의 SDK 카메라 이동에 가감속을 적용한다. 새 Android
바이너리가 필요하며 Expo 런타임은 1.3.4, 백엔드 API 계약은 1이다.

## 2026-12-02 Android 카메라 복귀 후보 — 1.3.4 / native61

길안내에서 탐색을 끝낼 때 카카오 SDK가 계산한 카메라 이동을 애니메이션으로
실행한다. 엑스포 런타임 1.3.4와 백엔드 API1을 사용하며 새 Android 바이너리에서
검증한다.

## 2026-12-02 실주행 안내 안정화 후보 — native60

SDK 차선·복귀 카메라와 두 플랫폼의 경로 막대 진행 처리에 네이티브 변경이 있다.
새 바이너리에서 차선 영역, GPS 매칭 순서와 진행률 보존을 확인한다. 앱의
Expo 런타임과 백엔드 API1은 기존 출시 후보 기준이다.

## 2026-12-02 Android 지도 핀과 차선 표시 수정 후보 — 1.3.4 / native59

Play 32를 기반으로 네이버 지도 좌표 브리지와 카카오내비 차선 표시를 수정한다.
앱과 Expo 런타임은 1.3.4, 백엔드 API 계약은 1을 유지한다. 변경 사항은 새 Android
바이너리로 전달한다. 릴리스 노트에는 장소 마커의 선택 전환 위치와 길안내에서 차선 영역이
하단 바에 가려지는 문제 수정을 포함한다.

동일한 빌드 번호로 로컬 APK를 증분 빌드할 때 Expo의 `app.manifest`가
재사용되면 기기가 이전 내장 업데이트를 실행할 수 있다. JS 변경을 검증할 때는
새 내장 업데이트의 ID와 생성 시각을 확인한다.

## 2026-12-02 Android Play 내부 테스트 — 1.3.4 / native58

Play 30에 장소 상세의 닫힘 애니메이션과 경로 막대 내 위치 아이콘을 반영한다.
앱 및 Expo 런타임은 1.3.4, 채널은 internal-play, 백엔드 API는 1을 사용한다.
Android RN과 WebView 폴백은 기존 브리지 데이터로 첫 경로 매칭 전에도 아이콘을 표시한다.

## 2026-12-01 Android Play 내부 테스트 — 1.3.4 / native57

Play 29 소스에 공통 경로 막대와 현재 위치 복귀를 이식한다. 앱 및 Expo 런타임은
1.3.4, 채널은 internal-play, 백엔드 API는 1을 사용한다. 기존 지도와 하단 안내,
Play 서명 및 Android R8 설정을 유지한다. 변경은 새 Android 바이너리로 검증한다.

## 2026-11-29 Android Play 내부 테스트 — 1.3.4 / native55
## 2026-11-30 Play 내부·비공개 테스트 지도 개선 — 1.3.4

Play 28 배포 소스에 지도·검색·길찾기 수정을 통합해 버전 코드를 올린다. 앱과 Expo 런타임 1.3.4, internal-play 채널과 native55/API1을 유지한다. 같은 AAB를 내부 및 비공개 테스트에서 사용한다.

## 2026-11-30 지도 마커 전환·Android 주유소 표시

네이버 지도 래퍼의 정적 마커 이미지가 준비된 뒤에도 현재 불투명도를 적용한다. Android의 주유소
가격 캡처는 실제 레이아웃에 맞춘다. 양 플랫폼 새 바이너리에 반영하며 카카오내비 bridge56과
백엔드 API1을 유지한다.

## 2026-11-29 iOS 시작 음성 리소스 — native56

Play 27의 Android 소스에 `8a231261`을 적용해 점수 옆 날씨 아이콘을 홈·시간대별
예보와 맞춘다. 앱·Expo 런타임은 1.3.4, 채널은 `internal-play`다. native55와 API1,
최소 지원 버전을 유지한다. 출시 범위는 Google Play 내부 테스트 트랙이다.

## 2026-11-29 Play 내부 테스트 후보 — 1.3.3 / native55

Play 25의 Android 기능을 보존한 소스에 공통 후보 `c127e31d`와 하단 테마 수정
`d02b42d3`를 합친다. Play 내부 트랙은 `internal-play`와 앱 버전 기반 런타임 1.3.3을
사용한다. 이 채널에서 Android 1.3.3용 OTA가 없는 것을 확인했고, native55와 API1을
같은 바이너리로 전달한다. 공통 main의 Android R8 보호와 별도의 WindowCompat 규칙을 쓴다.

## 2026-11-29 iOS 길안내 하단 패널 폴백 — native55

RN Surface를 준비할 수 없으면 UIKit 하단 바를 표시한다. 기존 안내 상태를 사용하므로
RN 이벤트·액션·백엔드 API1 계약은 유지한다. 공통 앱/runtime 1.3.2의 다음 iOS
바이너리에서 반영된다.

## 2026-11-29 길안내 하단 요약 서체 — native54

두 플랫폼의 RN 패널과 Android WebView 폴백에 시간·거리 서체 기준을 맞춘다.
WebView 화면은 Android 앱에 묶이는 HTML 리소스이므로 새 바이너리에서 반영된다.
공통 앱/runtime 1.3.2 및 API1을 사용한다.

## 2026-11-29 지도 마커와 Android 하단 탭

공통 소스는 마커 렌더 순서를 고정하고 상태별 반투명 이미지로 표시한다. INTERACTION-042의
브랜드 탭은 JS에서 표시하며, 3버튼 뒤 시스템 대비 배경 제거는 새 Android 바이너리의 선택적
`MotoTabSystemBarsModule`에서 처리한다. 이 작업의 최초 통합은 공통 앱/runtime 1.3.2와
카카오내비 브리지 52, API1로 검증했다. Google Play 내부 테스트 빌드는 Android의 1.3.3
계보에서 검증한다.

## 2026-11-29 길안내 경로 막대 통합 — native53

두 플랫폼의 지도와 막대가 주간·야간 교통 팔레트를 공유한다. Android 통제 구간의
사선은 RN 막대의 선택 필드 `blockedSamples`로 식별한다. NAV-088·089의 같은 경로
재탐색 진행 위치 보존을 함께 통합한다. 공통 앱/runtime 1.3.2와 API1을 사용한다.

## 2026-11-25 길안내 막대 회색 후보 — native53

NAV-087은 지도 테마의 교통 정보 없음 색을 두 플랫폼의 막대에 사용한다. Android 막대
표본에 색을 선택 필드로 추가해 구 브리지와의 조합에서는 기존 회색을 사용한다.
공통 소스의 앱·런타임 1.3.2와 API1을 유지한다. iOS와 Android 모두 새 바이너리에서
반영된다.

NAV-089는 Android에서 같은 경로로 안내가 이어질 때 막대의 진행 위치를 보존한다. RN 막대는
선택 필드 `routeGeneration`으로 실제 주 경로 교체 시 표시를 초기화한다. 이 변경은 같은
native53 후보의 다음 Android 바이너리에 포함한다.

## 2026-11-26 Android 릴리스 R8 후보

Play 비공개 테스트 1.3.3(19)의 DEX 보고서는 난독화 5%, 비압축 DEX 67.2MB와
2027년 2월 해결 기한을 표시했다. Android 릴리스에 Expo의
`enableMinifyInReleaseBuilds`로 R8을 적용한다. 기존 앱·런타임 1.3.3,
브리지52와 API1에서 검증한다.

R8은 Expo 템플릿의 기본 메타스페이스 512MB에서 실패했다. 네이티브 디렉터리 생성 시
Gradle JVM에 힙 4GB와 메타스페이스 1GB를 설정한다. 로컬 QA는 PostHog 매핑 파일을
로컬에 보관하고 업로드 태스크를 제외한다. 출시 빌드의 매핑 업로드 환경은
[PostHog 업로드 설정](../posthog-upload-secrets.md)을 따른다.

갤럭시에서 첫 R8 빌드가 시작 직후 `NoSuchFieldException: TokenNotFound`로 종료됐다.
Kakao SDK 2.23.0의 `ClientError`는 `ClientErrorCause.name`을 기준으로 enum 필드를
찾아 오류 설명을 읽는다. 여섯 필드 이름을 유지하자 첫 화면과 네이버 지도가 열렸고,
카카오톡 로그인 콜백에서 `AuthErrorCause.InvalidRequest`도 같은 이유로 실패했다.
SDK의 `GenericEnumSerializer`는 오류와 사용자 모델의 enum 필드를 원래 이름으로
찾아 `SerialName`을 읽는다. 그 두 모델 범주의 공개 정적 enum 상수 필드만 보존한다.

같은 arm64 QA 패키지로 비교한 비압축 DEX는 67.2MB에서 약 24.2MB, APK는
129.5MB에서 약 114.9MB로 감소했다. Play 최적화 비율은 제출한 번들의 보고서에서 확인한다.
갤럭시 S22에서 최신 R8 QA의 네이버 지도, 현재 위치 출발 경로 미리보기, 길안내 시작과
종료를 확인했다. 카카오 로그인은 같은 `com.ridemap.app.qa.parity` 패키지와 서명으로
R8을 켠 빌드와 끈 빌드 모두 실패했다. 일회성 진단 빌드에서 앱 세션을 요청하기 전에
카카오 SDK가 `Misconfigured`를 반환했다. QA 패키지·서명은 Play 앱과 다르므로,
카카오 로그인 완료는 Play 앱 서명으로 설치한 R8 후보에서 확인한다.

Play Console 내부 테스트에 1.3.3(20) R8 번들을 초안으로 저장했다. 비공개 테스트는
1.3.3(19)를 유지한다. Console에서 내려받은 20번 범용 APK는 19번 설치본과 서명
인증서가 같고, 제출 AAB와 R8 매핑 ID가 일치한다. 갤럭시에서 기존 설치 위에
덮어쓰기는 성공했지만, Google Play 자동 보호가 로컬 설치임을 감지해
`com.pairip.licensecheck.LicenseActivity`에서 Play 스토어로 보냈다.
로컬 확인에는 Play Developer API가 제공하는 개발자용 Play 서명 APK가 필요하다.
자동 보호가 적용된 빌드는 Play 스토어를 통해 설치해야 확인할 수 있다.

Play Developer API의 `unprotectedGeneratedSplitApks`에서 같은 20번의 base,
arm64-v8a, xxhdpi, 한국어·영어 분할 APK를 받았다. 서명과 R8 매핑 ID를 확인한 뒤
갤럭시 S22에 덮어써 기존 설치 데이터를 유지했다. 카카오 인증을 새로 완료해 앱의
로그인 상태를 확인했고, 앱을 완전히 종료하고 다시 실행해도 세션이 유지됐다.
Play 자동 보호 설정과 비공개 테스트 19번은 그대로 두었다.

19번의 Android 15 화면 경고는 `Window.getStatusBarColor`,
`Window.setStatusBarColor`, `Window.setNavigationBarColor`을 지목했다.
Play Console에 표시된 호출부는 React Native의 `StatusBarModule`과
`WindowUtilKt`, Material의 `BottomSheetDialog.onCreate`,
`SheetDialog.onCreate`, `EdgeToEdgeUtils.applyEdgeToEdge`다.
이 경고를 없애려면 사용 중인 라이브러리의 화면 구현을 따로 검증해야 한다.

## 2026-11-26 Android 21 엣지 투 엣지 후보

21번은 20번의 R8과 Android 업데이트 공지 수정을 함께 포함한다. Play가 19번에서
지목한 React Native·Material의 창 색상 호출은 앱의 Gradle 계측 단계에서 AndroidX
`WindowCompat.enableEdgeToEdge`, 인셋 컨트롤러와 창 테마를 사용하도록 조정한다.
React Native 상태 바 아이콘과 Material 시트의 대비 설정은 기존 경로를 사용한다.
Maven AAR에 포함된 클래스이므로 npm 패치만으로는 출시 DEX가 바뀌지 않는다.
경고 확인은 앱 코드 및 각 라이브러리의 호출부를 최종 AAB에서 기준 빌드와 비교한다.

서명된 1.3.3(21) AAB의 DEX에서 보고된 React Native·Material 호출과 React Native의
컷아웃 설정을 제거한 것을 확인했다. AndroidX의 호환 처리와 스플래시 내부 호출은 남는다.
갤럭시 S22의 Android 16(3버튼 탐색)과 Pixel 에뮬레이터의 Android 15(동작 탐색)에서
같은 소스의 QA APK로 시작 공지와 홈·설정을 확인했다. 갤럭시에서는 검색 키보드와
라이트 테마도 확인했다. 21번은 로컬 AAB로 보관하며 Play 재분석은 아직 하지 않았다.

## 2026-11-22 길안내 GPS 아이콘 동기화 후보 — native52

NAV-084는 지도 자차와 교통 막대의 위치 표시를 같은 GPS 색으로 맞춘다. Android는
기존 교통 상태에 GPS 색 판정을 별도 필드로 추가한다. 구 바이너리와 연결된 JS는 필드가
없으면 기존 위치 매칭 값을 사용한다. iOS는 네이티브 화면 안에서 처리한다.
공통 main의 앱/runtime은 1.3.2, 백엔드 계약은 API1을 유지한다. 두 플랫폼 모두 새
바이너리로 검증할 후보이며 기기 설치·배포는 별도 단계다.

## 2026-11-11 iOS 길안내 RN TestFlight 후보 — 1.3.2

App Store Connect가 승인된 1.3.1의 새 빌드 제출을 거절했다(90062, 90186).
같은 RN 소스를 1.3.2로 올리고 앱 버전 기반 Expo 런타임도 1.3.2로 분리한다.
native42, API1, 원격 최소 실행 버전 및 미출시 후보의 OTA 차단 정책은 유지한다.

## 2026-11-10 iOS 길안내 RN 패널 후보

native42는 iOS 길안내 패널에 `guide_rn_bottom`과 Surface 연결·준비·조작 계약을 추가한다.
native41의 WebView 화면은 이미 설치된 바이너리에서 계속 동작한다. 앱 버전과 Expo 런타임은
로컬 비교 단계에서 1.3.1을 사용한다. 배포 전에는 새 바이너리와 호환 범위를 검증해야 한다.
앱 버전 후보 표시와 OTA 제한을 유지한다.

## 2026-11-09 TestFlight — 1.3.1

사용자 요청으로 iOS 앱 버전과 Expo 런타임을 1.3.1로 올리고 production 채널로
TestFlight 빌드를 제출한다. 직전 1.3.0(79)의 교통 막대 변경과 활동 탭·장소 상세의
수정을 포함한다. native41/API1, 지원 직전 공개 버전 1.2.10, 원격 최소 실행 버전
1.2.4 정책을 유지한다.

EAS 클라우드의 무료 빌드 한도에 도달해 source `1104941`을 맥에서 production으로
빌드했다. 서명된 IPA의 앱 버전 1.3.1(81), 런타임 1.3.1, production 채널을 확인했다.
EAS 제출 `bda8b064-fd3d-4f59-935d-7a37b0635e6f`가 완료되어 App Store Connect가
업로드를 수신했다. 확인 시점에는 Apple이 빌드를 처리 중이다.

## 2026-11-08 App Store 제출 후보 — 1.3.0

1.2.11 TestFlight 빌드 77 이후의 지도 날씨 레이아웃과 일 최저·최고, 장소 제보와
리뷰 사진 동작을 포함한 main 소스를 1.3.0 iOS 바이너리로 묶는다. 앱 버전과
appVersion 기반 Expo 런타임은 모두 1.3.0, 채널은 production, native41/API1이다.
1.2.11은 TestFlight 후보였으므로 공식 지원 직전 공개 버전은 1.2.10을 유지한다.
source `b6a272b`의 EAS iOS 빌드 `87cf97f9-66cc-451f-a069-f2a5034c7ebd`가 완료됐다.
IPA에서 1.3.0(78), runtime 1.3.0, production 채널과 날씨·사진 관련 번들 문자열을
확인했다. 제출 `40c220e5-7a68-4536-ae5a-f7e6558d81dd`에서 App Store Connect
업로드 성공을 확인했다. Apple 처리와 심사 제출은 별개다.

## 2026-11-07 PostHog 오류 수집 준비 — 네이티브 빌드 없음

ERR-001이 Hermes debug id와 `posthog-react-native/expo`의 dSYM·소스맵 업로드 단계를 소스에
연결했다. 앱/runtime **1.2.11**, native **41**, API **1**, candidate 1.2.11은 유지한다.
후보가 현재 버전과 같아 릴리스 검사는 이 플러그인 변경에 버전 증가를 요구하지 않는다.
업로드 스크립트와 수동 workflow는 pull request·push에서 실행되지 않는다.
EAS 빌드, OTA, TestFlight, 심볼 업로드는 하지 않았다. 네이티브 크래시가 심볼과 함께
수집되는지는 다음 승인 빌드의 확인 전이다.

## 2026-11-07 날씨 레이아웃 TestFlight 공통 OTA 승인

사용자가 MAP-068의 main 푸시와 TestFlight OTA 적용을 명시 승인했다. 시간별 예보 양 끝
여백8pt·셀56pt, 바람·습도/먼지2종의2열 정렬, 기온 오른쪽의 작은 체감을 포함하는
`45db7ce`·`902f5cf`를 main에 푸시하고, source `902f5cf`의 커밋된 파일만 격리 복제해
production/iOS/runtime1.2.11에 발행한다. 같은 채널·runtime의 TestFlight 빌드들이 함께
받으며 특정 빌드 번호만 대상으로 삼지 않는다. 구 바이너리의 네이티브 기능은 바뀌지 않는다.

일반 릴리스 검사는 통과했다. `check:release -- --ota`의 미출시 후보 차단은 예상대로
실패했으며, 이번 명시 승인만 일회 예외로 처리한다. candidate1.2.11 및 보호 검사는
유지한다. 앱/runtime·native41/API1·의존성·권한·DB 계약 변경이나 새 바이너리는 없다.
타입·532개 테스트·최종 리뷰를 통과했고, 실기기 수신·큰 글자에서의 화면 확인은 남아 있다.
실제 발행 ID와 runtime1.2.10/1.2.11 manifest 대조 결과는 완료 후 기록한다.

### 발행 완료

source `902f5cfb7d844eeb226dddf618dfe87c77c1c752`에서 OTA 그룹
`e50c380f-fed6-4189-9f7a-0da422191acc`, iOS update
`01a1b3e4-fec2-7a95-a283-86aa602baf9d`를 발행했다. production/iOS/runtime1.2.11의
실제 manifest가 신규 ID를 반환하며 runtime1.2.10은 발행 전후
`01a17594-175f-7e46-bd9e-f6b5dbd18ef8`로 동일하다. main GitHub checks도 통과했다.

격리 소스의 iOS export·업로드·발행은 성공했다. 임시 디렉터리의 기본 Node25는
시스템 공유 라이브러리 누락으로 CLI 실행 전에 종료돼 기존 설치된 Node22를 명시해
진행했으며 전역 설치는 바꾸지 않았다. 실제 TestFlight 기기의 다운로드·적용·화면은
아직 확인하지 않았고, 앱 완전 종료→재실행(다운로드)→다시 재실행(적용)으로 확인한다.

## 2026-11-05 TestFlight 업로드: 1.2.11(73), 첫 GPS 대기 막대 미노출 수정

source `eddffb89df1002cd7766cc365b00453d486bec2e`의 clean clone에서 production iOS
build `dd2e100e-dc72-461c-b0ce-cf2decad0b9a`가 FINISHED다. 앱1.2.11(73), runtime1.2.11,
production 채널, native41/API1이다. IPA80.6MiB에서 번들 식별자·버전·채널과 GPS 대기 요약의
새 selector/문구 포함을 확인했고, 격리 테스트 컨트롤러는 실행 파일에 없음을 확인했다.

NAV-067을 포함한다. 실제 SDK의 GPS 대기·정지 조건에서 수정 전에는 INVISIBLE, 수정 후에는
48개 구간으로 VISIBLE이었다. 사용자가 회색 자차였음을 확인해 재현 상태와 일치했다.
532개 테스트·타입·릴리스·diff·최종 리뷰를 통과했고 기본 네이티브 실패0건과 실제 SDK
`TRAFFIC_RENDER_RESULT visible=1`을 확인했다. 새 바이너리의 실기기 수신·실주행 검증과는 구분한다.

EAS submission `775ad66c-a114-4abf-863d-6da68054cbeb`가 FINISHED이며 Apple 업로드
성공을 확인했다. 제출 취소/직접 업로드는 하지 않았다. 확인 시점은 Apple 처리 단계이며
TestFlight 설치 가능 상태까지 확인한 것은 아니다. Git 푸시·공개 OTA·App Store 심사·
판매·DB·전체 알림은 하지 않았다.

## 2026-11-05 72번 교통 막대 미노출 수정 후보

NAV-067은 실제 SDK의 첫 GPS 대기 상태에서 발생한 막대 미노출을 수정한다. GPS 대기에는
확인된 경로 시작점의 전체 요약·회색 위치, 신뢰 매칭 수신 후에는 남은 경로·초록 위치를
표시한다. 내부 네이티브 표시 개선이며 앱/runtime1.2.11·native41/API1·candidate 보호를 유지한다.
기존 교통 막대의 새 빌드·TestFlight 전달 요청에 대한 후속 회귀 수정으로 검증·커밋 후
수정 바이너리를 전달한다. Git 푸시·공개 OTA·App Store 심사·판매·DB 변경은 포함하지 않는다.
72번 바이너리가 변경된 것으로 해석하지 않으며 다음 실제 빌드 번호/업로드 결과는 후속 기록한다.

## 2026-11-05 TestFlight 업로드: 1.2.11(72), 길안내 교통 막대

source `8e59bd14dd4b08bb838d91c601b906a27f175ad1`의 clean clone에서 EAS production iOS
build `b5388533-bf0a-4970-9d94-ba5857825f8a`가 FINISHED다. 앱1.2.11(72), runtime1.2.11,
production 채널, native41/API1이며 IPA는80.6MiB다. IPA의 버전·채널과 네이티브 실행 파일의
`KNNaviTrafficBar` 클래스·접근성 식별자 포함도 확인했다. 무관한 미추적 파일은 제외했다.

NAV-064~066의 우측 하단 교통 막대가 포함된다. 얇은 흰 외곽선·초록 현재 위치·실제 길안내
테마의 원활 파랑을 사용한다. 532개 테스트·타입·릴리스·diff와 최종 리뷰를 통과했으며,
네이티브 시뮬레이터 하네스는 실패0건이다. 새 바이너리의 실주행 데이터·표시 위치 검증은
운영자의 TestFlight 확인 대상으로 남는다.

EAS submission `1137e248-bbf0-4b6d-b130-7163b3835fb1`가 FINISHED이며
`Submitted your app to Apple App Store Connect`와 업로드 성공을 확인했다.
이번에는 EAS 제출이 완료돼 취소나 직접 업로드 우회는 하지 않았다. Apple 처리 완료나
TestFlight 설치 가능 상태까지 확인한 것은 아니다. Git 푸시·공개 OTA·App Store 심사·판매
변경·DB·전체 알림은 하지 않았다.

## 2026-11-05 길안내 교통 막대 새 빌드·TestFlight 전달 승인

운영자가 NAV-064~066의 최종 교통 막대를 새 앱으로 빌드해 TestFlight에 올리도록 승인했다.
네이버 참고 화면의 얇은 막대와 우측 하단 배치를 유지하고, 원활은 실제 길안내 테마의 파랑,
현재 위치는 앱 초록으로 표시한다. 앱/runtime1.2.11·native41/API1·candidate 보호를 유지한다.
커밋된 소스만 격리 복제해 production iOS로 빌드하고 실제 빌드 번호·산출물·Apple 업로드
결과를 후속 기록한다. App Store 심사·판매 변경·공개 OTA·DB·전체 알림은 범위에 없다.
이번 요청은 빌드·TestFlight 전달이며 Git 푸시는 하지 않는다. 아래 후보 기록은 당시 상태로 남긴다.

## 2026-11-05 길안내 교통 막대 소스 후보

NAV-064는 기존 KNSDK 공개 경로/매칭 위치 API를 소비하는 네이티브 표시 개선이다.
외형은 NAV-065에서 이전 네이버 공개 참고 화면의 얇은 막대·원형 현재 위치·우측 하단 정렬로 맞췄다.
원활·현재 위치 색상은 NAV-066에서 길안내의 파랑·앱 초록에 맞췄다.
새 JS 메서드·이벤트·capability·권한·백엔드 계약을 추가하지 않아 앱/runtime1.2.11·
native41/API1을 유지한다. candidate OTA 차단도 유지한다. 기존 TestFlight71번에는
포함되지 않으며 새 바이너리가 필요하다. 이번 요청은 구현·검증·커밋 범위이고 새 빌드·
기기 설치·푸시·TestFlight 전달은 승인 전이다. 새 상태를 기존71번의 전달 기록으로 읽지 않는다.

## 2026-11-05 TestFlight 업로드: 1.2.11(71), native41 UI 후속

사용자 승인으로 설정 제목을 `테마` 하나로 정리하고 앱 정보의 버전을 첫 행에 배치했다.
앞서 확인한 native41 UI·초기 동의 선택·햅틱 제거·낙관삭제 애니메이션·헤더 구분선 제거와 함께
source `4e35c584a996c6949cd45dbcc471d34798deb68d`를 main에 푸시했다.
532개 테스트·타입/릴리스/diff 검사·코드 리뷰와 main GitHub checks가 통과했다.

커밋된 소스만 clean clone한 EAS production iOS build
`6eb6a895-965b-45a7-b894-0e385d5ec382`가 FINISHED다. IPA에서도 com.ridemap.app,
앱1.2.11(71)·runtime1.2.11·production 채널을 확인했다. native41/API1이며 IPA는80.6MiB다.
로컬 개발용 앱 디렉터리 크기나 App Store의 최종 다운로드 크기와 혼동하지 않는다.

EAS submission `311c0820-77d2-4350-9d61-95d26c7160e2`는 IN_QUEUE에 장시간 머물렀다.
기존 ASC 인증으로71번 빌드 미존재를 조회하고, 공식 submit:cancel 후 CANCELED를 확인했다.
Apple 미존재를 다시 확인한 뒤 같은 IPA를 공식 altool로 업로드했다.
2026-11-05 00:02 KST `UPLOAD SUCCEEDED with no errors`, delivery
`8a4d8812-2368-4844-bc10-27c73879636c`를 확인했다. 기존 EAS 등록 인증만 재사용했고 새 키나
권한을 만들지 않았다. 임시0600 개인 키는 전용0700 디렉터리에서 사용한 뒤 삭제했다.

이 기록은 Apple 업로드 성공이며 처리 완료·TestFlight 설치 가능 상태까지 확인했다는 뜻은
아니다. App Store 심사·판매 변경·공개 OTA·DB 변경·전체 알림은 하지 않았다.

## 2026-11-04 native41 후속 검증·TestFlight 전달 승인

운영자가 설정의 `사용 환경`/`테마`를 다른 섹션 제목과 같은 색의 `테마` 하나로 정리하고,
앱 정보의 첫 행을 버전으로 바꾸도록 요청했다. 네이티브와 RN 폴백 모두 같은 순서를 사용한다.
업데이트 조건과 스토어 이동·테마 저장 동작은 유지한다. 앞서 완료한 UI 보완과 함께 main 푸시와
새 production iOS 빌드의 TestFlight 업로드를 승인했다. 공개 OTA·App Store 심사·판매 변경은
포함하지 않는다. 앱/runtime1.2.11·native41/API1·candidate 보호는 유지한다.

아래 후속 후보의 실기기 검증은 source8245503 로컬 Release 빌드/무선 설치 후 완료했다.
선택을1.5초 누르는 동안5회 캡처에서 기존 선택 표시 유지와 뗀 뒤 전환을 확인했다.
활동 재진입 전후 필터 접근성 프레임이 같고, 선택된 건의 아이콘의 대비와 햅틱 설정 제거도
확인했다. 중간 검사1회는 radio를 button으로 찾던 자동화 selector 때문에 실패했으며,
수정한 독립 검사는 통과했다. 실제 사용자 카드 삭제/알림 읽음/동의 선택은 실행하지 않았다.
이후 ecc1bc2의 모든 페이지 헤더 구분선 제거도 새 Release 빌드·설치와 서체 라이선스 상세
열기/뒤로가기 실기기 검사에서 통과했다. 사용자가 이전 수정의 정상 적용도 확인했다.
새 TestFlight 빌드 번호·소스·업로드 결과는 실제 완료 후 후속 기록한다.

## 2026-11-04 native41 후속 선택·필터 보완 후보

INTERACTION-029: 기존 segmented-control2.5.7의 중복 values 재생성/선택 인덱스 재지정을
막는 patch-package 파일과 고정 크기 Menu label을 준비했다. 기존 ABI·호출·이벤트는 같아
REL-003에 따라 native41/API1·앱/runtime1.2.11을 유지한다. 새 기능 capability는 추가하지 않는다.
이 패치의 실제 iOS compile flags syntax-only는 통과했지만 새 앱 빌드·설치·영상 비교는 아직이다.
현재 설치 source71cee95 및 TestFlight70과 구분하며 candidate OTA 보호를 유지한다.
이번 작업은 검증/커밋까지이며 새 앱 빌드·main 푸시·OTA·TestFlight는 별도 승인 전이다.
아래 로컬 검증은 수정 전 source의 기록이며 새 패치의 실기기 통과로 재해석하지 않는다.

## 2026-11-04 native41 로컬 빌드·실기기 검증

사용자가 새 빌드→실기기 설치/검증을 승인했다. source `71cee95`에서 Expo57 prebuild와 pod install,
Xcode27 Release 빌드가 성공했다. 앱은 **1.2.11(로컬1)/native41/API1**, runtime1.2.11,
internal-testflight 채널이다. 서명된 앱의 UIAppFonts9개 OTF와 로컬 WebView의3개 WOFF2가
원본 해시와 일치하고 새 세그먼트 JS도 포함됨을 확인했다. 앱 디렉터리는154.7MiB이며
압축 IPA/스토어 다운로드 크기나 기존 앱 대비 증가량으로 해석하지 않는다.

iPhone16/iOS27.0.1에 무선 설치했다. 잠금으로 첫 실행이 거절됐고 사용자 해제 후 검증했다.
`testNativeRefinement41`59.144초와 `testNativeUIControls`293.649초가 모두 통과했다.
활동4회 왕복·제보3분류·세그먼트 실제44pt 이상·설정 행56pt 이상·서체 라이선스·
전체/장소/건의 메뉴·접근성 이름 중복 제거·테마 변경/원복·약관 행 빈 여백 탭·지도 복귀를 확인했다.
캡처에서 행 간격·새 서체·세그먼트·메뉴 외형을 확인했다. 메뉴 라벨의 기기 접근성 프레임은
20.33pt였다. 기존 계정의 알림 선택/읽음·리뷰/즐겨찾기/제보/로그인 연결은 변경하지 않았다.

두 번째 검사에는 XCTest의 `App animations complete notification not received` 대기4회가
포함됐다. 테스트 경과 시간을 탭 응답속도로 해석하지 않는다. 목록 첫 행 좌표 수집은 해당
접근성 ScrollView를 찾지 못해 값이 없으므로 프레임 단위 점프/지연 측정으로 기록하지 않는다.
설정 Glass의 누르는 중 확대는 부모 clip 제거를 적용했지만 누르는 순간의 영상 검증은 별도다.
큰 글자·VoiceOver 실제 발화·길안내 WebView의 실화면 서체 확인도 아직 남아 있다.

앱을 다시 실행해두었다. 이번 승인은 로컬 빌드/설치/검증이며 main 푸시·OTA·TestFlight·
App Store 제출은 하지 않았다. 기존 TestFlight70/native39와 구분한다. 아래 후보 기록은 당시
상태로 보존한다.

## 2026-11-04 조작 반응·앱 서체 후속 후보(native41)

INTERACTION-028/TYPE-001에 따라 UIKit UISegmentedControl2.5.7과 Pretendard1.3.9 원본9굵기를
직접 포함한다. native41/`native_segmented_controls`와 실제 native view 존재를 확인한 뒤에만
새 JS 모듈을 평가한다. native40은 기존 SwiftUI 선택을,39 이하는 RN 선택을 유지한다.
등록되지 않은 서체를 강제하지 않고 이전 바이너리는 시스템 서체로 폴백한다.
앱/runtime1.2.11·API1 및 후보 OTA 금지를 유지한다. DB·운영 정책·알림 읽음 경계는 바꾸지 않는다.

이번 범위는 코드·소스 검증·커밋까지다. 새 앱 빌드·설치·main 푸시·배포는 승인 전이다.
현재 실기기native40 및 TestFlight70/native39에 새 서체·UIKit 세그먼트가 반영된 것으로
표기하지 않는다. 새 바이너리의44pt 선택·큰 글자·메뉴 높이·Glass 확대 잘림·서체·목록 전환은
후속 실기기 검증 대상이다. 기존 설정 진입 반복 검사는18.894초 통과했지만, 이 검사는
사용자가 지적한 누르는 중 Glass 확대 잘림을 검증한 것은 아니다.

## 2026-11-04 로컬 native40 빌드·설치·UI 검증

사용자가 main 푸시→새 iOS 빌드→실기기 설치/검증을 승인했다. ExpoUI57.0.26 pod 및
KakaoNavi의 native40/`native_ui_controls`를 포함해 Xcode27 Release 빌드가 성공했다.
로컬 설치본은 **1.2.11(1)**, runtime1.2.11·internal-testflight 채널이며 Apple 배포 빌드 번호가
아니다. iPhone16/iOS27.0.1에 기존 앱 위로 설치하고 실행했다. TestFlight70은 기존native39 그대로다.

동작 검사는 성공했으나 캡처에서 부분 노출 설정 행의17pt 상단 잘림을 발견했다. 인라인 Host의
컨테이너 safe area 중복과 Picker 접근성 이름 중복을 수정했다(INTERACTION-027 후속).
수정본도 Release 빌드/재설치했고 A/B 기기 좌표·캡처로 잘림 해소를 확인했다. 최종 XCUITest
`testNativeUIControls`가53.096초에 통과했다. 전체/장소/건의 선택, 내 제보/리뷰 전환·3분류 표시,
접근성 이름 중복 제거, 라이트/다크 선택과 원래 설정 복원, 약관 행 여백 터치·상세·지도 복귀를
검사했다. 스크롤 전후 설정 그룹 배치도 별도 geometry probe로 확인했다. 실제 계정의 알림 읽음·
로그인 연결·리뷰/즐겨찾기/제보 변경·탈퇴는 하지 않았다. 큰 글자/VoiceOver 음성 검증은 남아 있다.

타입·JS514개·릴리스 계약·diff 검사가 통과했다. main 푸시는 GitHub Git Operations 장애로
서버500에 여러 차례 실패한 뒤 c72c13b까지 성공했다. 후속 UI 보완·검증 기록은 별도 커밋으로
이어간다. 강제 푸시·이력 재작성은 하지 않는다. 이번 승인에는 TestFlight/App Store 업로드·OTA가
포함되지 않아 발행하지 않았다. 아래 후보/사전검증 기록은 당시 상태로 보존한다.

## 2026-11-04 iOS 네이티브 선택·설정 UI 후보(native40)

사용자가 선택 드롭다운→활동3분류→테마 선택→설정 목록 적용을 승인했다. INTERACTION-027 /
NOTIFY-007에 따라 Expo SDK57 호환 `@expo/ui`57.0.26을 직접 의존성으로 선언했다. 기존 lock의
전이 의존성57.0.22와 구 바이너리의 포함 여부를 새 API 지원 근거로 추정하지 않는다.
네이티브 계약40과 capability `native_ui_controls`를 함께 선언한다. JS는 iOS에서 이 계약과
optional ExpoUI 모듈을 확인한 뒤에만 SwiftUI JS를 평가한다. 이전39 이하·모듈 없음·Android는
기존 RN UI를 사용한다. 앱/runtime1.2.11·API1·지원 최소/직전 버전은 유지하며 후보 OTA 금지는 보존한다.

모든 목록·계정·알림 읽음·제보 숨김·업데이트/탈퇴 조건은 기존 경로를 재사용한다. 설정 행만
SwiftUI로 호스팅해 RN 스크롤·Glass 헤더·인셋을 유지한다. 네이티브 Form/List 중첩은 하지 않는다.
이번 승인 범위는 로컬 구현·검증·커밋이다. 푸시·새 앱 빌드·기기 설치·외부 배포 전에는 확인한다.
기존 TestFlight70(native39)에 포함되지 않았으며 네이티브 외형·큰 글자·VoiceOver·실제 탭 전환은
새 바이너리의 후속 검증 대상이다. JS 번들 검사를 새 네이티브 앱 빌드/기기 검증으로 기록하지 않는다.

소스 검증: 타입·JS514개·릴리스 계약·diff 검사가 통과했다. Expo UI만 지정한 SDK57 의존성
검사도 통과했고, 최종 production 설정의 iOS JS export가9.3MB Hermes 번들 생성에 성공했다.
네이티브 컴파일·OS의 실제 메뉴/행 터치·VoiceOver·기기 설치는 아직 하지 않았다.

## 2026-11-04 TestFlight 전달: 1.2.11(70), 도착 확인·검색/활동 UI

사용자 요청 네 항목을 cb00065(검색 Glass·미리보기 일반 X),4f1cc56(스크롤되는 장소/건의 필터),
8146f57(도착 확인·native39)로 나눠 main에 푸시했다. 소스
`8146f57c37ca43fa5035d606c542186a6a904cc2`의 clean clone에서 production 빌드했다.
EAS build `1602c69b-9f43-4af5-969c-3ab201271615`가 FINISHED,1.2.11(70)·runtime1.2.11·
production 채널·STORE/iOS·소스 커밋 일치를 확인했다. native39/API1이며 새 도착 확인은 이
바이너리부터 포함된다. 이전69번(native38)에 있다고 추정하지 않는다.

EAS submission `4ae474a5-b7a2-4575-8538-ec51462b1b5d`가 **App Store Connect 업로드 성공**으로
완료됐다. Apple 처리 완료·TestFlight 설치 가능 시점은 확인하지 않았다. 공개 출시/심사 제출이나
OTA 발행은 하지 않았다. 실제 GPS 주행의 도착 판정 시점·도로 위 가독성은 새 TestFlight 확인 대상이다.

검증: JS509개, 타입·릴리스 호환성·diff 검사와 main GitHub checks가 통과했다. 네이티브
시뮬레이터 하네스는 실패0건이며 예·아니오·10초 만료, 신뢰 GPS/SDK 종료 조건, 중복/늦은 콜백,
실제 UIKit의 만료→비활성→외부 종료 전환에서 모달/부모/타이머 해제를 확인했다.
KNSDK 헤더의 기존 nullability 경고12건 외 테스트 실패는 없었다. 확인창 렌더 캡처도 검토했다.
실제 사용자의 계정·리뷰·즐겨찾기·제보 데이터는 변경하지 않았다.

## 2026-11-04 도착 확인·검색/활동 UI 후속 후보(native39)

NAV-063은 실제 SDK 도착/안내 종료 뒤 네이티브 확인창을 추가한다. 예만 종료하고 아니오·10초
무응답은 안내를 유지한다. 새 capability `guide_arrival_confirmation`과 bridge39를 선언한다.
앱/runtime1.2.11·API1·지원 최소/직전 버전은 유지한다. 이전 native38에 이 기능이 있다고
추정하지 않는다. SEARCH-025/INTERACTION-026/NOTIFY-005의 검색 Glass·미리보기 일반 X·
스크롤되는 장소/건의 필터도 포함한다. 사용자 main 푸시와 신규 production/TestFlight 업로드 승인
범위이며 OTA·공개 출시·App Store 심사 제출은 포함하지 않는다. 다음 빌드 번호/소스/업로드 결과는
실제 완료 후 기록한다. 실주행 SDK 도착 시점은 자동 하네스의 검증 범위에 포함되지 않는다.

## 2026-11-04 TestFlight 전달: 1.2.11(69), 정보 위계·지도 조작부 정리

사용자 승인으로 `3c01083`까지 main에 푸시하고 커밋된 소스만 clean clone해 production iOS로
빌드했다. EAS build `7a4bd869-4fae-4735-8a9d-7b1fabf7e012`가 `FINISHED`, 앱/런타임1.2.11,
build69·production 채널·native38/API1·소스 커밋 일치를 확인했다. 아카이브는41.1MB다.

내 바이크 사진/사양·로딩 UI, 날씨의 주요 수치와 보조 정보·스크롤, 장소 태그를 정리하고
정보 중앙점·중복 설명을 줄인 후보(INTERACTION-024/025, MAP-065)가 포함된다. 지도 즐겨찾기
아이콘의 내부44pt 정렬과 나침반 숨김(MAP-066)도 포함한다. 509개 테스트·타입·iOS 번들 검증,
마지막 지도 수정의 관련20개 테스트와 최종 리뷰를 통과했고 소스 커밋의 GitHub CI도 성공했다.
69번 UI의 수정 후 실기기 외형은 아직 확인하지 않았다.

EAS submission `2ad6f318-c4b4-4b54-9cc0-f8dcea7b33a9`는 **App Store Connect 업로드 성공**으로
끝났다. 확인 시점은 Apple 처리 단계이며 TestFlight 설치 가능 상태를 확인한 것은 아니다.
이전 요금제 제한을 반복하지 않도록 `--what-to-test` 없이 제출했다. App Store 심사·판매
변경·OTA 발행·새 DB 변경은 하지 않았다.

## 2026-11-04 TestFlight 전달: 1.2.11(68), 활동 탭·Liquid Glass UI

사용자 승인으로 `b01ee42`까지 main에 푸시하고 커밋된 파일만 clean clone해 production iOS로
빌드했다. EAS build `e5ef66e3-e164-46d7-8d9e-4e63328f440d`가 `FINISHED`, 앱/런타임1.2.11,
build68·production 채널·native38/API1·소스 커밋 일치를 확인했다. 아카이브는41.1MB이며
로컬 생성 iOS 프로젝트·무관한 미추적 파일은 포함하지 않았다.

활동 탭의 제보·리뷰·알림과 스와이프 삭제/숨기기, 테마 즉시 반영, 공용 regular Glass 조작부,
지도 하단 UI를 고정하는 루트 시트 레이어, 다크 카테고리 차콜 색상이 포함된다
(NOTIFY-003/004, INTERACTION-021~023, MAP-064). 제출 전509개 테스트·타입/릴리스 검사와
최종 코드 리뷰를 통과했고, 소스 커밋의 GitHub CI도 성공했다. 로컬 실기기 확인 범위는 각
도메인 기록을 따른다. expo-blur native 모듈을 포함한 전체 UI 후보를 전달하는 새 바이너리다.

EAS submission `d19bf6dc-b910-4ae0-bc5b-0aa9af7d325d`는 **App Store Connect 업로드 성공**으로
끝났다. 확인 시점은 Apple 처리 단계이며 TestFlight 설치 가능 상태나 심사 제출을 확인한 것은
아니다. App Store 심사·판매 변경·OTA 발행은 하지 않았다.

후속 사용자 확인: 68번을 TestFlight에서 직접 설치해 정상 동작함을 확인했다.

첫 제출은 `--what-to-test`의 changelog 등록이 EAS Enterprise 전용이라 예약 전에 실패했다.
같은 빌드를 재빌드하지 않고 해당 옵션 없이 제출해 성공했다. 이 환경에서는 테스트 메모 옵션을
무조건 붙이지 않는다. 필요한 메모는 App Store Connect 로그인 후 별도로 등록한다.

## 2026-11-04 후속 후보 — 즉시 테마 전환·상단 Glass·지도 루트 오버레이

INTERACTION-021의 탭 테마 상속 수정은 실기기 재시작 없는 전환과 사용자 확인을 통과했고
`d011340`으로 기록했다. INTERACTION-022·MAP-064는 상단 조작부 통일과 하단 UI를 고정하는
루트 포털 구현이며 로컬 실기기 검증을 통과했다. `@gorhom/portal@1.0.14`는 이미 BottomSheet가 설치한 순수 JS 패키지이며
직접 import에 맞춰 정확한 버전의 직접 의존성으로 선언한다. 네이티브 모듈·설정·권한·wire/API
계약은 추가하지 않아 app/runtime1.2.11·native38/API1을 유지한다.
날씨/장소의 실제 겹침·프레임 불변·사진 모달·포커스 복귀를 확인했으며, 푸시·OTA·TestFlight·
심사 제출은 별도 승인 범위다. 앞서 검증한 tabBarHidden 방식은 사용자의 후속 요청으로 폐기한다.

## 2026-11-04 소스 후보 — 활동 탭·공용 Glass 조작부

### 후속 후보: 터치 반응·블러 헤더·활동 목록 삭제

#### 2026-11-04 로컬 설치 기록

사용자 승인으로 소스9f2b4aa를 기존 생성 iOS 프로젝트·개발용 서명으로 Release 빌드했다.
pod install 뒤 ExpoBlur57.0.3의 native provider 등록, 빌드 성공과 codesign 검증, 수정 UI10개
모듈의 sourcemap/작업 소스 일치를 확인했다. app/runtime1.2.11·native38/API1,
내부 채널 `internal-testflight`다. 연결된 iPhone16에 기존 앱을 지우지 않고 덮어써 설치하고
devicectl 실행 성공을 확인했다. bundle SHA256:
`2ebda1f79551c6cabac4d14241736496ee2f6745ca71393d0a1e9aa874d47d60`.
NAVER 로고는 사용자 결정대로 현재 위치를 유지했다(MAP-061 후속). 이는 설치·실행 확인이며
Glass 팽창/밝기·블러·스와이프 외형의 사용자 확인 완료를 뜻하지 않는다. 푸시·OTA·TestFlight·
Apple 심사/판매·추가 운영 DB 변경은 하지 않았다. 아래 준비 시점의 이력은 보존한다.

#### 준비 시점 기록

INTERACTION-015/NOTIFY-004로 탭 순서·종/점 배지·Glass 터치 계층과 헤더/설정 간격을 정리한다.
새 `expo-blur@57.0.3` native 모듈은 다음 설치 빌드가 필요하다. 모듈 없는 구설치본에서는
불투명 헤더로 폴백하며, 앱/runtime1.2.11·브리지38/API1은 유지한다(기존 wire 메서드 변경 없음).
사용자 승인으로 숨김/본인 알림 삭제 DB migration20261103153229는 적용·검증했다.
라이딩 제보 UI만 제거하고 과거 자료·상세 경로는 유지한다. 푸시·OTA·새 빌드/설치는 미실행이다.

NOTIFY-003/COMMUNITY-012로 이전 탐색 랭킹 후보를 활동 탭으로 대체한다. INTERACTION-014,
MAP-061, SEARCH-024로 지도·검색·설정 버튼과 헤더 배경을 정리한다. `expo-glass-effect`는 이미
설치된 57.0.4를 직접 의존성으로 고정하며 버전·native 소스·브리지·DB 계약 변경은 없다.
app/runtime1.2.11·native38/API1과 원격 정책은 유지한다. 모듈/API가 없는 바이너리는 opaque
fallback이지만 이번 전체 UI는 새 바이너리/기기 QA 뒤 전달하며 무검증 OTA는 하지 않는다.
현재 릴리즈 노트·제출 후보 문구를 동기화했고, 아래 67번 및 과거 탐색 후보의 실제 이력은 보존한다.
이 작업에서 푸시·새 빌드/설치·OTA·TestFlight·심사 제출·DB 변경은 하지 않는다.

## 2026-11-01 TestFlight 전달: 1.2.11(67), native38/API1

### 2026-11-02 이후 소스 후보 — 탐색 랭킹·iOS 네이티브 탭

COMMUNITY-010의 일반 공개 추천수/등록 리뷰 평점 분리와 INTERACTION-012의 iOS NativeTabs
전환을 다음 검증 후보에 포함한다. COMMUNITY-011·RIDING-003·INTERACTION-013의 떠 있는 탭과
탐색 보드 정리는 같은 JS 후보에 포함한다. 설치된 SDK57의 JS 내비게이터를 사용하며 네이티브 코드·
의존성·wire 계약 변경은 없어 app/runtime1.2.11·native38/API1을 유지한다. 이미 업로드한 67번이
이 변경을 담았다는 뜻은 아니다. 새 바이너리의 Glass·헤더·지도/시트/모달 safe area와 떠 있는
탭이 버튼·시트를 가리는지를 확인한 후 전달하며 검증 전 OTA는 하지 않는다. 커밋까지만 준비하고
푸시·빌드·배포는 별도 승인이다.

아래 67번 전달 이력은 당시 사실로 보존한다.

사용자 요청으로 `15e7441`을 clean clone에서 EAS cloud production으로 빌드했다. EAS build
`7fd673f1-4ab6-436c-83ee-27677e463cc6`이 `FINISHED`, 1.2.11(67)/runtime1.2.11임을 확인했고 submission
`fb91c96e-0324-4fc6-a79d-552de4c92254`가 **App Store Connect 업로드 성공**으로 끝났다. 확인 시점은 Apple 처리
단계다. NAV-062(메뉴 시트 높이)를 담은 첫 바이너리이며, 그 사이 OTA로 낸 JS 수정도 함께 들어 있다. 실기기 확인은
67번에서 한다. 심사 제출은 하지 않았다.

## 2026-11-01 66번 이후 후보: 길안내 메뉴 시트 높이 축소(native38 유지)

NAV-062로 네이티브가 정하는 하단 메뉴 시트 높이를 254pt에서 238pt로 줄인다. 레이아웃만 바뀌고 JS 계약(메서드·이벤트·features)은
같아 브리지 번호는 38을 유지한다. OTA로는 전달되지 않으며 다음 바이너리에서 반영된다.

## 2026-11-01 TestFlight 전달: 1.2.11(66), native38/API1

사용자 요청으로 `ef056ea`를 푸시하고 clean clone에서 EAS cloud production으로 빌드했다. EAS build
`d88cadcf-eb03-4483-8405-1bfa326b42f1`이 `FINISHED`, 1.2.11(66)/runtime1.2.11임을 확인했고 submission
`e928082d-0b89-46e5-88db-580e6a0da428`가 **App Store Connect 업로드 성공**으로 끝났다. 확인 시점은 Apple 처리
단계다. NAV-061·SEARCH-020·MAP-059를 담은 첫 바이너리이며 실기기 확인은 66번에서 한다. OTA·심사 제출은 하지 않았다.

## 2026-11-01 65번 이후 후보: 하단 메뉴 목적지 변경 단일화(native38 유지)

NAV-061로 번들 HTML에서 `다른 경로` 버튼을 지운다. JS 계약은 같아 브리지 번호는 38을 유지하지만 새 바이너리에서만
반영된다. 65를 포함한 기존 바이너리는 103을 계속 보내고 JS는 이를 처리한다. 같은 후보의 SEARCH-020·MAP-059는 JS라
OTA로도 전달되지만, 이 JS를 production runtime 1.2.11로 OTA하면 65에도 적용된다. 65는 TestFlight 전용이라 문제는 없다.

## 2026-11-01 TestFlight 전달: 1.2.11(65), native38/API1

사용자 요청으로 소스 `3692ae0`을 main에 푸시하고 clean clone에서 EAS cloud production으로
빌드했다. 작업 저장소에서 바로 올린 첫 시도는 프로젝트 압축본 3.4GB가 2GB 한도를 넘어
업로드 전에 실패했지만 원격 buildNumber 64는 소모됐다. 그래서 `npm ci`만 한 clean clone에서 다시 빌드했다.
EAS build `7aa588f7-0144-4606-bb8a-3d16928bfcb7`이 `FINISHED`, 1.2.11(65)/runtime1.2.11/production임을
확인했고, submission `0e69f112-b6b8-4bbf-8da7-fb174ad37adf`가 **App Store Connect 업로드 성공**으로
끝났다. 확인 시점은 Apple 처리 단계라 TestFlight 표시와 설치까지 끝났다는 뜻은 아니다.
native38이 처음 배포된 것이므로 이후 네이티브 계약을 바꾸면 39로 올린다. OTA·심사 제출·원격 버전
정책 변경은 하지 않았다. NAV-056~060, SEARCH-018/019, MAP-058의 실기기 확인은 65번에서 한다.

## 2026-10-29 길안내 POI SDK 마커 복귀 후보(native38)

NAV-056: 길안내 자체 POI 표시를 지도 위 UIView 오버레이에서 KNSDK `KNMapMarker`로 되돌린다.
오버레이의 30fps 카메라 폴링·비트맵 스케일이 줌·드래그 지연과 흐림의 원인으로 추정돼서다.
앱/runtime1.2.11·API1, 메서드·wire 계약은 같지만 표시 계층 자체가 바뀌는 네이티브 변경이라
native38로 기록한다. **OTA로는 전달되지 않으며** 새 빌드가 필요하다. 실기기 검증 전이다.
같은 native38 후보에 NAV-057(하단 메뉴 `목적지 변경`·`다른 경로` 표기·순서, 목적지 유지 문구 삭제)을 포함한다.
NAV-058(기본 POI 유지, 집·회사·즐겨찾기·가격만 보강, TMAP 일반 장소 조회 중단, 이동 중 마커 유지)도 같은 후보에 포함한다. JS 필터는 OTA로도 바뀌지만 기본 POI 유지는 native38 바이너리에만 있다.
NAV-059로 native38은 앱 마커를 만들지 않고 `guide_gas_price_markers`·`guide_owned_poi`를 광고하지 않으며 `guide_poi_detail_update`를 새로 광고한다.
NAV-060으로 native38에서 두 기능의 AsyncFunction 7개(자체 POI 5개, 가격 2개)도 제거한다. native38은 아직 설치·배포한 적 없는 후보라 브리지 번호는 38을 유지한다.
같은 변경에서 JS도 두 기능을 쓰지 않는다. 이를 광고한 배포본은 TestFlight 63(native37)뿐이라 REL-004의 TestFlight 전용 철회에 해당한다(공개 1.2.10(61)은 광고하지 않고 runtime도 다르다).
따라서 이 JS를 OTA로 받은 native37은 자체 POI·가격 말풍선 없이 SDK 기본 POI만 보인다. JS는 native37이 계속 보내는 메뉴 id 109·110·111을 버려 토스트로 새지 않게 한다.

## 2026-10-29 TestFlight 전달 — 1.2.11(63), native37/API1

사용자의 새 빌드/TestFlight 요청으로 소스299853f를 clean checkout에서 EAS local production으로
빌드했다. EAS cloud는 월 무료 iOS 할당량 소진으로 거절돼 유료 전환 없이 로컬로 대체했다.
최종 IPA는1.2.11(63)/runtime1.2.11/channel production이며 최신 TMAP JS·업종 아이콘 코드와
마커20종 포함·서버 키 미포함을 검사했다. IPA SHA256:
`ff49d045034aeaa75602b2ce410fff15d96aabd532dfe2d24bae041946808354`.

EAS Submit `54334813-952b-4814-83f9-c32e59eee60f`가 Apple 업로드를 완료했다. ASC build
`9fcad82f-4f73-486b-909e-476a50013d51`의 processingState=VALID, expired=false,
internalBuildState=IN_BETA_TESTING을 실제 API로 확인했다. 외부 테스트/새 App Store 심사는
제출하지 않았다. EAS 무료 플랜은 changelog 전달 옵션을 거절해 그 옵션 없이 업로드하고,
기존 ASC 키로 해당 빌드의 한국어 betaBuildLocalization만 등록·응답 일치를 확인했다.

TMAP 서버 migration20261029001626·서버 키·Edge v1은 적용/HTTP 검증을 완료했다. 기존
동의를 자동 활성화하지 않으며 테스트 전 **위치정보 관리 → 동의 범위 변경 → TMAP** 선택이
필요하다. 기존 운영1.2.10(61)의 App Store 상태나 원격 최소 버전은 변경하지 않았다.
실제 기기의 새 POI 표시/동작은 사용자가 TestFlight63으로 확인할 후속 검증이다.

## 2026-10-28 TMAP 일반 장소 후보(native37)

NAV-055: 일반 장소를 TMAP의 지원 업종 전체 묶음 검색으로 전환한다. 새 앱은 TMAP을
별도로 선택 동의해야 하며 기존 운영 앱의 v2 위치 동의는 유지한다. 서버 키·공용23시간 캐시,
기기30분/원본 만료 상한, 격자별 동시 요청 합치기·일20,000회 예약 상한을 추가한다.
업종 표시 필드는 추천 등록 카테고리와 분리하고 기존 원형 자산과 표준 SF Symbols를 사용한다.
앱/runtime1.2.11·API1, native37 후보다. 운영 DB/Edge 배포와 실데이터 앱 검증은 아직 대기다.

## 2026-10-28 장소명 대비·넓은 화면 일반 검색 후속(native36)

NAV-054 사용자 후속으로 장소명을 순검정/semibold로 표시하고 흰색 halo를 줄인다.
일반 장소는 화면 모서리3km 초과 시 조회를 건너뛰던 동작을 제거하고, 넓은 화면에서도 중심
주변 약3km 안의 제한 사각형을 조회한다.6종·각15개·동시3요청·실시간/무저장 정책은 유지한다.
선택적 `context.center`에 실제 화면 중앙을 전달하고, 밀집 후보에서 개인 장소를 우선하며
일반 장소 후보도 일부 보존해 조회·정렬·표시의 기준을 맞춘다.
네이티브 글자 렌더 변경으로 native36을 기록하며 앱/runtime1.2.11/API1·메서드 계약은 같다.
검증 후 로컬 iPhone에 설치·실행했으며 외부 푸시·OTA·TestFlight·심사 변경은 하지 않았다.

## 2026-10-28 길안내 지도 표시 통일 후보(native35)

NAV-054에 따라 일반 지도와 동일한 원형 이미지 자산을 네이티브 번들에 공유하고,
아이콘 아래 최대 두 줄 상호를 배치한다. 활성 안내에서는 조회 대기·범위 이동·만료·실패·
축소 때도 SDK 상호로 전환하지 않는다. 만료 자료는 제거하며, 비활성/종료 시 기존 설정을 복원한다.
주변 일반 장소6종은 선택적 실시간 카카오 카테고리 검색으로 보완하고 별도 저장/영역 캐시는
추가하지 않는다. 등록/저장 장소·유가는 독립적으로 먼저 표시한다. 각 카테고리 상위15개로
전체 건물/상호를 복제하는 기능은 아니다. 앱/runtime1.2.11/API1·기존 메서드 계약은 유지하지만
네이티브 자산/배치/표시 정책이 바뀌어 새 바이너리가 필요하다. 로컬 검증·기기 설치를 완료했고
외부 푸시·OTA·TestFlight·심사 변경은 아직 진행하지 않았다.

## 2026-10-28 길안내 자체 POI 연동 후보(native34)

NAV-053의 `guide_owned_poi` capability와 명시적 opt-in, viewport UUID/snapshot 수신 확인,
안정 선택 키, reset 계약을 추가한다. 기존 가격 전용 계약/기존 바이너리는 유지한다. 앱·runtime은
1.2.11, API1이며 공개 운영1.2.10(61)과 혼합하지 않는다. 등록/저장 장소를 먼저 적용하고 유가는
같은 snapshot의 후속으로 보완한다. 필수 준비 전·실패·만료·화면 영역 이탈 시 SDK POI를 유지/
복원한다. 계정·동의·안내 세션이 바뀌면 진행 요청/개인 catalog를 폐기한다.

준비 당시에는 두 RPC를 운영에 적용하지 않고 미배포 시 SDK 표시/가격 폴백을 유지했다.
후속 사용자 승인으로 2026-10-28 22:06 KST에 푸시 및 운영 DB 적용을 완료했다. 실제 이력은
`20261028130630_add_guide_poi_map_reads.sql`이며 준비 SQL과 원문이 일치한다. 공개 HTTP 조회·
페이지 이동/빈 영역/잘못된 범위·익명 즐겨찾기 차단과 DB 역할별 본인 목록 일치를 검증했다.
실기기 실데이터 표시는 사용자 확인 대기이며 OTA·TestFlight·심사 변경은 수행하지 않았다.

## 2026-10-28 자체 POI 데이터 계약 준비

NAV-052/DBSEC-002의 두 전용 읽기 RPC와 타입·클라이언트 캐시를 추가한다. 기존 API/권한은
유지하는 additive 변경으로 API1을 올리지 않는다. 아직 운영 DB에는 없고 안내 지도 네이티브
연동은 다음 native 계약의 capability로 분리한다. RPC 미배포/필수 실패 시 SDK POI를 복원해야
하며 이 데이터 준비 커밋만으로 표시를 켜지 않는다. 원격 배포와 바이너리 전달은 별도 승인이다.

## 2026-10-28 자체 POI 표시 계층 시제품(native33)

NAV-051에 따라 기존 가격 UI의 지도 자식 배치·연속 축소·겹침 억제·선택을 공통 표시 계층으로
분리한다. 기존 가격 조회/원본 만료/동의/위치 신선도는 유지한다. 경유지 추가의 plus.circle만
19pt로 줄이고 목적지 핀은 유지한다. 여러 종류의 가짜 장소는 별도 실기기 검증 앱에서만 쓴다.
등록/개인 장소 조회·새 RPC·기본 POI 숨김은 아직 활성화하지 않는다. 앱1.2.11/native33/API1의
로컬 후보이며, 사용자용 릴리즈 노트의 기능 범위는 동일하다. 실제 손가락 검증 뒤 후속 단계를
진행하며 푸시·DB 배포·OTA·TestFlight·Apple 원격 변경은 별도 지시 범위다.

## 2026-10-28 첨부 기준 두 색 갈림길·운영시간 UI 후보(native32)

사용자 이미지와 같은 기존 MDI call-split을 좌우 반전하고 왼쪽만 흐리게 표시한다.
NAV-050에 따라 경로 메뉴 동작은 유지한다. MAP-057은 운영시간 행에서만 상태 점을 숨기고
측정 높이·투명도·화살표를220ms로 전환하며 아래4pt 여백을 추가한다. JS만 바뀌는 운영시간과
네이티브 HTML 아이콘을 로컬1.2.11/native32/API1 후보로 묶어 확인한다.1.2.11 릴리즈 노트도
운영시간 펼침 동작과 동기화했다. 자체 POI는 계획 단계이며 원격 푸시·OTA·TestFlight·Apple
상태는 변경하지 않는다.

## 2026-10-28 표준 메뉴 아이콘·자체 POI 계획(native31)

직접 그린 메뉴 도형 대신 기존 Material Design Icons의 directions-fork/pencil 원본 경로를
재사용한다. 고정 소스 revision·Apache-2.0 전문을 네이티브 HTML 주석에 포함한다.
아이콘 출처는 NAV-049, 자체 POI는 NAV-048과 docs/navigation-owned-poi-plan.md에 자체 POI의 데이터·캐시·표시·검증 단계를
계획으로 기록했다. 자체 POI 조회/기본 POI 숨김/새 RPC는 아직 구현·활성화하지 않는다.
로컬1.2.11/native31/API1 후보로 메뉴 아이콘만 바뀌며 새 바이너리가 필요하다.
릴리즈 노트의 기능 범위는 동일하고 푸시·OTA·TestFlight·Apple 원격 변경은 하지 않는다.
타입·릴리스·native/WK 검사와 리뷰·공식 SVG/번들 HTML 일치를 확인했다. 전체 Release 빌드
후 로컬 후보를 iPhone에 설치했으나 기기 잠금으로 자동 실행은 거절됐다.

## 2026-10-27 안내 메뉴 갈림길·연필 아이콘 후보(native30)

사용자의 명시 지시에 따라 다른 경로는 한 줄기에서 두 갈래로 갈라지는 SVG, 경로 편집은
연필 SVG로 바꾼다. NAV-047에 따라 버튼 액션·경로 편집·POI 표시 정책은 유지한다.
전체 POI 자체 매핑은 의견 검토만 했으며 기본 POI를 숨기지 않는다. 로컬1.2.11/native30/API1
후보이며 네이티브 번들 HTML이므로 새 바이너리가 필요하다. 릴리즈 노트 기능 범위는 같으며
푸시·OTA·TestFlight·Apple 원격 변경은 하지 않는다. 검증은 NAV-047에 기록한다.
타입·릴리스·native/WK 검사와 리뷰를 통과했다. 전체 Release 빌드의 메뉴 HTML 소스 일치를
확인하고 로컬 후보를 iPhone에 설치·실행했다.

## 2026-10-27 POI 목적지 아이콘 표시 크기 후보(native29)

사용자는 목적지 핀이 경유지 추가보다 작다고 지적했다. NAV-046에 따라 같은 하단 핀 도형을
유지하면서 실제 선이 차지하는 높이를 경유지 plus.circle의21pt에 맞추고 같은 이미지 슬롯으로
정렬한다. POI 표시 정책과 가격 연속 축소·동의·세션은 바꾸지 않는다. 로컬1.2.11/native29/API1
후보이며 새 바이너리가 필요하다. 푸시·OTA·TestFlight·Apple 원격 변경은 하지 않는다.
릴리즈 노트의 기능 범위는 동일하며 아이콘 크기 검증은 NAV-046에 기록한다.
실기기 이미지에서 두 아이콘의 선 높이21pt 일치와 타입·릴리스·native/WK 검사 및 리뷰를
통과했다. 전체 Release 빌드 후 로컬 후보를 iPhone에 설치·실행했다.

## 2026-10-27 가격 연속 축소·하단과 같은 목적지 아이콘 후보(native28)

사용자는 두 고정 크기 대신 지도 POI처럼 가격 표시가 연속으로 작아지길 요청했고, 목적지
선택 아이콘은 하단 목적지 아이콘과 같아야 한다고 정정했다. NAV-045에 따라 정적 SDK
가격 마커를 지도 자식인 앱 소유 UI로 바꾸고, 공개 좌표 투영·UIImageView 변환으로 연속
축소한다. SDK 마커·카메라 리스너·지도 제스처는 교체하지 않는다. 기본 주유소 POI만 숨기는
공개 API가 없어 원래 POI는 남으며, 이를 제거했다고 설명하지 않는다. 캐시·동의·세션은 유지한다.
목적지 선택은 하단 SVG와 같은 외곽선·가운데 점을 그린다. 로컬1.2.11/native28/API1 후보이며
새 바이너리가 필요하다. 푸시·OTA·TestFlight·Apple 원격 변경은 하지 않는다. 검증은 NAV-045에 기록한다.
442개 JS·타입·릴리스·native/WK 검사와 리뷰를 통과했고, 실제 SDK 기기 지도에서 연속
크기·hit-test·POI 시트·기존 재안내를 확인했다. 전체 Release 빌드 후 로컬 후보를 iPhone에 설치·실행했다.

## 2026-10-27 주유소 가격 축소 표시·목적지 핀 후보(native27)

사용자는 로컬 기기에서 POI 경로 선택 동작을 확인했고, 줌아웃해도 가격 말풍선이 커서
지도를 가린다고 설명했다. NAV-044에 따라 정상 축척은116×34·최대24곳, 축소 구간은
90×28·가까운8곳, 넓은 개요 축척에서는 가격을 숨기는 정적 마커 노출 범위를 적용한다.
POI 목적지 선택은 장식 없는 mappin으로 바꾼다. 주유소 기본 POI 개별 숨김/정확한 교체는
설치된 SDK 공개 API에 없으므로 전체 POI를 숨기지 않는다. 원본 캐시·동의·안내 세션은 유지한다.
로컬1.2.11/native27/API1 후보이며 새 바이너리가 필요하다. Apple 원격 상태·OTA·푸시는
변경하지 않는다. 검증 결과는 NAV-044에 기록한다. 전체 Release 빌드 후 로컬 후보를
연결된 iPhone에 설치·실행했고 코드 리뷰·최종 검사를 통과했다.

## 2026-10-27 POI 선택·일반휘발유 말풍선 후속 후보(native26)

사용자는 이전 메뉴 아이콘 복원, 안내 POI 목적지/경유 선택을 요청했고 SDK 개별 주유소 POI
숨김이 불가함을 안내받은 뒤 일반휘발유 가격 말풍선 추가를 승인했다. NAV-043에 따라
로컬1.2.11/native26/API1 후보를 준비한다. 앱 소유 POI 시트→기존 미리보기→resume를 사용하고,
기존 POI 위에 브랜드/일반휘발유 가격을 표시한다. 원본60분 캐시 만료·위치 동의·전경 수명주기를
유지한다. 고급 가격 동시 표시는 이번 후속 범위가 아니며 주유소 검색/위험 제보 메뉴는 여전히 제외한다.
config/release-notes.json의1.2.11 문구를 후보 동작과 맞췄고 Apple 원격 문구/심사 상태는 변경하지 않았다.
가격 말풍선은 꼬리 없는116×34 사각형·scale1로 고정했다. JS442개·타입·릴리스·native/WK·
리뷰가 통과했고, 물리 기기에서 fixture 가격 렌더/제거 픽셀363/0과 선택 콜백/앱 선택 시트·
기존 안내 유지를 확인했다. 운영 유가 조회 전체·실제 손가락 SDK 탭은 확인 전이며 NAV-043의
검증 경계를 따른다. 최종 로컬 Release1.2.11(빌드1)/runtime1.2.11을 iPhone에 설치·실행했다.
Apple 제출 번호가 아니며 푸시·외부 전달은 별도 승인 범위다.

## 2026-10-27 경로 편집·하단 주소 복구 다음 후보(1.2.11/native25)

사용자가 목적지·경유지 통합 편집과 도로명→동 주소 폴백 수정을 승인했다. NAV-042에 따라
다음 로컬 후보는 **1.2.11 / native25 / API1**, runtime1.2.11이다. 승인된1.2.10(61)/native23의
릴리즈 노트·원격 심사/출시 상태·OTA는 변경하지 않는다. 새 capability가 있는 바이너리에서만
다른 경로와 경로 편집을 제공하고, 주유소·위험 제보·POI 메뉴는 계속 제외한다.
표시용 GPS와 자동 복귀 판단을 분리하고, 전경 시스템 위치·시군구/동 폴백과 유효 주소/목적지
교대를 보완한다. config/release-notes.json의1.2.11 문구는 후보용이며 아직 Apple에 저장하지 않았다.
새 네이티브 바이너리가 필요하다. 구현 검증과 커밋 후 푸시·외부 전달은 별도 승인 범위로 남긴다.
검증: JS430개·타입·릴리스·네이티브/WK 검사와 리뷰 통과. 물리 iPhone에서 실제 동 주소
조회·한 줄 교대 표시·107/103 버튼 이벤트와 SDK 재안내4건·취소/늦은 응답 차단을 확인했다.
도로명 누락은 주입한 조건이며 실제 주행/RN 전체 터치 검증은 포함하지 않는다. 검증 후 로컬
Release1.2.11(빌드1)/runtime1.2.11을 기기에 복원했다. Apple 제출 번호가 아니며 외부 전달은 아직이다.
아래 기록은 각 시점의 사실로 보존한다.

## 2026-10-27 수동 재안내 수정 로컬 후보(native24)

운영자는61번 심사 승인을 알리고 수정·실기기 검증을 요청했다. 승인된61번/native23의
원격 메타데이터·출시 상태·OTA는 변경하지 않는다. 로컬1.2.10/native24/API1 후보는 수동
재안내의 유효한 최근 위치 선택·권한 안의 시스템 위치 폴백과 단계별 오류 전달을 수정한다. 안내 메뉴 제외는 유지하며
기능 재활성화나 새 App Store 제출은 하지 않는다. 기존1.2.10 릴리즈 노트6개 항목도 그대로
유효하며, 이를 복구한 기능의 릴리즈 노트로 사용하지 않는다. 새 공개 버전/전달은 검증 후 결정한다.
427개 JS·타입·릴리스·네이티브 검사와 물리 iPhone SDK 엔진4건 검증을 마쳤다.
메뉴/검색 UI 전체 복구는 확인하지 않았으며 NAV-041의 범위·후속 검증 기록을 따른다.

## 2026-10-26 native23 빌드61 심사 재제출

사용자 지시로1.2.10(61)/native23/API1을 선택하고 한국어 새로운 기능452자·6개 항목을
저장했다. 기존 스토어 메타데이터 보존·스크린샷8개·심사 필수 정보 확인 후 review submission
`81e71b33-f110-469f-b2da-85ed61ed79e4`의 WAITING_FOR_REVIEW를 확인했다.
출시 방식은 MANUAL이며 공개 출시·원격 정책·추가 OTA·빌드는 변경하지 않았다.
제외한 안내 메뉴를 제공한다고 표시하지 않는다. 아래 기록은 각 전달 시점의 사실로 보존한다.

## 2026-10-26 native23 TestFlight61 전달 후속

사용자 승인 후 source `08d9d6d`의 production1.2.10(61)/native23/API1을 빌드·업로드했다.
ASC VALID/IN_BETA_TESTING·한국어 테스트 안내·내부 접근을 확인했다. IPA 서명·runtime/
채널·메뉴 HTML·JS 가드·기능 제공 범위와 425개 JS 테스트·네이티브 검사가 통과했다.
기존60번 메뉴 제거에는61번 설치가 필요하다. 내장 JS commitTime은 기존 OTA보다 최신이며
추가 OTA·원격 정책 변경·App Store 심사 재제출·공개 출시는 하지 않았다.
세부 제출 ID·해시는 `docs/app-store-submission.md`를 따른다. 아래 후보 준비 기록은 당시
검증/승인 전의 사실로 보존한다.

## 2026-10-26 안내 메뉴 축소 native23 후보

NAV-039의 사용자 지시에 따라 상세 메뉴는 음량·종료만 제공한다. 경로 편집·목적지 변경·
경유지 편집·주유소 검색·위험 제보·POI 목적지 변경을 닫고, 구 메뉴 이벤트도 JS에서 막는다.
정상 새 안내 시작·현재 안내·새로고침·현 위치 복귀는 유지한다. 네이티브 HTML과 이벤트/
기능 제공 범위가 바뀌므로 브리지를23으로 올리고 앱/runtime1.2.10·API1은 유지한다.
새 후보 바이너리에서 검증해야 하며 기존60번의 버튼 제거는 OTA만으로 전달되지 않는다.
config 릴리스 노트·스토어/제출 문서도 후보와 함께 동기화했다. ASC는 현재 개발자 취소·
MANUAL 상태이며 이번 변경의 푸시·OTA·새 빌드·Apple 제출은 검증/승인 전이다.
이전 native22 전달 기록은 해당 빌드의 사실로 보존한다.

## 2026-10-26 일반 시작 위치 상태 조회 병렬화 후속 OTA

PERF-009는 확인된 세션 계정의 위치 설정 조회를 프로필·약관 복원과 겹친다. 인증·동의·
서비스·최소 버전·OTA 진입 검사는 유지한다. 414개 테스트·타입·릴리스 검사·리뷰와
격리 iOS export의 핵심 앱 소스 대조 후 source `3f6aaa2`를 전달했다.
production/iOS/runtime1.2.10 그룹 `da40cef3-477e-47a7-9abd-2f6855b551c9`,
update `01a17594-175f-7e46-bd9e-f6b5dbd18ef8`의 실제 manifest를 확인했다.
1.2.9는 기존 `01a15e29-a2ca-7a1e-93fe-cfe9a1afefe4`를 유지한다. 기존 시작 회귀 수정의
저위험 후속 전달 범위이며 candidate·보호 검사·native22/API1·원격 정책·App Store 심사는
변경하지 않는다. 로그인 전 지도 표시와 실제 기기 총 시작 시간 개선은 이번에 검증하지 않았다.

## 2026-10-26 일반 시작 중복 세션 복원 OTA

AUTH-009/PERF-008은 getSession과 INITIAL_SESSION의 중복 프로필 복원 때문에 먼저 끝난
응답도 버리고 기다리는 좁은 회귀를 수정한다. source `ebf6e08`의 격리 iOS export·소스 대조와
413개 테스트·타입·릴리스 검사·리뷰를 통과했다. 저위험 회귀의 표준 푸시·OTA까지 진행하는
사용자 공통 지시를 이번 JS 전달에 적용하며 candidate·보호 검사·native22/API1은 유지한다.
production/iOS/runtime1.2.10 그룹 `91ca4f98-ad7c-4352-bdbe-e8e159dcdd0f`,
update `01a17582-fdae-7023-8a59-42cf254d947e`를 발행하고 실제 manifest에서 확인했다.
1.2.9 manifest는 기존 `01a15e29-a2ca-7a1e-93fe-cfe9a1afefe4`를 유지했다.
서비스·최소 버전·OTA·인증·동의 게이트는 생략하지 않는다. 새 빌드·심사 재제출·공개 출시·
원격 정책 변경은 하지 않았으며 사용자가 보고한 일반 시작4~6초의 실제 감소는 재시험 전이다.

## 2026-10-26 1.2.10(60) App Store 심사 제출 완료

사용자가 TestFlight60 확인 후 릴리스 노트 작성과 심사 제출을 명시적으로 요청했다.
source `b6d6b19`의 production **1.2.10(60) / native22 / API1**을 선택했고,
ASC build `de4a587d-56a7-4ce6-b724-a20e41c7f470`의 VALID·비만료 상태를 확인했다.
한국어 릴리스 노트는 `config/release-notes.json` 및 `docs/app-store-listing.md`와 같은
509자·7개 항목이다. 기존 앱 설명·키워드·마케팅/지원 URL·홍보 문구는 운영1.2.9와
일치하게 보존했고, 스크린샷8개와 심사 연락처·데모 계정 필수 항목도 확인했다.
ASC version `14bc99d9-83d0-47ac-aa21-b0cf87786d6d`, review submission
`d4a73d37-5888-48e0-aa62-4f0eb5f1c3d4`의 **WAITING_FOR_REVIEW**를 확인했다.
출시는 **MANUAL**을 유지한다. 심사 제출은 공개 출시를 뜻하지 않으며 원격 최소 버전이나
candidate 정책도 바꾸지 않는다. 실제 기기에서 재안내 오류가 완전히 해소됐는지는 확인 전이다.

60번은 EAS submission `01df787b-3036-4ca8-a6fb-81b1df2cd170` FINISHED,
TestFlight IN_BETA_TESTING과 사용자 설치 가능 확인을 마쳤다. 408개 JS 테스트·타입·릴리스
검사 및 네이티브 위치 선택 회귀 검사가 통과했다. IPA의 서명·runtime·production 채널과
Clipboard 모듈을 확인했고 SHA256은
`a56a6aef63b291db52581b7051d8ff813cf72ab258f4067ce6fb78745208f357`이다.
기존 Sentry 업로드 인증 누락으로60번 심볼/소스맵은 비공개 보관해 별도 후속으로 추적한다.

## 2026-10-26 안내 편집 후 재안내 위치 확인 수정 후보

NAV-038은 안내 편집·재안내가 SDK 위치 원본 하나만 보던 좁은 회귀를 수정한다.
기존 신뢰도/10초 조건을 통과한 안내·최근·마지막 유효 위치 중 최신 값을 사용한다.
추천 경로 기본값 NAV-037도 포함한다. 앱/runtime1.2.10·native22/API1·기존 JS 호출/응답 계약과
권한·네이티브/빌드 설정·의존성·서버는 유지한다. 새 네이티브 API나 기능 탐지는 추가하지 않는다.
실제 재안내 handler의 대역 위치 검사에서 수정 전3건 실패를 재현했다. 실제 기기에서 같은
원인이었는지는 확인 전이며 SDK 경로 적용 전체는 TestFlight 재시험 대상이다.
이 내부 구현 수정은 새 바이너리가 필요하다. 검증 후 기존 빌드 필요 시 진행 지시와
저위험 회귀 표준 전달 범위에서 새 production iOS 빌드·TestFlight를 진행한다.
App Store 심사 제출·공개 출시는 포함하지 않는다.

## 2026-10-26 안내 편집 미리보기 추천 기본값 OTA

NAV-037은 기존 안내의 큰길 우선 등 snapshot.priority를 편집 미리보기에 강제 복원하던
JS 효과를 제거한다. 추천0부터 비교하며 사용자 재선택·취소 시 원 안내 복원은 유지한다.
source `727a5ff6281eaae1de7c1416f8fc724f7c08675a`의 격리 소스에서
production/iOS/runtime1.2.10 그룹 `48f663dc-c46d-4a57-9553-061a6ee95644`,
update `01a173a1-7599-7629-a758-df92fa21977a`를 발행했다. 실제 manifest의 신규 ID와
1.2.9 기존 ID 유지를 확인했다. 타입·408개 테스트·릴리스 검사·리뷰를 통과했다.
기존 저위험 UI 표준 OTA 범위이며 candidate·native22/API1·버전·서버·의존성은 유지한다.
새 바이너리/Apple 제출은 없다. 별도로 제보된 목적지/경유 편집 후 재안내 오류는 아직 실제
시점·문구 확인 대기이며 이 기본 옵션 변경으로 오류가 해결됐다고 주장하지 않는다.

## 2026-10-25 경로 미리보기 레이아웃 안정화 OTA

NAV-036은 경로 비교 카드의 로딩·성공·실패별 높이 변경을 줄이는 JS 수정이다. 시간·거리와
필요한 경유지 줄을 같은 글꼴 기준으로 예약하며 시간·거리 두 줄로 좁은 화면의 정보 손실을 막는다.
source `6eeb2832a9a0c2af19549ff92954450ff1d072b7`의 격리 소스에서
production/iOS/runtime1.2.10 그룹 `b7fecd12-29f2-4c0b-b2cf-557f2b63b97a`,
update `01a1738e-3f66-7d95-a2ff-e030e7cf378d`를 발행했다. 실제 manifest에서 신규 ID와
1.2.9 기존 ID 유지를 확인했다. 기존 저위험 UI 표준 OTA 범위이며 candidate 보호는 유지한다.
405개 전체 테스트 후 좁은 화면 보완의 최종 타입·관련6개 테스트·릴리스 검사·리뷰를 통과했다.
실제 컴포넌트의 웹 렌더 검사에서320/390/430px 및 큰 글자 조건의 상태 전환 높이를 확인했다.
웹 검사는 네이티브 Yoga/SDK 최종 합성을 직접 검증하지 않는다. 앱/native22/API1·서버·의존성·
경로 조회·지도 핏 계약을 변경하지 않았으며 새 빌드/Apple 제출은 하지 않았다.

## 2026-10-25 장소 기본 정보 전체 행 축소 OTA

사용자가 앞선 간격 축소가 충분하지 않다고 보고해 MAP-056에서 제목·주소 복사·액션·전화·
운영시간의 최소 높이와 액션 위아래 간격을 함께 줄이고 설명/태그를 기본 정보 아래로 옮겼다.
source `72dbf504b2cd1d29c4cb7434053190ef111adf85`의 격리 소스에서 명시 승인된
production/iOS/runtime1.2.10 OTA 그룹 `eea68ddf-71fe-414e-b066-706023075738`,
update `01a17379-a001-7c48-91a6-b8f0d3651794`를 발행했다. 타입·일반 릴리스 검사·
기존 관련 테스트7개·리뷰가 통과했으며 실제 manifest의 신규 ID와1.2.9 기존 ID 유지를 확인했다.
candidate 보호·버전/native22/API1·의존성·서버는 유지했고 새 바이너리/Apple 제출은 없다.
복사 모듈을 포함한59번의 주소 복사는 유지된다. 실제 기기 간격은 사용자 확인 전이다.

## 2026-10-25 장소 상세 간격 후속 OTA

사용자의 명시 OTA 요청으로 제목·주소, 전화·운영시간 사이 여백만 줄였다. source
`f384adf62f331c70759ca765f263d55674b34eec`의 격리 소스에서 production/iOS/runtime1.2.10
그룹 `9dff79e9-afb0-4500-8b8a-8f193280ac68`, update `01a17370-4ccc-7fa2-a304-ee68201c6624`를
발행했다. 실제 manifest의 신규 ID와1.2.9 기존 ID 유지를 확인했다. 타입·일반 릴리스 검사·
기존 관련 테스트7개·리뷰를 통과했다. 후보 보호 정책은 유지하며 명시 승인된 JS 표시 후속으로
전달했다. 버전/native22/API1·의존성·서버는 변경하지 않고 새 빌드/Apple 제출도 하지 않았다.
주소 복사는 모듈을 포함한59번에서 계속 지원한다. 실제 기기 표시는 확인 전이다.

## 2026-10-25 장소 상세·주소 복사 TestFlight59 배포 완료

source `0915481a02f90d201e82656579c2830c19626498`의 격리 소스로 production
**1.2.10(59) / KakaoNavi native22 / API1 + ExpoClipboard57.0.2**를 빌드·업로드했다.
공유 옆 영업 상태를 독립 운영시간 행으로 옮기고 화살표를 문구 옆에 배치했으며 주소15pt와
아이콘 탭 주소 복사를 포함했다. 내 정보 집/회사 직접 편집과 상세 연락처·주유소 표시 후속도 포함한다.
404개 테스트·타입·릴리스 검사·리뷰·CI가 통과했고 iOS Pod/모듈 등록과 IPA의 ClipboardModule·
UIPasteboard 쓰기·JS 복사 코드·앱 버전/runtime/production 채널·App Store 서명을 확인했다.
EAS submission `5d7670c9-4f55-4f7a-b1e2-4a7f243c4369` FINISHED/error null,
ASC build `b69326a0-3f5a-49f8-9b4e-12a0cc15bdbc` VALID/IN_BETA_TESTING,
한국어 테스트 안내 저장·내부 전체 빌드 접근·자동 알림 활성 상태를 확인했다.
IPA SHA256 `c8a9ecf302ba663156e20cf4555de6e0595eb347647ce7869759da809a52c191`.

같은 소스의 production/iOS/runtime1.2.10 OTA 그룹 `f9c1a9c8-301f-4ce8-a414-afd5f1f18c87`,
update `01a17360-c12c-78d1-8675-77a8dcb8218c`를 발행해 이전 JS로 되돌아가지 않게 맞췄다.
실제 manifest의 신규 ID와1.2.9 기존 ID 유지를 확인했다.58번은 표시만 갱신되고 복사 모듈이
없어 복사 아이콘을 숨기는 폴백을 유지한다. 복사는59번 설치 후 확인한다.
기존 Sentry 업로드 인증 누락으로59번 심볼/소스맵은 비공개 보관했고 별도 후속으로 추적한다.
무관한 로컬 자료는 제외했으며 서버·DB·원격 정책 변경, App Store 심사 제출·공개 출시는 하지 않았다.
실기기 화면·주소 붙여넣기는 사용자 확인 전이다.

## 2026-10-25 장소 상세·주소 복사 새 TestFlight 준비

사용자가 주소 복사를 위한 새 바이너리 빌드를 승인했다. 내 정보 집/회사 직접 편집,
공유 행에서 분리한 영업 상태·마감 시각/주간 운영시간 펼침, 주소15pt·원터치 복사를 포함한다.
SDK57용 ExpoClipboard57.0.2를 추가하며 앱/runtime1.2.10·KakaoNavi native22/API1을 유지한다.
58번은 모듈이 없어 복사 아이콘을 숨기는 폴백을 유지한다. 네이티브 모듈 유무로 탐지하므로
기존58번에 새 모듈을 요구하는 JS 호출은 하지 않는다. 권한·DB·서버·원격 정책은 바꾸지 않는다.
검증·리뷰 후 격리한 소스로 빌드하고 IPA 모듈/서명/runtime과 Apple TestFlight 처리를 확인한다.
App Store 심사 제출이나 공개 출시는 이번 범위에 포함하지 않는다.

## 2026-10-25 MAP-052/053 장소 상세·내 정보 후속 OTA

내 정보에서 집/회사 직접 편집·설정 메뉴에서 제거, 영업 상태 옆 주간 시간표 펼침, 카드 없는
전화/운영시간과 주소 거리 제거는 JS 변경이다. production/iOS/runtime1.2.10 UI 후속 OTA로
준비하며 native22/API1과 후보 보호 정책을 유지한다. 주소 복사는 선택적 ExpoClipboard
존재 여부로 판단하므로58번에서 새 네이티브 API 호출/import 오류가 생기지 않는다.58번에는
복사 아이콘을 표시하지 않고 주소 선택만 지원하며, 실제 원터치 복사는 모듈을 포함한 새
바이너리가 필요하다. 새 의존성/바이너리 배포는 구현·검증 후 사용자 승인 범위로 진행한다.


2026-10-25 UI OTA 발행 완료: source `f657324`, production/iOS/runtime1.2.10 그룹
`965d3cce-0bee-41f4-a1c3-c9b3bc0e6af9`, update `01a1734c-661c-72d5-9d20-a90efb41d4bf`.
실제 manifest의1.2.10 신규 ID와1.2.9 기존 `01a15e29-a2ca-7a1e-93fe-cfe9a1afefe4` 유지를
대조했다. 타입·403개 테스트·일반 릴리스 검사·iOS export·리뷰를 통과했다. 후보 정책은
유지한 표시 후속 OTA 예외이며 새 서버/네이티브/권한/의존성/심사·공개 출시 변경은 없다.
원터치 주소 복사는58번에 없는 네이티브 모듈이 필요해 이번 OTA에서는 활성화되지 않는다.
주소 선택은 가능하며 네이티브 복사 모듈 준비·검증 후 새 바이너리 전달 승인을 받는다.
실기기 수신·터치는 사용자 확인 전이다.

## 2026-10-25 SEARCH-017 표시 후속 OTA

최근 검색 즐겨찾기 아이콘·이름 옆 중복 별 문자 제거(SEARCH-017), 상세의 집/회사 설정 버튼을 제거하는
MAP-051은 JS 표시 변경이다. 사용자 요청과
저위험 UI 표준 배포 범위로 production/iOS/runtime1.2.10에 전달하며 앱/native22/API1과
candidate 정책을 유지한다. 후보 OTA 보호는 계속 차단하는 것을 확인하고 이번 표시 수정만
기존 TestFlight 후속 예외로 발행한다. native22 기능을 구 바이너리에 새로 추가하지 않는다.
발행 후 실제 manifest의 runtime1.2.10 신규 ID와1.2.9 기존 ID 유지를 대조한다.


2026-10-25 발행 완료: source `1232ccb`의 격리 소스에서 production/iOS/runtime1.2.10 OTA
그룹 `cf712523-02fe-402a-bbed-974b1c76825c`, update `01a1732c-e23f-7217-bcc2-ede95ab79a31`를
발행했다. 실제 manifest가1.2.10에 신규 ID를 반환하고1.2.9에는 기존
`01a15e29-a2ca-7a1e-93fe-cfe9a1afefe4`를 그대로 반환하는 것을 대조했다. 타입·392개 테스트·
일반 릴리스 검사·iOS export·리뷰를 통과했다. 후보 보호 검사는 예상대로 차단하며 정책은
변경하지 않은 표시 후속 예외다. 새 바이너리·서버·DB·권한·의존성·심사/공개 출시 변경은 없다.
기기 수신·실제 터치는 사용자 확인 전이다. 완전 종료 후 실행해 다운로드하고 다음 실행에 적용한다.

## 2026-10-25 1.2.10 / native22 TestFlight58 배포 완료

검색어와 일치하는 저장 장소 보완·즐겨찾기/등록 장소 우선순위·집/회사/별 아이콘·즐겨찾기
바로가기 활성 표시와 원본 조회부터 60분 유가 캐시(빈 결과5분·부분 실패 최대1분)를 반영했다.
앱/runtime1.2.10/native22/API1, source `ad387ff`. 현재 TestFlight **1.2.10(58)**에서 확인한다.
푸시·gas-stations version13 ACTIVE/JWT 유지·정밀/일반/상세 HTTP200 및 원본 만료 유지 확인을 완료했다.
390개 테스트·타입·Functions lint/타입·릴리스 검사·native 세션 failures=0·Release 시뮬레이터·CI를 통과했다.
production IPA의58번/runtime/채널·HTML 일치·native/JS 기능·App Store 서명을 확인했다.
EAS submission `d698eb3e-509e-4107-98ec-df252caac3a5` FINISHED/error null,
ASC build `7e8c1fc5-6361-4eb7-835a-39a0df5af423` VALID/IN_BETA_TESTING·한국어 안내 저장·내부 전체 빌드 접근을 확인했다.
IPA SHA256 `0d4b7a5fdd88bd6240f75d2c5b5bd074bfbad4f3fd01c6af6084a8628a77ad8f`.
실기기 전체 흐름은58번에서 검증하며 Sentry 심볼은 기존 업로드 인증 누락으로 비공개 보관했다.
격리 worktree·환경 사본·EAS 작업·추출 IPA·임시 archive/민감 작업 로그는 정리했다.
무관한 로컬 자료는 제외했고 OTA·App Store 심사 제출·공개 출시는 하지 않았다.

## 2026-10-25 1.2.10 / native22 유가 캐시·검색 후속 후보

NAV-035/MAP-050의 원본 유가 만료 전달과 SEARCH-016의 저장 후보 보완·우선순위·개인
아이콘·바로가기 활성 표시를 준비한다. 앱/runtime1.2.10/native22/API1이다. 서버의 선택적
fetchedAt/expiresAt/serverTime은 구 클라이언트가 무시할 수 있고 구 서버 응답은 3분 폴백이다.
guide_gas_cache_expiry를 보고하는 새 바이너리가 안내 캐시 절대 만료를 처리한다.
타입·390개 자동 테스트·Functions lint/타입·릴리스 정합성 검사, native 세션 failures=0 및
iOS Release 시뮬레이터 빌드를 통과했고 리뷰 지적을 해소했다. 실제 기기 반영/검증은 남는다.
DB·의존성·권한·원격 정책은 변경하지 않는다. 아직 서버 배포·푸시·OTA·빌드/Apple 업로드는
하지 않았으며 57번은 native21이다. 검증·커밋 후 사용자 배포 승인을 받아 서버 먼저 전달한다.

## 2026-10-25 1.2.10 / native 21 검색·방문 기록 수정 후보

NAV-034의 출발지/최근 위치 폴백·최대 30km 단계별 주유소 조회·진행/부분 실패 표시·
거리/가격 정렬과 RIDE-005의 안내 유지 중 도착 기록 이벤트를 추가한다. 기능 탐지
`guide_gas_search_expansion`, `guide_arrival_record`를 보고하는 새 바이너리가 필요하다.
구 native20에는 진행 패킷을 보내지 않으며 기존 5km 응답 계약을 유지한다.
앱/runtime 1.2.10, native21/API1 후보다. gas-stations 함수에 안내용 정밀 중심 캐시 옵션/
응답 확인을 하위 호환으로 추가하며 서버 배포를 먼저 해야 한다. DB 스키마·의존성·권한·원격 정책은 변경하지 않는다. SEARCH-015의 즐겨찾기 우선 검색/지도 지점 선택과 함께 준비한다.
사용자 승인 후 source `b6c82c6`을 푸시하고 gas-stations version12 정밀 캐시를 배포했다.
production **1.2.10(57)** 빌드의 IPA·서명·runtime/채널·기능 포함과 ASC VALID/IN_BETA_TESTING,
한국어 테스트 안내/내부 접근을 확인했다. 56번에는 미반영이며 실기기 검증은 57번에서 진행한다.
Sentry 기존 업로드 인증 누락으로 심볼은 비공개 보관했다. OTA·심사/공개 출시는 하지 않았다.

## 2026-10-25 1.2.10 / native 20 메뉴 주유소 검색 전용 UI·캐시

사용자 요청으로 안내 지도 가격 마커/전용 지도 리스너와 지도용 자동 조회를 제거한다.
메뉴 검색은 앱 소유 overFullScreen 시트·불투명 브랜드 배경·직접 그린 헤더/유종 버튼으로
전환한다. 시스템 pageSheet/navigation bar를 사용하지 않는다. 목적지·경유 미리보기 연결은 유지한다.
일반/고급휘발유 결과를 안내 세션 메모리에서 최대 180초/검색 위치 1km 미만 재사용한다.
다시 열기/유종 복귀는 유효한 결과를 바로 표시하고 직접 새로고침 중에도 기존 유효 목록을 유지한다.
GPS 유실·비활성·동의 변경에 따른 안내 종료·새 목적지 적용/종료 때 캐시를 폐기한다.
앱/runtime 1.2.10, native 20/API 1 수정은 새 바이너리 **1.2.10(56)**에 반영했다. 55번에는 미반영이다.
source `27e7d52` production IPA 검증·제출 후 ASC VALID/IN_BETA_TESTING과 한국어 안내를 확인했다.
실기기 사용감은 56번에서 확인하며 Git 푸시·OTA·심사/공개 출시는 하지 않았다.
서버/DB/의존성/권한·JS wire API·원격 정책 변경은 없다.

## 2026-10-25 1.2.10 / native 19 하단 목적지 폴백·주유소 마커 표시 수정

도로명→동 주소 순서를 유지하고 둘 다 없으면 하단은 목적지와 목적지 아이콘만 표시한다.
주소가 있을 때만 5초 교대하며 한 줄·말줄임과 실제 GPS/주소 신선도 정책은 유지한다.
KNSDK 안내 기본 줌 배율 1에서 기존 마커 노출 범위 10~25가 미노출을 만드는 것을 실제 SDK
지도 캡처로 재현해 공개 SDK 배율 범위 0.1~9999로 수정했다. 조회/좌표/리스너 정책은 유지한다.
앱/runtime 1.2.10, native 19/API 1 수정은 새 바이너리 **1.2.10(55)**에 반영했다. 기존 54번에는 미반영이다.
source `0ffc42f` 로컬 production 빌드·IPA 검증·제출 후 ASC VALID/IN_BETA_TESTING과 한국어 안내를 확인했다.
실기기 전체 흐름은 55번에서 재시험하며 Git 푸시·OTA·심사/공개 출시는 하지 않았다.
새 서버·권한·SDK 의존성·JS wire API·원격 정책 변경은 없다.

## 2026-10-25 1.2.10 / native 18 주유소 GPS 대기 회귀 수정

53번 피드백의 `GPS 수신 후 새로고침해 주세요`를 조사했다. 실제 presenter 위치 콜백에서
유효하고 10초 이내인 GPS도 posTrust가 없으면 주유소 조회에 전달되지 않는 조건을 재현했다.
주유소 조회는 valid·유한 좌표·10초 신선도로 검사하고 경로 변경/복귀의 posTrust 조건은 유지한다.
수동 조회와 5초 점검 때 기존 SDK origin/recent/lastValid 중 최신 유효 위치를 확인한다.
새 위치 수신자·권한·JS wire API·서버/원격 정책은 추가하지 않는다. 앱/runtime 1.2.10,
native 18/API 1 회귀 수정은 새 바이너리 **1.2.10 (54)**에 반영했다. 기존 53번에는 미반영이다.
source `0f766ed` 로컬 production IPA 검증·제출 후 ASC VALID/IN_BETA_TESTING과 ko 안내를 확인했다.
실기기 가격 마커 표시는 재시험이 남았으며 Git 푸시·OTA·심사/공개 출시는 하지 않았다.

## 2026-10-25 1.2.10 (53) / native 17 TestFlight 배포 완료

source `44e4128`의 격리 소스로 production **1.2.10 (53) / native 17 / API 1**을 로컬 EAS로
빌드했다. 주유소 검색·일반/고급휘발유 가격 마커·선택 시트와 목적지/경유 미리보기 연결,
전용 위험 제보 시트·목록+연필 경유지 아이콘을 포함한다. 버전/runtime/production 채널,
실제 HTML 원본 일치·JS/native 기능 포함과 App Store 서명/codesign deep/strict를 확인했다.
IPA SHA-256은 `118e46c53ef3346405b2401c1e1674a426e1703cc0e3e6e88a134734b11cb2e2`다.

동일 IPA의 EAS submission `d500c438-6cc8-4625-9ded-d584f3520b93`은 FINISHED/error null이다.
ASC build `3bddbc92-7262-4e0e-b4e4-9b92df0f35ea`의 **VALID / IN_BETA_TESTING**과 내부 그룹
전체 빌드 접근·한국어 테스트 안내 저장을 확인했다. 기존 등록 API 키를 메모리에서 재사용했고
새 키/권한·브라우저 로그인 없이 검증했다. 초기 격리 디렉터리의 node_modules 누락은 빌드 번호
증가 전에 수정했으며 실제 빌드는 53번 한 번이다.

353개 테스트·타입·릴리스 검사·리뷰와 실제 UIKit/SDK 마커 객체의 native 세션 검사를 통과했다.
전체 Release 시뮬레이터 빌드도 성공했다. 검색 행 선택→상세 전환·GPS 만료/복구·시트가 열린
안내 종료의 root까지 dismiss를 확인했으며 실주행 지도 합성/탭·가격 제공 범위는 53번에서 확인한다.
Sentry 심볼 업로드는 기존 인증 누락으로 미완료이며 dSYM ZIP·맵·번들·Xcode 로그를 비공개로
보관했다. 해당 빌드 프로세스에만 SENTRY_ALLOW_FAILURE를 사용했고 오류 수집 코드는 유지한다.
임시 서명 작업 디렉터리·환경 사본·인코딩된 작업 로그는 정리하고 키체인 cleanup도 확인했다.
무관한 미커밋 자료는 제외했으며 Git 푸시·App Store 심사/공개 출시·OTA·원격 정책 변경은 하지 않았다.

## 2026-10-25 1.2.10 / native 17 주유소 가격 마커·검색 TestFlight 승인

사용자가 전용 위험 제보 시트·경유지 아이콘 개선에 이어 길안내 주유소 검색과 가격 마커,
앱 소유 선택 시트 구현·새 production 빌드·TestFlight 업로드를 승인했다.
현재 위치 주변 5km의 오피넷 일반/고급휘발유 가격을 공유하고, 목적지/경유 변경은 미리보기에서
확인한다. 코스 안내는 경유 추가를 막고 목적지 변경 시 코스 경유를 제거한다.
앱/runtime 1.2.10, native 17/API 1. 기존 52번에는 미반영이며 새 바이너리로 전달한다.
Git 푸시·App Store 심사/공개 출시·OTA·서버/원격 정책 변경은 포함하지 않는다.

## 2026-10-25 1.2.10 / native 16 전용 위험 제보 시트 후보

길안내의 시스템 action sheet를 브랜드 카드형 위험 유형 선택 시트로 교체한다.
취소·바깥 탭·헤더 아래 스와이프·접근성 닫기를 지원하고 결과는 하단 토스트로 알린다.
버튼을 누른 시점의 GPS를 사용하며 중복 탭, 안내 종료·위치 이용 중지 후 저장을 막는다.
앱/runtime 1.2.10, native 16/API 1 로컬 후보로 새 바이너리가 필요하다.
기존 TestFlight 52번(native15)에는 미반영이다. 푸시·TestFlight 업로드·OTA는 하지 않는다.

2026-10-24 native 15 TestFlight 완료: source `32ac8d1`의 **1.2.10 (52) / native 15 / API 1**
로컬 production 빌드·업로드를 완료했다. EAS 클라우드 월간 한도로 50번이 거절되고 로컬
도구 의존성 오류로 51번이 중단돼, 관리 서명 자격 증명과 로컬 Xcode27로 52번을 생성했다.
IPA의 버전·runtime·production·HTML 원본과 App Store 서명/codesign deep/strict를 확인했다.
EAS submission `15abf93a-d927-4615-a8b3-e0031f045ee5` FINISHED, ASC build
`c917f291-27b1-4981-8b39-23a46feecc0d` VALID / IN_BETA_TESTING과 한국어 테스트 안내 저장을
확인했다. Sentry 심볼 업로드는 로컬 인증 부재로 미완료이며 재업로드 자료를 비공개로 보관했다.
Git 푸시·심사 제출·공개 출시·OTA·원격 정책 변경은 하지 않았다.

2026-10-24 native 15 빌드 승인: 사용자가 `defae42`의 새 production iOS 빌드·TestFlight
업로드를 승인했다. 앱/runtime 1.2.10/native 15/API 1을 유지하고 remote 빌드 번호만 올린다.
미커밋 자료를 제외한 격리 소스로 빌드하고 산출물·Apple 내부 테스트 상태를 대조한다.
아래 미빌드 기록은 당시 범위이며 이 후속 승인을 따른다. Git 푸시·심사 제출·공개 출시·OTA는 하지 않는다.

2026-10-24 NAV-027 후속: **1.2.10 / native 15 / API 1** 로컬 후보다.
경로 카드 여백과 복귀/메뉴 아이콘을 다듬고 음소거 버튼을 0%↔100% 전환으로 바꾼다.
내장 HTML과 native 복귀 버튼 공간이 바뀌므로 새 바이너리가 필요하다. runtime/candidate/API·
원격 정책은 유지하며 기존 49번에는 미반영이다. 푸시·빌드·업로드는 하지 않는다.

2026-10-24 native 14 TestFlight 완료: source `9e87915`의 **1.2.10 (49) / native 14 / API 1**
빌드·업로드를 완료했다. EAS build `87a5735e-b038-420d-a868-1c350ba754ef`, submission
`9359df6d-5287-404b-9640-c51dcb1bf3ac`은 FINISHED다. 실제 IPA의 버전·runtime·production
채널·HTML 원본과 새 native selector를 대조했다. ASC build
`ca493c0c-bd3e-457c-b2dc-119580898f92`은 VALID / IN_BETA_TESTING이며 한국어 테스트
안내도 저장했다. 미커밋 자료는 제외했고 심사 제출·공개 출시·OTA·원격 정책 변경은 하지 않았다.

2026-10-24 native 14 배포 승인: 사용자가 `1a10854`·`ae7cf1c` 푸시와 새 production iOS
빌드·TestFlight 업로드를 승인했다. 앱/runtime 1.2.10/native 14/API 1을 유지하고 remote
빌드 번호만 증가시킨다. 미커밋 자료를 제외한 소스로 산출물·Apple 내부 테스트 상태를 확인한다.
아래 미배포 기록은 당시 범위이며 이 후속 승인을 따른다. 심사 제출·공개 출시·OTA는 하지 않는다.

2026-10-24 NAV-026 후속: **1.2.10 / native 14 / API 1** 로컬 후보다.
브랜드 카드 색 하단·새로고침 요청 토스트·SDK 동 주소 폴백을 추가한다. 공개 KNSDK의
reverseGeocodeWithPos를 사용하고 새 위치 수신자를 추가하지 않는다. 주소는 메모리에서만
제한적으로 재사용한다. runtime/candidate/API·원격 정책은 유지하며 새 바이너리가 필요하다.
기존 48번에는 미반영이고 푸시·새 빌드·TestFlight 업로드는 하지 않았다.

2026-10-24 NAV-025 후속: **1.2.10 / native 13 / API 1** 로컬 후보다.
현재 위치 이름 누락/만료 표시와 메뉴의 화면 바닥 배치를 보완한다. 이름 보존은 최대 10초이고
재안내의 엄격한 GPS 조건은 유지한다. WK 내부 safe area와 native 배치가 바뀌므로 새 빌드가
필요하다. 기존 TestFlight 48번은 native 12이며 이번 변경의 외부 푸시·빌드·업로드는 하지 않는다.
candidate/runtime/최소 실행 버전·원격 정책은 유지한다.

2026-10-24 TestFlight 후속: source `cd90af2`의 production **1.2.10 (48) / native 12 / API 1**
배포를 완료했다. EAS build `6225b163-99c9-4cca-bd68-bf74b69f9be7`, submission
`d532d667-3a0c-4e96-9362-d9dd06656a77`은 FINISHED다. 실제 IPA의 버전·runtime·production
채널·HTML 원본과 네이티브 callback 포함을 확인했다. ASC build
`26017724-2413-4dc2-af33-8c27dde2e846`은 VALID / IN_BETA_TESTING이고 한국어 테스트 안내도
저장했다. 공개 출시·심사 제출·OTA·원격 정책 변경은 하지 않았다. 아래 로컬 전용 기록은
당시 범위이며 이번 사용자 승인과 업로드 결과로 후속한다.

2026-10-24 사용자 후속 승인: 최신 main 푸시와 **production 1.2.10 / native 12 / API 1**
새 바이너리·TestFlight 업로드를 진행한다. 위 UI 변경은 네이티브가 필요해 OTA로 보내지 않는다.
미커밋 자료를 제외한 확정 커밋의 격리 작업 디렉터리에서 원격 autoIncrement 빌드를 만들고,
실제 산출물·build ID·Apple 처리 상태를 대조한다. candidate/최소 버전/원격 정책은 유지한다.
이번 승인은 TestFlight 테스트까지이며 App Store 심사 제출·공개 출시는 포함하지 않는다.

2026-10-24 NAV-024 후속: **1.2.10 / native 12 / API 1** 후보.
지도 팬은 화면 DriveTouch와 별개 map-state callback이므로 우리 하위 클래스에서 ABI 확인 후
해당 수신 경계를 관찰한다. 메뉴는 미리 로드한 별도 WK 뷰를 native 시트로 애니메이션하고
footer 문서/프레임은 유지한다. 경로 카드 peek·중복 로딩 제거·위치 대비/아이콘도 개선한다.
사용자 지시에 따라 시뮬레이터 검증하며 이번에는 iPhone 재설치·외부 배포를 하지 않는다.

2026-10-24 NAV-023 후속: **1.2.10 / native 11 / API 1** 로컬 후보다.
목적지 변경 최초 취소는 기존 안내로 복귀하며, 하단을 남은시간/거리와 큰 아이콘·글자로 바꾼다.
지도 이동 컨트롤 3개를 인스턴스 한정으로 숨기고 하단 위 웹 현재 위치로 버튼에서 SDK 원래
UIButton target/action을 재사용한다. 구조/이벤트가 확인되지 않으면 native 컨트롤을 보존한다.
미출시 candidate·API·runtime은 유지하고 기존 로컬 설치만 수행한다. 외부 배포는 하지 않는다.

2026-10-24 NAV-022 후속: 사용자 실기기 피드백으로 미출시 **1.2.10 / native 10 / API 1** 후보를 만든다.
경로 비교 가로 스와이프·하단 띄움·위치/목적지 교대·즉시 음소거와 GPS 없는 편집 진입을 개선한다.
`GuidePreviewSnapshot.start`는 위치가 없으면 null이며 JS에서 새 위치 확보 전 경로 적용을 막는다.
기존 위치 권한·재안내 fresh GPS 조건과 코스 경유 고정 정책을 유지한다.
GPS SDK 경고는 공개 커스텀 API가 없어 유지한다. 로컬 기기 설치만 진행하며 푸시·OTA·TestFlight는 하지 않는다.

2026-10-24 NAV-021 후속: 로컬 실기기 확인 후 네이버 공식 도움말의 하단 구성에 맞추는
추가 요청을 받았다. 같은 미출시 **1.2.10** 후보에서 native **9**로 올린다. 번들 HTML과
브랜드 팔레트·68pt 하단/확장 배경 차단이 변경되며 기존 JS method/features·API 1은 유지한다.
사용자는 로컬 실기기 테스트를 승인했고 푸시·OTA·TestFlight·심사는 아직 미승인이다.

2026-10-24 NAV-020 후속: Apple 한국 공개 조회에서 1.2.9의 2026-10-22 출시를 확인했다.
따라서 아래 1.2.9 미출시 후보 기록은 당시 이력으로 보존하고, 다음 후보를 **1.2.10 / native 8 / API 1**로 분리한다.
WKWebView 하단과 세션을 유지하는 미리보기 API는 새 바이너리가 필요하다.
`guide_web_bottom` capability로 새 메뉴 진입을 제한하며 1.2.9에 OTA 단독 반영하지 않는다.
최소 실행 버전·백엔드 정책은 변경하지 않는다. 푸시·새 빌드·TestFlight·심사 제출은 별도 승인 후 진행한다.

2026-10-16 NAV-010 후속: 로컬 소스의 다음 미출시 후보는 **1.2.9 / native 3 / API 1**이다.
현재 공개 바이너리는 1.2.8(38)이며 이 후보의 빌드·설치·제출·공개 배포는 하지 않았다.
길안내 지도 이동 모드의 네이티브 버튼 표시를 수정하므로 runtime을 1.2.9로 분리한다.
JS 메서드·이벤트·features는 같지만 현재 릴리스 검사가 모듈 내부 수정에도 계약 증가를
요구하므로 native 3으로 구분한다. 이전 REL-003의 내부 버그 수정 예외보다 이 검사를
보수적으로 따른다. 원격 최소/권장 버전·운영 상태는 바꾸지 않는다.
`unreleasedCandidateVersion`은 1.2.9이며 이 후보에 OTA를 발행하지 않는다.

같은 날 사용자 승인으로 `a54fbed` main 푸시와 production iOS **1.2.9 (39)** 빌드를 완료했다.
EAS `981f7b3b-fcaf-4415-af80-3d57a32e0452`의 `FINISHED`·소스 커밋과 산출물의 앱 버전·
빌드·runtime·production 채널 및 새 네이티브 selector를 확인했다. 초기 준비 기록의
미빌드 상태는 이 후속으로 대체한다. TestFlight 업로드·실기기 설치·심사/출시는 미실행이며,
후보 표시는 유지한다. 상세 검증 범위는 [NAV-010](navigation.md#nav-010--지도-이동-화면에서는-커스텀-종료위험-제보-버튼을-함께-숨긴다)을 따른다.

`config/release-policy.json`이 코드가 읽는 기준이고 이 문서는 결정과 운영 절차를
보존한다. 버전·브리지·API 계약을 바꿀 때는 코드, 이 문서, 릴리즈 노트와 App Store
제출 문서를 같은 커밋에서 갱신한다. CI가 현재 값의 동기화를 검사한다.

2026-10-11 LOC-001 후속: 현재 1.2.8 **미출시 후보**는 위치 이용 중지·철회용 bridge 2가
필요하다. 내부 build 36과 기존 production 후보 37(소스 1dd2a27)은 bridge 1이며 제출 대상에서
제외한다. 새 마이그레이션 적용·새 네이티브 산출물·중지/철회 실기기 검증 후 허락받아 제출한다.
본 변경은 OTA 단독 배포하지 않으며 iOS bridge<2에서는 새 화면 진입을 닫는다.
이전 API 계약 1은 유지하고 location_privacy RPC는 추가한다. 구버전 방문 쓰기는 새 동의
INSERT 보호 적용 후 차단될 수 있으므로 공개 재개와 구버전 업데이트 안내를 함께 점검한다.
과거 아래 계약 1 기록은 당시 후보 결과이며 이 후속으로 대체된다.

과거 `unreleasedCandidateVersion: 1.2.8`은 아직 공개되지 않은 같은 스토어 버전에서
build number를 올리는 후보 변경만 허용한다. native wire 변경 시 bridge 증가 검사는 유지한다.
2026-10-13 공개 승인·판매 재개를 확인해 이 필드를 null로 바꿨다. 공개된 버전을 후보로 재지정하지 않는다.
OTA 전에는 `npm run check:release -- --ota`를 실행한다. 후보가 표시된 동안은 이 검사가
의도적으로 실패하므로 같은 runtime의 과거 테스트 바이너리에 새 네이티브 JS를 발행하지 않는다.

1.2.8은 Expo 57 **재개 후보**다. 로컬 내부 채널 Release 빌드·설치와 기본 실기기 검증은
완료했고 사용자 승인 후 내부 TestFlight 1.2.8 (36)의 Apple 업로드를 완료했다.
TestFlight 설치/후속 전체 검증과 App Store 심사·production OTA·공개 운영 재개는 아직 별도다.
원격 정책·중단 상태는 변경하지 않았으며 위 최소 버전은 로컬 계약 기록이다.

2026-10-11 제출 준비 후속: 앱 공지·스토어 문서의 1.2.8 릴리스 노트 초안을 동기화했다.
최신 소스의 실기기/TestFlight 검증과 승인된 심사 접근은 아직 필요하다. `preparing`에서
production은 로그인 이전에 막히므로 리뷰어 계정만으로 접근된다고 안내하지 않는다.
검증한 소스를 production으로 별도 빌드하고 profile·채널·버전을 확인한 실제 build ID로
제출한다. `--latest`로 내부 채널 바이너리를 공개 제출본으로 선택하지 않는다. 초안 작성은
빌드·업로드·공개 운영·알림 승인이나 CPU/메모리 개선·프리 웜업 완료를 의미하지 않는다.

같은 날 OPS-007 후속: 별도 심사 접근 코드는 제외하고 고지·운영 준비 후 승인된 정상 진입을
먼저 연다. 완료한 실기기 기능 검증은 유지하며 새 production 산출물의 서명·채널·설치·시작을
짧게 확인한다. 심사 전 active 전환, 빌드·배포·제출 승인은 여전히 별도다.

2026-10-11 후속 승인: 사용자가 최신 내부 빌드·실기기 검증과 통과 후 TestFlight 업로드를
승인했다. 공개 운영·Git 푸시·App Store 심사는 포함하지 않는다. 로컬 검증한 Xcode 27.0
(27A266a)과 같은 안정판을 쓰도록 internal-testflight 프로필의 iOS image를
`macos-tahoe-26.6-xcode-27.0`으로 고정한다. Expo 57의 자동 sdk-57 이미지(Xcode 26.6)나
움직이는 latest 별칭으로 검증 툴체인이 바뀌지 않도록 한다. production 프로필은 이번에
바꾸지 않으며 공개 제출 전 툴체인을 별도로 대조한다.
[공식 이미지 목록](https://docs.expo.dev/build-reference/infrastructure/)

### 2026-10-17 후보 후속

1.2.9(39)는 TestFlight에 업로드됐으나 실제 터치에서 NAV-010 문제가 남았다.
새 로컬 후보는 **1.2.9 / native 4 / API 1**이다. 공개 SDK 안내 바의 실제 hidden 상태와
커스텀 버튼 표시를 연결한다. 기존 상태 콜백만 사용한 native 3을 대체하며 39번 바이너리에는
OTA로 반영할 수 없다. 후보 runtime에 OTA를 발행하지 않고 새 빌드 번호를 사용한다.
장소 카탈로그 revision·외부 ID 억제 RPC는 추가형 API 1이다. 서버를 먼저 배포하고
새 클라이언트를 배포한다. 미배포·오프라인 실패는 기존 탐색을 유지한다.
아직 이 후보의 푸시·서버 마이그레이션·빌드·업로드는 하지 않았다.

### 2026-10-17 배포·TestFlight 후속

사용자 승인으로 `432f01d`까지 푸시하고 추가형 장소 RPC·승인 guard migration 2개와
monitor v6를 운영에 반영했다. 분리된 해당 소스로 production **1.2.9 (40) / native 4**
빌드를 완료했다(EAS `d6ca7f25-290e-470b-a970-69d738a15658`). 산출물의 버전/runtime/
production 채널·신규 observer selector를 대조했다. 제출
`31bcbf63-c3fb-490f-8c28-56723a527822`는 Apple 업로드 성공이며 현재 Apple 처리 단계다.
실제 SDK 제스처는 사용자의 새 TestFlight 검사 전까지 미검증이다. 후보 표시는 유지하고
App Store 심사·공개 출시·권장/최소 버전 변경·OTA는 하지 않았다. 앞선 미실행 상태는
당시 준비 기록이며 이 후속 결과로 대체한다. 자동 감지 Cron도 비활성 상태를 유지한다.

### 2026-10-17 음성 우선권 후보 후속

새 로컬 후보는 **1.2.9 / native 5 / API 1**이다. 안내 음성이 다른 앱 소리에 묻히는
보고에 따라 SDK 음성 시작·종료에 임시 오디오 우선권을 연결한다(NAV-011).
JS wire API는 그대로지만 내부 native 변경에도 계약 증가를 요구하는 검사를 따른다.
현재 업로드한 **1.2.9(40)은 native 4이며 이 음성 수정이 없다**. 후보 표시는 유지하며
OTA로 반영하지 않는다. 새 후보의 푸시·빌드·업로드는 아직 하지 않았다.

### 2026-10-17 음성 우선권 후보 빌드·업로드 후속

사용자 승인으로 `fabc840` main 푸시와 production **1.2.9 (41) / native 5 / API 1**
빌드를 완료했다(EAS `5211689e-8e35-4e7a-98a9-cc2500e9b9ab`, 22:14:43 KST FINISHED).
산출물의 버전/runtime/production 채널·iphoneos 및 실제 오디오 제어 클래스/selector를
확인했고, 제출 `597f22ed-ccf5-4871-abd4-9085d25a2547`의 Apple 업로드 성공을 확인했다.
앞선 native 5 미빌드/미업로드 준비 상태는 이 후속으로 대체한다. Apple 처리 후 TestFlight
41번에서 실제 동시 재생·Bluetooth·전화·종료 복원을 검증해야 한다. 후보 표시는 유지하고
OTA·App Store 심사/공개 출시·원격 최소 버전 변경은 하지 않았다.

## 먼저 확인할 활성 원칙

1. `runtimeVersion`은 `appVersion` 정책을 유지한다. 네이티브 코드·플러그인·권한·
   네이티브 의존성이 바뀌면 앱 버전과 런타임을 함께 올린다.
2. 최신 버전 `N`과 직전 버전 `N-1`을 공식 지원한다. `N-1`은 원칙적으로 90일 또는
   최신 버전 보급률 95%까지 유지한다.
3. 강제 업데이트는 보안, 데이터 손상, API 계약 불일치처럼 구버전을 계속 실행하는
   편이 더 위험할 때만 사용한다. 최신 버전이 나왔다는 이유만으로 최소 버전을 올리지
   않는다.
4. OTA는 네이티브 기능을 앱 버전 문자열로 추측하지 않고 실제 브리지의 `features`를
   확인한다. 없는 기능은 숨기거나 기존 동작으로 폴백하며 앱 전체를 종료하지 않는다.
5. 백엔드는 추가형 변경을 먼저 배포하고 구버전과 신버전을 동시에 받는다. 필드 삭제,
   이름 변경, RPC 인자·응답의 비호환 변경은 기존 계약에서 하지 않고 `*_v2`처럼 새
   경계를 만든다.
6. Sentry·PostHog에는 앱 버전, 빌드 번호, 런타임, OTA ID, 네이티브 브리지와 API 계약
   버전을 함께 남긴다. 수정 이슈는 바로 닫지 않고 새 빌드의 `Pending release`로 관리한
   뒤 48~72시간 재발이 없을 때 해결 처리한다.
7. 런타임별 OTA 동기화 범위는 변경 위험도와 관측된 사용량을 함께 본다. 운영 차단·보안·데이터
   보호 변경은 사용량과 무관하게 도달 가능한 모든 런타임에 배포하고, 문구·스타일 같은 비필수
   변경만 REL-005의 활성 런타임 기준으로 범위를 줄일 수 있다.

## REL-001 — 앱 버전을 OTA 호환성 경계로 사용

- 날짜: 2026-08-23
- 상태: 활성
- 관련 구현: `app.config.js`, `eas.json`, `config/release-policy.json`

### 배경

여러 App Store 바이너리가 동시에 사용되는 동안 새 JS가 구 네이티브 메서드를 호출하면
시작 즉시 충돌할 수 있다. 반대로 네이티브 변경이 없는 수정까지 매번 심사 빌드로 보내면
복구 속도가 느려진다.

### 결정

마케팅 버전과 runtime을 같은 값으로 둔다. 같은 바이너리 안의 JS 변경은 해당 runtime
OTA로 배포하고 네이티브 경계가 바뀌면 새 앱 버전을 만든다. 빌드 번호는 EAS remote
source와 `autoIncrement`로 관리한다. `release/<version>` Git 브랜치나 태그를 남겨 지원
중인 이전 runtime에 긴급 수정만 선택적으로 백포트할 수 있게 한다.

### 검토한 대안과 시행착오

runtime을 고정하면 OTA 도달 범위는 넓지만 네이티브 계약이 다른 바이너리를 구분하지
못한다. fingerprint 정책은 정밀하지만 현재 릴리스 운영에는 계약 변화가 불투명해질 수
있어 도입하지 않는다.

### 영향과 재검토 조건

Expo가 fingerprint 정책을 안정화하고 runtime별 백포트·승격 도구가 현재 방식보다 명확한
운영 이점을 제공하면 다시 검토한다.

## REL-002 — 원격 최소·권장 버전은 읽기 전용 정책으로 관리

- 날짜: 2026-08-23
- 상태: 활성
- 관련 구현: `public.app_compatibility_policy`, `lib/appCompatibility.ts`, `lib/updateCheck.ts`

### 배경

App Store 공개 조회는 최신 버전만 알려 주며 Apple CDN 지연이 있다. 최소 지원 버전이나
긴급 차단 여부를 표현할 수 없고, 출시 뒤 구버전 앱에 운영 결정을 전달할 방법도 없었다.

### 결정

플랫폼별 `latest`, `recommended`, `minimum_supported`와 안내 문구·스토어 URL을 Supabase의
공개 읽기 전용 행으로 제공한다. `anon`·`authenticated`는 `SELECT`만 가능하고 변경은
`service_role`만 한다. 원격 조회는 2.5초 안에 끝나지 않거나 값·순서가 잘못되면 무시한다.
그때는 App Store 조회와 로컬 릴리즈 노트가 계속 동작한다.

현재 iOS 원격 정책은 latest/recommended 1.2.6, minimum 1.2.4다. 1.2.7이 TestFlight에만
있는 동안에는 변경하지 않는다. App Store 승인 후 latest/recommended를 1.2.7로 올리고,
minimum은 구버전 위험과 보급률을 확인한 뒤 별도로 결정한다.

### 영향과 재검토 조건

최소 버전 변경은 사용자 진입을 막는 운영 변경이다. 변경 전 해당 버전의 보안·데이터 위험,
App Store 가용성, Sentry·PostHog 보급률을 기록하고 승인받는다.

### 2026-11-26 Android 업데이트 공지

Android의 시작 공지와 설정의 버전 표시는 `platform = 'android'` 정책의 배포 버전을
사용한다. 정책이 없거나 조회에 실패하면 설치된 버전의 Android 릴리즈 노트는 계속
표시한다. Android 업데이트 화면과 공지의 버튼은 Google Play의 모토맵 페이지로 연결하고,
한 번만 알리기 위한 저장 키는 Android에서 분리한다.

Play에서 같은 사용자 범위에 배포를 확인한 뒤에만 Android 정책의 최신·권장 버전을 올린다.
내부 검증용 번들 업로드나 비공개 테스트만으로 공개 버전을 올리지 않는다. iOS는 기존
원격 정책과 App Store 조회를 사용한다.

## REL-003 — 네이티브 브리지는 기능 계약을 직접 노출

- 날짜: 2026-08-23
- 상태: 활성
- 관련 구현: `modules/kakao-navi/ios/KakaoNaviModule.swift`, `modules/kakao-navi/index.ts`

### 배경

기능 도입 버전을 문서와 JS 조건문에 흩어 두면 OTA 백포트나 새 브리지 추가 때 조건이
서로 달라진다. iOS 전용 모듈의 무조건 로드는 미지원 플랫폼의 앱 시작도 막을 수 있다.

### 결정

네이티브 모듈은 `bridgeVersion`과 `features`를 상수로 노출한다. JS는 optional module로
읽고 미지원 환경에서는 구독을 no-op으로, 실제 안내 요청은 명시적 오류로 처리한다.
상수를 도입하기 전 구 브리지는 이미 검증된 기능 집합만 명시적으로 폴백하고, 새 네이티브
방어 기능은 지원한다고 추측하지 않는다.
기능 추가·삭제 또는 wire 타입 변경 시 `nativeBridgeVersion`을 올리고 CI 검사와 이 문서를
함께 갱신한다.

### 영향과 재검토 조건

단순 네이티브 내부 버그 수정처럼 JS 계약이 동일해도 새 바이너리는 필요하지만 브리지
계약은 올리지 않을 수 있다. JS가 새 메서드·이벤트·상수를 사용하면 반드시 올린다.

## REL-004 — TestFlight 전용 API는 공개 제출 전에 철회할 수 있다

- 날짜: 2026-08-24
- 상태: 활성
- 관련 구현: `supabase/migrations/20260824111321_drop_registered_place_reactions.sql`,
  `config/release-policy.json`

### 배경

1.2.7 TestFlight에서 시험한 등록 장소 좋아요와 인기 순위를 제출 전에 철회했다. App Store 운영
버전 1.2.6은 해당 테이블·RPC를 호출하지 않는데도 일반 공개 구버전 호환을 가정하면 사용하지 않는
API와 데이터를 장기간 유지하게 된다.

### 결정

App Store에 공개된 버전과 지원 대상 OTA가 한 번도 사용하지 않은 TestFlight 전용 API는 같은
후보 버전을 제출하기 전에 클라이언트 호출과 DB 계약을 함께 제거할 수 있다. 이 경우 공개된 API
계약의 호환성을 깨지 않으므로 `apiContractVersion`은 올리지 않는다. TestFlight 설치본에서는 새
OTA가 먼저 적용되도록 한 뒤 제거 마이그레이션을 적용한다.

### 영향과 재검토 조건

공개 버전, 심사 제출본 또는 운영 OTA가 한 번이라도 호출한 API에는 이 예외를 적용하지 않는다.
그때는 추가형 변경과 버전 경계, 구계약 유지 기간을 기존 원칙대로 설계한다.

## REL-005 — 비필수 OTA 백포트는 관측된 활성 런타임에 한정할 수 있다

- 날짜: 2026-08-30
- 상태: 활성
- 관련 구현: `app.config.js`, EAS Update production 채널, PostHog 릴리스 속성

### 배경

앱 버전을 런타임 경계로 사용하므로 동일한 문구·스타일 변경도 출시 런타임마다 별도 OTA가
필요하다. 설치자가 없는 런타임까지 매번 동기화하면 검증과 배포 기록만 늘어나지만, 분석에서
보이지 않는다는 이유만으로 실제 설치자를 0명으로 단정하면 장기간 앱을 열지 않은 이용자가
뒤늦게 실행할 때 오래된 화면을 받게 된다.

### 결정

운영 차단, 보안, 개인정보·위치정보 보호, 데이터 손상 방지, 필수 업데이트 연결처럼 안전 경계를
바꾸는 OTA는 관측 사용량과 무관하게 도달 가능한 모든 런타임에 발행한다. 문구, 간격, 색상 등
서비스 안전과 기능 계약에 영향을 주지 않는 비필수 변경만 다음 기준으로 대상 런타임을 줄인다.

1. 현재 최신 지원 런타임은 항상 포함한다.
2. PostHog `Application Opened`의 `app_version` 또는 `$app_version` 기준 최근 90일 고유 사용자가
   1명 이상인 런타임을 포함한다. 최근 30일 수치와 마지막 관측 시각도 함께 확인한다.
3. 직전 EAS Update의 최근 30일 `uniqueUsers`를 교차 확인한다. 이 값은 해당 업데이트를 받은
   이용자이지 전체 설치자 수가 아니므로 단독으로 0명을 판정하지 않는다.
4. 유효한 버전 속성이 있는 PostHog 최근 90일 사용자가 0명이고 EAS 지표도 0명일 때만 비필수
   백포트를 생략할 수 있다. 데이터가 누락되거나 조회가 실패한 런타임은 0명이 아니라 `미확인`으로
   취급해 포함한다.
5. 조회 날짜, 기간, 버전별 결과, 실제 발행 대상을 같은 배포 기록에 남긴다.

### 영향과 재검토 조건

분석 초기화를 막는 운영 중단 번들에서는 배포 이후 실행을 PostHog로 새로 측정할 수 없다. 따라서
중단 중 판단은 중단 전 PostHog 활동과 EAS Update 적용 지표를 함께 사용한다. 향후 앱 시작 전에
개인정보를 침해하지 않는 익명 배포 상태 지표를 별도로 수집하게 되면 이 기준을 재검토한다.

## REL-006 — 재개 패키지 전환은 지원 조합·네이티브 경계 단위로 준비한다

- 날짜: 2026-10-04
- 상태: 대체됨(REL-007; 2026-10-04 준비 기록 보존)
- 관련 문서: [업그레이드 준비 계획](../package-upgrade-plan.md), [성능 계획](../performance-optimization-plan.md), PERF-002

### 배경

운영 재개 시 패키지 갱신을 먼저 안정화하고 성능 최적화를 진행하기로 했다. 현재 Expo 54에서
목표 후보 57까지의 전환에는 네이버 심벌 patch·KNSDK 동적 framework·수명주기·권한·OTA가
함께 영향을 받는다. npm 최신값을 일괄 설치하거나 다른 네이티브 조합에 같은 runtime을 쓰면
원인 추적·구버전 안전성을 잃는다.

### 결정

1. 지금은 manifest·lock·앱 버전·원격 정책을 바꾸지 않는다. 공식 릴리스·공개 패키지 메타데이터와
   기존 소스·보안 경고를 검토해 후보를 준비하고, 실제 설치·빌드·검증은 이후 별도 합의해 진행한다.
2. Expo/RN/React·Expo 모듈은 SDK 지원 조합으로 단계 전환한다. npm `latest`나 넓은 peer 범위를
   앱 호환성 증거로 쓰지 않는다. 독립 라이브러리·major·SDK 교체와 성능 개선은 별도 논리 단위다.
3. patch와 plugin은 새 상류 구현·생성물을 검토해 옮긴다. patch 실패·peer 충돌을 강제로 무시하거나
   생성된 native 폴더를 무조건 삭제하지 않는다. 직접 수정·untracked 변경은 먼저 보호한다.
4. SDK 중간 단계는 production·OTA로 배포하지 않는다. 구버전 최소 측정은 승인된 기존 바이너리만
   사용하고 불가능하면 미측정으로 남긴다. 다른 네이티브 조합을 담은 설치용 비교 빌드가 필요하면
   별도 앱 버전·runtime·채널 경계를 먼저 승인받는다. SDK가 다른 두 빌드를 같은 1.2.8 runtime으로
   배포하지 않는다.
5. 재개 버전 후보는 1.2.8이지만 현재 계약은 1.2.7 그대로다. 실제 native 전환의 버전·runtime을
   확정할 때 정책·릴리스 노트·제출 문서를 함께 갱신한다. native/API 계약 변경은 별도로 판정한다.
6. 선행 조건 전에는 앱·운영 DB·공급자를 활성화하지 않는다. 내부 검증은 OPS-003을 따르고
   업그레이드·성능 계획을 운영 재개 승인으로 간주하지 않는다. 푸시·빌드/배포는 승인 범위대로 한다.

### 검토한 대안과 영향

- 모든 라이브러리를 latest로 통일하면 Expo의 지원 RN·React·Sentry·저장소 조합과 어긋난다.
- 패키지 갱신과 최적화를 한 commit에 섞으면 좋아지거나 악화된 원인을 분리하기 어렵다.
- 새 SDK가 안 맞는 경우 기존 native SDK로 되돌리는 일은 OTA로 할 수 없다. 공개 전에 호환성·
  보안·릴리스 경계를 검증하고, 목표를 낮춰야 하면 근거와 재개 범위를 다시 승인받는다.
- 목표 SDK·툴체인·공급자·runtime 경계가 바뀌면 이 결정·준비 계획·PERF-002를 함께 갱신한다.

## REL-007 — Expo 57 소스 전환과 배포 승인을 분리

- 날짜: 2026-10-10
- 상태: 활성(소스·설치 착수, 네이티브 검증·운영 복구 대기)
- 대체 대상: REL-006의 준비 전용 범위. 호환성·중간 SDK 비배포 원칙은 유지한다.

### 결정

1. 사용자 승인을 받아 SDK 54 → 55 → 56 → 57 의존성·소스를 단계 검토한다. 최종 후보는
   Expo 57 지원 RN/React 조합이며 RN·React 최신 major를 독립적으로 섞지 않는다.
2. 네이티브 의존성 전환 후보는 앱/runtime 1.2.8로 묶는다. 로컬 계약·릴리스 노트·제출 문서는
   같은 커밋에서 갱신하되 원격 최소/권장 버전과 운영 상태는 바꾸지 않는다.
3. SDK별 정적 검사와 최종 patch 적용 결과를 기록한다. prebuild·Pods·codegen·네이티브 빌드와
   실기기 검증이 남아 있으면 지원 완료·성능 개선 완료로 표현하지 않는다.
4. 운영 복구·푸시·빌드·배포는 매번 승인 범위를 확인한다. internal-testflight 빌드를
   production 심사 빌드로 승격하지 않는다. 공개 preparing과 중단 게이트는 유지한다.
5. iOS 최소 지원 버전 상승(16.4)과 SDK 공급자의 대응 여부는 공개 전 점검한다.
   CPU·메모리 개선 코드는 패키지 전환과 분리하며 PERF-003의 검증 경계를 따른다.

### iOS 27 SDK의 scene 실행 경계

- 사용자 승인으로 Xcode 27 안정판 업데이트를 시작했다. Expo 57.0.27의
  `expo-build-properties.ios.enableSceneSupport`를 켜 iOS 27 SDK의 필수 scene 실행 경로를 사용한다.
- Expo는 scene 이벤트를 기존 AppDelegate의 URL·universal link·수명주기 훅으로 전달한다.
  생성물에서 카카오 URL 처리와 React Native 전달이 유지됨을 확인했다. KNSDK subscriber를
  scene별로 중복 등록하거나 SDK를 미리 초기화하지 않는다.
- JS 메서드·이벤트·상수 계약은 바꾸지 않아 native/API 계약은 1을 유지한다.
  공개 전 후보 1.2.8 안의 네이티브 설정 변경이며 1.2.7 OTA에는 포함하지 않는다.
- prebuild·plist와 소스 회귀 검사만 통과했다. 설치·콜드/웜 링크·로그인·길안내의
  background/foreground 실기기 검증이 끝나기 전에는 지원 완료로 표시하지 않는다.

후속으로 iOS 27 SDK의 Pods·codegen 및 Release 서명 없는 컴파일을 통과했다.
개발용 서명 갱신은 Apple Developer Program License Agreement 동의 요구로 차단됐다.
서명·설치·콜드/웜 링크·SDK 실행 검증은 남아 있으므로 공개 호환성 검증 완료로 표시하지 않는다.

이후 사용자 계약 동의 확인 뒤 개발용 Release 서명 빌드·기기 설치를 통과했다.
설치본은 로컬 1.2.8 build 1 / runtime 1.2.8이며 TestFlight·공개 제출본이 아니다.
중단 안내 표시까지 확인했지만 콜드/웜 링크·로그인·지도·길안내의 활성 기능 회귀는 남아 있다.
단일 중단 화면 CPU 예비 기록을 공개 호환성 검증 완료나 성능 개선 결과로 사용하지 않는다.

### 내부 채널 로컬 빌드

사용자가 내부 채널 빌드·DB·지도 공급자 복구·실기기 검증을 승인했다. 로컬 Release에서는
EAS의 자동 채널 주입이 없으므로 `EAS_BUILD_PROFILE=internal-testflight`를 명시한 설정만
`updates.requestHeaders['expo-channel-name']`을 생성한다. 기본·production 프로필에는 내부
헤더를 넣지 않는다. 생성된 Expo.plist와 서명된 앱에서 다시 확인하며 JS에서 채널을 위조하거나
중단 게이트를 제거하지 않는다. 같은 1.2.8 네이티브 조합의 채널 지정이며 브리지/API 계약은 1이다.
이는 TestFlight 업로드·production 제출·OTA 발행·공개 재개 승인이 아니다.

후속으로 내부 채널 Release 서명·설치 및 사용자 확인에 의한 지도·마커·검색·상세·경로
미리보기·정지 상태 길안내 시작/앱 복귀/종료의 기본 검증을 통과했다. 실제 주행·모든 로그인
수단·콜드/웜 링크·장시간과 전체 릴리스 검증이 남아 있으므로 공개 지원 완료로 표시하지 않는다.

## 릴리스 체크리스트

### 2026-10-11 재개 고지 계약 추가

앱/runtime 1.2.8·native/API 계약 1은 유지한다. 기존 가입 RPC와 8/18 동의는 보존하고
별도 이력과 `accept_legal_documents`·`has_accepted_legal_documents`·`complete_onboarding_v2`를
추가한다. 기존 클라이언트를 깨는 API 교체가 아니다. 현재 1.2.8은 10/11 명시적 동의만
확인하며 이전 계정의 닉네임·사진·기존 기록을 재생성하지 않는다(OPS-009).
production 클라우드 이미지도 검증한 내부 조합과 같은 Xcode 27 이미지로 고정한다.
TestFlight (36)은 내부 채널·이전 소스라 제출하지 않고 새 production ID를 사용한다.

### 2026-10-11 스플래시 생성 회귀 복원

기존 `splash-icon.png` 파일은 바뀌지 않았지만 Expo 57로 생성한 storyboard에 이전
`expo.splash`의 이미지·검은 배경·전체 화면 contain이 반영되지 않았다. 사용자 요청으로
`expo-splash-screen` 플러그인을 명시하고 iOS `enableFullScreenImage_legacy`를 켜 기존
디자인을 복원한다. 새 이미지·앱 아이콘으로 대체하거나 JS 진입 화면을 추가하지 않는다.

공개 전 1.2.8 후보의 네이티브 생성 설정 수정이다. 앱/runtime 1.2.8과 native/API 계약 1은
유지하며 OTA로만 복원됐다고 표시하지 않는다. 생성 storyboard·원본 자산·서명 Release의
콜드 실행을 확인한다. 플러그인의 legacy 옵션은 향후 제거될 수 있으므로 Expo 업그레이드마다
기존 디자인과 실제 생성물을 비교하고, 대체 방식이 필요하면 디자인 유지 조건으로 검토한다.
[Expo 스플래시 설정 안내](https://docs.expo.dev/versions/latest/sdk/splash-screen/)

같은 날 실기기 후속: 원본 스플래시 직후 별도 화면이 보인다는 사용자 확인으로 복원 미완료를
발견했다. 네이티브 생성물은 맞았지만 `ServiceLoadingScreen`이 운영 상태 조회와 lazy 로딩
동안 앱 아이콘·별도 문구·스피너를 그렸다. 해당 대기 화면도 동일 원본·검은 배경·전체 화면
contain으로 이어지게 수정한다. SafeArea 안의 72px 아이콘으로 대체하지 않고 운영 상태/OTA
검사·실패 폐쇄·모듈 초기화 경계는 그대로 둔다. 네이티브 파일 비교만으로 시작 UX 완료를
판정하지 않으며 설치 후 콜드 실행의 연속 화면을 다시 확인한다.

후속 사용자 확인으로 별도 화면 전환은 해소됐지만 원본이 지나치게 짧게 보이는 문제를 확인했다.
최초 루트 마운트의 단조 시계를 기준으로 최소 500ms를 확보하고 iOS 네이티브 스플래시를
180ms cross-dissolve로 숨긴다. 이는 OS 실행부터 정확히 500ms라는 의미가 아니며, JS가
시작되기 전의 로딩 시간은 별도다. 운영 상태 조회와 기존 화면 준비는 이 시간과 병행한다.

- 활성 화면은 기존 lazy import·폰트·기본 루트 레이아웃이 준비됐을 때, 중단/재시도/업데이트
  안내는 해당 레이아웃이 준비됐을 때 숨긴다. 모든 지도 타일·서버 데이터 완료를 기다리지 않는다.
- 준비에 이미 500ms 이상 걸렸으면 추가로 500ms를 더 지연시키지 않는다. 웜 복귀·재시도마다
  스플래시를 다시 띄우지 않으며 effect 정리 시 예약을 취소한다. 루트 오류 경계로 전환할 때는
  네이티브 스플래시를 숨겨 오류 안내를 가리지 않는다.
- 운영 게이트·버전/OTA 검사·딥링크 전달은 유지한다. 프리 웜업·SDK 선행 초기화·추가 요청은
  넣지 않는다(PERF-006). 이 변경은 시작 UX 조정이며 CPU·메모리 개선 증거로 사용하지 않는다.
- 로컬 내부 Release 설치·콜드/웜 링크를 다시 확인한 뒤 커밋한다. 푸시·OTA·공개 배포는
  이번 승인 범위 밖이다. 앱/runtime 1.2.8, native/API 계약 1과 원본 이미지 설정은 유지한다.

1. `config/release-policy.json`의 앱·지원·계약 버전을 결정한다.
2. `config/release-notes.json`, App Store 문서, 이 문서의 현재 계약을 함께 갱신한다.
3. 백엔드 변경은 구버전 요청을 먼저 수용하고 직전 버전 최신 OTA와 새 TestFlight 양쪽에서
   인증·검색·즐겨찾기·리뷰·딥링크·푸시를 확인한다.
4. `npm run check:release`, `npm run typecheck`, Edge Function 타입체크를 통과시킨다.
5. TestFlight에서 새 설치와 직전 버전 업데이트, 길안내 시작·백그라운드·복귀·종료를
   확인한다.
6. 위험도가 높은 지도·인증·길안내 OTA는 단계 배포하고 Sentry·PostHog의 버전 태그로
   이상을 확인한다. 문제면 신규 배포를 중단하거나 embedded update로 롤백한다.
7. App Store 승인 후 원격 latest/recommended와 사용자용 공지를 갱신한다. minimum은
   별도 근거와 승인 없이 올리지 않는다.
8. 운영 중단 뒤 재개하는 릴리스는 일반 배포보다 `service-suspension.md`의 **OPS-003**을
   우선한다. 활성 production OTA나 운영 재개 푸시만으로 서비스를 먼저 열지 않는다.
   공개 상태를 닫아둔 채 백엔드·공급자를 복구하고 `internal-testflight` 채널로 내부 검증한다.
   심사·공개 진입 순서는 OPS-007의 후속 결정을 따른다: 고지·운영 준비 → 승인된 정상 진입
   `active` → production 심사 → 승인 후 스토어 배포·재개 알림. 중단된 판매 상태 해제와
   사용자 공지·전체 푸시는 별도 승인과 실제 복구 확인 전 실행하지 않는다.
9. 1.2.8 재개 빌드는 `external-provider-resilience.md`의 필수 체크리스트와 장애 주입 검증을
   통과해야 한다. 네이버 지도, 카카오 검색·길안내, 날씨·미세먼지·유가와 소셜 로그인에서
   무한 로딩, 오류 원문 노출, 실패의 0건 오인과 설정 오류 반복 호출이 남아 있으면 공개하지 않는다.


### 2026-10-18 경로 미리보기 공통 OTA 일회 예외

사용자가 41번 전용 배포 불가와 39·40·41의 공통 수신 범위를 확인한 뒤
`함께 전달해`로 1.2.9 TestFlight 공통 OTA를 명시적으로 승인했다. 이번 배포에 한해
후보 OTA 금지의 예외로 처리하며, `unreleasedCandidateVersion: 1.2.9`와 일반 OTA 차단
검사는 그대로 유지한다. `check:release -- --ota`는 후보 차단으로 예상대로 실패했으며,
성공으로 간주하거나 후보를 공개 완료 상태로 변경하지 않는다.

배포 소스는 `6272a9f`이며 41번 소스 `fabc840` 대비 실행 코드 변경은 경로 미리보기의
상하 UI 실측·SDK 콘텐츠 여백뿐이다. 39번 대비 누적 JS의 장소 동기화는 기존 실패 폴백과
배포된 추가형 RPC를 사용한다. bridge 3·4·5 모두 현재 JS 초기화에 필요한 위치 기능을
포함하며, 의존성·네이티브·설정·채널·runtime 변경은 없다. native 4의 버튼 관찰과 native 5의
음성 우선권은 OTA로 구 빌드에 추가되지 않는다.

대상은 production 채널, iOS, runtime 1.2.9이다. 공개 1.2.8(38)은 다른 runtime이라
대상에서 제외된다. App Store 심사·출시·원격 버전 정책·서버 변경은 포함하지 않는다.


같은 날 22:20 KST 승인 범위의 OTA 발행을 완료했다. 그룹
`62d2a97a-4411-4993-ab8b-bd298c374479`, iOS 업데이트
`01a14f2b-836a-7d14-9b9a-c1f702b722d7`, source
`6272a9f8ce15ac14326bf67d540366b598c73a77`이다. 사용자 미커밋 파일을 제외한 격리 소스로
export하고 production/runtime 1.2.9로 발행했다. 서버 manifest에 실제 1.2.9 요청을 보내
신규 ID 반환을 확인했으며, 1.2.8 요청은 이전 ID `01a1398e-6482-7a3f-9d9e-73e68da34932`를
그대로 반환했다. 코드 타입 검사·272개 테스트·일반 릴리스 검사는 통과했다.
기기에 다운로드·적용됐다는 의미는 아니며 앱 완전 종료/재실행 후 사용자 화면 확인은 남는다.


### 2026-10-20 최신 소스의 새 production 빌드·심사 제출 승인

사용자가 서버 교차 감지 배포와 새 iOS 빌드·릴리스 노트·App Store 심사 제출을 승인했다.
앱/runtime 1.2.9, native 5/API 1과 미출시 후보 표시는 유지한다. 새 build number로
NAV-012 경로 미리보기와 최신 릴리스 노트를 포함하며, OTA나 App Store 자동 출시는
추가하지 않는다. 실제 build ID·Apple 업로드·심사 상태는 완료 후 기록한다.


2026-10-21 제출 후속: 10/20 승인된 production 1.2.9 (42), source `6f8c756`, EAS `a701ba8c-43d8-4661-91e5-5bbf3926c01d`의 산출물 버전/runtime/production 채널을 확인했다. EAS 업로드 대기열은 취소 후 CANCELED를 확인하고 동일 IPA를 Apple에 직접 업로드했다(delivery `44c51758-a2bb-4ebd-a621-48ed3a610614`, 오류 없음). ASC에서 실제 42번 연결·릴리스 노트·기존 심사 접근·수동 출시를 확인하고 00:17 KST 심사 제출, **심사 대기 중**을 확인했다. 공개 출시는 아직 하지 않았으므로 candidate/minimum/runtime/native/API 정책은 유지한다. 상세는 `docs/app-store-submission.md`를 따른다.


### 2026-10-21 고급휘발유 필터의 승인된 TestFlight OTA

사용자가 runtime 1.2.9의 production iOS 빌드 39~42(심사 대기 42 포함)에 고급휘발유
필터 OTA를 적용하도록 명시 승인했다. `6904c434beb72e57076a673912ee76d8cf270428`의
깨끗한 격리 소스에서 iOS만 발행했다. 신규 native/API/DB/권한 변경은 없으며 기존 B034
조회 파라미터를 사용한다. candidate 1.2.9와 최소 버전·브리지 5/API 1은 유지했다.
일반 릴리스 검사는 통과했고 `--ota` 후보 차단은 예상대로 실패했다. 이 작업만 사용자
승인 예외로 처리했으며 검사를 바꾸거나 후보 표시를 해제하지 않았다.

- OTA group: `24d6af09-18d8-4b5c-9b6f-9c1976594029`
- iOS update: `01a15cba-b3f4-7922-963b-02d0f6a0e9a8`
- production/iOS/runtime 1.2.9 manifest: 위 신규 update ID 반환 확인
- production/iOS/runtime 1.2.8 manifest: 발행 전후 `01a1398e-6482-7a3f-9d9e-73e68da34932` 동일

빌드 번호 개별 타깃이 아니라 채널·runtime 타깃이다. 1.2.9 정식 출시 이후 같은 채널의
사용자도 받을 수 있으며 TestFlight 전용 채널을 새로 만든 것은 아니다. 42의 심사 제출
산출물 자체를 교체하거나 새 바이너리를 제출하지 않았다. 실제 설치·화면 확인은 별도이며
앱 완전 종료→실행(다운로드)→다시 종료·실행(적용)으로 확인한다.


2026-10-21 MAP-045 후속: 사용자의 같은 필터 배치 수정 요청을 이어서 반영해 고급휘발유
조건을 카테고리 아래 별도 행으로 옮겼다. 기존 적용 승인의 production/iOS/runtime 1.2.9
범위를 유지했으며 native/API/DB/유가 조회 변경은 없다. source
`94f10ed6ba60f2e37c89510c8f701b359f9a8355`의 격리 소스에서 OTA group
`cdf6e37c-b7e8-4f2f-a4be-a5a4222644fa`, iOS update
`01a15cc1-2da3-78e9-be50-8f3785e07c3f`를 발행했다. manifest 재조회에서 1.2.9 신규 ID와
1.2.8의 기존 `01a1398e-6482-7a3f-9d9e-73e68da34932` 불변을 확인했다.
후보 보호 검사·정책은 그대로이며 실제 설치 화면 확인은 아직 하지 않았다.


2026-10-21 MAP-045 중앙 정렬 후속: 같은 필터의 사용자 배치 피드백을 반영해 중앙에
고급유 필터를 두고 좌우 날씨·즐겨찾기 높이를 복원했다. source
`d5e9e7990458723a1c46643fbd0574a721c33e4d`를 푸시하고 동일 승인 범위의
production/iOS/runtime 1.2.9 OTA group `8bc5a4f4-25cf-4b9f-8e3a-aad6ee38b2d3`,
update `01a15cc5-ecb6-71ca-a6b0-e6dfe4c7b924`를 발행했다. 실제 manifest는 1.2.9에
신규 ID, 1.2.8에는 기존 `01a1398e-6482-7a3f-9d9e-73e68da34932`를 반환했다.
타입·287개 테스트·일반 릴리스 검사와 리뷰를 통과했다. 후보 보호 검사는 유지하며
새 서버·네이티브·권한 변경은 없다. 실제 기기의 배치는 사용자 확인 전이다.


### 2026-10-21 시작 음성·목적지 복귀 native 6 로컬 후보

사용자가 42번 심사 제출을 취소했다고 알리고, 시작 음성의 복원·커스텀 문구와 목적지를
지나쳤을 때 안내 유지·안전운행 UI 전환 차단을 요청했다. 다음 로컬 후보는 **1.2.9 / native 6 /
API 1**이며 앱 버전·candidate는 유지한다. NAV-013/014에 따라 네이티브 내부 동작과
시작 MP3 리소스를 추가했으며 JS 메서드·권한·DB 계약은 바꾸지 않았다. 39~42에는
이 변경이 없고 기존 OTA로 전달하지 않는다. 새 빌드·푸시·업로드·심사 재제출은 아직 미실행이다.
이전 42번 심사 대기 기록은 당시 사실로 보존하며 취소 상태는 사용자 보고 기준이다.


### 2026-10-21 시작 음성·목적지 복귀 43번 TestFlight 업로드

사용자 승인으로 `96ebee364a95833f0d464e422e06fdef1088bb00`을 main에 푸시하고,
격리된 해당 소스에서 production **1.2.9 (43) / native 6 / API 1** 빌드를 완료했다.
EAS build ID는 `d846a4cb-2c5e-44ae-8e29-01f7ad66fbdb`이며 `FINISHED`와 소스 일치를
확인했다. IPA의 앱 버전·빌드 번호·runtime 1.2.9·production 채널, 복귀 처리 클래스와
selector, 시작 MP3의 원본 SHA-256 일치까지 확인했다.

시작 문구는 **“길안내를 시작합니다. 안전한 라이딩 되세요!”**다. 도착 후 목적지 유지와
안전운행 UI 중계 차단·목적지를 지나친 뒤 새 복귀 경로 요청을 포함한다(NAV-013/014).
타입·릴리스 검사, 287개 테스트와 iOS session/audio 검사는 통과했다. 실제 SDK의 도착·
복귀 경로 성공, 위치/오프라인/종료 경합과 음성 청취는 새 빌드에서 확인해야 한다.

EAS submission `c92bec99-c418-4564-bdf6-84f48447573a`의 **Apple App Store Connect 업로드
성공**을 확인했다. 확인 시점에는 Apple 처리 단계이며 TestFlight 표시·설치 완료를 의미하지
않는다. 심사 재제출·공개 출시·OTA·원격 버전 정책 변경은 하지 않았다. candidate 1.2.9는
유지하며 39~42에 이 네이티브 변경이 전달되지 않는다. 앞선 native 6 로컬 후보의 미푸시·
미빌드·미업로드 상태는 이 후속으로 대체한다.


### 2026-10-21 안전운행 화면 차단 native 7 로컬 후보

다음 후보는 **1.2.9 / native 7 / API 1**이다. NAV-015에 따라 도착 콜백만 막는
native 6(43번)을 보완해 SDK 안전운행 렌더 모드의 모든 진입을 거부하고 사후 상태에서는
SDK 화면을 숨긴다. 앱/runtime/candidate/API/권한/DB는 유지하며 새 네이티브 빌드가 필요하다.
아직 이 후보의 푸시·빌드·TestFlight 업로드·심사 제출은 하지 않았다.


### 2026-10-21 안전운행 화면 차단·주유소 선택 44번 업로드

사용자 승인으로 `609fd8a`(NAV-015)와 `5386181`(MAP-046)을 main에 푸시하고,
격리된 source `5386181aae2bfe8e6688b9323b42afc09b6730aa`에서 production
**1.2.9 (44) / native 7 / API 1** 빌드를 완료했다. EAS build
`1f1255d6-4bc6-42b3-a2a1-8d93a4d85c17`의 `FINISHED`·소스 일치를 확인했다.
IPA의 앱 버전·44번·runtime 1.2.9·production 채널, 안전운행 차단 클래스/selector와
도착 복귀 클래스, 시작 MP3 원본 일치, 선택 마커의 JS 속성·강조색 포함을 확인했다.

실제 SDK Safety 모드 렌더 입구를 차단하고, 사후 Safety 상태는 SDK 화면 전체를 숨긴다.
유효 경로가 없으면 목적지를 유지해 재안내·종료 수단을 제공한다. 주유소 마커는 선택한
하나를 크게·노란 테두리로 표시하고 현재 줌을 유지해 지도 중앙으로 이동한다.
타입·릴리스 검사·287개 테스트·실제 SDK 모드 경계 fixture·iOS 오디오 검사와 리뷰를
통과했다. 전체 SDK 초기화/실제 주행/도착 복귀 성공·주유소 비트맵/카메라 실기기 확인은
남아 있다. 43번에는 이번 차단 경계와 주유소 선택 강조가 없다.

EAS submission `bdd63877-33c6-4d43-9151-9b84fb369221`의 **Apple App Store Connect
업로드 성공**을 확인했다. 확인 시점은 Apple 처리 단계이며 TestFlight 표시·설치 완료를
의미하지 않는다. 심사 재제출·공개 출시·OTA·원격 버전 정책 변경은 하지 않았다.
candidate 1.2.9는 유지한다. 앞선 native 7 후보의 미푸시·미빌드·미업로드 상태는 이
후속으로 대체하며 실제 기기 확인은 44번에서 진행한다.


### 2026-10-21 주유소 재검색 하단 배치 45번 업로드

사용자 승인으로 `66b12785e71c18e22bd3fcda802fd66d36eca076`을 main에 푸시하고
격리된 해당 소스에서 production **1.2.9 (45) / native 7 / API 1** 빌드를 완료했다.
EAS build `c072cbf2-a758-4907-92ea-6424af56212d`의 `FINISHED`·소스 일치를 확인했다.
이번 변경은 JS UI이며 사용자가 새 TestFlight 빌드를 요청해 새 번호로 빌드했다.
앱/runtime/native/API 계약은 유지하고 별도 OTA는 발행하지 않았다.

MAP-047에 따라 재검색 버튼을 지도 하단 중앙으로 옮겼다. 문구는 `이 지역 재검색`이며
고정 크기·아이콘 슬롯을 사용하고 검색 중/실패에서도 크기를 유지한다. 주유소 카드·장소
상세·날씨가 열리면 숨긴다. 고급유·날씨·즐겨찾기 버튼의 위치와 검색 동작은 유지한다.
타입·릴리스 검사·287개 테스트와 코드 리뷰를 통과했다. IPA의 1.2.9(45)·runtime1.2.9·
production 채널·새 재검색 문구·기존 안전운행 차단/복귀 클래스·시작 MP3 원본 일치를
확인했다. 실제 지도 합성·작은 화면/큰 글자·로딩/실패·카드 열림/닫힘은 실기기 확인 전이다.

EAS submission `efe9b199-9029-4b91-b444-00a653151325`의 **Apple App Store Connect
업로드 성공**을 확인했다. 확인 시점에는 Apple 처리 중이며 TestFlight 표시·설치 완료를
의미하지 않는다. 심사 재제출·공개 출시·원격 버전 정책 변경은 하지 않았다.
검증은 새 45번에서 진행하며 candidate 1.2.9는 유지한다.

### 2026-10-21 검색·길찾기 개선 TestFlight 공통 OTA 승인

사용자가 SEARCH-013/014·NAV-016의 커밋·푸시 및 TestFlight 전달을 승인했다. 검색 상세
복귀 시 목록·선택 맥락 유지, 경로별 시간·거리·실제 경유지 비교, 길찾기 필드별 검색 초안을
포함한다. 앱/runtime 1.2.9, native 7/API 1, candidate 및 production 채널을 유지한다.
새 빌드를 준비하던 중 사용자가 현재 TestFlight에도 OTA로 적용하도록 명시 수정했다.
EAS 빌드는 시작하지 않았으며 네이티브·의존성·권한·DB 계약 변경이 없는 공통 JS를
production/iOS/runtime 1.2.9에 발행한다. 같은 채널·runtime의 빌드들이 함께 받으며
빌드 번호별 타깃이나 구 빌드의 네이티브 기능 업그레이드는 아니다.

이 발행은 미출시 후보 OTA 차단에 대한 사용자의 일회 승인 예외다. candidate 1.2.9와
일반 보호 검사를 그대로 유지하고 `check:release -- --ota`의 후보 차단 실패를 성공으로
취급하지 않는다. 공개 1.2.8은 다른 runtime으로 제외하며 manifest 불변을 대조한다.
새 빌드·원격 정책 변경·심사 재제출·공개 출시는 하지 않는다.

294개 테스트·타입 검사·로컬 iOS export와 코드 리뷰는 통과했다. 실제 목록/상세 시트 제스처,
작은 화면·큰 글씨·키보드·음성 전환과 선택 경로/안내의 일치는 새 TestFlight에서 확인한다.
소스·OTA ID 및 runtime별 manifest 대조 결과는 완료 뒤 후속으로 기록한다.

### 2026-10-21 검색·길찾기 개선 공통 OTA 발행 후속

사용자 승인으로 `a96bcae`·`6e0ff56`·`9182fa8`을 main에 푸시하고,
source `9182fa8f53fec5294a2860f2103ac0b26faa0361`의 깨끗한 격리 worktree에서
production/iOS/runtime 1.2.9 OTA를 발행했다. 그룹
`dd826d51-dbd4-4bba-8ff9-e02c877a28e4`, iOS update
`01a15e1a-a6b5-7d5b-bb7e-0c45173e7ffd`다.

production manifest의 runtime 1.2.9는 신규 ID를 반환하고, 1.2.8은 발행 전후
`01a1398e-6482-7a3f-9d9e-73e68da34932`로 동일함을 확인했다. 배포 JS에는 45번의
주유소 선택/재검색 UI와 이번 세 개선이 함께 들어 있다. 공개 브리지 메서드·이벤트·features는
native 3~7에 공통이며 신규 API/네이티브/의존성/권한/DB 계약 변경은 없다. 구 빌드의 도착·
안전운행·음성 네이티브 수정은 OTA로 추가되지 않는다.

294개 테스트·타입·일반 릴리스 검사와 리뷰는 통과했다. `--ota` 후보 차단은 예상대로
실패했고 보호 검사/candidate는 유지한 채 이번 명시 승인만 일회 예외로 처리했다.
새 바이너리·Apple 업로드·심사/공개 출시·원격 버전 정책 변경은 하지 않았다. 실제 기기
수신/적용과 목록·시트·경로 비교·초안 동작 확인은 남아 있다.

### 2026-10-21 경로 미리보기 표시 후속

같은 TestFlight 공통 OTA 작업의 사용자 피드백으로 NAV-017을 적용한다. 추천 대비 차이
문구를 제거하고 비활성 옵션은 회색 경로로 함께 표시하며, 조회 중/대기 옵션에는 카드별
스피너를 둔다. 배경 조회 완료에 따른 높이 변화가 사용자 팬·줌을 되돌리지 않게 한다.
선택 경로의 교통색·경유지·안내 시작 계약과 경로 요청 방식은 유지한다.

앱/runtime 1.2.9, native 7/API 1, candidate와 OTA 보호 검사는 유지한다. 기존 승인 범위의
후속 JS/UI OTA이며 production/iOS/runtime 1.2.9에 전달한다. 새 네이티브·API·권한·DB·
의존성·새 빌드/Apple 업로드·심사/공개 출시는 추가하지 않는다. 실제 발행 ID와 manifest
대조 결과는 발행 후 기록하고 네이티브 경로 합성·가시성 확인은 실기기 검증으로 남긴다.

후속 발행 완료: source `b98e2772ddc12d325ec6392e6851681047785a88`의 격리된 소스에서
production/iOS/runtime 1.2.9 OTA 그룹 `1ae09f74-db94-4987-86ce-5511352b2247`, update
`01a15e29-a2ca-7a1e-93fe-cfe9a1afefe4`를 발행했다. 실제 manifest는 1.2.9에 신규 ID를,
1.2.8에는 이전 `01a1398e-6482-7a3f-9d9e-73e68da34932`를 반환해 대상 범위를 확인했다.
298개 테스트·타입·일반 릴리스 검사·로컬 iOS export와 리뷰를 통과했다. 후보 OTA 보호는
예상대로 차단하며 기존 승인 범위의 후속 UI 예외로 기록하고 정책은 바꾸지 않았다.
새 빌드·Apple 업로드·심사/공개 출시 없이 기존 TestFlight 1.2.9에서 수신한다.
원래 저장소의 로컬 변경은 제외했으며 실기기 수신·경로선 합성·가독성은 확인 전이다.

### 2026-10-21 최신 변경 새 빌드·심사 재제출 승인

운영자가 이미지 작업을 보류하고 빌드 번호만 올린 production 바이너리와 최신 릴리스
노트 반영·App Store 심사 제출을 승인했다. 앱/runtime **1.2.9**, native **7**/API **1**,
candidate 및 기존 수동 출시 설정을 유지한다. 최근 공통 OTA의 검색·경로 비교·검색 초안과
NAV-017 표시 개선을 새 바이너리에도 포함한다. 별도 OTA·원격 버전 정책 변경·새 이미지
업로드·자동 공개 출시 설정 변경은 하지 않는다.

릴리스 노트는 `config/release-notes.json`과 `docs/app-store-listing.md`의 이번 준비
항목을 기준으로 동기화한다. 마케팅·README 및 무관한 로컬 변경을 제외한 격리된 소스에서
빌드하고 산출물·Apple 처리·실제 선택 빌드·최종 심사 상태를 확인한 뒤 결과를 후속 기록한다.

준비 중 1.2.9 **46번** EAS `4f8b512e-e0f0-483c-a579-9c0073375b5c`를 시작했으나,
운영자의 주유소 재검색 배치 회귀 보고를 받아 진행 중 빌드를 취소했다. Apple 업로드·
심사 제출은 하지 않았다. MAP-048은 Reanimated의 함수형 Pressable 스타일 소실을
수정하고 내 위치 버튼과 행을 맞추는 JS 수정이다. 앱/runtime/native/API 계약을 그대로
유지한 다음 빌드 번호로 이번 심사 제출을 이어가며 이미지·README 변경은 계속 제외한다.

### 2026-10-21 47번 빌드·심사 대기 확인

source `4f2d8122e969839ec2374a0fd2ef295b81ec7573`의 격리 worktree에서 production
**1.2.9 (47) / native 7 / API 1** 빌드를 완료했다. EAS build는
`9febd33c-b113-459a-b2ff-f2ff05525fde`다. IPA의 앱 버전·47번·iphoneos·runtime1.2.9·
production 채널과 새 `gasRefreshAnchor`의 embedded JS 포함, 기존 presenter·audio focus
코드를 확인했다. 타입·릴리스 검사·300개 테스트·리뷰를 통과했고, MAP-048 회귀 2개는
수정 전 실패/수정 후 통과를 확인했다. 실제 지도·탭바 합성은 실기기 확인 전이다.

EAS submission `c65901ef-2f37-4386-b33b-8083205f9195`는 처리자 대기열에 머물러
취소하고 CANCELED를 확인했다. Apple에 47번이 없는 것을 확인한 뒤 동일 IPA를 공식
altool로 직접 업로드했다. delivery/build `a4532335-21b5-48d7-9b0e-b081fc199b4a`의
업로드 오류 없음과 Apple 처리 VALID를 확인했다. 기존 EAS 등록 ASC 키를 사용했고,
임시 600 권한 키 파일은 업로드 완료 후 삭제했다. 새 인증키·권한을 생성하지 않았다.

App Store Connect 1.2.9에 실제 47번을 연결하고 최신 한국어 릴리스 노트 537자의
저장 결과를 대조했다. review submission `dc318915-ce49-4917-8b37-d295664b400f`와
앱 버전 모두 **WAITING_FOR_REVIEW**를 2026-10-21 23:23 KST 확인했다. releaseType은
**MANUAL**이며 심사 제출은 공개 출시가 아니다. candidate·원격 정책·기존 스토어 설명·
스크린샷·새 Creative Assets는 변경하지 않았고 별도 OTA도 발행하지 않았다.

원격 main 푸시는 자동 승인 검토가 이번 지시는 빌드·심사 제출만 승인했다고 판단해
거절했다. 우회·재시도하지 않고 로컬 커밋으로 빌드·심사 제출을 완료했으며 푸시는 별도
사용자 승인을 기다린다. 보류한 마케팅·README와 무관한 로컬 변경은 제출 소스에서 제외했다.


### 2026-10-25 장소 운영시간 독립 행 OTA 후속

MAP-054는 공유 행에서 시간표 펼침을 분리하고 정보가 없으면 행 전체를 숨기는 JS 수정이다.
기존 UI 후속 범위로 source `67e422569ad01d20bef57652a85166b3c4634628`의 격리 소스에서
production/iOS/runtime1.2.10 그룹 `98b64db8-de89-4eab-b302-239c2f386fc2`, update
`01a17356-b6d4-73a9-a9e1-fa2b86b27ef4`를 발행했다. 실제 manifest에서 신규 ID와
1.2.9 기존 `01a15e29-a2ca-7a1e-93fe-cfe9a1afefe4` 유지를 확인했다.
403개 테스트·타입·일반 릴리스 검사·리뷰를 통과했다. 기존 candidate 및 OTA 보호 정책은
유지하고 이미 진행 중인 장소 UI 후속 OTA로 처리했다. 별도 준비 중인 ExpoClipboard
의존성은 포함하지 않았으며 네이티브/API/버전 변경·새 빌드·Apple 제출은 하지 않았다.
실제 기기 표시와 터치는 확인 전이다.

## 2026-11-08 TestFlight 업로드 — 1.2.11(75)

사용자 승인으로 NAV-068 소스 `5f58c71`을 main에 푸시했다. 격리한 커밋 소스에서
production iOS 빌드 `4b83da46-3ca3-413a-afe7-8069a53b5398`가 완료됐다. 앱과 runtime은
1.2.11, 채널은 production, 브리지 계약은 native41/API1이다. IPA에서 빌드 75와 새로고침
아이콘의 SVG 선 굵기 변경을 확인했다. 타입 검사, 테스트 532개, 릴리스 검사와 GitHub 검사를
통과했다.

제출 `9a0d3478-99ae-4fbf-817a-4ca89656725d`에서 App Store Connect 업로드 성공을
확인했다. Apple 처리 완료, TestFlight 설치 가능 여부 및 실기기 화면은 확인 전이다.

## 2026-11-08 TestFlight 업로드 — 1.2.11(76)

사용자 승인으로 소스 `4c32907`의 production iOS 빌드
`3b011589-4847-4d61-971c-b433706f5dfb`를 완료했다. 앱과 runtime은 1.2.11, 채널은 production,
브리지 계약은 native41/API1이다. IPA에서 76번, SDK 하단 안내 전달 메서드, WebView 빈 상태
표시 분기 및 도착 대기 문구 제거를 확인했다.

제출 `95913277-24b1-4941-8f4f-0ae4fb5f4f57`에서 App Store Connect 업로드 성공을
확인했다. Apple 처리 완료와 실기기 설치·표시는 확인 전이다. 이번 요청의 범위는 빌드와 제출이다.

## 2026-11-08 TestFlight 업로드 — 1.2.11(77)

사용자 승인으로 `9939d91`까지 main에 푸시했다. 경로 미리보기 가로 목록의 스크롤
영역 확장과 실제 안내 조작부 전환 개선을 담아 production iOS 빌드
`5e4f29e7-fa53-4a3f-b016-eb2e679dbf74`가 완료됐다. 앱과 runtime은 1.2.11, 채널은
production, 계약은 native41/API1이다. IPA에서 77번과 현재 위치 버튼의 페이드 리소스를
확인했다. 타입, 테스트 532개, iOS 네이티브 세션, 릴리스 검사와 GitHub 검사를 통과했다.

제출 `43141e8a-5daf-4555-bb8b-0bc0f3f13c55`에서 App Store Connect 업로드 성공을
확인했다. Apple 처리 완료와 실기기 설치·화면 확인은 아직 하지 않았다.

## 2026-11-08 Android 적응형 런처 아이콘

Galaxy S22 One UI 앱 목록에서 공통 `icon-v2.png`를 적응형 전경에 그대로 사용한 결과 위치 핀의
하단이 마스크에 잘렸다. 같은 흰 핀·오토바이 도안을 투명한 Android 전경에 넣고 중앙 안전 영역에
맞춘다. 배경색은 기존 `#0A0A0A`를 사용한다. 전경은 네이티브 리소스라 새 Android APK에 반영된다.
앱/runtime 1.2.11과 네이티브 브리지·백엔드 API 계약은 유지한다.

[Android 적응형 아이콘 안전 영역](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)

### 2026-11-09 Android 아이콘·인트로 크기 조정

Galaxy One UI에서 런처 아이콘의 핀·바이크 전경 크기를 약 17% 줄인다. 인트로는 원본 바이크의
투명 영역을 고려해 Android 네이티브와 JS 대기 화면 모두 288dp 정사각 영역에 원본을 배치한다.
실제 바이크 문양은 약 144dp다. iOS는 기존 전체 화면 원본 설정을 쓴다. Android 아이콘과 시스템
인트로는 새 APK가 필요하며 1.2.11 앱/runtime과 네이티브/API 계약은 유지한다.

[Android 스플래시 이미지 규격](https://developer.android.com/develop/ui/views/launch/splash-screen)

### 2026-11-09 Android 인트로 바이크 크기 후속

갤럭시에서 이전 약 144dp 바이크가 작다는 피드백을 받아 같은 원본의 Android 전용 크롭을 사용한다.
288dp 시스템 캔버스와 중앙 마스크 안에서 바이크 너비를 약 179dp로 키운다. Galaxy S22에서는
화면 너비의 절반에 가깝다. 네이티브 시작 화면과 JS 대기 화면이 같은 전용 이미지를 사용한다.

## 2026-11-09 Android 앱 내 이륜차 주행 안내 후보

NAV-072는 Android 네이티브 브리지와 `android_live_guidance` capability를 도입한다.
REL-003에 따라 브리지 계약을 42로 올린다. 기존 Android 바이너리는 REST 미리보기를
제공하며 앱 내 안내는 새 APK를 설치하면 사용할 수 있다. 미출시 후보 앱/runtime1.2.11과
API1 계약을 유지한다. Android UI SDK 최소 요구 사항에 맞춰 Android 8.0(API 26)을
지원 하한으로 삼는다. 카카오 앱의 Android 플랫폼 키에는 패키지와 APK 서명 해시가
등록되어야 한다. 이 변경은 갤럭시 로컬 테스트 APK를 대상으로 한다.

UI SDK의 `v2-common:2.23.0`과 기존 Android 로그인 SDK 2.20.1이 혼용되면
`KakaoJson.getBase()`를 찾지 못해 시작 시 종료된다. Android 로그인 라이브러리도
2.23.0에 맞추고 앱에서 사용하지 않는 두 가지 제거된 SDK 참조를 패치했다.

## 2026-11-09 Android 모토맵 길안내 화면 후보

NAV-073에서 Android에 `guide_web_bottom`, `guide_route_editing`, `guide_arrival_record`
계약을 제공해 브리지 43으로 올린다. iOS 하단 HTML의 렌더링은 그대로 쓰고 Android 메시지
전송 경로를 같은 파일에 둔다. 새 Android 바이너리에서 적용하며 후보 앱/runtime1.2.11과 API1을
유지한다.

## 2026-11-09 Android 안내 단일 태스크·교통 UI 후보

NAV-074는 Android 안내 Activity와 엔진 수명주기, SDK 리소스 및 공유 HTML을 변경한다.
새 Android 바이너리가 필요하며 후보 앱/runtime1.2.11과 API1을 유지하고 검증 정책에 맞춰
브리지 버전을 44로 올린다.

## 2026-11-10 Android 안내 React Native 서피스

Android 안내 Activity가 앱의 React Host로 별도 안내 서피스를 만든다. 앱 엔트리포인트의
서피스 등록과 Kotlin의 토큰 기반 상태·조작 계약이 함께 필요하므로 브리지 계약을 45로
올린다. 적용에는 새 Android 바이너리가 필요하다. 이전 JS 번들이 실행되면 기존 WebView
하단과 Canvas 막대로 복구한다. 앱 버전·백엔드 API 계약과 iOS 안내 구현은 유지한다.

## 2026-11-11 Android 안내 지도 확대·축소 조작부 숨김

Android 안내 화면의 SDK 조작부 표시 정책 변경을 적용하려면 새 Android 바이너리가
필요하다. 네이티브 모듈 변경 검사에 맞춰 계약 표기를 46으로 올린다. JS 이벤트·인자와
앱 버전·백엔드 API 계약은 유지한다.

## 2026-11-11 Android 안내 지도 보기 전환 버튼 숨김

Android 안내 하단 바와 겹치는 SDK 카메라 모드 버튼을 숨긴다. 새 Android 바이너리에
반영되는 모듈 변경에 맞춰 계약 표기를 47로 올린다. JS 이벤트·인자와 앱 버전·백엔드
API 계약은 유지한다.

## 2026-11-18 Android 기능·성능 정합 후보

Android 배포 소스 `e60e61e`와 iOS 빌드 91 로컬 메타데이터의 기반 커밋 `b61ce83`을
통합한다. 91 로그는 dirty 작업본과 소스맵 업로드 실패를 포함해 성공 바이너리의 전체
소스 동일성은 확정하지 않는다. 최신 커밋 기반 기능을 Android에서 검증하는 작업이다.

Android도 앱/런타임 1.3.2로 분리하고 브리지 계약을 양쪽 48, API1로 동기화한다.
Android 기존 47의 RN 패널·교통 막대·경로 미리보기와 카카오 로그인 패치를 보존하며,
통합된 iOS RN43 기능도 유지한다. Android WebView 폴백 자산은 iOS 번들에서 분리한다.
릴리스·제출 문서와 노트를 같은 변경에 포함하고 새 바이너리로 검증한다.
원격 최소 버전 정책·운영 DB·Play Console·공개 OTA 배포는 이번 로컬 검증에 포함하지 않는다.

### main 이력 통합

main의 Firebase 미설정 로그아웃 수정은 같은 코드와 테스트로 이미 포함된다. 11월 2일의
피드백·제보 로딩·바이크 빈 화면 개선도 유지한다. 당시의 탐색/알림 탭 구성과 순위 화면은
COMMUNITY-012와 NOTIFY-003의 활동 탭으로 대체됐으므로 재도입하지 않는다. 기존
COMMUNITY-010 및 INTERACTION-012 기록과 후속 대체 결정, 인증 수정 기록을 보존한다.
main 병합 결과의 실행 소스는 Galaxy에서 검증한 `c5708a2`와 같으며 이 절만 추가한다.


## 2026-11-19 Android 중앙 안내 안정화 — native49 후보

NAV-080은 새 Android 바이너리에서 적용한다. 릴리즈 검사에 맞춰 브리지 표기를 49로
동기화하며 앱/runtime 1.3.2, API1, 이벤트와 인자는 유지한다. iOS 표기 동기화로
iOS 화면 동작은 바뀌지 않는다.

## 2026-11-20 Android 길안내의 현재 위치 카메라 이동 — native50 후보

NAV-074의 현재 위치 복귀를 Android SDK의 카메라 애니메이션으로 바꾼다. 기존 RN 액션과
JS 인자·이벤트는 유지하며 새 Android 바이너리에서 적용한다. 릴리즈 검사에 맞춰 브리지
표기를 50으로 동기화한다. 앱/runtime 1.3.2 및 API1을 유지한다.

## 2026-11-20 Android 길안내 현재 위치 복귀 감속 — native51 후보

NAV-074의 Android 복귀 카메라가 도착 전에 감속하고 애니메이션 완료 시 SDK 추적을 복구한다.
기존 RN 액션과 JS 인자·이벤트를 유지하며, 릴리즈 검사에 맞춰 브리지 표기를 51로 동기화한다.
앱/runtime은 1.3.2, 백엔드 계약은 API1을 유지한다.

## 2026-11-20 AI 추천 헤더 공통 OTA

사용자가 main 푸시와 Android·iOS OTA를 승인했다. 한국 App Store의 iOS 1.3.2 및
Google Play 내부 테스트의 Android 1.3.2(9)를 확인했다. `check:release -- --ota`는
후보 표시로 발행을 차단한다. 후보 표시와 일반 보호 검사는 유지하고 이번 요청의 호환되는
JS 변경에 한해 production 채널, runtime 1.3.2에 발행했다.

- Android는 Play 9의 소스 `91d97c5` 위에 헤더 수정을 포함한 main `40e6406`을 사용했다.
  그룹 `5474d07e-c09c-4dd0-a5bb-ce055f34ff7d`, 업데이트 `01a1f8fd-8a2e-7420-877f-8af596ff392b`.
- iOS는 기존 OTA 소스 `76b6ea2`에 `app/chat.tsx` 변경만 이식한 `d312bbc`를 사용했다.
  그룹 `a4475b82-fa3c-4854-9490-b770595df9d6`, 업데이트 `01a1f8fe-6354-762c-96dd-049dee692aa7`.

양 플랫폼의 production manifest가 위 업데이트 ID와 runtime을 반환했다. 길안내 복귀 감속의
네이티브 구현은 Play 9 바이너리에 포함된다.

## 2026-11-21 Android Play 내부 테스트 번들을 production OTA와 분리한다

Play 1.3.2(11)의 내장 번들에는 Material 검색창과 설정 여백 조정이 들어 있었다. 이후 더
오래된 소스에서 위치정보 설정 OTA `01a1f9ad-7ada-73a0-a32f-74f3f44f45c7`가 발행됐다.
OTA 생성 시각이 더 늦어 같은 채널·런타임의 내장 번들보다 우선됐다. 갤럭시의 Play 설치본에서
버전 코드 11과 이전 지점 검색 UI를 확인했다.

후속 내부 테스트 빌드는 두 소스의 변경을 합치고 EAS `internal-play` 채널에 연결한다.
공개 채널의 OTA와 앱 버전·네이티브 브리지·API 계약은 유지한다. 업로드 전 서명과 내장 채널을,
출시 후 Play를 통해 업데이트한 갤럭시에서 통합·지점 검색과 설정 행을 확인한다. 다른 채널에
후속 OTA를 내기 전에는 대상 런타임에서 이미 제공 중인 변경을 배포 소스가 포함하는지 확인한다.

빌드 12 컴파일 중에 저장된 위치 동의를 표시하고 위치정보 메뉴 간격을 정리한
Android OTA `01a1f9b8-c6ee-7303-9687-814858942ccc`가 별도로 발행됐다. 빌드 13은
그 소스 `b876a13c`까지 포함해 내부 테스트 채널 분리로 위치정보 화면이 후퇴하지 않게 한다.

## 2026-11-21 도착 요약 유지 새 빌드 승인

사용자가 NAV-083의 main 푸시와 iPhone·Android 새 빌드를 승인했다. 원격 main의 위치정보
문의 배치(e0e6b483)를 보존해 병합했고, 타입·600개 테스트·릴리스 검사와 푸시 전 리뷰를
통과했다. 도착 시 마지막 거리·시간과 목적지명을 보존하는 네이티브 수정은 새 바이너리에
포함하며 OTA로 전달하지 않는다.

Android는 현재 main의 앱/runtime1.3.2·native51/API1을 유지한다. Play13과 같은
internal-play 채널을 재현할 수 있도록 production을 상속하는 internal-play 빌드 프로필을
추가한다. 기존 production 채널·OTA·원격 정책은 바꾸지 않는다. iOS는 최근1.3.3 빌드94의
플랫폼 소스와 그 후속 위치정보 UI를 보존하고 이번 iOS 수정만 이식한다. 앱/runtime1.3.3·
native43/API1을 유지하며 Android 전용 화면이나 네이티브 계약 숫자를 일괄 이식하지 않는다.
실제 플랫폼 소스·빌드 번호·서명·채널·산출물 및 업로드 결과는 완료 후 기록한다.

### 새 빌드 완료

main50f7b065와 플랫폼 빌드 브랜치를 원격에 푸시했다. 다음 산출물은 로컬 EAS로 만들었고,
기존 서명을 재사용했다. 이번 작업으로 OTA·원격 최소 버전·공개 출시 설정은 변경하지 않았다.

| 플랫폼 | 소스 | 앱·빌드 | runtime / channel | 계약 |
| --- | --- | --- | --- | --- |
| iOS | `57d36b13` | 1.3.3(95) | 1.3.3 / production | native43/API1 |
| Android | `9d678a50` | 1.3.2(14) | 1.3.2 / internal-play | native51/API1 |

iOS95는 최신 iOS 화면을 보존한557개 테스트·타입·릴리스·네이티브 세션 검사를 통과했다.
IPA의 플랫폼·버전·채널·계약·새 요약 selector를 확인했고 codesign deep/strict가 유효하다.
EAS submission `7053407b-548d-44f8-a29b-856489ecd0c0`이 FINISHED로 종료됐으며 Apple
업로드 성공을 확인했다. App Store Connect API에서 빌드 `1f07ebce-6a2c-47c1-9c9a-82ff758c6d27`,
버전1.3.3/95와 processingState VALID를 확인했다. 심사 제출·공개 출시는 하지 않았다.
내부 TestFlight 상태는 IN_BETA_TESTING이며 외부 베타 심사는 요청하지 않았다.

Android14는 main의600개 테스트와 타입·릴리스 검사, Kotlin 컴파일·4개 단위 테스트를
통과한 앱 소스를 유지한다. 첫 빌드의 Gradle Metaspace 한도 실패 후 미업로드14번을
재사용했다. 일회 브랜치에서 JVM heap6GiB·Metaspace2GiB·workers4로 재시도해 성공했다.
AAB의 패키지·버전·runtime·internal-play·계약·도착 요약 코드와 WebView 폴백을 확인했고
JAR 서명 검증 및 이전13번과 같은 서명 인증서를 확인했다. Play 업로드·출시는 하지 않았다.

산출물 SHA-256:

- iOS IPA: `413a647076823329cd4435d6e9aebf2bc56cdf92a44623a6a12e5cb2ac485e15`
- Android AAB: `10a7bcc8b16924eb483266709d0aa2f224b053e9792d3ac1f4b2d2d9ca727ce5`

처음 iOS 제출의 선택적 what-to-test는 현재 요금제의 Enterprise 제한으로 스케줄되지 않았다.
해당 옵션을 제외한 기본 제출로 성공했으며 요금제를 변경하지 않았다. Android PostHog
업로드 태스크는 이전13번과 같이 자격증명 부재로 이 일회 빌드에서만 제외했다. 오류 수집은
유지하되 새 빌드의 소스맵·네이티브 심볼 업로드 완료로 간주하지 않는다. 실제 설치·목적지
접근·통과 후 복귀 동작은 사용자 실주행 확인 전이다.

## 2026-11-21 검색 결과 시트 OTA

사용자가 공통 검색 결과 변경(SEARCH-033)과 iOS 본문 스와이프 보완(SEARCH-034)의
main 푸시 및 두 플랫폼 OTA를 승인했다. `68b2e1df`, `e5835cea`를 main에 푸시했고
605개 테스트, 타입·릴리스 검사와 CI가 통과했다.

각 런타임에서 직전 배포 소스 또는 최신 내부 빌드의 앱 코드를 보존한 상태로 발행했다.
iOS 1.3.3은 TestFlight 95 소스에 두 검색 변경을 적용했다. Android 1.3.2 production은
직전 production OTA 위에 공통 검색 변경만 이식했다. internal-play는 이전 내부 빌드와
같은 앱 기준을 사용한다. 아래 각 소스에서 타입·일반 릴리스·검색 회귀 검사와 단일 플랫폼
번들 내보내기를 통과했다.

| 채널 | 플랫폼/runtime | 소스 | OTA 그룹 | 제공 manifest ID |
| --- | --- | --- | --- | --- |
| production | iOS 1.3.3 | `d44b6a68` | `484431a0-895f-4c3a-9912-dd3650339307` | `01a1fdaa-65ca-7185-987b-3db4a5244afe` |
| production | iOS 1.3.2 | `ac90dbf7` | `208ac9b7-3e3a-47e3-9b43-c2d032cfee1c` | `01a1fdaa-b1c5-7a68-b6ed-9c8516b41c6e` |
| production | iOS 1.3.1 | `c29e1acf` | `04848711-c6ae-4319-8b5b-62cd1f052434` | `01a1fdb1-1d6e-7379-ac10-e040cc14223d` |
| production | iOS 1.2.10 | `1daa9108` | `0a18a862-009f-4ece-a3f2-b3c7b18b9d23` | `01a1fdb0-d33e-7537-b3ec-9a7c088e97e7` |
| production | Android 1.3.2 | `75b4e6de` | `9be34850-062b-4e42-85a4-ab7df99500bb` | `01a1fdaa-f97c-74a6-b4de-70efc7a2e5bc` |
| internal-play | Android 1.3.2 | `e5835cea` | `226f0661-8bf8-4211-ab59-b96fe29ee41c` | `01a1fdab-4382-7523-8591-6c6b4e3f9135` |

여섯 채널·플랫폼·런타임 조합의 실제 EAS manifest에서 표의 신규 ID를 확인했다.
`check:release -- --ota`의 후보 표시에 따른 차단은 그대로다. 이전에 같은 조합에
배포된 바이너리와 호환되는 JS 수정에 대한 이번 명시 승인에 한해 발행했다. 앱 버전·
런타임·채널 연결·네이티브/백엔드 계약과 별도 스토어 출시는 변경하지 않았다.
모의 검색 결과의 iOS 시뮬레이터·Android 에뮬레이터 검증과 OTA 서버 응답을 확인했으며,
실기기 OTA 다운로드와 실행은 확인 전이다.

한국 App Store 기록에 있는 이전 공개 iOS 1.3.1과 기존 지원 버전 1.2.10도 포함했다.
각각 출시 소스 `11049415`(81), `08d9d6dd`(61)에 검색 수정만 이식했다. iOS 세션의
전체 테스트 541개·430개와 타입·릴리스 검사를 통과했다. 최근 90일 PostHog 및 30일
EAS 사용량은 미확인이며 과거 TestFlight만 배포된 런타임에 0명을 가정하지 않는다.

Android 세션이 Play Console에서 활성 내부 출시 1.3.2(13)을 확인했다. 가장 오래된 내부
출시도 1.3.2(7)이며 전체 App Bundle 목록에 1.2.11이 없다. production과 internal-play의
Android 1.2.11 OTA 요청은 HTTP 204였다. 과거 EAS에서 빌드된 별도 APK의 설치·사용은
미확인이며 Play 배포 근거가 없는 1.2.11에는 이 검색 OTA를 발행하지 않았다.

## 2026-11-22 위치정보 기록 메뉴 간격 OTA

`683611c1`은 방문 기록이나 이용·제공 내역을 열어도 열람·정정·삭제 문의가 같은 메뉴
묶음에 남도록 한다. 메뉴 사이 간격은 8pt다. 각 런타임의 직전 배포 소스에서 이 화면만
수정하고 네이티브·API 계약과 후보 보호 설정을 유지했다.

| 채널 | 플랫폼/runtime | 소스 | OTA 그룹 | 제공 manifest ID | 직전 OTA 사용자 수 |
| --- | --- | --- | --- | --- | --- |
| production | Android 1.3.2 | `81c0abb5` | `f9d4ed0d-a078-442e-ba57-af227e73f0ec` | `01a2026d-ae48-7417-8445-e885f4ea1edb` | 0 |
| internal-play | Android 1.3.2 | `56a28d2c` | `d1f8501e-3e74-4b35-a6f6-27582f8bb74f` | `01a2026c-b5a2-726f-995b-1fbfb8ccaddb` | 1 |
| production | iOS 1.3.2 | `c41d757e` | `05df23e7-a175-44e9-bab3-45a4f8195387` | `01a2026c-b493-7957-81f7-2820631d2cc6` | 7 |
| production | iOS 1.3.3 | `bc54ae71` | `2f451816-90fd-4dbc-8679-f7b43d0d99ff` | `01a2026c-b4a4-736c-abf3-1b943a63f48f` | 1 |
| production | iOS 1.3.1 | `0bec9b74` | `32129bf1-6deb-4b6d-a95e-3f4883af7981` | `01a2026f-8fd5-7e14-9906-9eb5ea84f65f` | 6 |
| production | iOS 1.2.10 | `dd27283a` | `e520e224-0211-41b7-8d75-a7045cc90bae` | `01a2026f-8d2a-78d3-8ebb-1c26b9c61ad0` | 0 |

2026-11-22에 EAS에서 직전 그룹의 최근 30일(10-23~11-22) `uniqueUsers`를 조회했다.
최근 90일 PostHog 앱 실행 지표는 미확인이므로 직전 배포와 같은 여섯 조합을 포함했다.
타입·릴리스 검사와 main의 테스트 605개·CI, iOS 1.3.1의 541개, 1.2.10의 430개 테스트를
통과했다. 로그인·비로그인 메뉴 그룹을 열기 전후에 검증했으며, 번들 소스와 서버가 제공하는
여섯 manifest ID를 대조했다. 실기기 다운로드 및 적용은 확인 전이다.

## 2026-11-22 길안내 GPS 아이콘 동기화 빌드

사용자가 NAV-084의 main 푸시와 두 플랫폼 새 빌드를 승인했다. 원격의 위치정보
메뉴 간격 변경을 병합한 `36503c5e`를 푸시했다. 타입 검사, 테스트 606개, 릴리스 검사와
GitHub 앱·엣지 함수·웹 CI를 통과했다.

### iOS 1.3.3(97)

기존 iOS production 소스 `bc54ae71`에 iOS GPS 수정을 이식한 `4d7dc99e`에서 로컬
EAS로 IPA를 빌드했다. 타입 검사, 테스트 562개, 릴리스 검사, 네이티브 세션과 SDK 색상
시나리오 검사를 통과했다. IPA의 runtime 1.3.3, `production` 채널, native44/API1 계약,
GPS 수정 및 95번과 동일한 배포 서명을 확인했다. IPA SHA-256은
`28fe7b3e051a94ae4ee33b3dedaec441d340db3b94a478cfd0a27939129a1f5a`다.

96번은 Sentry 소스맵 인증 오류로 아카이브 중단 후 Apple에 등록되지 않았다. 97번은
이번 실행에만 Sentry 자동 업로드를 끄고 빌드했으며 앱의 오류 수집은 유지한다.

EAS 제출 `51dd51c9-0296-4846-a917-4e3a825d159d`가 `FINISHED`로 종료됐으며
App Store Connect의 빌드 `490287c1-b420-4574-b9ce-ccb8ab11477b`에서
처리 상태 `VALID`와 내부 TestFlight 상태 `IN_BETA_TESTING`을 확인했다.

### Android 1.3.2(15)

main `36503c5e`를 기준으로 로컬 EAS에서 서명 AAB를 빌드했다. 일회용 빌드 소스
`63b431f5`는 Gradle 메모리 한도를 조정하고 업로드 자격증명이 없는 PostHog
소스맵·네이티브 심볼 전송 작업을 제외했다. 앱의 오류 수집은 유지한다.

AAB의 runtime 1.3.2, `internal-play` 채널, native52/API1 계약을 확인했다.
bundletool과 JAR 서명 검사를 통과했고 서명 인증서는 14번과 같다. 최종 DEX와
내장 JS에 GPS 색 동기화가 포함됐다. 빌드 당시 Play 내부 출시는 13번이며 15번은 로컬에서
검증했다. AAB SHA-256은
`d7211e7d03b23f127bb4a28176e7fbbf40b56d89fdc16e1e603624389b2828d4`다.

실기기 주행에서 GPS 신호 유실과 재수신에 따른 색상 전환은 확인 전이다.

## 2026-11-25 Android 홈 첫 위치 — Play 내부 테스트 1.3.3 후보

Play 17 앱 소스 `7ca971eb`에 MAP-087만 적용한다. 앱 버전과 Expo 런타임은
1.3.3이고 네이티브 브리지 52와 백엔드 API1을 사용한다. 기존 `internal-play` 채널을
사용한다. Android 1.3.2 OTA와 새 내장 번들이 같은 런타임을 공유하지 않도록 한다.
빌드 번호는 EAS 원격 자동 증가로 배정한다. 이 기록은 소스 준비 단계이며 Play 배포는
기기 검증과 채널·번들 검수를 마친 뒤 진행한다.

## 2026-11-29 Android 하단 탭·지도 마커 — Play 내부 테스트 후보

내부 테스트 24번과 같은 미출시 앱 버전·런타임 1.3.3을 사용한다. EAS 원격 버전 코드로
다음 빌드를 구분하고, 같은 런타임의 종전 테스트 빌드로 새 네이티브 JS가 전달되지 않도록
후보 OTA 차단과 `internal-play` 채널을 유지한다. 새 Android 시스템 바 모듈을 선택적으로
조회하는 계약을 추가해 브리지 53으로 올리고 백엔드 API1을 사용한다.

INTERACTION-042와 지도 마커 순서·정적 흐림 보완을 한 AAB에 담는다. 마커와 선택 색·
3버튼 영역의 배경 검증은 Android 15에서 진행한다. Play 제출 전에 서명, 패키지,
버전 코드, 런타임·채널과 내장 번들의 두 변경을 확인한다.

## 2026-11-29 Android 엣지 투 엣지 호환 처리 통합

Play 21부터 적용한 React Native·Material의 창 색상 호출 조정을 공통 Android 빌드에
통합한다. Gradle 계측은 해당 라이브러리의 호출부를 AndroidX `WindowCompat`와 인셋
컨트롤러가 처리하도록 연결하고 기존 아이콘 대비 설정을 사용한다. R8이 이 호출을
다시 인라인하지 않도록 `enableEdgeToEdge`를 별도 규칙으로 보존한다.
Play의 경고 제거 여부와 상태 표시줄·바텀시트 표시 확인은 새 Android 바이너리에서 진행한다.

## 2026-11-29 Android 릴리스 R8 적용

비공개 테스트 1.3.3(19)의 Play Console은 DEX 난독화 비율 5%와 2027년 2월
해결 기한을 표시했다. Android 릴리스에 Expo의 `enableMinifyInReleaseBuilds`로
R8을 적용한다. Expo 기본 메타스페이스 512MB에서 R8이 실패해 Gradle JVM 힙 4GB와
메타스페이스 1GB를 설정한다. 과거 arm64 QA 빌드에서 비압축 DEX는 약 67.2MB에서
24.2MB, APK는 약 129.5MB에서 114.9MB로 줄었다. 수치는 당시 빌드 기준이다.

Play 25는 오류·사용자 모델의 enum을 보존하는 인라인 규칙을 사용했다. main은
[AUTH-010](authentication.md)의
공통 룰 파일로 통합한다. 앱·런타임 1.3.2, native53/API1, 채널과 배포 대상은 유지한다.

갤럭시 S22의 당시 QA 빌드에서는 R8 켜짐·꺼짐 모두 카카오 인증이 `Misconfigured`로
실패했다. QA 패키지와 서명은 Play 앱과 다르며, 같은 기기에서 지도와 길안내 진입·종료는
확인했다(`8cda9a7e`). 20번 Play 서명 범용 APK를 로컬에 설치했을 때는 Play 자동 보호가
실행을 막았다(`817120a8`). 이후 Play Developer API에서 받은 같은 빌드의 개발자용
분할 APK로 확인했을 때 카카오 로그인과 앱 재실행 후 세션 유지가 통과했다(`7ca634da`).
현재 main의 공통 룰 조합에 대한 Play 서명 실기기 인증은 별도 확인이 필요하다.
