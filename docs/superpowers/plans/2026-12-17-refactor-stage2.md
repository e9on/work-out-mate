# 코드 정리 2단계(운동 정보 한곳 모으기) 실행 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동마다 `packages/core/src/exercises/catalog/<id>.ts` 파일 하나가 그 운동의 정보를 모두 갖게 하고, 지금 흩어진 표들은 카탈로그에서 만든 값으로 바꾼다. 동작은 그대로다.

**Architecture:** 먼저 옮길 표 전부를 JSON으로 찍는다(Task 1). 그다음 1단계에서 남긴 정리를 끝낸다(Task 2·3). 그 뒤 카탈로그 뼈대를 세우고(Task 4), core 운동 표(Task 5), 안내 표(Task 6), 코치 표(Task 7), 앱 표(Task 8)를 차례로 카탈로그 칸으로 옮긴다. 옛 표 이름(`EXERCISES`, `FORM_GUIDES`, `EVIDENCE_BY_CHECK` 등)은 남기되 카탈로그에서 만든 값으로 바꾼다. 그래서 그 표를 읽는 곳은 고치지 않는다. 마지막에 빠뜨림을 잡는 시험과 "새 운동 추가" 문서를 쓴다(Task 9).

**Tech Stack:** TypeScript, React, Vitest, npm workspaces(`packages/core` = `@wom/core`, `apps/app`, `apps/spike`).

**Spec:** `docs/superpowers/specs/2026-12-17-refactor-design.md` (4절 공통 규칙, "1단계 뒤 남은 것", 6절 2단계)

## Global Constraints

- 브랜치는 `refactor/2-exercise-catalog`(이미 있음, main b9e3c7c에서 땀)이고, 작업 폴더는 `C:\Coding\work-out-mate`이다.
  - 새 worktree를 만들지 않는다.
  - 커밋은 로컬에만 한다. push와 PR은 사용자가 승인한 뒤 컨트롤러가 한다.
- 동작을 바꾸지 않는다. 화면 글자, 판정 결과, 반복 세기, 저장 형식, 코치 말이 모두 그대로다.
  - 예외는 spike 운동 이름 하나다(Task 8).
- 기존 시험의 기대값을 바꾸지 않는다. import 경로와 이름을 바꾸는 것만 허용한다.
  - 기대값을 바꿔야 한다면 동작이 바뀐 것이다. 그 항목을 되돌리고 보고서에 적는다.
- 고정 사진 파일은 만든 뒤로 고치지 않는다.
  - 1단계 파일: `packages/core/test/fixtures/refactor/*.json`
  - Task 1에서 만드는 2단계 파일: `catalog-core.json`, `apps/app/test/fixtures/refactor/catalog-app.json`
- `ml/llm_coach/vocab.json`은 다시 만들어도 한 바이트도 달라지면 안 된다.
  - 만드는 명령: `npm run export-vocab -w packages/core`
  - 만든 뒤 `git diff --exit-code ml/llm_coach/vocab.json`이 0을 돌려줘야 한다.
- `ml/llm_coach`의 Python 코드는 고치지 않는다. 코치 결론 문구, `COACH_RULES_VERSION`, `COACH_MODEL_FILE`도 그대로다.
- npm install/ci를 하지 않고, 새 패키지를 더하지 않는다.
- **운동 순서가 두 가지이고, 둘 다 지킨다.**
  - 순서 A(합집합 순서): `ExerciseId`, `listSpecs()`, `vocab.json`, 앱 `EXERCISE_IDS`, 그리고 `EXERCISES`를 뺀 모든 표가 쓴다.
    - 순서는 다음과 같다: …`hammerCurl, ropePushdown, latPulldown, tbarRow, romanianDeadlift, deadlift, shoulderPress`…
  - 순서 B: `EXERCISES`의 키 순서만 이렇다. `coachTargets()`와 spike 목록이 이 순서를 쓴다.
    - 순서는 다음과 같다: …`hammerCurl, romanianDeadlift, deadlift, ropePushdown, latPulldown, tbarRow, shoulderPress`…
  - `CATALOG` 배열은 순서 A다. `EXERCISES`는 `catalog/index.ts`에서 순서 B로 손으로 적은 객체다(아래 Task 4).
- 카탈로그 파일(`exercises/catalog/*.ts`)이 **값으로** import해도 되는 곳은 다음뿐이다.
  - `form/specs/<파일>`
  - `exercises/signals.ts`(Task 4에서 만듦)
  - `coach/evidenceText.ts`(Task 7에서 만듦)
  - `form/specs/checks.ts`
  - `import type`은 어디서든 해도 된다.
  - 카탈로그를 읽는 파일(`definitions.ts`, `equipment.ts`, `variant.ts`, `guide/*`, `coach/*` 표)을 값으로 import하면 순환이 생기므로 하지 않는다.
- `ExerciseEntry` 타입은 `ExerciseId`를 쓰지 않는다. `ExerciseId`가 카탈로그에서 만들어지기 때문이다.
- 사용자에게 보이는 문장은 새로 쓰지 않고 글자 그대로 옮긴다.
- 시험 명령(커밋하기 전마다 돌린다)
  - `packages/core`: `npx vitest run --maxWorkers=3`, `npm run -s typecheck`
  - `apps/app`: `npx vitest run --maxWorkers=3`, `npm run -s typecheck`
  - `apps/spike`: `npm run -s typecheck`(spike를 건드린 Task만)
  - 저장소 위: `python -m pytest ml/llm_coach/tests -q`(코치나 vocab을 건드린 Task만)
- 커밋 끝 줄은 실제로 쓴 모델과 상관없이 이 줄이다: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 제목은 한국어로 쓰고 `refactor:`로 시작한다.
- 하지 않는 것
  - 스쿼트 전용 판정 길(`judgeSquat`, `=== 'squat'` 갈림 8곳)은 그대로 둔다. 설계 8절 B7이다.
  - 앱 SVG 그림(`FIGURES`)과 사진 파일은 앱에 남긴다.
  - 판정 스펙 본문은 `form/specs/<파일>`에 남긴다. 카탈로그는 그 스펙을 가리키기만 한다(내가 정함. 판정 계산은 길어서, 이름·안내 글과 섞으면 파일 하나가 500줄을 넘는다).
  - 설계 8절의 범위 밖 항목은 하지 않는다.

## Review Focus

1. 순서 A·B가 섞이는 것을 막는다. `Object.keys(EXERCISES)`는 순서 B, `CATALOG`, `listSpecs()`, `EXERCISE_IDS`, `vocab.json`은 순서 A로 남아야 한다. → Task 1 고정 사진, Task 4 시험
2. 스쿼트의 기본 도구는 두 가지다. `equipmentsOf('squat')[0]`는 `'barbell'`이고, `resolveEquipment('squat', undefined, undefined)`는 `'bodyweight'`다. 사진 이름이 뒤의 값에 기댄다. → Task 5 시험
3. 알 수 없는 id(`'x'`, `'toString'`, `'constructor'`)는 `isExerciseId`가 거짓이어야 하고, 이름 함수는 지금처럼 대체 이름을 내야 한다. → Task 4 시험
4. 실패 지점 권유를 끄는 운동은 다음 셋이다: `nordicCurl`(id 비교), `dumbbellBench`+`barbell`, `overheadTricepsExtension`(안전 안내 글의 '실패 지점'). 옮긴 뒤에도 같아야 한다. → Task 7 시험
5. 촬영·한쪽 운동 문구는 core 코치·화면용과 앱 음성용이 일부러 다르다(예: '낮은 곳에'와 '낮게'). 한 칸으로 합치면 안 된다. → Task 1 앱 고정 사진, Task 8 시험

---

### Task 1: 2단계 고정 사진 시험

**Files:**
- Create: `packages/core/test/catalogSnapshot.test.ts`
- Create: `apps/app/test/catalogSnapshot.test.ts`
- 시험이 만드는 파일
  - `packages/core/test/fixtures/refactor/catalog-core.json`
  - `apps/app/test/fixtures/refactor/catalog-app.json`
- Modify: 비공개 표를 시험에서 읽어야 할 때는 그 파일에 `export`만 더한다. 값과 이름은 바꾸지 않는다. 대상은 다음과 같다.
  - `synth.ts`의 `REPS`
  - `template.ts`의 `EXTRA_EVIDENCE`
  - `buildFacts.ts`의 `BAR_EXERCISES`, `LOW_CAMERA`
  - 앱 `Placement.tsx`의 `LOW_CAMERA`, `EXTRA_CHECKS`, `BENCH_MAP`, `floorChecks`, `barChecks`
  - 앱 `PlacementMap.tsx`의 `LYING`
  - 앱 `checkAdvice.ts`의 `EQUIPMENT_ADVICE`
  - 앱 `guideImages.ts`의 `EXTRA_EQUIPMENT`, `NO_MUSCLE_MAP`

**Interfaces:**
- Produces: 위 JSON 2개. 뒤 Task는 이 파일을 읽기만 한다.

- [ ] **Step 1: core 시험을 쓴다.** 1단계 `refactorSnapshot.test.ts`처럼 `toMatchFileSnapshot`과 `JSON.stringify(v, replacer, 1)`을 쓴다.
  - 함수 값은 `'[fn]'`으로, `Set`은 넣은 순서 그대로 배열로 바꾼다.
  - **객체 키 순서 규칙:** 순서가 의미 있는 다음 세 곳만 키 순서를 그대로 찍는다. 나머지 객체는 모든 깊이에서 키를 정렬해 찍는다. 배열은 언제나 순서 그대로 찍는다.
    - `EXERCISES`의 맨 위 키
    - `EXERCISE_VOCAB`의 맨 위 키
    - `EVIDENCE_BY_CHECK[운동]` 안의 키(첫 항목이 1순위 근거)
  - 찍는 것
    - 반복 세기 쪽
      - `EXERCISES`
      - `Object.keys(EXERCISES)`, `listSpecs().map(s => s.id)`
      - 운동마다 `exerciseDefFor(id, v)`(모든 방식)
      - 운동마다 `isAlternatingTracker(id, v)`
      - 운동마다 `resolveEquipment(id, undefined, undefined)`
    - 안내 쪽: `FORM_GUIDES`(refs 포함), `EXERCISE_MUSCLES`, `MUSCLE_GAPS`, `GUIDE_GAPS`
    - 코치 쪽
      - `COACH_EXERCISE_NAMES`, `EXERCISE_VOCAB`, `EXERCISE_NAME_KEYS`
      - `EVIDENCE`와 `EVIDENCE_SOURCES`
      - `EVIDENCE_BY_CHECK`, `EVIDENCE_BY_CHECK_SOURCES`, `EVIDENCE_NO_CHECK`, `EVIDENCE_NO_CHECK_SOURCES`, `EVIDENCE_BY_VARIANT`, `EVIDENCE_BY_VARIANT_SOURCES`, `EVIDENCE_BY_CHECK_EQUIPMENT`
      - `ITEM_ACTIONS`, `COACH_NAMES`, `WEIGHT_RANGES`, `REPS`, `EXTRA_EVIDENCE`
      - `buildFacts`의 `BAR_EXERCISES`, `LOW_CAMERA`
      - `coachTargets('all')`
- [ ] **Step 2: 앱 시험을 쓴다.** 규칙은 Step 1과 같다. 키를 정렬하지 않는 예외는 없다. 찍는 것은 다음과 같다.
  - 표: `EXERCISE_NAMES`, `EXERCISE_IDS`, `CHECK_ADVICE`, `EQUIPMENT_ADVICE`, `LOW_CAMERA`, `EXTRA_CHECKS`, `BENCH_MAP`, `LYING`, `EXTRA_EQUIPMENT`, `NO_MUSCLE_MAP`, `HOLD_FIGURES`
  - 운동마다 함수 결과
    - `isBarExercise(id)`, `postureOf(id)`, `limbOf(id)`, `hasFigure(id)`
    - `sideFacing(id, '왼쪽')`과 `sideFacing(id, '오른쪽')`
    - 그 운동의 모든 도구에서 `guideImagesFor(id, eq)`
    - 모든 도구·보기에서 `floorChecks`와 `barChecks`의 결과
  - 함수 인자 모양은 지금 코드를 따른다.
- [ ] **Step 3: 두 시험을 처음 실행해 파일을 만들고, 한 번 더 실행해 같은 결과가 나오는지 확인한다.**
- [ ] **Step 4: 전체 시험을 돌린 뒤 커밋한다.** 커밋 제목: `refactor: 운동 표 전부를 2단계 고정 사진 시험으로 저장`

### Task 2: 1단계 뒤 남은 작은 정리

**Files:**
- Modify
  - core: `form/geometry.ts`, `form/engine.ts`, `form/specs/common.ts`, `form/squatRules.ts`, `session/setRunner.ts`, `session/routineRunner.ts`, `coach/synth.ts`, `index.ts`
  - app: `coach/summarize.ts`, `screens/RoutineEdit.tsx`, `domain/weightField.ts`, `screens/FormFindings.tsx`, `domain/format.ts`, `screens/Home.tsx`, `screens/RepPlayer.tsx`
  - core: `coach/template.ts`
- Test: `packages/core/test/squatRules.test.ts`

**Interfaces:**
- Produces: core의 `REP_WINDOW_MS`(`MEDIAN_WINDOW_MS`의 새 이름)와 index에서 내보내는 `median`

- [ ] **Step 1: 시험을 먼저 쓴다.** `squatRules.test.ts`에 시험을 더한다. 프레임 하나의 엉덩이 x를 `NaN`으로 만든 반복에서 `computeSquatRepMetrics`가 그 프레임을 빼고 계산하는지 본다. 같은 반복에서 그 프레임을 지운 것과 결과가 같아야 한다. 지금 코드에서 통과하는 시험이다(동작을 고정하는 것이다).
- [ ] **Step 2: `squatRules.ts:72` 주석을 고친다.** "퇴화(길이 0)이거나 결과가 NaN이면 null"로 쓴다. 코드는 바꾸지 않는다. Infinity를 따로 거르지 않는다는 것도 주석에 적는다.
- [ ] **Step 3: `MEDIAN_WINDOW_MS`의 이름을 `REP_WINDOW_MS`로 바꾼다.** 주석은 "반복 값 시간 창: 중앙값·바닥 근처·시작 창에 쓴다"로 쓴다. 쓰는 곳은 `engine.ts`, `common.ts`, `squatRules.ts`다.
- [ ] **Step 4: `shouldTickRest`를 `routineRunner.ts`로 옮긴다.** 쓰는 곳이 거기 하나뿐이다. 시험이 이 함수를 import하면 그 경로를 고친다.
- [ ] **Step 5: 중복을 지운다.**
  - 앱 `coach/summarize.ts`의 `pad2`는 `domain/dateText.ts`의 `pad2`로 바꾼다.
  - 앱 `summarize.ts`의 `median`은 core `median`으로 바꾼다. `index.ts`에 `median`을 내보낸다.
    - 빈 배열과 짝수 길이에서 두 함수의 값이 같은지 먼저 확인한다. 다르면 바꾸지 말고 보고서에 적는다.
  - core `synth.ts`의 `pad2`와 `evalSetD.ts`의 `padStart` 호출은 **그대로 둔다**(내가 정함). 학습 입력을 만드는 코드는 3단계에서 `coach/train/`으로 옮기므로 그때 함께 본다.
  - 앱 `weightField.ts` 안의 맨몸 판정 식을 `choseBodyweight(exercise, equipment)` 함수로 내보낸다. `RoutineEdit.tsx`의 같은 식은 이 함수를 부른다.
- [ ] **Step 6: 모양을 정리한다.**
  - `FormFindings.tsx`의 `as ExerciseId` 한 곳(319줄 부근, `isExerciseId` 확인 바로 뒤)을 지운다.
  - 빈 줄이 두 줄 이어진 5곳을 한 줄로 줄인다: 앱 `summarize.ts:46`, `format.ts:7`, `Home.tsx:9`, `RepPlayer.tsx:313`, core `template.ts:39`
- [ ] **Step 7: 전체 시험(pytest 포함)을 돌린 뒤 커밋한다.** 커밋 제목: `refactor: 1단계 뒤 남은 작은 정리`

### Task 3: 도구·방식 해석 한 길로

**Files:**
- Modify
  - app: `form/setEquipment.ts`, `domain/format.ts`, `coach/summarize.ts`, `screens/RoutineEdit.tsx`, `domain/validate.ts`
  - core: `coach/buildFacts.ts`
  - 부르는 곳의 import: Placement, Rest, analysisQueue, exportData, FormFindings, RepPlayer, SetWeightEdit
- Test: `apps/app/test/domainHelpers.test.ts`

**Interfaces:**
- Consumes: core `resolveItem(item)`(`exercises/resolveItem.ts`). 돌려주는 값은 `{ equipment, variant, unilateral }`이다.
- Produces: 이름 규칙 `<무엇의>Equipment`·`<무엇의>Variant`
  - 루틴 항목: `itemEquipment`, `itemVariant`. 지금 `format.ts`의 `equipmentOf`·`variantOf`의 새 이름이다.
  - 세트 기록: `setEquipment`, `setVariant`. 지금 이름 그대로 둔다.
  - 요약 묶음: `blockEquipment`, `blockVariant`. 지금 `summarize.ts`의 `equipmentOfBlock`·`variantOfBlock`의 새 이름이다.
  - `summarize.ts`의 `equipmentFromSets`·`variantFromSets`는 위 함수와 같은 일을 하면 지우고 위 함수를 부른다. 다른 일을 하면 `setsEquipment`·`setsVariant`로 이름만 바꾼다.

- [ ] **Step 1: 시험을 먼저 쓴다.** `domainHelpers.test.ts`에 새 이름으로 대표 경우를 더한다.
  - 옛 스쿼트 기록: 무게 60이면 `'barbell'`, 무게가 없으면 `'bodyweight'`
  - 알 수 없는 방식 값: 기본 방식
  - 번갈아 컬: `unilateral`이 false
  - 기대값은 지금 함수가 내는 값이다.
- [ ] **Step 2: 이름을 바꾸고 해석을 `resolveItem`으로 모은다.** 대상은 다음 네 곳이다. 이 네 곳에서 `resolveEquipment`와 `resolveVariant`를 차례로 부르는 코드는, 같은 인자를 넘기는 `resolveItem` 호출로 바꾼다.
  - 앱 `setEquipment.ts`
  - 앱 `summarize.ts`
  - 앱 `RoutineEdit.tsx`의 `toRows`
  - core `buildFacts.ts`의 212·340·365줄
  - 다음 경우에는 그대로 두고 주석 한 줄을 단다: 인자 모양이 달라(도구만 필요하거나, 기록에 무게가 없는 등) `resolveItem`으로 바꾸면 값이 달라질 수 있는 곳
- [ ] **Step 3: 전체 시험을 돌린다.** 1단계 고정 사진(`coach-rows*.json`)과 Task 1 고정 사진이 그대로인지 확인한 뒤 커밋한다. 커밋 제목: `refactor: 도구·방식 해석을 resolveItem 하나로 모으고 이름을 맞춘다`

### Task 4: 카탈로그 뼈대와 반복 세기 설정

**Files:**
- Create
  - `packages/core/src/exercises/catalog/types.ts`
  - `packages/core/src/exercises/catalog/index.ts`
  - `packages/core/src/exercises/catalog/<id>.ts` 31개. 파일 이름은 운동 id 그대로이고, 예시는 `squat.ts`, `romanianDeadlift.ts`다.
  - `packages/core/src/exercises/signals.ts`
- Modify: `packages/core/src/exercises/definitions.ts`. 공개 이름만 다시 내보내는 얇은 파일이 된다.
- Test: `packages/core/test/catalog.test.ts`

**Interfaces:**
- Produces
  - `catalog/types.ts`: `ExerciseEntry`는 아래 칸으로 시작한다. 뒤 Task가 칸을 더한다.
    ```ts
    export interface ExerciseEntry {
      readonly id: string;
      readonly tracker: ExerciseDef;      // 지금 EXERCISES[id] 값 그대로
    }
    export function defineExercise<const E extends ExerciseEntry>(e: E): E;
    ```
  - `catalog/index.ts`
    - `CATALOG`: 31개 항목을 순서 A로 둔 `as const` 배열
    - `ExerciseId`: `(typeof CATALOG)[number]['id']`
    - `EXERCISES`: 순서 B로 손으로 적은 객체 `{ squat: SQUAT.tracker, … } satisfies Record<ExerciseId, ExerciseDef>`. 이렇게 하면 `createTracker`가 기대는 `kind` 리터럴 타입이 남는다.
    - `isExerciseId`: 지금과 같이 `Object.prototype.hasOwnProperty.call(EXERCISES, x)`
    - `exerciseDefFor`
  - 운동 파일은 `export const SQUAT = defineExercise({ id: 'squat', tracker: {…} })`처럼 쓴다. 상수 이름은 id를 `UPPER_SNAKE`로 바꾼 것이다.
  - `signals.ts`: `definitions.ts`에 있던 신호·준비 판정 함수와 공용 설정 상수를 옮긴다. 이름은 그대로다.
    - 함수: `armAngle`, `uprightReady`, `bentReady` 등
    - 상수: `COMMON`, `CALIBRATE`, `IDLE_END_MS` 등
  - `REP_CFG`와 `ADAPTIVE_CFG`의 운동별 줄은 각 운동 파일의 `tracker` 안으로 옮긴다. 펼치는 `...COMMON`, `...CALIBRATE`는 `signals.ts`에서 가져온다. 주석(촬영 근거·날짜)도 그 줄을 따라 옮긴다.
  - `definitions.ts`는 다음 이름을 그대로 다시 내보낸다. 지금 import 경로를 그대로 쓰기 위해서다.
    - `ExerciseId`, `EXERCISES`, `isExerciseId`, `exerciseDefFor`, `ExerciseDef` 계열 타입, `EMA_ALPHA`, `armAngleOf`
  - `VARIANT_DEFS`(인클라인 푸시업의 준비 자세)는 이 Task에서 `pushup.ts`의 `tracker` 옆 `variantTrackers: { incline: { ready } }` 칸으로 옮긴다.

- [ ] **Step 1: 시험을 먼저 쓴다.** `catalog.test.ts`
  - `CATALOG.map(e => e.id)`가 `listSpecs()` 순서(A)와 같다.
  - `Object.keys(EXERCISES)`는 순서 B다. 고정 사진의 키 순서와 같은 배열을 시험 안에 적는다.
  - 두 목록은 집합으로 같다.
  - id가 겹치지 않는다.
  - `isExerciseId('toString')`, `isExerciseId('constructor')`, `isExerciseId('x')`는 모두 거짓이다.
- [ ] **Step 2: 시험이 실패하는지 확인한다(모듈이 없음).**
- [ ] **Step 3: 구현한다.** 순환 import 금지 규칙(Global Constraints)을 지킨다. `ExerciseEntry`에는 `ExerciseId`를 쓰지 않는다.
- [ ] **Step 4: 전체 시험을 돌린다.** 1단계·2단계 고정 사진이 그대로여야 하고, `apps/spike`의 typecheck도 통과해야 한다. 그다음 커밋한다. 커밋 제목: `refactor: 운동 카탈로그 뼈대와 반복 세기 설정을 운동 파일로`

### Task 5: core 운동 표(도구·방식·이름·판정 스펙 등록)

**Files:**
- Modify
  - `exercises/catalog/types.ts`와 운동 파일 31개
  - `exercises/equipment.ts`, `exercises/variant.ts`
  - `form/specs/index.ts`
- Test: `packages/core/test/catalog.test.ts`

**Interfaces:**
- Produces: `ExerciseEntry`에 다음 칸을 더한다. 모두 지금 표의 값을 글자 그대로 옮긴다.
  ```ts
  readonly label: string;                                   // DEFAULT_LABELS
  readonly labelByEquipment?: Partial<Record<Equipment, string>>;  // LABEL_OVERRIDES
  readonly equipment: readonly Equipment[];                 // EQUIPMENTS, 첫째가 기본
  readonly legacyEquipment?: { readonly withWeight: Equipment; readonly withoutWeight: Equipment }; // 스쿼트만
  readonly unilateralWith?: readonly Equipment[];           // UNILATERAL_BY_TOOL
  readonly singleDumbbell?: true;                           // SINGLE_DUMBBELL
  readonly safety?: { readonly note: string; readonly onlyEquipment?: Equipment }; // safetyNote
  readonly coachV2?: true;                                  // NOT_IN_V2의 반대(학습 범위 17개)
  readonly variants?: readonly { readonly id: Variant; readonly label?: string }[]; // VARIANTS, VARIANT_LABELS
  readonly spec: ExerciseSpec;                              // form/specs/<파일>의 *_SPEC
  ```
- `equipment.ts`와 `variant.ts`의 공개 함수 이름·인자·결과는 그대로다. 안쪽 표만 `CATALOG`에서 만든다.
  - `resolveEquipment`의 `ex === 'squat'` 비교는 `legacyEquipment` 칸으로 바꾼다.
  - `inV2CoachScope`의 스쿼트 특례(바벨·맨몸 둘 다)는 그대로 둔다. 학습 범위 고정용이고 다시 쓰일 일이 없다.
  - `isAlternatingTracker`는 "그 운동의 방식 목록에 `'alternating'`이 있고 `variant === 'alternating'`"으로 바꾼다.
- `form/specs/index.ts`
  - `registerBuiltinSpecs`는 `CATALOG.map(e => e.spec)`을 순서 A로 등록한다.
  - import 30줄과 재수출 31개는 `export * from './<파일>'` 29줄로 바꾼다. 시험이 `*_SPEC`을 이 경로에서 계속 가져올 수 있게 하기 위해서다.
  - `specs/index.ts`가 카탈로그를 import하고, 카탈로그는 `specs/<파일>`만 import하므로 순환이 없다.

- [ ] **Step 1: 시험을 먼저 쓴다.** `catalog.test.ts`
  - 모든 항목에서 `e.spec.id === e.id`다.
  - 모든 항목에서 `e.spec.unilateral === (e.unilateralWith !== undefined)`다.
  - `equipmentsOf('squat')[0]`는 `'barbell'`이다.
  - `resolveEquipment('squat', undefined, undefined)`는 `'bodyweight'`, `resolveEquipment('squat', undefined, 60)`은 `'barbell'`이다.
  - 방식이 있는 운동의 첫 방식은 다음과 같다: `pushup` `'standard'`, `pullup` `'overhand'`
- [ ] **Step 2: 시험이 실패하는지 확인한다(칸이 없음).**
- [ ] **Step 3: 구현한다.** 순서는 다음과 같다.
  1. 표마다 칸을 더한다.
  2. 31개 파일을 채운다.
  3. 옛 표를 `CATALOG`에서 만든 값으로 바꾼다.
- [ ] **Step 4: 전체 시험을 돌린다.** `labels.json`, `specs.json`, `guides.json`, `catalog-core.json`이 그대로인지 확인한 뒤 커밋한다. 커밋 제목: `refactor: 도구·방식·이름·판정 스펙 등록을 운동 파일로`

### Task 6: core 안내 표(자세 안내·근육·한쪽 운동 문장)

**Files:**
- Modify
  - `exercises/catalog/types.ts`와 운동 파일 31개
  - `guide/data.ts`, `guide/muscles.ts`, `guide/guide.ts`

**Interfaces:**
- Produces: `ExerciseEntry`에 다음 칸을 더한다.
  ```ts
  readonly guide: ExerciseGuide;                              // FORM_GUIDES[id]
  readonly muscles: { readonly primary: readonly MuscleLine[]; readonly synergist: readonly MuscleLine[] }; // EXERCISE_MUSCLES[id]
  readonly muscleGap?: string;                                // MUSCLE_GAPS[id]
  readonly unilateralGuideSentence?: string;                  // UNILATERAL_SENTENCES[id]
  ```
- `FORM_GUIDES`, `EXERCISE_MUSCLES`, `MUSCLE_GAPS`는 이름과 타입을 그대로 두고 `CATALOG`에서 만든다.
- `UNILATERAL_SENTENCES`(비공개)도 `CATALOG`에서 만든다. `UNILATERAL_DEFAULT`, `GUIDE_GAPS`, `GUIDE_PAPERS`, `VIEW_*`는 운동 키가 아니므로 그대로 둔다.
- 문장 배열은 순서 그대로 옮긴다. `refs`의 논문 id는 `PaperId` 타입으로 검사된다.

- [ ] **Step 1: 옮긴다.** 운동 하나의 안내·근육 줄을 그 운동 파일로 옮기고 원래 표에서 지운다. 31개를 모두 그렇게 한 뒤 표를 파생값으로 바꾼다.
- [ ] **Step 2: 전체 시험을 돌린다.** `guides.json`과 `catalog-core.json`이 그대로인지 확인한 뒤 커밋한다. 커밋 제목: `refactor: 자세 안내·근육·한쪽 운동 문장을 운동 파일로`

### Task 7: 코치 표

**Files:**
- Create: `packages/core/src/coach/evidenceText.ts`
- Modify
  - `exercises/catalog/types.ts`와 운동 파일 31개
  - `coach/names.ts`, `coach/vocab.ts`, `coach/evidence.ts`, `coach/items.ts`, `coach/buildFacts.ts`, `coach/synth.ts`, `coach/template.ts`
- Test: `packages/core/test/catalog.test.ts`

**Interfaces:**
- Produces
  - `coach/evidenceText.ts`: `EVIDENCE`와 `EVIDENCE_SOURCES`를 옮겨 온다. 근거 15문장이고 여러 운동이 함께 쓴다. 이 파일은 아무것도 값으로 import하지 않는다. `evidence.ts`는 이 두 이름을 다시 내보낸다.
  - `ExerciseEntry`에 `coach` 칸을 더한다.
    ```ts
    readonly coach: {
      readonly name?: string;          // COACH_EXERCISE_NAMES가 label과 다를 때만(스쿼트 '스쿼트')
      readonly vocab: readonly string[];                       // EXERCISE_VOCAB[id], 순서 그대로
      readonly evidence: {
        readonly byCheck: Readonly<Record<string, { readonly text: string; readonly source: string }>>; // 키 순서 그대로
        readonly noCheck?: { readonly text: string; readonly source: string };                 // 근거 없는 항목(calfRaise)
        readonly byVariant?: Partial<Record<Variant, { readonly note?: string; readonly checks?: Readonly<Record<string, string>>; readonly source?: string }>>;
        readonly byEquipment?: Partial<Record<Equipment, Readonly<Record<string, string>>>>;
        readonly extra?: readonly string[];                    // template.ts EXTRA_EVIDENCE
      };
      readonly itemActions?: Readonly<Record<string, { readonly action: string; readonly terms: readonly string[] }>>; // ITEM_ACTIONS의 '<id>.<항목>' 키
      readonly itemNames?: Readonly<Record<string, string>>;   // COACH_NAMES의 '<id>.<항목>' 키
      readonly weightRanges?: Partial<Record<Equipment, WeightRange>>; // WEIGHT_RANGES[id]
      readonly reps?: readonly [number, number, number];       // synth REPS[id]
      readonly skipFailureAdvice?: true;                       // buildFacts의 nordicCurl 비교
    };
    readonly camera?: {
      readonly bar?: true;                                     // 철봉 운동(buildFacts·Placement가 같은 4개)
      readonly lowCoach?: string;                              // buildFacts LOW_CAMERA 문구
    };
    ```
  - 옛 표 이름과 모양은 그대로이고 `CATALOG`에서 만든다.
    - 운동 키 표: `COACH_EXERCISE_NAMES`, `EXERCISE_VOCAB`, `EVIDENCE_BY_CHECK`와 `_SOURCES`, `EVIDENCE_NO_CHECK`와 `_SOURCES`, `EVIDENCE_BY_VARIANT`와 `_SOURCES`, `EVIDENCE_BY_CHECK_EQUIPMENT`, `WEIGHT_RANGES`, `REPS`, `EXTRA_EVIDENCE`
    - `ITEM_ACTIONS`: 항목만 쓰는 공통 키 11개는 `items.ts`에 남기고, 운동 키와 합쳐 만든다.
    - `COACH_NAMES`: label 키 15개는 `items.ts`에 남기고, 운동 키와 합쳐 만든다.
    - 찾는 순서는 다음 그대로다: `itemWords`는 `운동.항목`, 그다음 항목이다. `coachName`은 `운동.id`, 그다음 label이다.
  - **`EXERCISE_NAME_KEYS`는 `vocab.ts`에 손으로 정한 우선순위 목록으로 남긴다**(내가 정함).
    - 34줄이고, 한 운동이 여러 줄을 가진다.
    - 운동 순서가 아니라 "더 긴 이름 먼저"라는 전체 순서다.
    - 운동 파일로 쪼개면 순서를 다시 맞춰야 한다.
  - `buildFacts.ts`
    - `BAR_EXERCISES`는 `camera.bar`, `LOW_CAMERA`는 `camera.lowCoach`, `exercise === 'nordicCurl'`은 `coach.skipFailureAdvice`로 바꾼다.
    - `safetyNote(...).includes('실패 지점')` 검사는 그대로 둔다.
  - `coachTargets`는 고치지 않는다. 순서 B인 `EXERCISES`를 그대로 읽는다.

- [ ] **Step 1: 시험을 먼저 쓴다.** `catalog.test.ts`
  - 실패 권유를 끄는 운동 집합이 정확히 `{nordicCurl, overheadTricepsExtension}`이고, 그 밖에 `dumbbellBench`+`barbell` 조합이다. `buildFacts`가 쓰는 판정 함수를 내보내 시험한다.
  - `EXERCISE_NAME_KEYS`에 모든 `ExerciseId`가 한 번 이상 나온다.
  - `EVIDENCE_BY_CHECK`과 `EVIDENCE_BY_CHECK_SOURCES`의 키가 같다.
- [ ] **Step 2: 옮긴다.** 순서는 다음과 같다.
  1. `evidenceText.ts`를 먼저 만든다.
  2. 운동 파일 31개를 채운다.
  3. 표를 파생값으로 바꾼다.
- [ ] **Step 3: vocab을 확인한다.** 저장소 위에서 `npm run export-vocab -w packages/core`를 실행한 뒤 `git diff --exit-code ml/llm_coach/vocab.json`을 실행한다. 달라졌으면 멈추고 보고서에 적는다.
- [ ] **Step 4: 전체 시험(pytest 포함)을 돌린다.** `coach-rows.json`, `coach-rows-targets.json`, `catalog-core.json`이 그대로인지 확인한 뒤 커밋한다. 커밋 제목: `refactor: 코치 이름·낱말·근거·항목·무게 범위를 운동 파일로`

### Task 8: 앱·spike 표

**Files:**
- Modify
  - core: `exercises/catalog/types.ts`, 운동 파일 31개, `index.ts`(새 함수 내보내기)
  - app
    - domain: `domain/validate.ts`, `domain/phrases.ts`, `domain/checkAdvice.ts`
    - screens: `screens/Placement.tsx`, `screens/PlacementMap.tsx`, `screens/Workout.tsx`
    - 그 밖: `guide/guideImages.ts`, `figures/exerciseFigures.ts`
  - spike: `apps/spike/src/main.ts`
- Test: `apps/app/test/catalogSnapshot.test.ts`(Task 1)가 지킨다. `apps/app/test/Workout*.test.tsx`에는 아래 Step 1 시험을 더한다.

**Interfaces:**
- Produces: `ExerciseEntry`에 다음 칸을 더한다.
  ```ts
  readonly plainName: string;                 // 앱 EXERCISE_NAMES(도구 없는 이름)
  readonly unilateralVoice?: { readonly limb: '다리' | '팔'; readonly sentence?: (side: string) => string }; // phrases LEG_UNILATERAL·sideFacing 특례
  readonly advice?: { readonly byCheck?: Readonly<Record<string, string>>; readonly byEquipment?: Partial<Record<Equipment, Readonly<Record<string, string>>>> }; // CHECK_ADVICE, EQUIPMENT_ADVICE
  // camera 칸에 더한다:
  //   barShowsView?: true      Placement barChecks의 hangingKneeRaise 특례
  //   lowApp?: string          Placement LOW_CAMERA 문구('낮게'·'낮고 멀리')
  //   lying?: true             PlacementMap LYING
  //   benchMap?: true          Placement BENCH_MAP
  //   extraCheck?: string      Placement EXTRA_CHECKS
  //   readyPhrase?: string     Workout의 deadlift 준비 문구
  ```
  - 앱 쪽 이름과 결과는 그대로이고 안쪽만 `CATALOG`에서 만든다.
    - 그대로 두는 것: `EXERCISE_NAMES`, `EXERCISE_IDS`(`CATALOG` 순서 A), `isBarExercise`, `postureOf`, `limbOf`, `sideFacing`
    - 그대로 두는 것: `CHECK_ADVICE`, `floorChecks`, `barChecks`
  - `guideImages.ts`
    - `EXTRA_EQUIPMENT`는 `equipmentsOf(id).filter(eq => eq !== resolveEquipment(id, undefined, undefined))`로 만든다.
    - `NO_MUSCLE_MAP`은 `MUSCLE_GAPS`의 키로 만든다.
    - 사진 파일 이름 규칙은 그대로다.
  - `exerciseFigures.ts`: `HOLD_FIGURES`는 `EXERCISES[id].kind === 'hold'`로 만든다. `FIGURES`(SVG)와 `variantFigure`는 앱에 그대로 둔다.
  - core 코치 문구(`lowCoach`, Task 6의 한쪽 운동 화면 문장)와 앱 문구(`lowApp`, `unilateralVoice`)는 다른 칸이다. 섞지 않는다.
  - spike `KO_NAMES`를 지우고 `plainName`을 쓴다(내가 정함).
    - 설계 6절 "spike도 core 이름을 쓴다"를 따른 것이다.
    - 개발용 화면이라 이름 4개(풀업, 네거티브(내려오기), 데드 행(매달리기), 스쿼트)가 바뀌는 것을 받아들인다.
    - 드롭다운 순서는 `Object.keys(EXERCISES)`(순서 B) 그대로다.

- [ ] **Step 1: 시험을 먼저 쓴다.** 데드리프트 운동의 준비 화면에 지금 문구 `'바를 잡고 바닥 자세를 잡으시길 바랍니다'`가 나오는지, 스쿼트에는 나오지 않는지 확인한다. 지금 코드에서 통과하는 시험이다.
- [ ] **Step 2: 옮긴다.** core 칸을 더하고 31개 파일을 채운 뒤, 앱 표를 파생값으로 바꾼다.
- [ ] **Step 3: 전체 시험을 돌린다.** `catalog-app.json`이 그대로이고 spike typecheck가 통과하는지 확인한 뒤 커밋한다. 커밋 제목: `refactor: 앱 촬영·이름·한쪽 운동·조언 표를 운동 파일로`

### Task 9: 빠뜨림을 잡는 시험과 "새 운동 추가" 문서

**Files:**
- Create: `docs/새 운동 추가.md`
- Modify/Test: `packages/core/test/catalog.test.ts`, `apps/app/test/guideImages.test.ts`(빠진 확인이 있을 때만)

- [ ] **Step 1: 시험을 더한다.** 이미 있는 시험이 확인하는 것은 다시 쓰지 않고, 보고서에 "이미 있음"이라고 적는다.
  - 모든 운동이 사진 이름 규칙에 맞는 파일을 가진다. 자세 사진(`-start`/`-end` 또는 `-hold`)이 도구마다 있고, 근육 지도가 기본 도구에 있다(`muscleGap`이 없는 운동만).
  - 모든 판정 항목 id가 `ITEM_ACTIONS`(운동 키 또는 공통 키)에 있다.
  - 모든 판정 항목 id가 `EVIDENCE_BY_CHECK`에 있다. 항목이 0개인 운동은 `noCheck`가 있어야 한다.
  - 모든 `guide` 문장의 `checks`가 그 운동 spec의 항목 id 안에 있다.
- [ ] **Step 2: 문서를 쓴다.** 사람이 읽는 말로 쓰고, 모든 문장을 "다."로 끝낸다. 담을 내용은 다음과 같다.
  1. 고칠 곳
     - core 2곳: `exercises/catalog/<id>.ts` 새 파일, `form/specs/<id>.ts` 판정 스펙
     - `catalog/index.ts`의 `CATALOG`와 `EXERCISES`에 한 줄씩
     - 앱 1곳: `FIGURES`에 그림
     - 사진 파일: `apps/app/public/guide/<id>-<도구>-start|end|hold.webp`, `-muscles-front|back.webp`
     - `vocab.ts`의 `EXERCISE_NAME_KEYS`
     - `npm run export-vocab`
     - 운동 개수를 31로 적어 둔 시험 9곳(목록을 적는다). Python `test_checks.py`도 그중 하나다.
  2. 빠뜨리면 `tsc`나 어느 시험이 잡는지 표로 적는다.
  3. 학습 이름, 코치 낱말, 근거를 정하는 방법은 기존 운동 파일을 본보기로 든다.
- [ ] **Step 3: 전체 시험을 돌린 뒤 커밋한다.** 커밋 제목: `refactor: 새 운동 빠뜨림 시험과 추가 방법 문서`

### Task 10: 버전과 마무리 확인

**Files:**
- Modify: `apps/app/package.json`, `package-lock.json`(`apps/app` 항목의 `version`만 손으로 고친다)

- [ ] **Step 1: 버전을 1.0.2로 올린다.**
- [ ] **Step 2: 모든 시험을 돌린다.** core, app, spike typecheck, pytest를 돌린다. `git diff b9e3c7c HEAD -- packages/core/test/fixtures/refactor apps/app/test/fixtures/refactor ml/llm_coach/vocab.json`에는 Task 1에서 만든 두 파일 말고는 바뀐 것이 없어야 한다.
- [ ] **Step 3: 커밋한다.** 커밋 제목: `chore: 버전 1.0.2(코드 정리 2단계)`
- [ ] **Step 4: 폰 확인(컨트롤러)** APK를 만들어 운동 하나를 돌려 본다. 확인할 것은 카메라 안내, 세기, 결과 화면, 코치 말이다. 폰이 연결되어 있지 않으면 PR에 "폰 확인 못 함"이라고 적는다.
