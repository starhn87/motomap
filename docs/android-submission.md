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

## 8. Play 내부 테스트 AAB 빌드 및 제출

```bash
set -a; . ./.env; set +a
eas build -p android --profile internal-play
```

- Play Console의 내부 테스트에 검증한 AAB를 올린다. EAS Submit을 사용하는 경우
  `submit.production.android` 프로필은 내부 테스트 트랙에 초안으로 저장한다.
- **service account**: Google Cloud(Play Console 연결 프로젝트)에서 서비스 계정 JSON 발급 →
  `eas credentials`로 EAS에 등록(iOS의 ASC API key와 동일 패턴, `--non-interactive` 가능).
  로컬 파일로 쓸 경우 `eas.json`에 `serviceAccountKeyPath`를 추가하고 **반드시 `.gitignore`** 처리.

## 9. 버전 · OTA 정합

- 지도 둘러보기의 확대·축소 버튼과 터치 범위에는 네이티브 브리지 101이 필요하다.
- 가로 오른쪽 메뉴와 안내 화면 안 검색·주유소 시트에는 네이티브 브리지 102가 필요하다.
- 길안내에서 미리보기로 바로 전환하고 조회 시트 배경을 화면 끝까지 채우려면 브리지 103이 필요하다.
- 브리지 104에서는 세로·가로 모두 조회 시트를 열기 전후 바로가기의 가장자리 간격이 같은지 확인한다.
- 브리지 105에서는 안내 메뉴 뒤에 검색·주유소 버튼이 보이고 조회 시트가 하단 안전 영역까지 이어지는지 확인한다.
- 브리지 106에서는 키보드가 있는 검색과 키보드가 없는 주유소 시트를 닫는 동안 안내 바 위치가 유지되는지 확인한다.
- 브리지 107에서는 긴 도로명과 거리 단위가 현재 회전 카드 안에 표시되고 가로 메뉴가 하단 중앙에서 열리는지 확인한다.
- 브리지 109에서는 현재 회전 거리에 주행 동작이 표시되고, 직진 뒤 80m 이내의 우회전에서만 두 동작이 표시되는지 확인한다.
- Android의 앱 버전, 최소 실행 버전과 미출시 후보 표시는
  [릴리스 정책](../config/release-policy.json)의 `android`에서 관리한다. 앱 버전에서 Expo 런타임을
  결정한다. Play 업로드의 `versionCode`는 EAS `appVersionSource: remote`와 `autoIncrement`로
  이전 업로드보다 크게 유지한다.
- Play 내부 테스트용 AAB는 EAS `internal-play` 프로필을 사용한다. OTA는 설치한 Android
  바이너리의 채널과 런타임에 맞춰 발행한다.
- OTA를 발행하기 전에 `npm run check:release -- --ota --platform=android`를 실행한다.
  Android 미출시 후보는 이 검사에서 차단된다.

---

참고: iOS 출시 자료 — [app-store-submission.md](app-store-submission.md) · [submission-checklist.md](submission-checklist.md)
