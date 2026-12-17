# 작업 11 보고: PC 앱 포장 (Electron)

상태: **DONE** (커밋 `feat(app): PC 앱 포장 (Electron)`)

## 1. RED / GREEN 출력

### RED (Step 1)
main의 판정 코드는 넣고, 렌더러 점검(`src/selftest.ts`)은 빈 결과만 보내는 임시 상태로 실행했다.

```
$ (apps/app) WOM_SELFTEST=1 npx electron .
[load] ok app://wom/index.html
[renderer] [SELFTEST] result {"cspViolations":0,"cspDetails":[],"landmarker":false,"landmarkerDetail":"미구현","probesRejected":false,"probeDetails":[]}
[selftest] CSP 위반 0건: []
[selftest] 랜드마커: 실패 (미구현)
[selftest] 렌더러 외부 요청: []
[selftest] main 차단 0건: []
[selftest] 실제로 나간 외부 요청 0건
[selftest] FAIL CSP 위반 이벤트 0건 (3건 이상이어야 함)
[selftest] FAIL 랜드마커 생성 실패: 미구현
[selftest] FAIL 렌더러의 외부 요청 중 성공한 것이 있음: []
[selftest] FAIL main 차단 목록에 점검용 외부 요청(wom-selftest-probe)이 없음
EXIT=1
```

### GREEN (Step 3)
지정 순서대로 실행했고 모두 종료 코드 0이다.

```
$ npm run copy-wasm -w apps/app        → wasm·lite 모델 복사, EXIT=0
$ npm run build -w apps/app            → tsc + vite build (selftest-*.js, selftestWorker-*.js 별도 조각), EXIT=0
$ npm run electron:build -w apps/app   → tsc -p electron, electron-dist/main.cjs 8.2kb, preload.cjs 214b, EXIT=0
$ (apps/app) WOM_SELFTEST=1 npx electron .
[blocked] GET https://example.com/wom-selftest-probe?from=worker
[selftest] CSP 위반 4건: ["script-src-elem inline","script-src eval","img-src https://example.com/wom-selftest-probe.png","connect-src https://example.com/wom-selftest-probe?from=document"]
[selftest] 랜드마커: 성공 (delegate=GPU 450ms)
[selftest] 렌더러 외부 요청: ["document fetch: 실패(정상) Failed to fetch","worker fetch: 실패(정상) Failed to fetch"]
[selftest] main 차단 1건: ["https://example.com/wom-selftest-probe?from=worker"]
[selftest] 실제로 나간 외부 요청 0건
[selftest] PASS
EXIT=0
```

그 밖의 검증:
- `npm test -w apps/app`: 13개 파일, 163개 테스트 통과 (인라인 style 검사·CSP 문자열 테스트 포함, `test/csp.test.ts`는 손대지 않음)
- `npm run typecheck -w apps/app`: 통과
- `npm run electron:pack -w apps/app`: EXIT=0, `apps/app/out/WorkOutMate-win32-x64/WorkOutMate.exe` 생성. `resources/app`에는 `package.json`, `dist/`(mediapipe 자산 포함), `electron-dist/`만 있음. 산출물 실행은 하지 않음.
- 빌드된 `dist/index.html`에는 selftest 조각 참조(modulepreload)가 없고, 메인 번들에서는 `window.wom?.selftest&&import('./selftest-*.js')` 동적 import로만 참조된다.

## 2. 자가 점검 설계

- 켜기: `WOM_SELFTEST=1` → main이 `additionalArguments: ['--wom-selftest']` → preload가 `window.wom.selftest = true`.
- 렌더러: `src/main.tsx`가 `window.wom?.selftest`일 때만 `import('./selftest')`. 평소에는 조각을 내려받지도 실행하지도 않는다.
- `src/selftest.ts`가 하는 일 (결과는 콘솔 한 줄 `[SELFTEST] result {json}`)
  - (a) `securitypolicyviolation` 리스너를 건 뒤 인라인 `<script>` 추가, `new Function()`(eval), 외부 이미지, 문서 fetch를 시도한다. 4건이 잡혔다.
  - (b) 실제 앱과 같은 `createLandmarker()`(`platform/mediapipePose.ts`에서 export만 추가)로 `/mediapipe/wasm`·`/mediapipe/pose_landmarker_lite.task`(app:// 자산)에서 PoseLandmarker를 만들고 바로 close한다. 텔레메트리 차단(`blockTelemetry`)도 실제 경로와 같이 먼저 건다.
  - (c) 외부 요청 두 가지
    - 문서 fetch: CSP `connect-src`가 렌더러에서 먼저 막는다. 그래서 main까지 오지 않는다.
    - `src/selftestWorker.ts`(app:// 모듈 워커) fetch: app:// 응답에는 CSP 헤더가 없어 워커에는 문서 CSP가 걸리지 않는다. 그래서 이 요청이 main의 `webRequest.onBeforeRequest` 차단 목록에 잡힌다(주소 표식 `wom-selftest-probe`).
- main의 판정(`judge`)
  - CSP 위반 3건 이상
  - 랜드마커 생성 성공
  - 렌더러 외부 요청이 모두 실패
  - main 차단 목록에 표식 주소가 있음
  - `webRequest.onSendHeaders`로 센 "실제로 헤더가 나간 외부 요청"이 0건
  - 하나라도 어기면 `FAIL 사유`를 찍고 exit 1, 모두 통과면 exit 0이다.
  - 60초 안에 결과가 없으면 exit 2, 렌더러가 죽으면 exit 1, 결과 JSON을 해석하지 못해도 exit 1이다.
  - 콘솔 감시는 SELFTEST일 때만 건다.

## 3. 보안 항목별 처리

| 항목 | 처리 |
|---|---|
| `app://` 프로토콜, 경로 탈출 방지 | `registerSchemesAsPrivileged`(standard·secure). 호스트가 정확히 `wom`이 아니면 404. `decodeURIComponent` 실패 400, NUL 400. `normalize(join(DIST, rel))`이 `DIST + sep`로 시작하지 않으면 403. 디렉터리면 404(`stat().isFile()`). |
| media(video)만 허용 | `setPermissionRequestHandler`: `permission === 'media'`, 요청 URL·창 URL 모두 앱 origin, `mediaTypes`가 비어 있지 않고 전부 `video`일 때만 허용. 그 밖의 권한은 모두 거부. `setDevicePermissionHandler(() => false)`도 걸었다. |
| 권한 체크 핸들러는 video만 | `setPermissionCheckHandler`: `media` + 앱 origin + `mediaType === 'video'`(정확히 일치)만 true. 시험용 앱의 "mediaType undefined 허용"은 없앴다. |
| 외부 요청 차단 | `onBeforeRequest`에서 `app:`·`blob:`·`data:` 외 전부 cancel. 시험용 앱이 허용하던 `devtools:`는 뺐다. `onSendHeaders`로 실제로 나간 외부 요청을 감시한다(자가 점검에서 0건 확인). `spellcheck: false`로 사전 다운로드 시도도 없앴다. |
| 새 창·이동 차단 | `app.on('web-contents-created')`로 모든 webContents에 적용한다. `setWindowOpenHandler` → deny, `will-navigate`·`will-redirect`는 앱 origin이 아니면 `preventDefault`, `will-attach-webview` 차단. `webviewTag: false`. |
| origin 정확 비교 | `isAppOrigin(x)`: URL 파싱 후 `${protocol}//${host}` === `app://wom`(포트가 붙거나 `app://wom.evil`이면 불일치). 사용자 정보(user:pass@)가 있으면 거부. 권한 요청·체크, will-navigate, will-redirect, 프로토콜 핸들러 모두 이 함수를 쓴다. 참고: Node의 `new URL('app://wom/x').origin`은 표준이 아닌 스킴이라 `"null"`을 돌려주므로 `.origin`을 그대로 비교할 수 없다. 그래서 프로토콜+호스트를 이어 붙인 값을 정확히 비교했다. |
| `mkdirSync` 예외 처리 | 컨트롤러 결정 1에 따라 처리했다. 앱에는 녹화 다운로드가 없으므로 `will-download`은 모두 `item.cancel()`한다. 저장 폴더를 만드는 코드(`mkdirSync`) 자체가 없어져서, 폴더 생성 실패로 main이 예외로 죽는 경로도 없다. 이것으로 요구를 충족한다. |
| 숨은 환경 변수 `WOM_RECORD_DIR` 제거 | 없앴다. 남은 환경 변수는 문서화된 `WOM_SELFTEST`뿐이다. |
| 렌더러 격리 | `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `app.enableSandbox()`. preload는 `{isElectron: true, selftest}`만 노출하고, IPC(녹화 저장 알림)는 없앴다. |
| 기타 | `Menu.setApplicationMenu(null)`(devtools 단축키 메뉴 없음). 창 제목은 "Work Out Mate"로 고정(`page-title-updated` 막음). |

## 4. 바뀐 파일

- 새 파일
  - `apps/app/electron/main.ts`
  - `apps/app/electron/preload.ts`
  - `apps/app/electron/tsconfig.json`
  - `apps/app/scripts/electron-build.mjs`
  - `apps/app/scripts/electron-pack.mjs`(이름 `WorkOutMate`, 출력 `out/`)
  - `apps/app/src/selftest.ts`
  - `apps/app/src/selftestWorker.ts`
  - `apps/app/src/wom.d.ts`(Window.wom 타입)
- 수정
  - `apps/app/package.json`
    - 스크립트: `typecheck:electron`, `electron:build`, `electron:dev`, `electron:pack`
    - devDependencies: `electron` 45.2.2, `esbuild` 0.28.2, `@electron/packager` 20.3.0
    - `"main": "electron-dist/main.cjs"`
  - `package-lock.json`: `apps/app` 항목의 devDependencies 선언 3줄만 추가. 새 패키지는 없다. `npm install --offline`이며 다운로드도 없었다.
  - `apps/app/src/main.tsx`: 점검 모드일 때만 동적 import
  - `apps/app/src/platform/mediapipePose.ts`: `createLandmarker`에 `export`만 추가
  - `.gitignore`: `apps/app/out/`, `apps/app/electron-dist/`
  - `.github/workflows/ci.yml`: core-and-web에 "진짜 앱 PC(Electron) main/preload 타입 검사·빌드" 단계(`npm run electron:build -w apps/app`)
  - `apps/app/README.md`: PC 앱 실행·포장·보안 요약·자가 점검 절

## 5. 우려 사항

1. **워커에는 CSP가 걸리지 않는다.** app:// 응답에 CSP 헤더가 없어서 app:// 스크립트로 만든 워커는 문서의 `<meta>` CSP를 물려받지 않는다. 자가 점검 (c)가 이 점을 이용해 main 차단을 확인한다. 실제 외부 요청은 main이 모두 막으므로 네트워크 유출은 없다. 다만 워커 안의 eval 등은 CSP로 막히지 않는다. 지금 앱 코드는 이 경로를 쓰지 않는다. 프로토콜 응답에 CSP 헤더를 붙이면 더 단단해지지만, 그러면 렌더러에서 main 차단까지 도달하는 요청이 사라져 (c)의 "main 차단 목록에 잡힘"을 확인할 방법이 없어진다. 또 CSP 문자열을 두 곳에서 관리하게 된다. 그래서 이번에는 넣지 않았다. 필요하면 후속 작업으로 판단해 주세요.
2. 권한 체크 핸들러를 `mediaType === 'video'`로 엄격히 했다. 자가 점검에는 카메라가 없어서 실제 카메라 허용 흐름(getUserMedia)은 PC에서 사람이 한 번 확인해야 한다. 요청 핸들러 쪽 허용 조건은 시험용 앱과 같다.
3. `electron:pack` 산출물(`WorkOutMate.exe`)은 지시대로 실행하지 않았다. 아이콘·코드 서명은 없다.
4. 자가 점검 랜드마커는 이 PC에서 GPU로 생성됐다. GPU가 없는 PC에서는 CPU 대체 경로를 탄다(코드상 처리되어 있음).

## 수정 1회차

리뷰 Important 1건(PC에서 화면 켜짐이 거부될 수 있음)과 Minor 1건(자가 점검 중 창이 닫히면 0으로 거짓 통과)을 고쳤다. 커밋은 `fix(app): PC 화면 켜짐 허용, 자가 점검 창 닫힘 판정`이다.

### 확인한 permission 이름
- 렌더러의 `navigator.wakeLock.request('screen')`은 Electron 45에서 **권한 요청 핸들러**로 `screen-wake-lock`이라는 이름으로 들어온다(`mediaTypes` 없음). 로그: `[perm] request screen-wake-lock [] -> deny`.
- 이 실행에서 체크 핸들러로는 `screen-wake-lock`이 오지 않았다(관측된 것은 `background-sync` 하나뿐). 그래도 결정대로 두 핸들러 모두 같은 조건으로 허용한다.
- 권한 핸들러를 거쳐 정상 동작하므로 대안(`powerSaveBlocker`)은 쓰지 않았다. 렌더러 IPC도 추가하지 않았다.

### 바꾼 것
- `electron/main.ts`
  - 권한 처리
    - 요청 핸들러: 요청 URL과 창 URL이 모두 정확히 앱 origin일 때 video 또는 `screen-wake-lock` 하나만 허용한다.
    - 체크 핸들러: 정확한 앱 origin이고 (`media`+`video`) 또는 `screen-wake-lock`일 때만 true다. 체크 결과를 점검 모드 로그로 남긴다.
  - 판정 (d): 렌더러가 보낸 `wakeLock`이 true가 아니면 FAIL(exit 1)이다.
  - 창 닫힘 판정(Minor): `window-all-closed`에서 SELFTEST이고 판정 전이면 `[selftest] FAIL 판정 전에 창이 닫힘`을 찍고 `app.exit(1)`로 끝낸다.
- `src/selftest.ts`: (d) `navigator.wakeLock.request('screen')`을 잡았다가 바로 놓고, 결과를 `wakeLock`·`wakeLockDetail`에 담는다.

### RED (판정 (d)만 넣고 권한 예외는 넣기 전)
```
[perm] check background-sync app://wom/  -> deny
[perm] request screen-wake-lock [] -> deny
[selftest] CSP 위반 4건: [...]
[selftest] 랜드마커: 성공 (delegate=GPU 444ms)
[selftest] 렌더러 외부 요청: ["document fetch: 실패(정상) Failed to fetch","worker fetch: 실패(정상) Failed to fetch"]
[selftest] 화면 wake lock: 실패 (Wake Lock permission request denied)
[selftest] main 차단 1건: ["https://example.com/wom-selftest-probe?from=worker"]
[selftest] 실제로 나간 외부 요청 0건
[selftest] FAIL 화면 wake lock 실패: Wake Lock permission request denied
EXIT=1
```

### GREEN (고친 뒤 copy-wasm → build → electron:build → 자가 점검)
```
## npm run copy-wasm -w apps/app       EXIT=0
## npm run build -w apps/app           EXIT=0
## npm run electron:build -w apps/app  EXIT=0
## (apps/app) WOM_SELFTEST=1 npx electron .
[perm] check background-sync app://wom/  -> deny
[perm] request screen-wake-lock [] -> allow
[selftest] CSP 위반 4건: ["script-src-elem inline","script-src eval","img-src https://example.com/wom-selftest-probe.png","connect-src https://example.com/wom-selftest-probe?from=document"]
[selftest] 랜드마커: 성공 (delegate=GPU 448ms)
[selftest] 렌더러 외부 요청: ["document fetch: 실패(정상) Failed to fetch","worker fetch: 실패(정상) Failed to fetch"]
[selftest] 화면 wake lock: 성공 (screen 잡기·놓기 성공)
[selftest] main 차단 1건: ["https://example.com/wom-selftest-probe?from=worker"]
[selftest] 실제로 나간 외부 요청 0건
[selftest] PASS
EXIT=0
```
- `npm test -w apps/app`: 13개 파일, 163개 테스트 통과. `npm run typecheck -w apps/app`: 통과(electron:build의 `tsc -p electron`도 통과).
- 창 닫힘 판정은 코드로만 넣었고, 실제로 창을 닫아 보는 실행 확인은 하지 않았다.
