### Task 11: PC 앱 포장 (Electron)

**Files:** `apps/app/electron/{main.ts,preload.ts,tsconfig.json}`, `apps/app/scripts/{electron-build.mjs,electron-pack.mjs}`, `apps/app/package.json`, CI

- 시험용 앱의 Electron 설정을 옮기고 다음을 다듬는다.
  - `app://` 프로토콜, 경로 탈출 방지
  - media(video)만 허용
  - 외부 요청 차단
  - 새 창·이동 차단
  - origin은 **정확히 비교**한다(접두사 비교 금지).
  - 권한 체크 핸들러는 video만 허용한다.
  - `mkdirSync`를 예외 처리한다.
  - 숨은 환경 변수(`WOM_RECORD_DIR`)는 없앤다.
- 자가 점검(`WOM_SELFTEST=1`)
  - CSP 위반이 3건 미만이면 **종료 코드 1**로 자동 판정한다.
  - 랜드마커 생성
  - 외부 요청 0건

- [ ] **Step 1: 실패 확인** — 자가 점검이 아직 없으니 실패
- [ ] **Step 2: 구현** — `electron:build`, `electron:pack`
- [ ] **Step 3: GREEN** — 자가 점검이 종료 코드 0으로 끝난다. CI에 electron:build를 추가한다.
- [ ] **Step 4: 커밋** — `feat(app): PC 앱 포장 (Electron)`

