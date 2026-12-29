# 의존성 업데이트

앱·웹·GitHub Actions의 버전 업데이트를 사람이 검토할 수 있는 수로 유지하기 위한 기록이다.
DEP-001은 봇 설정만 다루고, 실제 버전 갱신과 보류한 이유는 DEP-002부터 적는다.

관련 구현:

- `.github/dependabot.yml`
- `package-lock.json`, `website/package-lock.json`
- `.github/workflows/checks.yml`, `.github/workflows/weekly-digest.yml`

## DEP-001 — Dependabot 주간 업데이트, 생태계별 비메이저 그룹, 버전 PR 상한 3

- 날짜: 2026-11-07
- 상태: 활성
- 관련 구현: `.github/dependabot.yml`

### 배경

저장소에는 Dependabot, Renovate, 자동 병합 워크플로가 없었다. `allow_auto_merge`는 꺼져 있다.
실제로 갱신할 매니페스트는 둘로 나뉜 npm 락파일과 GitHub Actions다.

- npm `/`: 루트 `package.json`과 `package-lock.json`(lockfileVersion 3). 앱 의존성.
- npm `/website`: `website/package-lock.json`(lockfileVersion 3). 사이트 개발 의존성.
- `github-actions` `/`: `checks.yml`, `weekly-digest.yml`의 `actions/checkout@v4`,
  `actions/setup-node@v4`, `denoland/setup-deno@v2`.
- Deno: `supabase/functions/deno.json`과 `deno.lock`, 그리고 `naver-userinfo`,
  `judge-submission`, `moto-chat-v2`의 `deno.json`. 함수 소스에는 `npm:` 인라인 지정이 더 있다.
- `modules/kakao-navi/package.json`은 의존성과 락파일이 없다.
- `supabase/functions/_shared/vendor/jev-decisions/package.json`은 다른 저장소의 벤더 스냅샷이고
  peerDependency만 있다.
- `modules/kakao-navi/ios/KakaoNavi.podspec`만 있고 `Podfile.lock`은 없다. CocoaPods는
  Dependabot 생태계가 아니다.
- Docker, Gradle, pip, Cargo, Terraform, git submodule, Bun, pnpm 매니페스트는 없다.

Dependabot의 `open-pull-requests-limit`는 저장소 전체가 아니라 디렉터리 항목에 적용된다.
`directories`로 여러 경로를 한 항목에 넣어도 한도가 디렉터리마다 적용된 사례가 있다.
dependabot-core#10395는 한도 10과 디렉터리 26개에서 버전 PR 26개가 열린 실험이고,
2026-08-18에 수정 없이 stale로 닫혔다. 그래서 한도를 나누려 `directories`를 쓰지 않고
`directory` 항목을 나눠 항목 한도 1을 각각 둔다.
보안 업데이트는 이 값과 무관하고, GitHub가 고정한 열린 PR 10개 한도를 따로 쓴다.
저장소 전체 한도를 보장하는 설정 키는 없다.

### 결정

Dependabot만 사용한다. 다른 의존성 봇을 겹치지 않는다. 자동 병합 워크플로, 자동 병합 라벨,
`allow_auto_merge` 변경은 하지 않는다.

스케줄은 세 항목 모두 `weekly`, `monday`, `09:00`, `Asia/Seoul`이다. 이 시각은 Dependabot이
지원하는 주간 스케줄이고, 기존 주간 다이제스트(월요일 09:00 KST)와 맞춘 것이다.

비메이저(minor·patch) 버전 업데이트만 생태계 그룹으로 묶는다.

- npm `/`와 npm `/website`: 그룹 `npm-non-major`, `patterns: ["*"]`, `applies-to: version-updates`
- GitHub Actions: 그룹 `actions-non-major`, 같은 조건

메이저 버전 업데이트는 그룹에 넣지 않는다. Dependabot 기본대로 의존성마다 PR을 만든다.
그룹은 보안 업데이트에 적용하지 않는다.

버전 업데이트의 디렉터리 한도는 각각 1이다. 합은 3이다.

| 항목 | 디렉터리 | `open-pull-requests-limit` |
|---|---|---|
| npm | `/` | 1 |
| npm | `/website` | 1 |
| github-actions | `/` | 1 |

한 디렉터리에 비메이저 그룹 PR이 열려 있으면 그 디렉터리의 메이저 PR은 그룹 PR이 병합되거나
닫힐 때까지 열리지 않는다. 이것이 저장소 합 3을 디렉터리 한도로 맞출 때의 대기 방식이다.

Deno 버전 업데이트는 이번 설정에 넣지 않는다. 디렉터리 한도를 하나라도 더하면 버전 PR 상한 3을
유지할 수 없다. 그에 더해 현재 Deno 업데이터는 `deno.json` import map의 `jsr:`·`npm:`만 갱신하고,
함수 소스의 인라인 `npm:` 지정은 갱신하지 않는다. `"lock": { "path": "..." }` 형태의 락 경로도
아직 지원하지 않아, 매니페스트만 바뀌면 `deno task check --frozen`이 깨질 수 있다.
중첩 `deno.json` 두 곳은 부모와 같은 `@typesafe-ai/sdk`를 다시 선언한다.

락파일이 없는 `kakao-navi` 패키지와 벤더 `jev-decisions` 패키지는 npm 항목에 넣지 않는다.
npm `directory`는 하위 디렉터리를 재귀 탐색하지 않으므로 루트 항목이 이 파일들을 집지 않는다.

이 파일은 기본 브랜치에 머지된 뒤에야 Dependabot이 읽는다. 설정 PR만으로는 업데이트 PR이
열리지 않는다.

### 검토한 대안과 시행착오

npm 두 디렉터리를 `directories` 하나와 한도 1로 묶으면 설정은 짧아지지만, 한도가 디렉터리마다
적용되는 동안 버전 PR이 최대 2개가 되어 표의 합 3이 깨진다. 그래서 디렉터리별 항목으로 나눈다.

메이저를 별도 그룹 하나로 묶으면 메이저가 한 PR에 모인다. 요청은 메이저를 비메이저와 분리하는
것이지 메이저끼리 묶는 것이 아니므로, 메이저는 개별 PR로 둔다.

세 생태계에 한도 2를 주면 비메이저 그룹과 메이저 하나가 동시에 열릴 수 있지만, 합이 6이 된다.
합 3을 우선한다.

Deno에 한도 1을 주고 npm 또는 Actions를 빼는 안은, 락파일 재생성이 불완전한 생태계에 슬롯을
쓰고 이미 잠긴 npm·Actions 업데이트를 포기한다. Actions는 메이저 태그라 비메이저 PR이 드물지만,
CI 공급망 업데이트 자체는 업데이터가 지원한다.

Renovate나 두 번째 Dependabot 파일을 두지 않는다. 보안 업데이트 그룹도 만들지 않는다.
보안 업데이트 한도는 저장소 설정에 있고 이 파일로 3 이하로 줄일 수 없다.

### 영향과 재검토 조건

후속 작업은 의존성 봇을 추가하기 전에 이 파일과 열린 Dependabot PR 수를 확인한다.
`open-pull-requests-limit`를 올리거나 `directories`로 합칠 때는 디렉터리 수와 한도의 곱이
버전 PR 3을 넘지 않는지 다시 계산한다.

Deno를 넣을 조건은 다음이 모두 충족될 때다.

- 인라인 `npm:` 지정과 `"lock": { "path": "./deno.lock" }` 재생성을 업데이터가 지원한다.
- 다른 항목의 한도를 줄이거나, 저장소 전체 한도가 생겨 디렉터리 합이 3을 넘지 않는다.
- `deno task check --frozen`이 그 PR에서 통과한다.

Sentry 조직 설정, 회사 리소스, OTA, 스토어 배포는 이 결정의 범위가 아니다.
`@sentry/react-native` 패키지 버전은 다른 npm 의존성과 같이 비메이저 그룹 또는 개별 메이저 PR의
대상이며, 조직 연결을 바꾸지 않는다.

## DEP-002 — SDK 57 안에서 올리고, 매핑 밖과 메이저는 SDK 전환 때 함께 올린다

- 날짜: 2026-12-28
- 상태: 활성 — 새 네이티브 빌드 필요, 실기기 확인 전
- 관련 구현: `package.json`, `package-lock.json`, `patches/`, [MAP-095](map-place-details.md), PERF-002

### 결정

1. Expo와 Expo 모듈은 `expo install --check`가 요구하는 SDK 57의 최신으로 맞춘다. 네이티브 모듈이라 OTA로 내보내지 않고
   새 빌드에만 넣는다.
2. SDK와 무관한 패키지는 비메이저만 올리고, 변경 기록이 우리 사용처에 닿는지 확인한다.
3. 네이버 지도, 카카오, gesture-handler, reanimated, worklets, screens, Sentry, PostHog, AsyncStorage, TypeScript처럼
   메이저이거나 SDK 57 매핑 밖인 것은 SDK 전환 때 patch와 함께 다시 본다. Dependabot 묶음 PR은 React Native까지 SDK 밖으로
   올리므로 그대로 머지하지 않는다.

### SDK 57 정렬

expo 57.0.27 → 57.0.34, router .25 → .32, updates .25 → .29, notifications .22 → .26, location .20 → .24 등 13개를 맞췄다.
우리에게 닿는 수정은 Android OTA 파일이 잘려 앱이 시작하지 못하던 문제(updates 57.0.27)와, Xcode 27로 빌드한 미리 컴파일된
Expo 모듈의 시작 종료(core 57.0.24)다.

expo-location의 iOS 소스는 57.0.20과 57.0.24가 같다. 위치 확인을 전용 대기열로 옮긴 patch는 새 버전에서 다시 만들었고
내용은 그대로다. 57.0.24도 공용 대기열을 쓰므로 patch와 소스 빌드를 유지한다.

### SDK와 무관한 비메이저

supabase-js 2.117.3 → 2.121.0, react-query 5.104.1 → 5.109.0, zustand 5.0.15 → 5.1.1, react-native-toast-message 2.4.0 → 2.5.3,
react-native-web 0.21.2 → 0.21.4(SDK 매핑 안), sharp 0.35.6, tsx 4.23.16, @types/node 22.20.8.

- **supabase-js:** 2.119부터 전체 로그아웃(`global`)은 서버 요청이 실패하면 기기의 세션을 지우지 않는다. 계정 삭제 뒤의 로그아웃이
  이 경로라, 그대로 올리면 삭제된 계정으로 로그인된 화면이 남을 수 있었다. 서버가 삭제하면서 세션을 폐기하므로 앱은
  `local`로 이 기기만 바로 지운다(`tests/accountDeletion.test.ts`). 내 정보의 로그아웃은 원래 `local`이라 결과가 같다.
- **react-query:** 이전 값을 유지하는 자리 표시 데이터와 선택 함수가 만드는 렌더 반복, 무효화로 취소된 요청을 기다리던 호출의 처리가 고쳐졌다.
  지도, 날씨, 주유소, 리뷰가 이 기능을 쓴다. API 변경은 없다.
- **zustand:** 바뀐 곳은 우리가 쓰지 않는 `persist`와 `devtools`다.
- **toast-message:** 누르고 있던 토스트를 놓으면 자동 숨김이 다시 시작된다.

### 보안 점검

`npm audit` 17건 → 6건. SDK 정렬이 5건, 허용 범위 안의 간접 의존성 갱신이 6건을 풀었다. 직접 의존성 버전은 바꾸지 않았다.

- **갱신:** cross-spawn 7.1.2, node-forge 1.5.0, ws 7.5.16, terser 5.51.4, semver 6.3.2와 7.8.6, 카카오 core 안의 query-string 9.5.1과
  decode-uri-component 0.5.1. 쓰는 곳이 없던 zod는 빠졌다(`@anthropic-ai/sdk`의 선택 의존성).
- **`npm audit fix`를 쓰지 않는다.** `--force` 없이도 `expo` 아래에 SDK 58의 expo-router, expo-linking, @expo/ui와
  react-native-screens 4.31을 겹쳐 설치했다. 네이티브 모듈이 두 벌 들어간다. 고칠 패키지의 잠금 항목만 지우고 다시 설치한다.
- **남은 6건은 두 원인이다.**
  - decode-uri-component 0.2.2(expo-router → query-string 7, 3건): 앱에 들어간다. 취약한 곳은 주소를 해석하는 `parse`인데 expo-router는
    외부 링크를 `URLSearchParams`로 해석하고 query-string은 주소를 만드는 `stringify`에만 쓴다. 외부 링크로는 닿지 않는다고 본다(코드 확인).
    expo-router 58.1에서 풀린다.
  - minimatch 10(expo → @expo/fingerprint, 3건): 빌드 도구에만 있고 앱에는 들어가지 않는다.

### 확인 결과 (2026-12-28)

깨끗한 `npm ci`와 patch 11개, `npm test` 937개, `tsc`, `check:release`, `expo install --check`, `expo-doctor` 21개를 통과했다.
릴리스 구성으로 iOS 시뮬레이터와 Android(arm64) 빌드가 성공했다. iOS 27.0 시뮬레이터와 Android 15 에뮬레이터에서 앱 시작, 지도,
검색, 장소 상세, 경로 미리보기, 안내 시작이 동작했다. 화면은 같은 바이너리에 서버 쓰기를 막은 시험용 JS를 넣어 확인했다.
실기기, 로그인, 푸시, OTA 수신, 백그라운드 위치는 확인하지 않았다.

네이티브 계약 번호는 그대로다. 다만 새 JS는 새 네이티브 모듈과 함께 확인했으므로, 이 변경이 든 JS를 이미 제출한 1.3.9 바이너리에
OTA로 보내지 않는다.

### SDK 58로 갈 때 (대체됨 → DEP-003)

SDK 58은 React Native 0.88.2, React 19.3이다. 최소 iOS 16.4는 그대로고, Android는 compileSdk만 36에서 37로 오른다.

- **함께 오르는 것:** gesture-handler 3.3, reanimated 4.7.1, worklets 0.13.3, screens 4.31, Sentry 8.28, view-shot 6.1.
- **우리 코드:** `initialRouteName`과 `beforeRemove`가 없어지고 `freezeOnBlur`가 효과를 잃는다. `navigation.dispatch`가 늦게 처리되고,
  직접 만든 화면 이동(경로 미리보기의 목적지 변경, 안내 시작 중 뒤로 가기 차단)을 다시 확인해야 한다. iOS scene 처리도 바뀐다.
- **patch:** expo-location, gesture-handler, screens, worklets는 그대로 붙지 않아 다시 써야 한다. worklets의 메모리 수정은 0.15에 있어
  SDK 58의 0.13.3에도 patch가 필요하다. expo-location 58.0.24에도 위치 확인용 대기열이 없다. SDK가 버전을 바꾸지 않는
  bottom-sheet, segmented-control, 네이버 지도, 카카오, PostHog patch는 유지할 수 있다.

재검토 조건: SDK 57에서 고쳐지지 않는 문제가 생기거나, 이번 버전이 실기기에서 안정된 뒤 별도 작업으로 시작한다.

## DEP-003 — SDK 58로 옮기고, gesture-handler만 매핑보다 새 버전을 쓴다

- 날짜: 2026-12-29
- 상태: 활성 — 사용자 승인 / 시뮬레이터와 에뮬레이터 확인, 실기기 확인 전. 새 바이너리에만 들어간다
- 관련 구현: `package.json`, `patches/`, `app.config.js`, `plugins/withPostHogSentryXcode.js`, `components/ui/ImageViewer.tsx`,
  `app/place-action-login.tsx`, `tests/posthogSentryXcode.test.ts`, `tests/kakaoAndroidR8.test.ts`

Expo 58.1.5, React Native 0.88.2, React 19.3.0과 그 매핑으로 옮겼다. 57로 돌아갈 기준은 `becbb151`이다.

### 버전 선택

- **gesture-handler 3.5.2(매핑 3.3).** 3.5.1에 SEARCH-047의 공식 수정이 있다. 공식 수정을 끄면 끌기가 18번 중 4번만 되고 켜면 18번
  모두 되어 patch를 없앴다. 3.5.2는 RN 0.88.1, reanimated 4.7.1, worklets 0.13으로 개발됐다. `expo.install.exclude`에 넣었다.
- **worklets 0.13.3(매핑).** 공식 메모리 수정은 0.15에 있지만 reanimated 4.9와 묶여 매핑에서 벗어난다. patch를 옮겼다. 결과 지도를 30번
  오간 뒤 235MB에서 멈춘다.
- **타입은 유예 조건을 쓴다.** RN 0.87부터 엄격한 타입이 기본이라 75곳이 걸린다. `react-native-legacy-deep-imports`로 미뤘고 실행에는
  영향이 없다. 다음 React Native에서 없어질 예정이라 그전에 고친다.

### 58에서 깨져 고친 것

- **iOS 빌드 실패.** Sentry 8이 묶음 스크립트를 경로 하나로 실행하는데 PostHog는 두 경로를 이어 넘긴다. PostHog 5.6도 같다.
  생성된 프로젝트에서 두 인자로 나눈다. 자리를 찾지 못하면 프로젝트 생성을 멈춘다.
- **Android 길안내가 시작되지 않음(`E_KNSDK_INIT_C000`).** AGP 9의 R8은 유지한 클래스라도 기본 생성자를 지운다. 카카오내비의
  Realm 중개 클래스가 걸렸다. 그 생성자와 Glide 모듈의 생성자만 유지한다. 같은 옵션을 켜고 끈 삭제 목록 25개와 57의 목록을 대조했고,
  로그인, 푸시, 지도에서 같은 이유로 지워진 것은 찾지 못했다. **네이티브 SDK를 더하면 릴리스 빌드에서 직접 실행해 본다.**
- **Android 사진 뷰어의 첫 사진이 검게 나옴.** INTERACTION-008에 적었다.
- **카카오 로그인 모듈의 compileSdk 33.** RN 0.88은 34 이상이 필요해 기존 patch에서 37로 맞췄다.
- **화면 이동.** 없어진 `beforeRemove`는 `removed`로 바꿨다. 로그인과 약관 전환으로 화면이 내려갈 때는 오지 않아 저장하려던 장소가
  유지된다. `initialRouteName`은 `anchor`로, 효과가 없어진 `freezeOnBlur: false`는 `activityEnabled={false}`로 바꿨다. iOS 26 이상에서
  기본이 투명이 된 헤더는 불투명으로 고정했다.

`npm audit fix`처럼 잠금 파일을 손으로 비우고 다시 설치하면 `npm install`은 통과해도 `npm ci`가 실패할 수 있다. 커밋 전에
`npm ci`를 직접 돌린다.

### 남은 것

- **Android 경로 미리보기가 한 번 빈 화면으로 남았다.** 뒤로 가면 앱을 나갔다. 같은 순서, 새로 설치, 부하, 나갔다 링크로 들어오기로
  58에서 50번 가까이 다시 열었지만 나오지 않아 원인을 모른다. 57에서도 나오지 않았다. 실기기에서 다시 보이면 로그부터 남긴다.
- 실기기, 실제 로그인, 푸시, OTA, 백그라운드 위치와 실제 주행은 확인하지 않았다.
- 보안 점검은 중간 6건이 남고 모두 빌드 도구에 있다. DEP-002에 남은 decode-uri-component는 풀렸다.

재검토 조건: SDK 59로 가거나 매핑의 gesture-handler가 3.5 이상이 되면 예외를 없앤다. worklets가 0.15 이상이 되면 patch를 없앤다.

