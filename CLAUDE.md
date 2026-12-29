# 모토맵

오토바이 라이더용 지도 앱 (Expo / React Native, iOS·Android). 지도에서 라이더 친화 장소(카페·정비소·용품점·주유소·뷰포인트 등)를 찾고 검색·코스·리뷰·즐겨찾기를 관리한다.

## 핵심 명령

```bash
npm start                    # Expo 개발 서버 (라이브러리 교체 후엔 expo start -c 로 캐시 클리어)
npx tsc --noEmit             # 타입체크 — lint/test 스크립트 없음. 편집 후 항상 실행 (exit 0 확인)
node scripts/seed-*.mjs      # Supabase 시드 (스크립트가 .env 를 직접 로드)
```

### EAS 빌드 / 배포 — `.env` 주입 필수
클라우드 빌드도 로컬 EAS CLI도 로컬 `.env`를 자동으로 안 읽는다. `app.config.js` 평가에서 `KAKAO_NATIVE_APP_KEY` 등이 비면 실패하므로 **항상 셸에 주입**한다:
```bash
set -a; . ./.env; set +a
```
- **OTA (JS만 변경 — 대부분의 작업)**:
  `eas update --channel production --platform ios --message "..."`
  - `--platform ios` **필수** — 기본(`all`)은 `web`(output static) 번들에서 `window is not defined`로 export 실패한다.
  - runtime version이 빌드와 일치해야 적용됨 (app.config `version` ↔ `runtimeVersion: { policy: 'appVersion' }`).
  - 사용자 적용: 앱 **완전 종료 → 재실행(다운로드) → 다시 재실행(적용)**. expo-updates는 cold start에 받아두고 다음 실행에 적용한다.
- **새 빌드 (네이티브/플러그인/expo-updates 설정 변경 시만)**: `eas build -p ios --profile production`
- **submit**: `eas submit -p ios --id <buildId> --profile production` (ASC API key는 EAS 서버에 등록돼 있어 `--non-interactive` 가능)
- ⚠️ expo-updates 이전에 빌드된 바이너리는 OTA를 못 받는다(channel/runtime이 `None`). OTA를 받으려면 expo-updates 포함 빌드를 설치해야 함.
- 버전·runtime·네이티브/API 계약을 바꾸기 전에 `docs/domain-decisions/release-compatibility.md`를 읽고 `config/release-policy.json`, 릴리즈 노트, 제출 문서를 같은 커밋에서 동기화한다. 빌드·OTA 전 `npm run check:release`를 통과시킨다.

## 아키텍처
- **라우팅**: expo-router (`app/`). 탭은 `app/(tabs)/`, 그 외 `app/course`, `app/ride`, `app/legal`.
- **상태**: 전역은 zustand (`stores/`), 서버 상태/캐싱은 react-query (`hooks/`).
- **백엔드**: Supabase (`lib/supabase.ts`, `lib/api/*`). PostGIS — `places.location`은 `POINT(lng lat)`. 카테고리는 `places_category_check` 제약을 받는다(추가 시 마이그레이션 필요, `supabase/migrations/`).
- **지도**: `@mj-studio/react-native-naver-map`.
- **바텀시트**: `@gorhom/bottom-sheet` v5.
- **애니메이션**: `react-native-reanimated` v4 + `react-native-gesture-handler`.
- **OTA**: expo-updates (channel `production`, runtime `1.1.0`).
- 동적 설정은 `app.config.js`(키는 `process.env`), 빌드 프로필/채널/submit은 `eas.json`.

## 개발 원칙
- **불필요한 추상화는 지양한다.** 때로는 코드 중복이 낫다 — 성급한 추상화보다, 패턴이 충분히 분명해진 뒤에 추상화한다.
- **좋은 코드는 읽기 쉽고 유지보수하기 좋은 코드다.** 영리함보다 명료함을 택한다.
- **백문이불여일견.** 추측하지 말고 직접 확인한다(실행·로그·테스트·코드 읽기). 말로 설명하기보다 동작하는 코드·결과로 보여준다.
- **AI에게 외주를 맡기지 않는다.** 설계와 판단의 주도권, 최종 책임은 사람에게 있다. Claude는 선택지와 근거·트레이드오프를 제시하고, 결정과 검토는 사람의 몫이다.

## 도메인 의사결정 기록
- 기능을 수정·추가·삭제하기 전에 **가장 먼저** `docs/domain-decisions/README.md`의 색인과 관련 도메인 문서를 읽는다. 코드 탐색과 구현 계획보다 이 검토를 우선한다.
- 활성 원칙뿐 아니라 과거 결정의 근거, 실패한 접근, 재검토 조건까지 확인하고 같은 시행착오를 반복하지 않는다.
- 의미 있는 결정이 추가·변경되거나 새로운 시행착오가 생기면 코드와 같은 논리 단위의 커밋에서 관련 문서를 갱신한다. 관련 문서가 없으면 새로 만들고 색인에 연결한다.
- 기존 기록을 삭제하거나 조용히 덮어쓰지 않는다. 결정이 바뀌면 이전 항목을 `대체됨`으로 표시하고 후속 결정을 연결한다.

## 코드 스타일
- 불필요한 `useMemo`/`useCallback` 지양 — 실측상 실효 있을 때만. 정적 값은 모듈 상수, 단순 핸들러는 일반 함수.
- 주석은 한국어. 주변 코드의 밀도·네이밍·관용구에 맞춘다.

## 주의점 (hard-won gotchas)
- **@gorhom/bottom-sheet**: `BottomSheet`에 `animateOnMount={false}`를 둬야 첫 확장 시 마운트 레이아웃 계산 타이밍과 제스처가 안 엉킨다(빼면 마커 탭 직후 첫 확장이 비결정적으로 튕김). 콘텐츠 패닝 + 스크롤은 빠른 드래그에서 충돌 소지가 있는 라이브러리 한계.
- **@mj-studio naver-map**: `NaverMapMarkerOverlay`는 children을 **정적 비트맵으로 한 번 캡처**한다 → 폰트 아이콘은 캡처 타이밍 때문에 안 보일 수 있으니 순수 `View`로 그린다. 그 캡처용 네이티브 뷰가 화면에 **고아로 남는 잔상 버그**가 있다(실기기: 좌표에 안 붙고 줌과 무관하게 떠다님, 화면 언마운트로도 안 사라짐) — 단순한 마커는 children 대신 **정적 이미지(`image={require(...)}`)**로 그린다. 마커 `onTap`은 불안정. `coordinateToScreen({latitude,longitude})`는 동작(DP 좌표). `onCameraChanged`의 `reason`은 `'Developer' | 'Gesture' | 'Control' | 'Location'` — 프로그램 이동(`animateCameraTo`='Developer')과 사용자 드래그('Gesture')를 구분할 때 쓴다. `animateCameraTo`의 `zoom`은 옵션. 지도 기본 심벌 탭(`onTapSymbol`)은 라이브러리 미노출이라 **patch-package로 자가 패치**(`patches/`) — 네이티브 3층(spec·iOS·Android) 수정이므로 새 빌드에만 반영되고, 라이브러리 업그레이드 시 패치 재검토 필요. JS는 `SYMBOL_TAP_NATIVE`(runtime ≥ 1.1.3)로 구빌드 폴백 분기. 마커는 정적 오버레이라 고빈도 크기 변경 애니메이션은 텍스처 재생성 폭주로 워치독 킬을 부른다(실증됨, 금지). 클러스터(집계) 마커 외형은 JS 미노출(width/height만) — 커스텀하려면 양 플랫폼 updater 패치가 필요하다(2026-07 시도 후 롤백, `8244bf9` 참고).
- **naver-map 스택 아래 화면**: 다른 화면이 위에 push 되면 지도 뷰가 detach 되어 **카메라 명령을 버리고**, blur 중 커밋된 RN UI 도 화면에 반영되지 않는다(2026-08 실기기 HUD 로 실증). "복귀 전에 카메라를 미리 옮겨두기" 계열(스토어 선행·직접 네이티브 호출·전환 지연·커튼)은 전부 불가능 — 이동은 복귀 후에 실행되므로 감추지 말고 `easing: 'Fly'` 애니메이션으로 보여주는 것이 정답이었다. 즉시 포커스가 필요하면 새 지도 인스턴스(place-preview 오버레이, initialCamera=목표)로 연다.
- **naver-map 위치 표시**: 내 위치는 커스텀 `UserLocationMarker` 로 그린다 — **`setLocationTrackingMode` 금지**. 트래킹 모드를 켜면 SDK 자체 위치 오버레이(도트+삼각+halo)가 추가로 떠서 어긋난 위치에 유령 마커가 생긴다(1.2.1 실기기 영상으로 확정, 원인 추적에 수정 5회 소요). 따라가기는 카메라 추적(`animateCameraTo` + 위치 구독 + 제스처 해제)으로.
- **KNSDK 안내 지도 POI 탭**: `KNNaviMapView`는 공개 API 3개뿐이지만, 내부에 품은 `KNMapView`에는 `poiProperties.eventListener`(POI 탭 → 이름+KATEC 좌표)가 있다 — 서브뷰 트리 순회로 찾아 등록한다(`KNNaviPresenter.m attachPoiListener`, 문서화 안 된 접근이라 SDK 업데이트 시 재확인, 실패 시 기능만 조용히 빠짐). KATEC↔WGS84 변환은 SDK 제공(`convertKATECToWGS84WithX:y:`).
- **KNSDK 경로 테마**: `KNMapRouteTheme`을 `alloc/init`으로 만들면 **안내 진입 시 죽는다** — `alterRoute`가 `nonnull`인데 비어 있어 대안 경로를 그리는 순간 터진다(2026-08 실증). 반드시 `+[KNMapRouteTheme trafficDay/trafficNight/driveDay/driveNight]`를 base로 받아 필요한 프로퍼티만 갈아끼운다. 그리고 `KNMapRouteTheme`·`KNRouteColors`의 색 프로퍼티는 전부 **`assign`(unsafe_unretained)** 이라, 넘긴 `UIColor`/`KNRouteColors`를 따로 붙잡아 두지 않으면 오토릴리즈 풀이 비워진 뒤 해제된 메모리를 참조한다(`KNNaviTheme.m`의 static 캐시 참고). 혼잡도 색(초록=원활, 노랑=서행, 빨강=정체)은 내비 공통 약속이라 건드리지 않는다 — 외곽선만 앱 색으로.
- **reanimated**: `Animated.View`는 `pointerEvents="box-only"`를 무시한다(plain `View`에서만 적용됨).
- **RNGH Touchable**: `react-native-gesture-handler`의 `TouchableOpacity`는 `flexBasis` 퍼센트 그리드의 자식으로 두면 카드 폭이 무너진다 — 그리드 자식으로도, 안쪽 `flex:1` 래퍼로도 실패(2026-08 시뮬 실측 2회). 그리드 카드 터치는 RN core `Pressable`로(바텀시트 콘텐츠 안에서도 탭 정상 도달 확인).

## 문서 동기화
기능·구조·외부 연동이 바뀌면 README(주요 기능·기술 스택·아키텍처 다이어그램)와 docs/ARCHITECTURE.md(외부 연동·마이그레이션 표)를 **같은 작업에서 함께 갱신**한다. 코드만 바꾸고 문서를 미루지 않는다.

## 커밋
적절한 시점마다 최소 논리 단위로 자동 커밋한다. main에 직접, 무관한 변경은 제외. 영어 conventional commit + 끝에 `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`.

## Sentry 자동 대응의 푸시 예외
사용자 승인(2026-12-29)으로 Sentry 알림에서 시작한 자동 수정만 아래 조건을 **모두** 만족하면 건별 허락 없이 main에 푸시한다. 하나라도 어긋나면 브랜치에 두고 승인을 받는다.
- 원인을 코드나 재현으로 확인했고 재발 방지 테스트가 있다.
- 작은 화면·JS 수정이다. 로그인·인증, 결제, 개인정보·위치, DB·서버 함수, 길안내, 네이티브 코드(`modules/`, `ios/`, `android/`, `patches/`), 라이브러리·버전·빌드 설정은 건드리지 않는다.
- 최신 `origin/main` 위에서 타입체크와 전체 테스트가 통과했고, 수정한 담당과 다른 검증자가 확인했다.
- 강제 푸시하지 않는다. OTA, 스토어 제출, 웹·서버 배포는 이 예외에 들지 않으며 항상 승인을 받는다.

## 검증
편집 후 `npx tsc --noEmit`로 타입체크(exit 0). 전용 테스트 러너는 아직 없음.
