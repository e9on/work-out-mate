# 작업 11 리뷰: PC 앱 포장 (Electron) — 4c0e402..917abe7

검토 방법: 지시서·구현자 보고·검토 묶음(diff)을 읽고, 저장소의 `apps/spike/electron/{main,preload}.ts`, `apps/app/index.html`(CSP), `test/csp.test.ts`, `src/platform/{keepAwake,mediapipePose}.ts`, `.github/workflows/ci.yml`과 비교했다. Electron은 실행하지 않았고 코드도 고치지 않았다.

## 스펙 판정: ✅

| 요구 | 판정 | 근거 |
|---|---|---|
| `app://` + 경로 탈출 방지 | ✅ | main.ts:60-79. 정확한 host 검사, decode 실패 400, NUL 400, `normalize(join)` 뒤 `DIST+sep` 접두사 검사 403, `isFile()` 검사 |
| media(video)만 허용 | ✅ | main.ts:86-95. media + 두 URL 모두 앱 origin + mediaTypes 전부 video |
| 권한 체크 핸들러 video만 | ✅ | main.ts:97-100. 시험용 앱의 `mediaType === undefined` 허용을 없앰 |
| 외부 요청 차단 | ✅ | main.ts:106,121-126. `app: blob: data:`만 통과. `devtools:`는 뺌 |
| 새 창·이동 차단 | ✅ | main.ts:146-159. `web-contents-created`로 모든 webContents에 적용, will-navigate·will-redirect·webview 막음 |
| origin 정확 비교 | ✅ | main.ts:45-55 `isAppOrigin` |
| mkdirSync 예외 처리 | ✅ | 컨트롤러 결정대로 `will-download`을 모두 cancel해서 디렉터리를 만드는 코드 자체가 없다 |
| `WOM_RECORD_DIR` 제거 | ✅ | 남은 환경 변수는 `WOM_SELFTEST`뿐이다 |
| preload `{isElectron, selftest}` | ✅ | preload.ts. IPC 없음 |
| 자가 점검 a/b/c, 종료 코드 0/1/2, 동적 import | ✅ | main.ts:171-203, 258-265, src/main.tsx:13-14 |
| 창 제목 "Work Out Mate", pack 이름 WorkOutMate | ✅ | main.ts:214, 227, electron-pack.mjs |
| CI electron:build, `.gitignore` out·electron-dist | ✅ | ci.yml, .gitignore |
| RED 확인 | ✅ | 보고에 EXIT=1 출력이 있다(빈 결과 렌더러 + main 판정) |
| 커밋 메시지 | ✅ | 한국어, 끝줄 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` |
| 의존성 | ✅ | electron 45.2.2·esbuild 0.28.2·@electron/packager 20.3.0이 시험용 앱과 정확히 같다. lock은 선언만 늘었다 |

## 품질 판정: 좋음 (Important 1건은 결정과 사람 확인이 필요)

시험용 앱보다 확실히 단단해졌다. 시험용 앱의 `startsWith(ORIGIN)` 접두사 비교, 창 하나에만 건 가드, devtools 허용, `mediaType undefined` 허용, IPC가 모두 정리되었다. 자가 점검 판정은 렌더러 자기 보고와 main 쪽 관측(차단 목록·onSendHeaders)을 함께 쓰고, 결과가 없거나 해석할 수 없거나 렌더러가 죽은 경우를 모두 실패로 처리한다. 잘 만들었다.

### 보안 중점 항목 점검 결과

- **경로 탈출**
  - 인코딩된 `..`(`%2e%2e`): Chromium이 standard 스킴 URL을 정규화할 때 점 구간을 먼저 해석한다. 그 단계를 지나도 decode 뒤 `normalize`가 해석하고 접두사 검사가 403을 낸다.
  - `%2F`·`%5C`(역슬래시): decode 뒤 Windows `join`이 구분자로 처리하고 normalize가 해석하므로 접두사 검사가 잡는다.
  - 이중 인코딩(`%252e`): decode를 한 번만 하므로 글자 그대로 남아 탈출이 안 된다.
  - 드라이브 문자(`/C:/Windows/...`): `join(DIST, '/C:/...')`은 `DIST\C:\...`가 되어 dist 안에 남고 404가 난다.
  - UNC(`//server/share`): join이 앞의 슬래시를 합쳐서 dist 안에 남는다.
  - 대소문자를 바꿔 dist로 되돌아오는 경로: 접두사 검사가 대소문자를 구분하므로 403이 난다. 막는 쪽으로 틀리니 안전하다.
  - `CON`·`NUL` 같은 장치 이름: `isFile()`이 false라서 404가 난다. `stat().isFile()` 검사가 여기서 실제로 도움이 된다.
- **origin 비교 우회**
  - `app://wom.evil`: host가 `wom.evil`이라 불일치.
  - `app://wom@x`: username이 `wom`, host가 `x`라 불일치. username 검사로도 막힌다.
  - `app://wom:1234`: host에 포트가 붙어 불일치.
  - `app://wom./`: 불일치.
  - 대문자 `app://WOM`: Node는 standard가 아닌 스킴의 host 대소문자를 그대로 둔다. 그래서 불일치로 거부된다(막는 쪽으로 틀림). Chromium이 넘기는 URL은 host가 이미 소문자라 정상 흐름에는 영향이 없다.
  - `blob:app://wom/...`: protocol이 `blob:`이라 거부된다. 앱은 이 형태로 이동하지 않는다.
- **우려 3(`URL.origin`이 "null")**: WHATWG 규칙상 맞다. `${protocol}//${host}`를 정확히 비교하는 방식이 옳다.
- **will-navigate·window open·will-redirect**: 모두 앱 origin이 아니면 막는다. `will-navigate`는 main frame에만 걸리지만, CSP `default-src 'self'`(frame-src 대체)가 iframe 출처를 막고 네트워크는 main이 막으므로 지금은 빈틈이 아니다.
- **권한 요청·체크 일관성**: 둘 다 media + 앱 origin + video만 허용하므로 일관된다. `setDevicePermissionHandler(() => false)`도 걸었다.
- **webRequest 허용 스킴**: `app: blob: data:` 셋으로 최소다. `file:`, `devtools:`, `chrome-extension:`, `ws:`는 모두 cancel된다.
- **자가 점검이 평소에 동작할 가능성**
  - 켜는 경로는 main의 `WOM_SELFTEST=1` → `additionalArguments`뿐이다. 실행 명령줄에 `--wom-selftest`를 줘도 Chromium은 임의 스위치를 렌더러로 넘기지 않는다.
  - `log`와 console 감시는 SELFTEST일 때만 동작한다.
  - 켜지더라도 example.com으로 보내는 탐침 요청 몇 개뿐이고, 모두 차단된다. 해가 없다.

## Critical

없음.

## Important

1. **`apps/app/electron/main.ts:86-95` — 화면 꺼짐 방지(Screen Wake Lock)가 PC에서 거부될 수 있다** (확인 필요)
   - 이유: 권한 요청 핸들러가 `media` 외 모든 권한을 거부한다. Electron은 핸들러가 설정되면 모든 권한 요청을 핸들러로 보내고, wake lock은 `'unknown'`이나 별도 이름으로 들어오는 것으로 알고 있다. 그러면 `src/platform/keepAwake.ts:36`의 `navigator.wakeLock.request('screen')`이 거부되는데, keepAwake.ts:45의 `catch`가 조용히 삼키므로 아무도 알아채지 못한다.
   - 실패 시나리오: PC 앱으로 운동하는 동안 키보드나 마우스를 만지지 않으면, Windows 절전 설정에 따라 화면이 꺼지거나 잠긴다. 그러면 카운트와 음성 안내를 볼 수 없다. Android는 네이티브 keep-awake를 쓰므로 PC에서만 생기는 기능 회귀다.
   - 스펙 "media(video)만 허용"과 부딪히므로 컨트롤러가 결정해야 한다. 선택지는 두 가지다.
     - (가) 앱 origin일 때 wake lock 권한만 추가로 허용한다. 이때 Electron 45의 실제 permission 이름을 확인해야 한다.
     - (나) main에서 운동 중 `powerSaveBlocker.start('prevent-display-sleep')`을 쓴다. 다만 이 방법은 IPC가 필요하다.
   - 어느 쪽이든 PC에서 사람이 한 번 확인해야 한다. 자가 점검에 `navigator.wakeLock.request` 성공 여부를 넣는 것도 방법이다.

## Minor

1. **`main.ts:173` — CSP 위반 기준이 "4건 중 3건"이다.** 지시대로 구현한 것이다. 다만 한 지시문이 느슨해져도(예: `'unsafe-eval'` 추가) 3건으로 통과한다. `selftest.ts`의 "eval: 실행됨(문제)" 메시지도 판정에 쓰이지 않는다. CSP 문자열 자체는 `test/csp.test.ts`가 dist에서 정확히 비교하므로 실제 위험은 낮다. 더 단단히 하려면 `effectiveDirective` 집합(`script-src-elem`, `script-src`, `img-src`, `connect-src`)이 모두 있어야 통과하게 바꾸면 된다.
2. **`main.ts:268` — 자가 점검 중 창이 닫히면 종료 코드 0으로 거짓 통과한다.** `window-all-closed` → `app.quit()`은 0으로 끝난다. 결과가 오기 전에 창이 닫히면(사람이 닫거나, 나중에 생길 코드가 닫는 경우) PASS 없이 0이 된다. SELFTEST이고 판정 전이면 `app.exit(1)`로 끝내는 게 맞다.
3. **`main.ts:123,129` — `blocked`·`sentExternal`이 평소 실행에서도 계속 쌓인다.** 자가 점검에만 쓰는 배열인데 SELFTEST가 아닐 때도 push한다. 앱은 외부 요청을 거의 만들지 않으므로 실질 영향은 작다. `if (SELFTEST)`로 감싸는 게 깔끔하다.
4. **우려 1 판단 — `app://` 응답에 CSP 헤더가 없어서 워커에 CSP가 걸리지 않는다 (`main.ts:76`, `selftest.ts:5,54`). Minor로 본다(Important 아님).**
   - Important가 아닌 이유
     - CSP3 규칙상 같은 origin 스크립트로 만든 dedicated worker는 워커 스크립트 응답의 CSP를 따른다. 구현자 설명이 맞다.
     - 하지만 지금 앱의 운영 코드에는 워커가 없다. `new Worker`는 selftest에만 있다. MediaPipe는 메인 스레드 wasm이다.
     - 네트워크 경계는 CSP보다 강한 main `webRequest`가 맡고 있다.
     - 워커 안의 eval이 문제 되려면 공격자 코드가 이미 실행되고 있어야 한다.
     - 스펙의 "공통 CSP"는 meta로 충족된다.
   - `protocol.handle`에 헤더를 넣는 것이 맞는가: 방어를 겹으로 쌓는다는 점에서는 맞다(Electron 보안 체크리스트도 헤더 CSP를 권한다).
     - 넣는다면 csp.ts나 별도 모듈에서 문자열을 한 곳에서 가져와야 두 곳 관리 문제가 없다.
     - HTML 응답에만 넣으면 워커 문제는 그대로다. JS 응답에도 넣어야 한다.
   - 설계 냄새: 지금 자가 점검 (c)는 이 빈틈에 기대어 main 차단을 확인한다. 나중에 누가 헤더 CSP를 넣으면 (c)가 "main 차단 목록에 없음"으로 실패하는데, 실패 이유가 오해를 부른다. 후속 작업에서 헤더 CSP를 넣고, main 차단 확인은 다른 방법으로 바꾸기를 권한다. 예: CSP 헤더를 붙이지 않는 점검 전용 경로를 SELFTEST일 때만 서빙.
   - 적어도 selftest.ts:48-51 주석에 "이 점검은 워커 CSP 부재에 의존한다"를 남겨 두면 좋다.
5. **`main.ts:120-131` — "실제로 나간 외부 요청 0건"은 같은 webRequest 층으로 센다.** `onBeforeRequest`에서 cancel한 요청은 `onSendHeaders`가 원래 불리지 않으므로, 이 값은 차단 층이 스스로를 확인하는 셈이다. WebRTC(STUN/UDP), DNS prefetch, main 프로세스의 `net` 요청은 webRequest를 거치지 않아 잡히지 않는다. 지금 앱 코드에는 이런 경로가 없으므로 보고서의 "0건"이 무엇을 뜻하는지 범위만 알고 있으면 된다.
6. **`scripts/electron-pack.mjs:16` 외 — 포장 산출물의 Electron fuses를 설정하지 않았다(`asar: false`).** `RunAsNode`, `EnableNodeOptionsEnvironmentVariable`, `EnableNodeCliInspectArguments`가 켜진 채로 남는다. 로컬에서 코드를 실행할 수 있는 공격자가 아니면 의미가 없으므로 배포 전 후속 작업으로 둬도 된다(`@electron/fuses`).
7. **selftest 조각이 모든 빌드(웹·Android·PC)의 `dist`에 들어간다.** 동적 import라 불러오지는 않는다. 다만 Android APK에도 `https://example.com/wom-selftest-probe` 문자열이 담긴 조각이 들어간다. 해는 없지만, 나중에 "번들에 외부 URL이 없어야 한다" 같은 검사를 넣으면 걸린다.
8. **`main.ts:76` — MIME 표에 `.map`이 빠졌다(시험용 앱에는 있었다).** `X-Content-Type-Options: nosniff`도 없다. 지금 dist에는 영향이 없다.

## CI YAML·스크립트

- `ci.yml`: `ELECTRON_SKIP_BINARY_DOWNLOAD: '1'`이 전역에 있다. `electron:build`(tsc 타입 검사 + esbuild)는 바이너리가 필요 없으므로 CI에서 돈다. 단계 위치(웹 빌드 뒤)와 이름 모두 문제없다.
- `electron-build.mjs`: CJS, `external: ['electron']`, node22 대상. 적절하다.
- `electron-pack.mjs`: `ignore` 정규식으로 `package.json`·`dist`·`electron-dist`만 담는다. 보고서의 산출물 목록과 일치한다.
- `package.json`: `"main": "electron-dist/main.cjs"`(type module 패키지에서 `.cjs`이므로 맞다), `electron:dev`·`electron:pack`이 웹 빌드를 먼저 돌린다.
- `electron/tsconfig.json`: `include: ["."]`로 electron 폴더만 본다. 앱 tsconfig는 `src`·`test`만 포함하므로 서로 겹치지 않는다.

## ⚠️ 확인할 수 없는 항목

- Electron을 실행하지 않았으므로 보고서의 RED/GREEN 출력, `electron:pack` 산출물 구성, 자가 점검 4건·랜드마커 GPU 생성은 직접 확인하지 못했다.
- **실제 카메라 허용 흐름(우려 2)**: 체크 핸들러를 `mediaType === 'video'`로만 허용할 때 Electron 45의 getUserMedia가 체크 핸들러를 `'video'`로 부르는지, `navigator.permissions.query({name:'camera'})`나 장치 이름 노출에서 `'unknown'`이 오는지 확인하지 못했다. 앱은 `enumerateDevices`를 쓰지 않으므로 요청 핸들러만 통과하면 될 가능성이 높지만, PC에서 사람이 한 번 확인해야 한다.
- **Wake Lock 거부 여부**(Important 1): Electron 45에서 wake lock이 권한 핸들러로 오는지, 어떤 이름으로 오는지 실행하지 않고는 단정할 수 없다.
- Windows 음성(speechSynthesis): Electron에서는 OS 음성만 쓴다고 보지만, 네트워크 음성이 선택될 가능성이 있는지는 확인하지 못했다. 네트워크 음성이 쓰이더라도 webRequest 밖의 경로일 수 있다.
- 자가 점검은 CI에서 돌지 않는다(바이너리가 없다). 그래서 보안 회귀는 사람이 수동으로 자가 점검을 실행할 때만 잡힌다.
