## iOS 1.3.8·Android 1.0.0 연결된 회전 안내 — native80

다음 회전이 위 카드에 빈틈 없이 이어지고 바깥 모서리와 그림자가 표시되는지 확인한다.
도로명 끝의 ‘방면’은 화면에서 생략하고 차로 모서리와 음성 안내는 기존 정책에 따른다.

## iOS 1.3.8·Android 1.0.0 도로명과 다음 회전 카드 — native79

일반 주행에서 회전과 거리 아래에 SDK 도로명이 표시되는지 확인한다. 다음 회전 카드 간격과
모토맵 색상, 지도 둘러보기의 기존 배치, 차로 그림 모서리도 함께 확인한다.

## iOS 1.3.8·Android 1.0.0 플로팅 회전 카드 — native78

주행 중 기존 SDK 출발·회전 아이콘과 거리 표기의 크기를 사용하고, 안내 카드가 내용에 맞는
폭으로 상태 표시줄 아래에 떠 있는지 확인한다. 다음 회전과 8pt/dp 차로 모서리도 함께 확인한다.

## iOS 1.3.8·Android 1.0.0 상단 회전 안내 — native77

일반 주행에서 회전 화살표와 남은 거리가 왼쪽에 표시되고 오른쪽 지도가 드러나는지 확인한다. 지도 둘러보기와 복귀, 다음 회전, 안전 경고, 차로 그림의 8pt/dp 모서리를 함께 확인한다.

## iOS 1.3.8·Android 1.0.0 차로 모서리 — native76

같은 안내 구간에서 SDK 차로 그림의 둥근 모서리와 거리·화살표·강조색을 확인한다.
GPS가 만료되거나 경로를 다시 찾는 동안은 차로 행을 가린다.

## iOS 1.3.8·Android 1.0.0 차로 배치와 경로 막대 — native75

차로 안내의 거리와 화살표가 위아래에 표시되고 기존 하단 위치에 놓이는지 확인한다.
경로 막대는 화면 높이가 충분할 때 최대 248pt/dp, 표시 두께는 10pt/dp인지 확인한다.

## iOS 1.3.8·Android 1.0.0 하단 차로 안내 — native74

하단 바와 경로 막대의 간격이 8pt/dp인지 확인한다. 같은 경로에서 차로 종료 지점과
현재 회전 지점이 일치할 때 RN 차로 카드를 확인한다. GPS 만료와 경로 이탈 시 카드를
숨기고, 지도 이동과 하이패스 안내가 동작하는지 확인한다.

## iOS 1.3.8·Android 1.0.0 출발 안내 지점 교통색 — native73

GPS 대기 중 첫 주요 도로가 출발점보다 뒤에 있는 실제 SDK 경로를 연다. 첫 회전 안내 지점이
출발점과 일치하면 위치 아이콘을 회색으로 유지하면서 막대에 교통색을 표시해야 한다.

## iOS 1.3.8 안내 시작의 교통색 — native72

표본을 받은 경로의 안내를 GPS 매칭 전에 열고 위치 아이콘은 회색, 막대는 경로 교통색인지 확인한다.
위치 요청을 기다리는 동안 교통 정보가 들어와도 막대가 갱신되어야 한다.

## iOS 1.3.8 GPS 대기 중 교통색 — native71

첫 GPS 매칭 전에 출발점 교통 정보가 뒤늦게 들어오면 막대의 교통색이 바뀌는지 확인한다.
이때 현재 위치 아이콘에는 GPS 대기 색이 표시되어야 한다.

## iOS 1.3.8·Android 1.0.0 길안내 대안 경로선 — native70

주간·야간 길안내에서 회색 대안 경로선에 테두리가 없는지 확인한다.
교통정보 모드를 전환한 뒤에도 주 경로와 대안 경로는 각각 기존 내부색과 선 굵기로 표시되어야 한다.

## iOS 1.3.8·Android 1.0.0 길안내 배치와 화면 복귀 — native69

iPhone에서 일반·포켓 차선의 그림 높이가 38pt, 하단 바와의 간격이 20pt인지 확인한다.
Android에서는 라이트·다크 모드에서 안내 바 배경이 같은 차콜인지 확인한다.
양쪽 기기에서 길안내 중 홈 화면으로 나갔다 돌아와 경로 막대의 교통색을 확인한다.

## 2026-12-06 iOS·Android 길안내 경로선 — native68

길안내의 주간·야간 지도에서 주 경로선의 테두리가 사라지는지 확인한다. 경로 교체와
교통정보 모드 전환 후에도 지도 경로선과 경로 막대가 같은 혼잡도에 같은 색을 표시하는지 본다.

## 2026-12-06 Android 대안 경로 말풍선 숨김 — native67

대안 경로 시간·거리 정보가 생성되는 구간에서 지도 말풍선이 나타나지 않는지 확인한다.
같은 구간에서 경로선, 삼각형 안전 표지, 차선 안내와 재탐색 토스트가 표시되는지 확인한다.
기존 차선 검증은 아래 절을 따르고 말풍선 배치 검증은 이 절로 대체한다.

## 2026-12-06 Android 길안내 차선·표지·알림 — native66

일반·포켓 차선이 함께 표시되는 구간과 8차선 이상 구간에서 화살표·거리 표시를 확인한다.
차선 높이와 하단 바 사이 간격을 비교한다. 대안 경로 안내는 안전 표지보다 아래의 왼쪽에
두고 차선, 회전 안내, 하단 바를 가리지 않는지 본다. 기존 경로 유지, 교통 상황 확인,
경로 변경, 재탐색, GPS 약화 안내가 버스전용차로와 같은 자동 닫힘 토스트에 표시되는지
확인한다. GPS 복구 후 다시 신호가 약해지는 경우와 메뉴를 여닫을 때도 확인한다.

## 2026-12-06 iOS 내부 TestFlight — 1.3.7

최신 Apple 업로드보다 큰 빌드 번호와 IPA의 채널·런타임을 확인하고 Apple 처리 `VALID`와
`internal` 그룹의 빌드 접근을 검증한다. 경로 미리보기 지도의 새 도착지로 안내가 시작되는지 확인한다.

## 2026-12-05 Android 첫 출시 내부 테스트 — 1.0.0

AAB의 패키지, 업로드 서명, 증가한 버전 코드, `internal-play` 채널과 Expo 런타임 1.0.0을
대조한다. Play에서 이전 테스트 빌드를 업데이트해 Android 정책이 없을 때 바로 시작하고,
테스트용 Android 정책의 최소 버전이 설치 버전보다 높으면 Google Play로 연결되는지
확인한다. iOS 앱 버전·런타임과 시작 정책은 iOS 기준으로 확인한다.

## 2026-12-03 Android 경로 미리보기 첫 지도 — 1.3.4 / native65

길찾기 입력에서 경로 보기를 눌러 라이트·다크 각각의 첫 지도 바탕과 타일이 같은
테마로 표시되는지 본다. 경로 카드 조회와 지도 맞춤이 이어지는지도 확인한다.

## 2026-12-03 Android 마커 전환과 GPS 토스트 — 1.3.4 / native64

등록 장소를 고른 상태에서 다른 등록 장소와 기본 POI를 눌러 선택 핀이 각 좌표에
나타나는지 확인한다. 길안내 지도가 하단 바 뒤까지 이어지는지 확인하고, GPS 신호가
약할 때 토스트가 잠깐 표시된 뒤 사라지는지 본다. 새로고침과 차선 안내는 하단 바 위에
놓이는지 확인한다.

## 2026-12-03 Android 지도 선택과 안내 하단 바 — 1.3.4 / native63

등록 장소와 즐겨찾기 아래의 지도 심벌이 같은 장소 상세를 열고 일반 선택 핀을 중복
표시하지 않는지 확인한다. 안내에서 하단 바가 지도와 시스템 내비게이션 영역 사이에
제자리에 놓이는지 확인한다. 탐색 중 현재 위치로, 새로고침, 메뉴를 확인한다.


## 2026-12-02 실주행 길안내 — native62

iOS와 Android에서 GPS가 끊기거나 재탐색 중에도 마지막 진행 위치를 유지하는지 본다.
지도 탐색을 끝내면 진행 위치와 함께 막대가 다시 표시되는지 확인한다. Android에서 차선과
대안 경로 안내가 겹치지 않고 현재 위치 복귀 카메라가 한 번의 이동으로 끝나는지 확인한다.

## 2026-12-02 경로 막대 내 위치 아이콘 — native58

첫 GPS 대기, 경로 매칭 지연, 재탐색 중에 내 위치 아이콘이 계속 보이는지 확인한다.
지도 탐색에서는 막대와 함께 숨기고 현재 위치로 돌아오면 둘 다 표시한다.

Android RN과 WebView 폴백에서 첫 GPS 대기·지도 복귀·재탐색 중 화살표를 확인한다.

## 2026-12-01 길안내 경로 막대 — native57

안내 중 GPS 단절, 재탐색 성공·실패, 기존 경로와 새 경로의 교체, 메뉴와 도착 대기에서
막대와 마지막 위치가 계속 보이는지 확인한다. 지도 이동과 전체 경로 탐색에서는 숨기고
현재 위치로 돌아오면 다시 표시한다.
Android RN과 WebView 폴백에서 ‘현재 위치로’를 누르면 카메라 이동과 경로 막대의
오른쪽 등장 효과가 함께 시작되는지 확인한다. 연속 탭, 복귀 중 지도 터치, 모션 감소
설정에서도 경로 막대와 현재 위치 버튼의 표시가 자연스러운지 확인한다.

## 2026-11-29 iOS TestFlight 시작 음성 — 1.3.5/native56

IPA 안의 음원이 “길안내를 시작합니다.” 한 문장인 44.1kHz·128 kbit/s·모노 MP3인지 확인한다.
첫 안내 시작의 음성이 한 번 재생되고 도착 후 복귀 안내에서 다시 재생되지 않는지 확인한다.

## 2026-11-29 iOS 길안내 하단 패널 폴백 — native55

iOS에서 RN Surface 준비 실패를 재현해 UIKit 하단 바의 시간과 거리, 숫자·단위 서체,
도착 대기 중 마지막 요약 보존과 새로고침·메뉴를 확인한다.

## 2026-11-29 길안내 하단 요약 서체 — native54

iOS·Android의 RN 패널과 Android WebView 폴백에서 남은 시간·거리 숫자와 단위가 같은
스타일로 표시되는지 확인한다. 좁은 화면과 미터·킬로미터 전환에서도 한 줄 배치를 확인한다.
RN·UIKit·WebView에서 새로고침·메뉴의 양쪽 배치와 48×48 터치 영역,
가운데 목적지·시간·거리의 표시를 확인한다.

## 2026-11-29 Android 하단 탭과 지도 마커

새 Android 바이너리에서 라이트·다크와 제스처·3버튼 모드별로 탭 표면, 시스템 버튼 뒤
지도, 탭 선택과 미읽음 점을 확인한다. 설치 또는 OTA 후 지도 이동·축소에서 기존 마커가
깜빡이지 않고 임시 휴업과 오래된 위험 제보의 흐린 표시가 유지되는지 확인한다.

## 2026-11-25 길안내 경로 막대 후보 — native53

주간·야간에 지도와 막대의 교통 상태색과 통제 사선을 대조한다. Android는 RN과 네이티브 폴백을 확인한다.
두 플랫폼에서 재탐색 후 동일 경로의 진행 위치 보존과 실제 경로 교체 시 초기화를 확인한다.

## 2026-11-22 길안내 GPS 표시 후보 — 1.3.2/native52

두 플랫폼의 실제 기기에서 GPS 전환 시 지도·교통 막대 표시를 대조한다. Android는
RN과 네이티브 폴백의 색도 확인한다.

## 2026-11-19 Android 중앙 안내와 날씨 아이콘 — 1.3.2/native49

시간별 예보의 상태를 색으로 구분한다. 길안내 지도 중앙의 회전 화살표와
남은 거리는 표시되는 동안 위치가 위아래로 튀지 않는다.

## 2026-11-18 Android 정합 후보 — 1.3.2/native48

Android RN 길안내·메뉴·교통 막대를 포함한 새 바이너리에서 지도 시트 확장·축소·닫기,
활동의 장소/리뷰 진입, 키보드 가림, 집·회사 계정 동기화를 확인한다. 로컬 QA APK와
Play 서명 AAB는 구분한다. 스토어 제출·공개 OTA 전에는 새 runtime과 서명·기능을 검증한다.

## 2026-11-11 iOS 길안내 RN TestFlight 후보 — 1.3.2

승인된 1.3.1의 빌드 제출이 닫혀 앱 버전과 Expo 런타임을 1.3.2로 올린다.
native42/production 빌드에서 RN 하단 바와 메뉴를 실기기로 확인한다.

## 2026-11-10 iOS 길안내 RN 후보 — 1.3.1/native42

신규 바이너리에서 하단·메뉴 렌더링, 지도 터치, 하단 안내 알림, 현재 위치 복귀,
음량, 목적지 변경과 종료를 확인한다. 빌드 81의 제출 기록과 별개인 소스 후보이며
TestFlight와 OTA를 진행하기 전에 기기와 네이티브 호환 범위를 대조한다.

## 2026-11-09 TestFlight — 1.3.1

1.3.1 마케팅 버전, 빌드 번호, Expo 런타임 1.3.1과 production 채널을 대조하고 App Store Connect 업로드 결과를 확인한다.

## 2026-11-08 App Store 제출 후보 — 1.3.0

1.3.0 iOS 빌드의 마케팅 버전과 Expo 런타임, production 채널을 확인한다. App Store Connect 업로드와 실제 심사 제출은 별도로 확인한다.

## 2026-11-04 선택·필터 후속 후보(native41 계약 유지)

INTERACTION-029의 네이티브 내부 선택 보완과 고정 크기 필터를 준비했다. 새 바이너리·
실기기 영상 비교는 아직이며 기존 설치본/70번 TestFlight에 적용된 것으로 표기하지 않는다.
이번 범위는 소스 검증·커밋까지다. 상세는 release-compatibility.md를 따른다.

## 2026-11-04 native41 로컬 검증 완료

source71cee95의1.2.11(로컬1)/internal-testflight 빌드를 iPhone16에 무선 설치하고 두 UI
검사를 통과했다. 서체/분류/행/메뉴/테마/약관 확인 범위와 미검증 항목은
release-compatibility.md의 native41 로컬 기록을 따른다. main 푸시·OTA·TestFlight·심사는
하지 않았으며 기존70번/native39를 바꾼 것이 아니다. 아래는 당시 후보 상태로 보존한다.

## 2026-11-04 최신 소스 후보 — 1.2.11/native41

활동 선택을 먼저 반영하고 초기 목록은 스켈레톤으로 준비한다. 배경 재조회가 당겨서 새로고침
UI를 움직이지 않도록 분리했다. 설정 Glass 확대의 부모 잘림을 없애고 드롭다운은 시각 높이를
줄인다. 앱 소유 RN/SwiftUI·탭 글꼴을 Pretendard로 맞추고 설정 행을56pt 이상, UIKit 선택을44pt
이상으로 조정한다. 제보의 장소/위험/건의만 같은 세그먼트를 사용한다.
앱/runtime1.2.11·API1은 유지한다. 새 native41 빌드·실기기 검증·푸시·TestFlight/OTA·심사는
사용자 승인 전이며 기존 설치본/native40·TestFlight70/native39와 구분한다. TYPE-001 및
release-compatibility.md를 기준으로 서체·큰 글자·선택/테마·새로고침·기존 기록 보존을 확인한다.
아래 기록은 당시 상태로 보존한다.

## 2026-11-04 후속 로컬 검증 완료 — native40

사용자 승인으로 Xcode27 Release1.2.11(로컬 build1)/internal-testflight를 물리 기기에 설치했다.
메뉴·분류·테마·설정 행·약관 진입을 검증했고 인라인 Host safe area/접근성 이름 보완도 반영했다.
최종53.096초 XCUITest와 타입·JS514개·릴리스 검사가 통과했다. TestFlight70(native39)을 바꾼
것이 아니며 새 TestFlight/App Store 업로드·OTA는 하지 않았다. 실제 큰 글자/VoiceOver 검증은
남아 있다. 상세 근거는 release-compatibility.md의 로컬 native40 기록을 따른다.
아래 문구는 각 시점의 후보/승인 상태로 보존한다.

## 2026-11-04 최신 로컬 후보 — 1.2.11/native40, iOS 기본 선택 UI

직접 의존성 Expo UI57.0.26으로 내 제보 드롭다운·활동/테마 선택과 설정 행을 네이티브로 표시한다.
INTERACTION-027/NOTIFY-007에 따라 기존40 미만 바이너리·미지원 플랫폼은 기존 RN UI를 유지한다.
앱/runtime1.2.11·API1을 유지하며 사용자는 구현·검증·커밋을 승인했다. 푸시·새 앱 빌드·기기 설치·
TestFlight/OTA·심사 제출은 아직이다. 실제 native40의 메뉴/큰 글자/테마/접근성 QA가 필요하다.
기존70번(native39)에 포함된 것으로 간주하지 않는다. 아래 기록은 이전 시점의 사실로 보존한다.

## 2026-11-04 최신 후속 후보 — 1.2.11/native39

NAV-063의 목적지 도착 종료 확인(예/아니오·10초 무응답 안내 유지)을 새 네이티브 기능으로
추가한다. 길찾기 검색 Glass·미리보기 일반 X·활동의 스크롤 필터를 함께 다듬는다.
사용자 승인 범위는 main 푸시·production 빌드·TestFlight 업로드다. 실주행의 실제 도착 시점은
새 바이너리 확인 대상이며 App Store 심사·공개 출시·OTA는 진행하지 않는다.
아래 이전 후보 기록은 당시 상태로 보존한다.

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

## 2026-10-26 1.2.10(61) App Store 심사 재제출 완료

사용자가 릴리즈 노트 작성과 제출을 명시적으로 요청해 TestFlight **1.2.10(61) /
native23 / API1**, source `08d9d6d`를 선택했다. ASC build
`cb5c03f3-696f-4032-9b5b-a72e94aae763`의 VALID·비만료 상태를 확인했다.
한국어 새로운 기능은 `config/release-notes.json`의6개 항목과 같은452자이며 안내 음량·종료만
남긴 메뉴, 안내 중 경로 변경·주유소 검색·위험 제보 제외, 검색·상세·시작 대기 개선을 반영했다.
기존 설명·키워드·마케팅 URL·홍보 문구·지원 URL은 저장 전후 대조해 보존했고 스크린샷8개와
심사 연락처·데모 계정 필수 항목도 확인했다.

ASC version `14bc99d9-83d0-47ac-aa21-b0cf87786d6d`, review submission
`81e71b33-f110-469f-b2da-85ed61ed79e4`의 **WAITING_FOR_REVIEW**를 확인했다.
출시는 **MANUAL**을 유지한다. 공개 출시·새 빌드·추가 OTA·원격 정책 변경은 하지 않았다.
아래 미제출·개발자 취소·60번 제출 기록은 당시의 사실로 보존한다. SDK 재안내 오류 수정이
아니라 해당 기능 제외를 담은61번 심사 제출이다.

## 2026-10-26 안내 메뉴 축소 TestFlight61 전달 완료

사용자 “올려” 승인 후 source `08d9d6dd6f944cef895960923c949d42bcbfe708`을 main에 푸시하고
production **1.2.10(61) / native23 / API1**을 빌드·업로드했다. 안내 상세 메뉴는 음량과
맨 아래 종료만 제공하며, 기존60번의 네이티브 메뉴 제거는61번 설치가 필요하다.
ASC build `cb5c03f3-696f-4032-9b5b-a72e94aae763`의 **VALID / IN_BETA_TESTING**,
한국어 TestFlight 테스트 안내 저장·내부 전체 빌드 접근·자동 알림 활성 상태를 확인했다.
EAS submission은 `52c810cd-ce9c-49cf-a8ae-86f58fe59d33`이다.

425개 JS 테스트·타입·릴리스 검사·네이티브 세션/WKWebView 검사와 리뷰·CI가 통과했다.
IPA 서명·runtime1.2.10·production 채널, 소스와 같은 메뉴 HTML·JS 차단 정책 및 제거된
capability 부재를 확인했다. SHA256은
`7d05014d1c3fc85f934a95dc397134fe3762e18708d4bf5c18aedcd131ab3dfd`이다.
내장 JS의 commitTime은 기존 production OTA보다 최신이며 이번 전달에서 추가 OTA는 발행하지 않았다.
기존 Sentry 인증 누락으로 심볼·일치하는 Hermes 소스맵은 비공개 보관해 별도 후속으로 추적한다.
App Store1.2.10은 DEVELOPER_REJECTED/MANUAL 상태를 유지하며 새 심사 제출·공개 출시는
하지 않았다. 아래 준비·과거 심사 제출 기록은 당시 사실로 보존한다. 이번 기능 제외가 원래
SDK 재안내 오류 해결을 뜻하지 않으며, 실기기 확인은61번에서 진행한다.

## 2026-10-26 안내 메뉴 축소 후보 준비(미배포)

사용자 지시로1.2.10 안내 상세 메뉴는 음량·종료만 남긴다. 다른 경로·목적지·경유지 편집,
주유소 검색·위험 제보와 지도 POI의 안내 목적지 변경을 닫는다. 새 안내 시작 전의 검색·경로
선택·경유지 설정과 현재 안내·새로고침·현 위치 복귀는 유지한다. NAV-039에 따른 기능 제외이며
재안내 SDK 오류를 해결했다고 표시하지 않는다. 앱/runtime1.2.10·native23/API1 후보이다.
네이티브 HTML·메뉴 이벤트 계약 변경이므로 새 바이너리가 필요하다. 릴리스 노트도 제외 기능을
반영해 로컬 후보로 정리했다. ASC 읽기 확인 결과 현재 버전은 DEVELOPER_REJECTED/MANUAL이며,
새 build 업로드·연결·심사 재제출·공개 출시나 원격 정책 변경은 아직 하지 않았다.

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

## 2026-10-25 1.2.10 / native 21 TestFlight57 배포

길안내 주유소 검색은 GPS 수신 전 출발지, 일시 유실 시 5분 이내 최근 위치를 사용하고
기준을 표시한다. 최소 5곳을 목표로 5km씩 최대 30km까지 확장하며 진행 범위·조회 실패·
30km 빈 결과를 구분한다. 일반/고급휘발유와 거리/가격 정렬·유종별 캐시를 제공한다.
지도에서 출발·도착·경유를 선택하고 즐겨찾기 표시/검색 우선순위·집/회사/즐겨찾기 바로가기를
정리한다. 안내 종료와 별개로 도착 방문 기록을 저장하고 목록 캐시를 갱신한다.
앱/runtime1.2.10/native21/API1. 새 바이너리 57번에 반영했으며 56번에는 미반영이다.
타입·378개 자동 테스트·Functions lint/타입 검사·릴리스 정합성·iOS Release 시뮬레이터 빌드와 native 경계 테스트(failures=0)를 통과했고 리뷰 지적 4건을 해결했다. 실기기 전체 흐름·실제 방문 쓰기는 확인 전이다.
source `b6c82c6` 푸시·gas-stations version12 배포·production 1.2.10(57) 빌드/업로드를 완료했다.
ASC VALID/IN_BETA_TESTING·한국어 테스트 안내 저장·내부 접근/자동 알림을 확인했다.
Sentry 심볼은 기존 업로드 인증 누락으로 비공개 보관 중이다. OTA·심사 제출·공개 출시는 하지 않았다.

## 2026-10-24 1.2.10 (52) / native 15 TestFlight 배포 완료

source `32ac8d1`의 격리 worktree에서 production **1.2.10 (52) / native 15 / API 1**
App Store용 IPA를 로컬 EAS로 빌드했다. 클라우드 시도 50번은 월간 Free iOS 빌드 한도로
거절되어 build ID가 없다. 첫 로컬 시도 51번은 CocoaPods 실행 의존성 오류로 중단했고,
fastlane/CocoaPods를 준비한 후 52번을 완료했다. 요금제 변경·중복 Apple 업로드는 하지 않았다.

IPA의 iphoneos·1.2.10(52)·runtime1.2.10·production 채널과 내장 HTML 원본 일치,
새 native selector를 확인했다. App Store 프로파일(기기 목록 없음/get-task-allow=false)과
codesign deep/strict를 통과했다. IPA SHA-256은
`692d371044e2123ff25500f9775de1aa8c0e03614ac31e569c6ec8bc4cce509b`다.
정확히 검증한 IPA를 --path로 EAS submission `15abf93a-d927-4615-a8b3-e0031f045ee5`에
제출했고 FINISHED/error 없음을 확인했다. ASC build `c917f291-27b1-4981-8b39-23a46feecc0d`의
**VALID / IN_BETA_TESTING**과 internal 그룹 전체 빌드 접근, 한국어 테스트 안내 저장 결과를
대조했다. 경로 카드 여백·반투명 복귀 버튼/간격·메뉴 아이콘·음소거 0%↔100%를 포함한다.

330개 테스트·타입·릴리스·실제 UIKit/WK 검사와 리뷰를 통과했다. 로컬 빌드의 Sentry 심볼
업로드는 인증 부재로 실패했고 SENTRY_ALLOW_FAILURE를 해당 빌드 프로세스에만 사용했다.
dSYM ZIP·소스맵·번들·전체 Xcode 로그를 로컬 비공개 산출물 디렉터리에 보관했다. 앱의 오류
수집 코드는 유지하며 Sentry 심볼 업로드는 후속 인증 후 처리해야 한다. 생성 작업 디렉터리와
서명 작업 데이터가 포함될 수 있는 명령 로그는 제거했고 EAS의 키체인 정리도 확인했다.
Expo doctor의 최신 patch 권고 외 소스·의존성은 바꾸지 않았다.

미커밋 자료는 빌드에서 제외했고 Git 푸시·심사 제출·공개 출시·OTA·원격 정책 변경은 하지 않았다.
실제 기기 지도 합성·음성 청취는 52번에서 확인한다. 아래 미빌드 기록은 당시 이력으로 보존한다.

## 2026-10-24 native 15 TestFlight 빌드 승인

사용자가 `defae42`의 새 iOS 빌드와 TestFlight 업로드를 승인했다. 앱/runtime **1.2.10 /
native 15 / API 1**을 유지하고 remote autoIncrement로 새 번호를 쓴다. 경로 카드 여백,
반투명 복귀 버튼·간격·메뉴 아이콘, 음소거 0%↔100% 전환을 포함한다.
330개 테스트·타입·릴리스·실제 UIKit/WK 검사와 리뷰를 통과했다. 미커밋 자료를 제외한
격리 소스로 산출물·Apple 내부 테스트 상태까지 확인한다. 이번 승인은 빌드·TestFlight이며
Git 푸시·심사 제출·공개 출시·OTA·원격 정책 변경은 하지 않는다.

## 2026-10-24 1.2.10 / native 15 경로 카드·복귀 아이콘·음소거 전환 후보

경로 옵션의 고정 최소 높이와 상하 여백을 줄이고 가로 스크롤의 세로 확장을 막는다.
복귀 버튼은 GPS 수신 대기 행과 같은 방향 화살표를 쓰고 footer와 간격을 10pt로 늘린다.
다른 경로는 분기 화살표, 경유지 편집은 세 지점 연결 아이콘을 쓴다. 음소거를 누르면 0%,
다시 누르면 100%이며 range·아이콘·접근성 이름을 함께 갱신한다.
앱/runtime 1.2.10, native 15/API 1 로컬 후보다. 기존 TestFlight 49번(native14)은 유지하며
이번 변경의 푸시·새 빌드·TestFlight 업로드는 하지 않았다.

## 2026-10-24 1.2.10 (49) / native 14 TestFlight 배포 완료

source `9e8791509150a1b4aa26b3677e28b6dc0ed00fba`를 main에 푸시하고 격리 worktree에서
production **1.2.10 (49) / native 14 / API 1**을 빌드했다. EAS build
`87a5735e-b038-420d-a868-1c350ba754ef`은 FINISHED이며 커밋 일치를 확인했다.
실제 IPA의 iphoneos·1.2.10(49)·runtime1.2.10·production 채널, 하단 HTML 원본 일치와
동 주소 조회/새로고침/위치 만료/메뉴 safe area selector 포함을 확인했다. IPA SHA-256은
`cfb414c47fb6bd7abee8f97f4064a3477e763a0b07b8b5fd297f64ae51f985d3`이다.

정확한 build ID로 EAS submission `9359df6d-5287-404b-9640-c51dcb1bf3ac`을 제출해
FINISHED/error 없음과 ASC build `ca493c0c-bd3e-457c-b2dc-119580898f92`의
**VALID / IN_BETA_TESTING**을 확인했다. internal 그룹은 모든 빌드에 접근하며 한국어 테스트
안내 저장 결과를 대조했다. 새 키 생성·중복 업로드 없이 기존 등록 ASC 키를 사용했다.

48번 이후 위치 이름 보존/만료와 바닥 메뉴, 밝은 브랜드 하단, 새로고침 토스트, 동 주소 폴백과
한 줄 표시를 포함한다. 330개 테스트·타입·릴리스 검사·실제 UIKit/WK 세션 검사와 리뷰를
통과했다. 실제 주행·현장 주소 정확도는 49번에서 확인한다. 미커밋 자료는 제외했고
심사 제출·공개 출시·OTA·원격 정책 변경은 하지 않았다. 아래 미배포 기록은 당시 이력이다.

## 2026-10-24 native 14 TestFlight 빌드 승인

사용자가 `1a10854`·`ae7cf1c`의 푸시와 새 iOS 빌드·TestFlight 업로드를 승인했다.
앱/runtime **1.2.10 / native 14 / API 1**을 유지하고 remote autoIncrement로 새 번호를 쓴다.
위치 표시·바닥 메뉴·브랜드 하단·새로고침 토스트·동 주소와 한 줄 표시를 포함한다.
330개 테스트·타입·릴리스 검사·실제 UIKit/WK 세션 검사(failures=0)와 리뷰를 통과했다.
미커밋 자료를 제외한 격리 소스로 빌드해 산출물과 Apple 처리·내부 테스트 상태를 확인한다.
이번 승인은 TestFlight까지이며 심사 제출·공개 출시·OTA·원격 정책 변경은 포함하지 않는다.

## 2026-10-24 1.2.10 / native 14 밝은 안내 바·새로고침 토스트·동 주소 후보

안내 바는 브랜드 카드 색(라이트 #FAFAFA/다크 #18181B)으로 밝히고, 새로고침 요청 시
더 어두운 토스트로 하단 바를 잠깐 덮는다. 완료 콜백 없는 재탐색을 성공으로 표현하지 않는다.
도로명이 없으면 기존 카카오내비 SDK 역지오코딩의 시군구·동을 사용한다. 30초 호출 제한과
150m/120초 메모리 캐시, 위치·동의·세션 검사로 늦은 응답을 버린다. 주소·목적지는 항상
한 줄 말줄임이며 위치 이용 중지·GPS 유실 시 오래된 주소를 표시하지 않는다.
앱/runtime 1.2.10, native 14/API 1 로컬 후보. 기존 TestFlight 48번(native12)에 미반영이며
푸시·새 빌드·업로드는 하지 않았다.

## 2026-10-24 1.2.10 / native 13 하단 위치 정보·메뉴 바닥 배치 후보

48번 피드백으로 빈 도로명 콜백이 최근 이름을 즉시 지우지 않게 보완한다. 이름은 마지막
유효 GPS 시각부터 최대 10초만 유지하며 GPS가 유효하지 않으면 즉시 폐기한다. 이름 없는
새 콜백으로 이름의 유효 시간을 연장하지 않는다. 도로명/시설명을 못 받으면 `도로명 정보 없음`,
GPS가 없거나 오래됐으면 `GPS 수신 대기`를 현재 위치 아이콘 옆에 표시한다.
메뉴 배경은 화면 전체 너비로 바닥까지 붙이고 홈 인디케이터 여백은 시트 내부에 둔다.
접힌 안내 바의 떠 있는 위치와 별도 웹뷰·애니메이션은 유지한다.
앱/runtime 1.2.10, native 13/API 1의 로컬 후보이며 새 바이너리가 필요하다.
기존 48번은 native 12다. 이번 변경의 푸시·빌드·TestFlight 업로드는 아직 하지 않았다.

## 2026-10-24 1.2.10 (48) TestFlight 배포 완료

사용자 승인으로 main을 `cd90af234ff56746ddd79b6afe33521c5608ddd8`까지 푸시하고,
동일 커밋의 격리 worktree에서 production **1.2.10 (48) / native 12 / API 1**을 빌드했다.
EAS build `6225b163-99c9-4cca-bd68-bf74b69f9be7`의 FINISHED와 소스 일치를 확인했다.
IPA의 iphoneos·앱 버전/48번·runtime 1.2.10·production 채널, 하단 HTML 원본 일치와
네이티브 메뉴/지도 클래스·map-state callback 포함을 확인했다. IPA SHA-256은
`d65f6fddba82a8746be806b7211c67210e0de438cff6fb06bde8eb038361bdac`이다.

EAS submission `d532d667-3a0c-4e96-9362-d9dd06656a77`은 FINISHED/error 없음이다.
Apple build `26017724-2413-4dc2-af33-8c27dde2e846`의 **VALID / IN_BETA_TESTING**과
internal 그룹의 모든 빌드 접근을 확인했다. 한국어 테스트 안내 저장 결과도 대조했다.
EAS changelog 동시 등록은 요금제 제한으로 거절되어 해당 옵션 없이 제출하고 ASC에서
안내를 별도로 저장했다. 중복 업로드나 새 인증키 생성은 하지 않았다.

별도 메뉴 시트·지도 이동 후 현재 위치 복귀·하단 위치 가독성·경로 카드 peek와 로딩 개선을
포함한다. 330개 테스트·타입·릴리스 검사·리뷰 및 시뮬레이터 검증을 통과했다. 실제 주행과
기기 지도 제스처는 48번에서 확인한다. App Store 심사 제출·공개 출시·OTA·원격 정책 변경은
하지 않았으며 candidate 1.2.10을 유지한다. 아래 미업로드 기록은 당시 이력으로 보존한다.

## 2026-10-24 1.2.10 TestFlight 업로드 승인

사용자가 최신 main 푸시와 production iOS 새 빌드·TestFlight 업로드를 승인했다.
소스 기능 기준은 `02ec3e2`, 앱/runtime 1.2.10, native 12/API 1이다. 빌드 번호는 EAS의
원격 autoIncrement로 새로 부여하며 최종 build ID·산출물·Apple 처리 결과는 후속 기록한다.
330개 테스트·타입·릴리스 검사와 outgoing 리뷰를 통과했다. 미커밋 README·마케팅·로컬
설정을 제외한 깨끗한 커밋에서 빌드한다. 후보·최소 실행 버전·원격 정책은 유지한다.
TestFlight 테스트 범위이며 App Store 심사 제출·공개 출시·OTA는 포함하지 않는다.

## 2026-10-24 1.2.10 / native 12 지도 복귀·별도 메뉴 시트 후보

지도 팬/줌/회전 콜백에 현재 위치로 표시를 연결하고 SDK 현재 위치 복귀 시 숨긴다.
메뉴는 footer를 대체하지 않고 미리 준비한 별도 웹뷰를 native 바텀시트로 올린다.
위치·목적지 아이콘과 대비를 개선하고 미리보기 단독 로딩 제거·세번째 경로 카드 일부 노출을 적용한다.
미출시 1.2.10/native 12/API 1. 이번 검증은 사용자 요청대로 시뮬레이터에서 하며 외부 배포는 하지 않는다.

## 2026-10-24 1.2.10 / native 11 안내 복귀·가독성 후보

길안내 메뉴에서 연 목적지 변경을 취소하면 기존 길안내 화면으로 복귀한다.
하단은 도착시각 대신 남은시간을 표시하고 시간 단위·거리·도로/목적지 글자·메뉴 아이콘을 키운다.
현재위치 구분은 위치 아이콘(도로명이 있으면 함께 표시), 목적지는 깃발 아이콘+목적지명이다.
지도 이동 시 SDK 현위치/확대·축소/2D·3D 컨트롤을 숨기고 하단 위 웹 현재 위치로 버튼을 쓴다.
원래 SDK 버튼 이벤트 연결을 재사용하며 확인 불가 시 native 컨트롤을 유지한다.
미출시 1.2.10/native 11/API 1, 로컬 실기기 설치 범위. 푸시·OTA·Apple 제출은 하지 않는다.

## 2026-10-24 1.2.10 / native 10 실기기 피드백 후보

경로 보기 CTA만 로딩을 표시하고 경로 대안은 가로 한 줄로 스와이프한다.
길안내 하단을 홈 인디케이터 위로 띄우고 도착시각·거리 위에 현재 도로명/목적지를 5초마다 교대한다.
소요시간 설명·메뉴 X를 제거하고 최소 음량 아이콘으로 즉시 음소거한다.
GPS가 없어도 다른 경로/목적지/경유지 편집은 열며, 실제 안내 변경 때 최신 위치를 요구한다.
위치 확인 실패 시 편집을 보존하고 재시도를 제공하며 진입 오류는 native 안내 위에 알린다.
SDK의 GPS 경고 문구·위치 공개 API는 없어 원문을 보존한다. 코스 샘플 경유 고정 정책은 유지한다.
앱/runtime 1.2.10, API 1, candidate 유지. 로컬 실기기 테스트 범위이며 원격 배포·Apple 제출은 하지 않는다.

## 2026-10-24 1.2.10 / native 9 로컬 레이아웃 후보

접힌 길안내 하단은 도착시각·거리 중심의 68pt 바로 줄이고, 오른쪽 메뉴를 펼치면
상단 음량 range, 한 줄 아이콘 기능, 하단 안내 종료 버튼을 표시한다. 펼친 시트 뒤 지도는
어둡게 처리하고 바깥 탭으로 닫는다. 새로고침은 접힌 바의 왼쪽을 유지한다.
색상은 앱의 모노크롬 브랜드 팔레트를 쓰고 음량 slider 채움만 기존 파랑을 유지한다.
SDK 회전 안내 데이터/레이아웃은 보존한다.
기존 미출시 native 8 후속이며 로컬 실기기 테스트만 승인됐다. 원격 배포·새 TestFlight·심사는 미실행이다.

## 2026-10-24 1.2.10 / native 8 로컬 후보

길안내 하단을 앱 내 번들 웹 UI로 구성한다. 메뉴를 펼치면 상단 안내 음량 슬라이더,
위험 제보·경로 다시 찾기·목적지 변경·경유지 편집·길안내 종료가 나온다.
왼쪽 새로고침은 즉시 재탐색, 경로 다시 찾기는 현재 위치→목적지 경로 비교 미리보기다.
코스 샘플 경유지는 3개 초과 시 편집을 잠그고, 목적지/경유 경로 변경 시 원코스 완주로 세지 않는다.
외부 웹 콘텐츠는 로드하지 않으며 SDK 엔진·음성은 미리보기 중 유지한다.
1.2.9 공개 바이너리는 변경하지 않는다. 이 변경의 새 빌드·업로드·심사 제출은 아직 하지 않았다.
실제 주행·백그라운드 복귀·음량·도착 및 뒤로 복원은 새 바이너리 실기기 검증이 필요하다.

## 2026-10-21 native 7 안전운행 화면 차단 후보

**1.2.9 / native 7 / API 1** 로컬 후보다. SDK 안전운행 모드의 렌더 입구를 차단하고,
사후 안전운행 상태가 오면 SDK 뷰를 숨긴다(NAV-015). 목적지 유지·복귀 요청·수동 종료와
시작 음성은 유지한다. 43번에는 이 차단 경계가 없으므로 새 빌드가 필요하며 현재 푸시·
빌드·업로드·심사 재제출은 미실행이다. 새 바이너리에서 시작/도착/오류/이탈/재안내/
지도 이동/메뉴/앱 복귀와 종료·위치 철회를 실기기로 검증한다.

## 2026-10-21 native 6 로컬 후보

사용자가 1.2.9(42) 심사를 취소했다고 알렸다. 다음 후보는 **1.2.9 / native 6 / API 1**이다.
커스텀 시작 음성 “길안내를 시작합니다. 안전한 라이딩 되세요!”와 목적지 주변 안내 유지·
통과 후 원 목적지 복귀 요청(NAV-013/014)을 추가한다. 42번 산출물과 기존 심사 노트에
소급 반영됐다는 의미가 아니다. 새 빌드·업로드·심사 재제출은 아직 하지 않았다.
실제 도착/통과·GPS/오프라인·목적지 변경/종료 경합과 새 음성 청취는 새 바이너리에서 확인한다.

## 2026-10-20 1.2.9 새 제출본

- [x] 사용자 새 빌드·릴리스 노트·심사 제출 승인
- [x] 최신 앱/서버 타입 검사, 전체 285개 테스트, Edge Function lint·타입 검사, 릴리스 정책 검사
- [x] 네이버 교차 감지 코드 리뷰 (앱 네이티브 변경 없음)
- [x] 새 production 1.2.9 (42), EAS a701ba8c-43d8-4661-91e5-5bbf3926c01d·소스·버전·runtime·채널·실제 산출물 확인
- [x] Apple 직접 업로드·처리 완료 후 1.2.9에 실제 42번 연결·저장
- [x] KO 릴리스 노트·심사 메모 저장 후 재조회, 기존 심사 접근 설정 확인
- [x] 2026-10-21 00:17 KST 수동 출시 유지·심사 제출 완료, 심사 대기 중 확인

41번 이후 새 실제 기기 동작을 전부 검증했다는 의미는 아니다. 기존 미검증 실기기 항목은 아래 이력을 유지한다.


- [x] 2026-10-17 native 5 production 1.2.9 (41) 빌드·산출물 버전/runtime/채널·오디오 클래스/selector 검사
- [x] 사용자 승인 후 41번 Apple TestFlight 업로드 성공 (submission 597f22ed-ccf5-4871-abd4-9085d25a2547; Apple 처리 중)

- [ ] NAV-011 native 5 새 바이너리에서 음악/영상/Bluetooth와 음성 감쇠·복원, 연속/취소/전화 검증 (40번 미포함)

- [x] 2026-10-17 native 4 production 1.2.9 (40) 빌드·산출물 버전/runtime/채널·신규 selector 검사
- [x] 사용자 승인 후 40번의 Apple TestFlight 업로드 성공 (submission 31bcbf63-c3fb-490f-8c28-56723a527822; Apple 처리 중)

<!-- 2026-10-17 후속 후보: native 4. 기존 39번은 회귀 확인용이며 제출 확정본이 아니다. -->
- [ ] native 4 새 바이너리에서 실제 탭·팬·복귀·안전운행·종료/제보 검증
- [ ] 장소 서버 마이그레이션 선행 후 warm-cache 폐업·이전·외부 재등장 회귀 검증

# App Store 제출 체크리스트

순서대로 따라하면 됨. 각 항목 옆에 참조 문서/명령어 표기.

## 1.2.9 길안내 UI 후보 (2026-10-16)

- [x] 승인 후 새 1.2.9 (39) / native 3 production iOS 빌드·산출물 버전/runtime/채널 검사 (NAV-010)
- [ ] 새 바이너리 실기기 설치 (OTA 단독 반영 불가)
- [ ] 실주행 화면 지도 이동·전체 경로·구간 정보에서 종료·위험 제보 버튼이 함께 숨겨지는지 확인
- [ ] 일반 안내·도착 후 안전운행 복귀 시 두 버튼 복원, 종료·위험 제보 동작 확인
- [ ] 시뮬레이션 SDK 종료 버튼과 기존 자차 마커·안내 문구 회귀 확인
- [ ] 새 바이너리 검증 후 메타데이터 확정 및 제출·공개 배포 승인 확인

아래 1.2.8 기록과 검증은 이전 출시 이력이며 새 후보의 검증 결과로 사용하지 않는다.

## 1.2.8 재개 후보의 우선 게이트 (2026-10-10)

- [ ] Expo 57 / RN 0.86.3 / 최소 iOS 16.4의 네이티브 빌드·실기기 회귀 검증
- [ ] Xcode 27 / iOS 27 SDK의 scene 실행, 카카오 로그인·콜드/웜 링크 및 길안내 background/foreground 검증
- 성능 최적화·전체 반복 측정은 **출시 후로 보류**한다(2026-10-11 사용자 요청, PERF-006).
  예비 기록·검색 전후 비교·사진 smoke는 보존한다. 크래시·hang·핵심 기능 실패 점검은 유지한다.
- [ ] `docs/relaunch-readiness.md` 및 OPS-003의 운영·내부 테스트·심사 접근 조건 확인
- [ ] 푸시·운영 복구·빌드·제출·배포 승인 확인. 아래 과거 제출 순서를 바로 실행하지 않음
- [ ] 최종 릴리스 노트·메타데이터·실제 데이터 흐름 재확인

2026-10-11 OPS-007: 별도 심사 접근 코드는 제외한다. 이미 완료한 실기기 기능 검증과
사용자 정상 확인을 반복 요구하지 않는다. 남은 것은 고지 동기화·승인된 정상 서비스 진입과
최신 production 산출물의 서명·채널·버전·설치·실행 확인이다. 새 빌드나 환경 차이에서 문제가
발견된 경로만 추가 검증한다. 시행일은 2026-10-11로 확정했다(OPS-009).
고지·동의 적용·active 전환·production 빌드·검증·심사 제출은 승인됐다.
Git 푸시·판매 재개·전체 알림·웹 소개/공유 복구는 이번 승인 범위에서 제외한다.

2026-10-11 초기 소스 보완·자동 검사 결과는
[회귀 검증 보고서](reports/release-regression-2026-10-11.md)에 기록했다.
74개 자동 테스트 통과는 위 네이티브·실기기·TestFlight 체크를 대신하지 않는다.

2026-10-11 초기 후속 기록: 로컬 내부 Release 기본 길안내·사진·날씨·설정·콜드/웜 장소 링크
smoke와 스플래시 전환은 확인했다. 당시 최신 길안내·날씨/유가 실패 처리 소스는 미설치였다.

2026-10-11 최종 후속: 최신 소스의 로컬 내부 Release 재설치·기능 smoke 5개와 경로 미리보기
1개, 자동 테스트 114개가 통과했다. 내부 TestFlight 1.2.8 (36)의 Apple 처리·기존 internal
그룹(본인 1명) 연결과 테스트 안내 저장도 확인했다. TestFlight 배포 서명 앱의 실제 설치·전체
회귀와 App Store 심사 접근은 아직 별도이며 위 우선 게이트를 전체 완료로 체크하지 않는다.
과거 가입·새 앱 등록 단계는 첫 출시 참고이며 기존 앱을 다시 등록하지 않는다.

---

## Phase A: 사전 준비

### A-1. Apple Developer Program 가입 승인
- [ ] https://developer.apple.com/account 접속하여 **Team ID** 표시되는지 확인
- [ ] "Welcome to the Apple Developer Program" 이메일 수신 확인
- [ ] 개인 등록은 24~48시간 소요. 추가 서류 요청 메일 체크
> 현재 단계 (대기 중)

### A-2. App Store Connect 앱 등록
- [ ] https://appstoreconnect.apple.com 접속
- [ ] **My Apps → +** 클릭
- [ ] 정보 입력:
  - Platform: iOS
  - Name: **모토맵**
  - Primary Language: Korean
  - Bundle ID: **com.ridemap.app** (드롭다운에서 선택)
  - SKU: **ridemap-ios-001**
  - User Access: Full Access

### A-3. Sentry 세팅 (선택 — 런칭 후 적용 가능)
- [ ] https://sentry.io 가입 + 새 프로젝트(React Native, name: ridemap) 생성
- [ ] DSN 받아서 `.env`에 추가:
  ```
  EXPO_PUBLIC_SENTRY_DSN=https://...@oXXX.ingest.sentry.io/XXX
  SENTRY_ORG=your-org-slug
  SENTRY_PROJECT=ridemap
  ```
- [ ] Auth Token 발급 → EAS Secret 등록:
  ```bash
  eas secret:create --scope project --name SENTRY_AUTH_TOKEN --value sntrys_...
  ```

### A-4. 리뷰어용 테스트 계정 생성
- [ ] 앱에서 이메일/비밀번호로 가입:
  - Email: `apple-review@ridemap.app` (또는 본인이 사용 가능한 이메일)
  - Password: 영문/숫자/특수문자 8자 이상
- [ ] 로그인 정상 동작 확인
- [ ] 닉네임, 프로필 사진 등 설정

### A-5. 개인정보 처리방침 확인
- [ ] `https://motomap.kr/privacy` 접속 가능 확인 (로그인 없이 열림)
- [ ] 수집 항목과 앱 실제 동작 일치 확인 (`docs/app-store-submission.md` 섹션 3 비교)
- [ ] `npm run check:legal -- --ready`: 재개 시행일·실제 고지일·동의 버전 동기화 확인
  현재 active·시행일/고지일/동의 버전은 2026-10-11이다. 정식 `/privacy` 고지의 실제 배포를
  확인한다. 기존 동의 기록은 보존하고 새 수락은 별도 이력으로 받는다.

### A-6. 최소 시드 데이터 확인
- [ ] 앱 첫 실행 시 빈 화면 아닌지 확인
  - 지도: 마커 표시됨
  - 코스: 카드 1개 이상
- [ ] 없으면 `scripts/seed-bike-cafes.mjs` 실행

---

## Phase B: 빌드 & TestFlight

### B-1. EAS 빌드 (production)

```bash
cd /Users/iseung-u/Projects/motomap
set -a && source .env && set +a
eas build --platform ios --profile production
```

Distribution Certificate, Provisioning Profile, Push Key와 ASC API Key는 EAS에 등록되어 있다. 새 capability를 추가했다면 EAS가 갱신한 프로비저닝 프로파일을 사용하는지 빌드 로그에서 확인한다.

빌드 시간: **15~30분** (Expo 클라우드)

### B-2. TestFlight 자동 업로드

빌드 완료 후:
```bash
eas submit --platform ios --id <PRODUCTION_BUILD_ID> --profile production
```

자동으로 ASC에 업로드됨. 5~10분 후 ASC > TestFlight 탭에서 빌드 확인 가능.

`<PRODUCTION_BUILD_ID>`는 승인된 production 빌드의 실제 ID로 바꾼다. 제출 전 버전·runtime·
빌드 profile과 채널을 확인하고 `--latest`는 쓰지 않는다. 가장 최근 빌드가 내부 채널일 수
있으며 내부 검증 바이너리를 공개 제출본으로 오선택하면 안 된다.

### B-3. TestFlight 내부 테스트
- [ ] ASC > TestFlight > 빌드 선택 → **Provide Export Compliance Information**
- [ ] "No, my app does not use encryption" 선택
- [ ] TestFlight 앱(iPhone)에서 직접 설치 후 동작 확인
  - 지도 로딩
  - 검색
  - 장소 상세
  - 코스 목록
  - Apple·카카오·네이버·Google 신규 가입, 취소, 로그아웃 후 재로그인
  - 기존 이메일 계정에 각 소셜 로그인 연결 후 사용자 ID·기존 데이터 유지
  - 소셜 신규 가입 중 온보딩 취소 후 미완료 계정 정리
  - 앱 재실행 후 보안 저장소 세션 유지
  - 리뷰 작성
  - 내 바이크·라이딩 기록과 이미지 공유 카드
  - 장소·코스 `https://motomap.kr/...` 유니버설 링크
  - 햅틱 켜기·끄기
  - 경로 미리보기와 실제 이륜차 길안내

---

## Phase C: 스크린샷

### C-1. 시뮬레이터 캡처 (Maestro 자동화)

설치 안 됐으면:
```bash
brew tap mobile-dev-inc/tap && brew install maestro
```

시뮬레이터에서 6.9" 디바이스 실행 후 앱 설치 → 자동 캡처:
```bash
# 시뮬레이터 부팅
xcrun simctl boot "iPhone 16 Pro Max"
open -a Simulator

# 상태바 9:41 고정
xcrun simctl status_bar booted override \
  --time "9:41" \
  --batteryState charged --batteryLevel 100 \
  --cellularBars 4 --wifiBars 3

# 앱 빌드 + 설치 (로컬)
npx expo run:ios --device "iPhone 16 Pro Max"

# 스크린샷 자동 캡처
maestro test .maestro/main.yaml --debug-output ./screenshots
```

상세는 `.maestro/README.md` 참조.

### C-2. 수동 보완

자동 캡처로 안 되는 화면이나 데이터 부족한 화면은 시뮬레이터에서 수동 캡처:
- 단축키: **Cmd + S** (바탕화면 저장)
- 또는: `xcrun simctl io booted screenshot ~/Desktop/manual_XX.png`

### C-3. 체크
- [ ] 최소 3장 (권장 6~8장)
- [ ] 해상도 1320×2868 (6.9") 확인
- [ ] 본인 정보 가리기 (이메일/닉네임 노출 무방)
- [ ] 알림/모달 떠있는 상태 X
- [ ] Lorem ipsum 같은 더미 텍스트 X

---

## Phase D: ASC 메타데이터 입력

`docs/app-store-submission.md` 의 각 섹션을 참조하여 ASC에 복붙.

### D-1. App Information
- [ ] Subtitle: `바이커 장소, 코스, 이륜차 길안내`
- [ ] Privacy Policy URL: `https://motomap.kr/privacy`
- [ ] Category: Navigation / Travel
- [ ] Content Rights: Yes, necessary rights secured

### D-2. Pricing and Availability
- [ ] Free
- [ ] Korea, Republic of 만 선택

### D-3. App Privacy
ASC > App Privacy > **Get Started**
- [ ] Contact Info > Email Address
- [ ] User Content > Photos, Other User Content
- [ ] Identifiers > User ID
- [ ] Location > Precise Location
- [ ] Search History
- [ ] Usage Data > Product Interaction
- [ ] Diagnostics > Crash Data, Performance Data
- [ ] Tracking: **No**

각 항목별 설정 (모두 동일):
- Linked to user: **Yes**
- Used for tracking: **No**
- Purposes: **App Functionality** (Diagnostics는 + Analytics)

### D-4. Version Information (1.2.8)
- [ ] `config/release-notes.json`의 1.2.8 공지를 최종 회귀·승인 결과에 맞춰 확정
- [ ] **Promotional Text** (170자)
- [ ] **Description** (4000자)
- [ ] **Keywords** (100자)
- [ ] Support URL: GitHub Issues
- [ ] Marketing URL: `https://motomap.kr`
- [ ] Copyright: `© 2026 모토맵`
- [ ] **What's New**: `docs/app-store-submission.md` / `docs/app-store-listing.md`의 1.2.8 초안 최종 확정
- [ ] **Screenshots**: 6.9" Display에 드래그앤드롭

### D-5. App Review Information
- [ ] Sign-In Required: **Yes**
- [ ] Username: `apple-review@ridemap.app`
- [ ] Password: (Phase A-4에서 만든 비밀번호)
- [ ] Contact: 이름/전화/이메일
- [ ] preparing에서 production 앱으로 실제 진입 가능한 심사 경로 검증 (계정만으로는 해결되지 않음)
- [ ] Notes: `docs/app-store-submission.md`의 과거 1.2.7 노트를 그대로 복사하지 않고 1.2.8 KO+EN 노트 확정

### D-6. Age Rating
- [ ] **Edit** 클릭 → 설문 답변
- [ ] User-Generated Content: **Yes** (Infrequent/Mild)
- [ ] 나머지: 모두 None
- [ ] 결과: 4+

### D-7. Export Compliance
- [ ] Build > Export Compliance Information
- [ ] "Does your app use encryption?": **No**

---

## Phase E: 제출

### E-1. Submit for Review
- [ ] 모든 섹션 입력 완료 확인 (왼쪽 사이드바 체크마크)
- [ ] 우측 상단 **Add for Review** 클릭
- [ ] **Submit for Review** 클릭

### E-2. 심사 대기
- 평균 **24~48시간** (최대 7일)
- ASC > App Store > **Waiting for Review** → **In Review** → **Pending Developer Release** (또는 자동 출시)
- 이메일로 진행 알림 옴

### E-3. 승인 후
- [ ] **Release this version**: 수동 출시 or 자동 출시 선택
- [ ] 출시되면 **Ready for Sale** 상태 → App Store 검색 가능
- [ ] 첫 출시는 인덱싱에 몇 시간 걸림

---

## 자주 묻는 리젝 사유 & 대응

| 리젝 사유 | 대응 |
|----------|------|
| **2.1 App Completeness** — 빈 화면, 더미 데이터 | Phase A-6 시드 데이터 확인 |
| **5.1.1 Privacy** — Privacy Policy 누락/불일치 | Notion URL 공개 확인, 수집 항목 일치 |
| **2.3 Accurate Metadata** — 설명과 실제 기능 불일치 | Description 다시 검수 |
| **2.5 Software Requirements** — 위치 권한 사유 불명 | Info.plist 한국어 메시지 확인 |
| **1.2 User Generated Content** — 모더레이션 부재 | Notes 노트에 신고/차단/검토 흐름 명시 |
| **4.0 Design** — 디자인 결함 | 다크모드 대비, 상태바 안전영역 확인 |
| **2.1 Demo Account** — 테스트 계정 미작동 | A-4 계정으로 직접 로그인 테스트 |

---

## 리젝 시 대응 흐름

1. ASC > Resolution Center에서 리젝 사유 확인
2. 코드 수정 또는 메타데이터 수정
3. 코드 변경이면: 새 빌드 업로드 → 새 버전 제출
4. 메타데이터만이면: ASC에서 수정 → Submit 재시도
5. 사유 불분명하면 Resolution Center에서 **Reply**로 질문

---

## 출시 후 모니터링

- [ ] Sentry에서 크래시 발생률 모니터링
- [ ] ASC > Analytics에서 다운로드 수치 확인
- [ ] App Store 리뷰/별점 응답 (24시간 내 권장)
- [ ] 사용자 피드백 수집 → Phase 2 백로그 (`memory/project_phase2_backlog.md`) 참조
