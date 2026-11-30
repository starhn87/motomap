## 2026-11-30 Play 내부·비공개 테스트 — 1.3.4

Play 28 배포 소스에 지도·검색·길찾기 수정을 통합해 버전 코드를 올린다. 앱과 Expo 런타임 1.3.4, internal-play 채널과 native55/API1을 유지한다. 같은 AAB를 내부 및 비공개 테스트에서 사용한다.

# 모토맵 안드로이드 출시 가이드

iOS는 출시 완료. 이 문서는 **안드로이드(Google Play) 출시** 절차를 단계별로 정리한다.
코드·설정은 [app.config.js](../app.config.js)·[eas.json](../eas.json)에 이미 안드로이드 대응(`android.package`,
위치 권한(앱 사용 중), 네이버 Maven, 카카오 android 옵션)이 들어가 있다. 남은 일은
**빌드 → 외부 콘솔 등록 → Play 심사**다.

> ⚠️ 핵심 관문 — 네이버·카카오 콘솔에 **android 키해시/패키지 등록**(안 하면 빌드돼도 지도·내비가
> 안 뜸). **주행 기록 제거로 백그라운드 위치 Play 추가 심사(시연 영상 등)는 사라졌다** — 위치는
> "앱 사용 중"만 쓰므로 출시가 한결 단순하다.

---

## 0. 사전 준비물

- **Google Play 개발자 계정** (최초 $25 등록비)
- EAS 계정 (이미 사용 중)
- 네이버 클라우드 플랫폼 콘솔 (Maps Application — iOS용이 이미 있을 것)
- 카카오 개발자 콘솔 (iOS 플랫폼이 이미 등록돼 있을 것)

## 1. 안드로이드 빌드 + keystore 생성

```bash
set -a; . ./.env; set +a
eas build -p android --profile preview    # 내부 테스트용 apk
```

- 첫 빌드 시 EAS가 **release keystore를 자동 생성·보관**한다(로컬 분실 위험 없음).
- `preview` 프로필은 `internal` 배포 → apk 다운로드 링크 제공.

## 2. keystore 지문(SHA-1) / 키해시 확보

네이버·카카오 콘솔 등록에 필요하다.

```bash
eas credentials -p android      # Keystore → SHA-1 Fingerprint 확인
```

- 카카오는 **키 해시(base64)** 형식을 요구한다. SHA-1(hex, 콜론 제거)을 변환:
  ```bash
  echo <SHA1_HEX_콜론제거> | xxd -r -p | openssl base64
  ```

## 3. 네이버 지도 — android 앱 등록

- 네이버 클라우드 플랫폼 > Services > **Maps** > 기존 Application(또는 신규) > **Android 추가**
- **패키지 이름**: `com.ridemap.app`
- 클라이언트 ID는 iOS와 공유(`NAVER_MAP_CLIENT_ID`). NCP Maps는 보통 패키지명 기반 인증.
- ⚠️ 등록 누락 시 안드로이드에서 **지도가 빈/회색 화면**으로 뜬다.

## 4. 카카오 — android 플랫폼 등록

- developers.kakao.com > 내 앱 > **플랫폼 > Android 등록**
- 패키지명: `com.ridemap.app`, 마켓 URL, **키 해시**(2단계 값) 등록
- ⚠️ 키해시 누락 시 카카오내비 실행/카카오 로그인 실패.

## 5. 실기기 테스트 체크리스트

preview apk를 안드로이드 기기에 설치 후:

- [ ] 지도 표시 + 마커 + 카메라 이동
- [ ] 길안내 지도 이동 시 확대·축소와 지도 보기 전환 버튼 미노출, 두 손가락 확대·축소와 현재 위치로의 부드러운 복귀 및 추적 재개
- [ ] 위치 권한 허용 → 내 위치 표시
- [ ] 제보 주소 검색 (카카오 로컬 — 상호/주소 입력 → 결과 선택 → 좌표 채움)
- [ ] 외부 내비 딥링크(카카오내비/T맵 설치 시)
- [ ] 카카오 로그인(사용하는 경우)
- [ ] 리뷰 사진 첨부

## 6. Google Play Console — 앱 생성 + 등록정보

- play.google.com/console > 앱 만들기 (모토맵, 무료)
- **스토어 등록정보**: 짧은/긴 설명([app-store-listing.md](app-store-listing.md) 재활용),
  폰 스크린샷(iOS와 비율이 다르면 재캡처 — `.maestro` 플로우 활용 가능), 아이콘(512×512),
  피처 그래픽(1024×500)

## 7. 데이터 안전(Data safety) 양식

수집 항목 선언:
- **위치**(정밀, **앱 사용 중만** — 백그라운드 없음), **사진/동영상**, **이메일·계정**, **사용자 콘텐츠**(리뷰·제보)
- 전송 중 암호화, 사용자 **삭제 요청 가능**(앱 내 계정 탈퇴 기능 있음 — `delete_my_account`)

> ✅ **백그라운드 위치 심사 없음** — `ACCESS_BACKGROUND_LOCATION`을 쓰지 않으므로(주행 기록 제거),
> 예전이라면 필요했을 Play 백그라운드 위치 선언·시연 영상 단계가 통째로 빠진다.

## 8. production 빌드(aab) + 제출

```bash
set -a; . ./.env; set +a
eas build  -p android --profile production           # aab 생성
eas submit -p android --profile production --latest  # Play 업로드
```

- `eas.json`의 `submit.production.android`: `track: internal`(처음엔 내부 테스트) → 검증 후
  Play Console에서 production 트랙으로 승급.
- **service account**: Google Cloud(Play Console 연결 프로젝트)에서 서비스 계정 JSON 발급 →
  `eas credentials`로 EAS에 등록(iOS의 ASC API key와 동일 패턴, `--non-interactive` 가능).
  로컬 파일로 쓸 경우 `eas.json`에 `serviceAccountKeyPath`를 추가하고 **반드시 `.gitignore`** 처리.

## 9. 버전 · OTA 정합

- `version`은 iOS와 공유(`1.1.1`). android `versionCode`는 EAS `appVersionSource: remote` +
  `autoIncrement`가 자동 관리.
- OTA는 같은 `production` 채널. 단 expo-updates 포함 빌드를 설치한 뒤부터 적용.
- 출시 후 JS 변경 배포는 **iOS와 별도로 platform 지정**:
  ```bash
  eas update --channel production --platform android --message "..."
  ```

---

참고: iOS 출시 자료 — [app-store-submission.md](app-store-submission.md) · [submission-checklist.md](submission-checklist.md)

### 2026-11-25 · Android 내부 테스트 1.3.3 준비

Play 17의 앱 소스에 홈 첫 위치 변경을 적용한 후보는 `internal-play` 빌드 프로필로
서명 AAB를 만든다. 검증할 값은 앱/runtime 1.3.3, native52/API1, `com.ridemap.app`,
채널 `internal-play`, Play의 종전 내부 테스트보다 큰 versionCode다. 새 바이너리 설치 뒤
실행된 업데이트 ID와 홈 첫 카메라를 재확인한다.

### 2026-11-29 · 지도 마커·하단 탭 내부 테스트 후보

미출시 1.3.3 후보에서 내장 모듈 계약을 native53/API1로 올린다. 버전 코드 24의 후속으로
`internal-play` 프로필을 사용해 `com.ridemap.app` AAB를 만든다. 새 번들은 지도 마커
깜빡임 수정과 흰색·어두운 띠를 없앤 Android 하단 탭을 포함한다. Play 내부 테스트
트랙에서 제공 상태를 확인한다.

### 2026-11-29 · Android 내부 테스트 1.3.4

날씨 점수 옆 해 아이콘 수정이 들어간 앱·Expo 런타임 1.3.4를 `internal-play`로
서명한다. 패키지, 업로드 서명, native55/API1, R8 매핑과 수정된 내장 번들을 확인한 뒤
Google Play 내부 테스트 트랙에 출시한다.
