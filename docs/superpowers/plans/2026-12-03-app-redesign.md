# 앱 전체 디자인 개편 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 확정 시안(A 스포티 다크)의 모양, 새 기능 7가지, 다나까체 문구를 앱의 모든 화면에 넣는다. 운동 세기와 판정 로직은 그대로 둔다.

**Architecture:**
- 스타일은 `apps/app/src/styles/`의 CSS 파일들로 옮긴다: 토큰, 기본 요소, 화면별 파일.
- 화면 컴포넌트는 class 이름, 마크업, 문구만 바꾼다.
- 새 계산(기록 통계, 운동 완료 요약, 지적 요약)은 `apps/app/src/domain/`의 순수 함수로 두고 단위 테스트한다.
- core는 쉬는 시간 연장(`extendRest`) 하나만 추가한다.

**Tech Stack:** React 18 + TypeScript + Vite, Vitest + Testing Library, Capacitor(안드로이드). npm workspaces: `packages/core`(@wom/core), `apps/app`(@wom/app).

**Spec:** `docs/specs/2026-12-03-app-redesign-design.md`. 시안은 `docs/design/app-redesign-mockup.html`(브라우저로 열기).

## Global Constraints

- 작업 폴더는 `C:\Coding\work-out-mate-redesign`, 브랜치는 `feat/app-redesign`이다. push와 PR은 사용자 승인 뒤에 한다.
- **CSP:** 인라인 스타일 금지. `style=`, `style:`, `.style`, `setAttribute('style'`, `cssText`, `<style` 모두 안 된다. `test/styleScan.ts`가 `src`를 검사한다. 바뀌는 값은 class 전환, `<progress>`/`<meter>`, SVG 속성(`width`, `stroke-dasharray`)으로 표현한다.
- **글꼴:** CSP에 font-src가 없어서 외부 글꼴은 못 쓴다. `apps/app/src/assets/fonts/`에 woff2를 넣고 `@font-face`로 쓴다.
  - Pretendard 400·600·800 서브셋, Barlow Condensed 800.
  - **파일을 받기 전에 사용자 허락이 필요하다**(Task 1의 멈춤 지점).
- **토큰 값**(spec 6절 그대로):

  | 토큰 | 값 |
  |---|---|
  | 바탕 | `#0b0b0c` |
  | 판1 / 판2 / 선 | `#17171a` / `#222226` / `#2c2c31` |
  | 글자 / 흐림 | `#f2f2f2` / `#8b8b93` |
  | 포인트 / 포인트 위 글자 | `#c6ff3d` / `#0b0b0c` |
  | 문제 / 주의 / 정보 | `#ff5a5a` / `#ffb020` / `#8db4f2` |
  | 모서리: 큰 판 / 버튼·목록 / 칩 / 시트 위 | 18px / 14px / 99px / 24px |
  | 최소 터치 크기 | 44px |

- **문구:** 다나까체로 쓴다.
  - 평서는 "-습니다", 요청은 "-하십시오", 질문은 "-습니까?".
  - 버튼은 짧게 쓴다(시작, 저장, 맞음, 틀림, 확인).
  - 숫자 세기와 "시작" 음성은 그대로 둔다.
  - "-요"로 끝나는 사용자 문구를 새로 만들지 않는다.
- **테스트:** 문구가 바뀐 테스트는 기대 문자열만 바꾼다. 검사(단언) 수를 줄이거나 `skip`하지 않는다.
- **명령:**
  - 앱 테스트: `npm test -w @wom/app`
  - core 테스트: `npm test -w @wom/core`
  - 타입 검사: `npm run typecheck -w @wom/app`
  - 모두 작업 폴더 루트에서 실행한다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 단다.

## Review Focus

1. **운동 중 화면에서 관절선이 가려지면 안 된다.** 횟수 상자는 오른쪽 위, 상태 문구와 버튼은 아래에 둔다. 화면 가운데에는 불투명한 요소가 없어야 한다. → Task 7의 레이아웃 테스트(class와 DOM 순서)와 Task 13의 스크린샷.
2. **일시정지 중이거나 남은 시간이 0에 가까울 때 +10초를 누른다.**
   - 일시정지 중이면 남은 시간만 늘고 일시정지는 유지된다.
   - 쉬는 시간이 아니면 아무 일도 없다.
   - → Task 2 테스트.
3. **연속 일수 경계.**
   - 자정 직후, 같은 날 여러 번, 오늘은 안 하고 어제까지 한 경우, 미완료 기록을 확인한다.
   - 기기 시간대 기준이다. → Task 11 테스트.
4. **기록과 분석이 비어 있을 때.**
   - 기록 0개, 분석 0개, 횟수 세트가 없는 루틴(매달리기만)에서 요약과 통계가 `0`과 빈 목록을 보여야 한다.
   - `NaN`이나 빈 칸이 나오면 안 된다. → Task 9·11 테스트.
5. **"다시 보지 않기"가 옛 설정과 함께 동작해야 한다.**
   - 옛 설정(`placementHidden` 없음)은 전부 보이는 것으로 읽는다.
   - 스쿼트만 숨겨도 다른 운동 안내는 뜬다. → Task 8 테스트.

---

### Task 1: 토큰·글꼴·기본 요소 CSS

**Files:**
- Create: `apps/app/src/styles/tokens.css`, `apps/app/src/styles/base.css`, `apps/app/src/assets/fonts/*.woff2`
- Modify: `apps/app/src/main.tsx`(CSS import 순서: tokens → base → 기존 style.css), `apps/app/src/style.css`(`:root`와 `body` 규칙을 지우고 tokens·base로 옮김)

**Interfaces:**
- Produces: CSS 변수와 공통 class. 이후 모든 Task가 이것만 써서 화면을 꾸민다.
  - CSS 변수: `--bg --s1 --s2 --line --text --muted --accent --on-accent --danger --warn --info --r-lg --r-md --r-pill --r-sheet --font-body --font-num`
  - 공통 class:
    - 버튼: `.btn`, `.btn-primary`, `.btn-ghost`, `.btn-danger`, `.btn-sm`
    - 판·목록: `.panel`, `.list-item`
    - 글자: `.chip`, `.label`, `.num`(숫자 글꼴)
    - 창: `.sheet`, `.backdrop`
    - 앱 바탕: `.screen`(화면 바탕, 좌우 16px 여백, 세로 flex)

- [ ] **Step 1: 멈춤 — 글꼴 받기 허락**
  - 컨트롤러가 사용자에게 무엇을 받는지 알리고 허락을 받는다.
    - npm `pretendard`(v1.3.x, OFL): `dist/web/static/woff2-subset/Pretendard-{Regular,SemiBold,ExtraBold}.subset.woff2`
    - npm `@fontsource/barlow-condensed`(v5.x, OFL): `files/barlow-condensed-latin-800-normal.woff2`
  - 허락 전에는 받지 않는다. 받은 파일은 `assets/fonts/`에 복사하고, 두 패키지는 의존성에 남기지 않는다.

- [ ] **Step 2: tokens.css, base.css 작성**
  - tokens.css: 위 변수와 `@font-face` 4개를 둔다. `font-display: swap`을 쓰고, 대체 글꼴은 `system-ui, 'Malgun Gothic', sans-serif`다.
  - base.css: 공통 class를 둔다. `.btn`은 높이 44px 이상, `:focus-visible`에서 `--accent` 2px 외곽선이다. `prefers-reduced-motion`에서는 애니메이션을 끈다.

- [ ] **Step 3: 확인**
  - Run: `npm test -w @wom/app && npm run typecheck -w @wom/app`
  - Expected: 모두 PASS(화면 마크업은 그대로라 기존 테스트가 깨지지 않음)
  - Run: `npm run build -w @wom/app`
  - Expected: 빌드 성공, `dist/assets`에 woff2 4개

- [ ] **Step 4: Commit** — `feat(app): 디자인 토큰·글꼴·기본 요소 CSS`

---

### Task 2: 쉬는 시간 연장 (core + 엔진)

**Files:**
- Modify: `packages/core/src/session/routineRunner.ts`(`skipRest` 옆에 메서드 추가), `apps/app/src/workout/engine.ts`(`skipRest` 옆)
- Test: `packages/core/test/routineRunner.test.ts`, `apps/app/test/engine.test.ts`

**Interfaces:**
- Produces:
  - `RoutineRunner.extendRest(t: number, ms: number): RoutineEvent[]`
  - `WorkoutEngine.extendRest(ms: number): void`
  - 상수 `REST_EXTEND_MS = 10_000`: `apps/app/src/workout/engine.ts`에서 export한다.

- [ ] **Step 1: core 실패 테스트**(`describe('extendRest')`)
  - `'쉬는 시간 중 10초 늘리면 snapshot의 remainingMs와 totalMs가 10000 늘어난다'`
  - `'일시정지 중에 늘리면 남은 시간만 늘고 paused는 true 그대로다'`
  - `'세트 중이나 끝난 뒤에는 []를 돌려주고 상태가 안 바뀐다'`
  - `'남은 시간이 20초 이하라 nextUp을 낸 뒤 늘려서 20초를 넘으면, 다시 20초 이하가 될 때 nextUp을 한 번 더 낸다'`
  - `'늘린 직후의 초는 restTick으로 내지 않는다'`(늘린 뒤 바로 tick해도 그 초의 restTick이 없다)

- [ ] **Step 2: 실패 확인**
  - Run: `npm test -w @wom/core -- routineRunner`
  - Expected: FAIL(`extendRest is not a function`)

- [ ] **Step 3: 구현**
  - 쉬는 시간이 아니거나 `ms <= 0`이면 `[]`를 돌려준다.
  - 그 밖에는 이렇게 한다.
    - `rest.ms += ms`
    - `rest.startSec = Math.ceil(remaining / 1000)`: 늘린 뒤 남은 초다. 그 초는 말하지 않게 한다.
    - 늘린 뒤 남은 시간이 `NEXT_UP_MS`보다 크면 `nextUpSent = false`.
  - `takePending()`의 결과를 돌려준다. 일시정지는 건드리지 않는다.

- [ ] **Step 4: 엔진 테스트와 구현**
  - 테스트 `'extendRest는 쉬는 시간에 runner.extendRest(now, ms)를 부르고 구독자에게 알린다'`
  - `canControl()`이 아니면 아무것도 하지 않는다(`skipRest`와 같은 형태).

- [ ] **Step 5: 확인**
  - Run: `npm test -w @wom/core && npm test -w @wom/app -- engine`
  - Expected: PASS

- [ ] **Step 6: Commit** — `feat(core): 쉬는 시간 연장 extendRest`

---

### Task 3: 문구 다나까체 전환

**Files:**
- Modify:
  - 문구 파일: `apps/app/src/domain/phrases.ts`, `apps/app/src/domain/formPhrases.ts`, `apps/app/src/domain/validate.ts`(오류 문구)
  - 화면: `apps/app/src/screens/*.tsx`의 사용자에게 보이는 문자열 전부(aria-label 포함)
- Test: 문구를 기대하는 테스트 전부(`apps/app/test/*.test.ts(x)`)

**Interfaces:**
- Produces: 다나까체 문구. 이 Task 뒤의 Task들은 화면을 고칠 때 이 문구를 그대로 쓴다.

- [ ] **Step 1: 목록 만들기**
  - Run: `grep -rnE "(요|요\.|요\?|요!)['\`\"]" apps/app/src` → 바꿀 문자열 목록을 만든다.
  - 예외: 숫자 세기, "시작"
  - 이미 다나까체인 것: `squatBias` 문구

- [ ] **Step 2: 테스트 기대 문자열 먼저 바꾸기**
  - 문구를 기대하는 테스트의 문자열만 새 문구로 바꾼다.
  - Run: `npm test -w @wom/app`
  - Expected: 바꾼 곳만 FAIL

- [ ] **Step 3: 소스 문구 바꾸기**
  - spec 5절 예시와 규칙대로 한다.
  - 반복 다시 보기의 질문 문장은 없앤다. 대신 표시는 `AI 판정: {종류}`, 버튼은 `맞음`/`틀림`, 선택지 제목은 `다른 문제`로 한다.
  - 자세 분석 목록의 투표 버튼도 `맞음`/`틀림`으로 한다.

- [ ] **Step 4: 남은 것 확인**
  - Run: `npm test -w @wom/app`
  - Expected: PASS
  - Run: Step 1의 grep
  - Expected: 예외 외 0건

- [ ] **Step 5: Commit** — `feat(app): 앱 문구를 다나까체로`

---

### Task 4: 시작 화면과 로고

**Files:**
- Create:
  - `apps/app/src/screens/Splash.tsx`
  - `apps/app/src/screens/Logo.tsx`: 시안의 W 표시 SVG. 사용자가 로고를 주면 이 파일만 바꾼다.
  - `apps/app/src/styles/splash.css`
- Modify: `apps/app/src/App.tsx`
- Test: `apps/app/test/App.test.tsx`

**Interfaces:**
- Produces:
  - `Logo({ size }: { size: number })`
  - `Splash()`: 문구는 "WORK OUT MATE", "카메라가 세고, 자세를 봅니다", "준비하는 중입니다". 막대는 CSS 애니메이션이다.
  - `SPLASH_MIN_MS = 600`(App.tsx에서 export)
- App 동작:
  - 처음에 `storage.listRoutines()`와 `listSessions()`가 끝나고 `SPLASH_MIN_MS`가 지날 때까지 `Splash`를 그린다.
  - 읽기가 실패해도 홈으로 간다. 오류 표시는 홈이 다시 읽어서 한다.

- [ ] **Step 1: 실패 테스트**
  - `'켜자마자 시작 화면이 보이고, 데이터를 읽고 600ms가 지나면 홈이 보인다'`(가짜 타이머)
  - `'데이터 읽기가 실패해도 홈으로 넘어간다'`
- [ ] **Step 2: FAIL 확인** → **Step 3: 구현** → **Step 4: `npm test -w @wom/app` PASS**
  - 기존 App 테스트는 첫 화면이 홈이라고 가정한다. 시작 화면을 기다리는 도우미(`await screen.findBy...` 또는 타이머 진행)를 넣는다.
- [ ] **Step 5: Commit** — `feat(app): 시작 화면과 로고`

---

### Task 5: 아래 탭 바

**Files:**
- Create: `apps/app/src/screens/TabBar.tsx`, `apps/app/src/styles/tabbar.css`
- Modify: `apps/app/src/App.tsx`, `apps/app/src/screens/Home.tsx`, `History.tsx`, `Settings.tsx`
- Test: `apps/app/test/App.test.tsx`

**Interfaces:**
- Produces: `TabBar({ current, onSelect }: { current: 'home' | 'history' | 'settings'; onSelect: (t: 'home' | 'history' | 'settings') => void })`
  - `<nav aria-label="주 메뉴">` 안에 버튼 3개(홈, 기록, 설정)를 둔다. 현재 탭은 `aria-current="page"`다.
- App:
  - `screen.kind`가 home·history·settings일 때만 TabBar를 그린다.
  - Home의 `onHistory`·`onSettings`와 "기록"·"설정" 버튼, History·Settings의 "홈으로"·"뒤로" 버튼을 없앤다.
  - 뒤로 가기 규칙은 그대로다(기록·설정 → 홈).

- [ ] **Step 1: 실패 테스트**
  - `'홈·기록·설정 화면에 주 메뉴가 있고, 루틴 편집·기록 상세에는 없다'`
  - `'주 메뉴의 기록을 누르면 기록 화면, 설정을 누르면 설정 화면이 열린다'`
  - 기존 `'설정·기록·루틴 편집에서 뒤로 가면 홈으로 간다'`는 열기 동작만 탭 바 버튼으로 바꾼다.
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**(`npm test -w @wom/app`)
- [ ] **Step 5: Commit** — `feat(app): 아래 탭 바(홈·기록·설정)`

---

### Task 6: 홈·루틴 편집 화면

**Files:**
- Modify: `apps/app/src/screens/Home.tsx`, `RoutineEdit.tsx`
- Create: `apps/app/src/styles/home.css`, `apps/app/src/styles/routine-edit.css`
- Test: `apps/app/test/Home.test.tsx`, `RoutineEdit.test.tsx`

**홈(시안 1번):**
- 날짜(`M월 D일 요일`)와 제목 "오늘도 시작합니다"를 둔다.
- 추천 판:
  - 라벨 "오늘의 추천", "{루틴} N번째"(N은 `.num` 포인트색)
  - 운동 칩: 운동마다 "{이름} {세트}×{횟수}" 또는 "{이름} {초}초"
  - 버튼 "시작"
- "내 루틴" 목록: 줄마다 이름, 운동 이름들(쉼표로 이음), 시작 버튼(▶, `aria-label="{이름} 시작"`)을 둔다.
  - 편집·위로·아래로 버튼은 남긴다. 줄을 누르면 편집으로 가고, 위로·아래로는 `.btn-sm` 보조 버튼이다.
- 머리에 "+ 새 루틴"을 둔다.

**루틴 편집(시안 2번):**
- 위: 뒤로, 제목, "루틴 삭제"(`--danger`)
- 운동마다 판 하나에 세트, 횟수(또는 초), 휴식 입력칸 3개를 둔다. 숫자는 `.num`이다.
- 맨 아래에 "저장"(`.btn-primary`)을 둔다.

- [ ] **Step 1: 실패 테스트**
  - 홈: `'추천 판에 운동 칩이 세트×횟수로 보인다'`
  - 루틴 편집: `'삭제 버튼 이름은 루틴 삭제다'`
- [ ] **Step 2: FAIL** → **Step 3: 마크업·CSS** → **Step 4: PASS**
- [ ] **Step 5: Commit** — `feat(app): 홈·루틴 편집 새 디자인`

---

### Task 7: 운동 중 화면

**Files:**
- Modify: `apps/app/src/screens/Workout.tsx`
- Create: `apps/app/src/styles/workout.css`
- Test: `apps/app/test/WorkoutScreens.test.tsx`

**배치(시안 4번):**
- 위 왼쪽 `.hud-set`:
  - "{운동} N/M세트"
  - 세트 진행 막대: 세트마다 칸 하나. 끝난 세트는 꽉, 현재 세트는 반투명이다.
- 위 오른쪽 `.hud-count`:
  - 반투명 검정 상자에 큰 숫자(`.num`, 약 52px)를 둔다.
  - 횟수 목표면 "/목표"를 작게 붙인다. 초 운동이면 "N초"다.
- 가운데는 비운다.
- 아래 `.hud-bottom`:
  - 상태 문구 알약(`aria-live="polite"`)
  - "세트 끝"(`.btn-primary`, active일 때만)
  - 일시정지/다시 시작, 건너뛰기, 그만하기(`.btn-danger`)를 한 줄에 둔다.
- 관절선(`PoseOverlay`) 색은 `--accent`다. canvas는 CSS 변수를 못 읽으니 `getComputedStyle(document.documentElement).getPropertyValue('--accent')`로 읽는다.

- [ ] **Step 1: 실패 테스트**
  - `'횟수 상자는 .hud-count 안에 있고 "8"과 "/12"를 보인다'`
  - `'상태 문구와 버튼은 .hud-bottom 안에 있고 .hud-count보다 DOM에서 뒤에 있다'`
  - 기존 class 기반 질의는 새 class로 바꾼다.
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: Commit** — `feat(app): 운동 중 화면 — 횟수 오른쪽 위, 자세 안 가리게`

---

### Task 8: 카메라 배치 안내 + "다시 보지 않기"

**Files:**
- Modify:
  - `apps/app/src/form/types.ts`(`AppSettings`)
  - `apps/app/src/screens/Placement.tsx`
  - `apps/app/src/screens/Settings.tsx`(되돌리기 줄)
  - `apps/app/src/workout/WorkoutFlow.tsx`(Placement에 mediaStore 전달이 없으면 추가)
- Create: `apps/app/src/styles/placement.css`
- Test: `apps/app/test/WorkoutScreens.test.tsx`(Placement 부분), `apps/app/test/Settings.test.tsx`

**Interfaces:**
- `AppSettings`에 `placementHidden?: ExerciseId[]`를 추가한다. 없으면 `[]`로 본다.
- `DEFAULT_SETTINGS`는 바꾸지 않는다. 필드가 선택 사항이라 옛 설정과 같다.
- Placement 동작:
  - 운동이 `placementHidden`에 있으면 그 운동의 안내 카드를 그리지 않는다. 열림·닫힘 규칙은 그대로다.
  - "다시 보지 않기" 체크를 켜고 확인하면, 최신 설정을 다시 읽어 그 운동을 추가하고 저장한다.
  - `mediaStore`가 없으면 체크를 숨긴다.
- 설정: "카메라 배치 안내 다시 보기" 버튼을 둔다. `placementHidden`이 비어 있지 않을 때만 보이고, 누르면 `[]`로 저장한다.
- 모양(시안 3번):
  - 판 하나에 "다음 운동", 운동 이름, 기존 실루엣 SVG를 둔다(포인트색 선).
  - 확인 목록 2줄은 체크 표시와 기존 안내 문구다(PR #16의 측면 문구 그대로, 다나까체).
  - 그 아래 "확인", "다시 보지 않기"를 둔다.

- [ ] **Step 1: 실패 테스트**
  - `'다시 보지 않기를 켜고 확인하면 그 운동이 placementHidden에 저장되고, 같은 운동은 다음부터 안내가 안 뜬다'`
  - `'스쿼트를 숨겨도 푸시업 안내는 뜬다'`
  - `'placementHidden이 없는 옛 설정은 모든 안내를 보인다'`
  - `'설정에서 다시 보기를 누르면 placementHidden이 []가 된다'`
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: Commit** — `feat(app): 카메라 배치 안내 새 디자인과 다시 보지 않기`

---

### Task 9: 쉬는 시간 화면 + 운동 완료 요약

**Files:**
- Create: `apps/app/src/domain/summary.ts`, `apps/app/src/styles/rest.css`, `apps/app/src/styles/summary.css`
- Modify: `apps/app/src/screens/Rest.tsx`, `Summary.tsx`, `SessionDetail.tsx`, `SetTable.tsx`, `apps/app/src/workout/WorkoutFlow.tsx`(Rest에 `onExtendRest` 연결)
- Test: `apps/app/test/summary.test.ts`(새 파일), `apps/app/test/WorkoutScreens.test.tsx`

**Interfaces:**
- Consumes: `WorkoutEngine.extendRest(ms)`, `REST_EXTEND_MS`(Task 2)
- Produces: `summaryStats(session: WorkoutSession): { durationMs: number; totalReps: number; setCount: number }`
  - `totalReps`: `target.kind === 'reps'`인 세트의 `count` 합
  - `setCount`: `session.sets.length`

**쉬는 시간(시안 5번):**
- SVG 원형 막대: `stroke-dasharray`로 `remainingMs / totalMs`를 나타낸다.
- 가운데에 남은 초를 올림 정수로 보이고, 단위 글자는 없다.
- 그 아래 "다음" 판과 "바로 시작"을 둔다.
- 마지막 줄은 "+10초"(`aria-label="10초 더 쉬기"`)와 일시정지/다시 시작이다.

**운동 완료·기록 상세(시안 6번):**
- 위에 "루틴 완료" 또는 "운동을 마쳤습니다", 루틴 이름을 둔다.
- 요약 3칸: 총 시간(`m:ss`), 총 반복, 세트를 `.num`으로 보인다.
- 그 아래 자세 분석(Task 10), 세트 기록을 둔다.
  - SetTable을 표 대신 줄 목록으로 바꾼다: "{운동} N세트"와 "{실제}/{목표}"이고, 목표 달성이면 ✓.
  - 쉰 시간과 종료 사유는 보조 글자로 남긴다.

- **Ruling:** spec의 "세트(완료/계획)"는 "세트(기록된 세트 수)"로 한다. 세션에 계획 세트 수가 저장되지 않는다. 기록 상세에서는 루틴이 그 뒤 바뀌었을 수 있어 계획 수를 믿을 수 없다.

- [ ] **Step 1: 실패 테스트**
  - `summaryStats`:
    - `'횟수 세트 count만 더한다(매달리기 heldMs는 빼고)'`
    - `'세트가 없으면 0, 0, durationMs'`
  - 쉬는 시간:
    - `'+10초를 누르면 onExtendRest(10000)가 불린다'`
    - `'남은 시간 숫자 옆에 초 글자가 없다'`
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: Commit** — `feat(app): 쉬는 시간 +10초와 운동 완료 요약`

---

### Task 10: 자세 분석 요약과 반복 다시 보기

**Files:**
- Create: `apps/app/src/domain/findingSummary.ts`, `apps/app/src/styles/form.css`
- Modify: `apps/app/src/screens/FormFindings.tsx`, `RepPlayer.tsx`
- Test: `apps/app/test/findingSummary.test.ts`(새 파일), `FormFindings.test.tsx`, `RepPlayer.test.tsx`

**Interfaces:**
- Produces: `summarizeFindings(analyses: SetAnalysis[], keyToSet: (key: SetKey) => number): FindingSummaryRow[]`
  - `type FindingSummaryRow = { label: string; count: number; topSet: number; setsWithAny: number }`
  - `topSet`는 1부터 센다.
- 묶는 단위:
  - `findings`는 `kind`별 개수다. label은 `FINDING_PHRASES[kind]`.
  - `notes`의 `shallow`는 `count`로 센다. label은 "깊이 부족".
  - `fastDescent`와 `squatBias`는 요약에 넣지 않는다.
  - `count`가 0인 줄은 뺀다.
  - 순서는 `count` 내림차순, 같으면 label 순이다.
- 설명 문구: `setsWithAny === 1`이면 "{topSet}세트에서 나왔습니다", 아니면 "{topSet}세트에 가장 많았습니다".
  - 같은 수의 세트가 여럿이면 앞 세트를 쓴다.

**FormFindings(시안 6번 자세 분석 판):**
- 제목 "자세 분석"을 둔다.
- 요약 줄마다: 색 점(문제는 `--danger`, 깊이 부족은 `--warn`), 이름, 횟수, 설명.
- 지적 없는 반복 수가 있으면 "나머지 N회는 좋았습니다"를 둔다.
- 세트별 상세(지금 구조)는 판 아래에 둔다. 투표 버튼은 `맞음`/`틀림`이다.
- `squatBias` 줄은 `--info` ⓘ로 보인다. "자세 지적 없음" 조건(`isAdviceNote`)은 그대로다.

**RepPlayer(시안 7번):**
- 위: 뒤로, "N번째 반복", "N/전체"
- 영상 위 왼쪽에 판정 칩(`--warn`)을 둔다.
- "AI 판정: {종류}", 맞음/틀림, "다른 문제" 칩 목록, 아래에 이전·다음을 둔다.

- [ ] **Step 1: 실패 테스트**
  - `findingSummary`:
    - `'heel 3개(2세트 2개, 3세트 1개)는 count 3, topSet 2, 설명은 가장 많았습니다'`
    - `'한 세트에만 있으면 세트에서 나왔습니다'`
    - `'shallow note의 count를 깊이 부족으로 센다'`
    - `'squatBias와 fastDescent는 요약에 없다'`
    - `'분석이 없으면 []'`
  - FormFindings: `'요약 줄이 세트별 상세보다 먼저 나온다'`
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: Commit** — `feat(app): 자세 분석 요약과 반복 다시 보기 새 디자인`

---

### Task 11: 기록 화면과 통계

**Files:**
- Create: `apps/app/src/domain/historyStats.ts`, `apps/app/src/styles/history.css`
- Modify: `apps/app/src/screens/History.tsx`
- Test: `apps/app/test/historyStats.test.ts`(새 파일), `History.test.tsx`

**Interfaces:**
- Produces:
  - `monthCount(sessions: WorkoutSession[], now: number): number`: `endedAt`이 `now`와 같은 달(기기 시간대)인 세션 수
  - `streakDays(sessions: WorkoutSession[], now: number): number`
    - 운동한 날(세션 `endedAt`의 기기 날짜, 미완료 포함)이 오늘부터 하루씩 거꾸로 이어진 수다.
    - 오늘 운동이 없으면 어제부터 센다. 어제도 없으면 0이다.

**화면(시안 8번):**
- 제목 "기록"을 둔다.
- 통계 2칸: 이번 달 운동, 연속 일수.
- 월 제목("12월")별로 묶은 목록을 둔다.
  - 줄마다: 날짜 숫자(`.num`), 루틴 이름, "오후 7:12, 18분", 완료/미완료 칩.
  - 줄을 누르면 상세로 간다(지금 동작).

- [ ] **Step 1: 실패 테스트**
  - `'오늘·어제·그제 운동하면 3, 같은 날 두 번은 하루로 센다'`
  - `'오늘은 안 하고 어제까지 이틀 했으면 2'`
  - `'그제가 마지막이면 0'`
  - `'미완료도 센다'`
  - `'23:59와 다음 날 00:01은 서로 다른 날'`
  - `'기록 0개면 monthCount 0, streakDays 0'`
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: Commit** — `feat(app): 기록 통계와 새 디자인`

---

### Task 12: 설정·영상 저장 안내·확인 창·카메라 오류

**Files:**
- Modify: `apps/app/src/screens/Settings.tsx`, `ConsentPrompt.tsx`, `ConfirmDialog.tsx`, `CameraErrorView.tsx`
- Create: `apps/app/src/styles/settings.css`, `apps/app/src/styles/dialog.css`
- Test: `Settings.test.tsx`, `App.test.tsx`(동의 창)

**설정(시안 9번):**
- 무리 제목 "영상과 자세 분석", "저장 공간"을 둔다.
- 토글 줄은 `<input type="checkbox" role="switch">`이고, 기존 checkbox 동작을 유지한다.
- 영상 용량은 수치와 `<meter>`로 보인다. 기준 최대값은 1GB로, 모양만 나타낸다.
- "데이터 내보내기"(`.btn-ghost`)와 "영상 모두 지우기"(`.btn-danger`)를 둔다.
- Task 8의 "카메라 배치 안내 다시 보기"도 여기에 들어간다.

**영상 저장 안내와 확인 창(시안 10번):**
- 아래에서 올라오는 `.sheet`와 `.backdrop`으로 만든다.
- 버튼 순서는 주 버튼이 위, 보조가 아래다.

**카메라 오류(시안 11번):**
- 가운데에 아이콘 원, 제목, 설명, "다시 시도"(주), "홈으로"(보조)를 둔다.
- 아이콘은 이모지가 아니라 인라인 SVG다.

- [ ] **Step 1: 실패 테스트** — `'영상 저장 토글은 switch 역할로 찾을 수 있다'`. 나머지는 기존 테스트를 유지한다.
- [ ] **Step 2: FAIL** → **Step 3: 구현** → **Step 4: PASS**
- [ ] **Step 5: Commit** — `feat(app): 설정·안내 창·카메라 오류 새 디자인`

---

### Task 13: 옛 CSS 정리와 화면 비교

**Files:**
- Modify/Delete: `apps/app/src/style.css`(어느 화면도 안 쓰는 규칙을 지우고, 남은 게 없으면 파일과 import를 지움)

- [ ] **Step 1: 안 쓰는 규칙 지우기**
  - 남은 class마다 `src`에서 grep한다. 0건이면 지운다.
- [ ] **Step 2: 전체 확인**
  - Run: `npm test -w @wom/core && npm test -w @wom/app && npm run typecheck -w @wom/app && npm run build -w @wom/app`
  - Expected: 모두 PASS·성공
- [ ] **Step 3: 화면 비교**(컨트롤러가 브라우저 미리보기로 한다)
  - 375×812에서 화면 12개를 찍어 시안과 나란히 본다.
  - 운동 중 화면은 가짜 포즈로 관절선이 숫자·버튼에 가려지지 않는지 본다.
  - 차이는 고치거나 보고서에 적는다.
- [ ] **Step 4: Commit** — `chore(app): 옛 스타일 정리`
