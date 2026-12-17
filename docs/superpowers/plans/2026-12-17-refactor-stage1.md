# 코드 정리 1단계(안전한 정리) 실행 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 동작은 그대로 두고, 복사된 도우미·안 쓰는 코드·작은 중복을 없앤다.

**Architecture:** 먼저 지금 결과를 파일로 찍는 "고정 사진 시험"을 만든다(Task 1). 그 뒤 core 정리(Task 2~5), 코치 정리(Task 6), 앱 정리(Task 7~10)를 한다. 각 Task는 기존 시험과 고정 사진 시험이 그대로 통과해야 끝난다. 새 구조(운동 카탈로그 등)는 만들지 않는다.

**Tech Stack:** TypeScript, React, Vitest, npm workspaces(`packages/core` = `@wom/core`, `apps/app`).

**Spec:** `docs/superpowers/specs/2026-12-17-refactor-design.md` (4절 공통 규칙, 5절 1단계)

## Global Constraints

- 브랜치 `refactor/1-cleanup`(이미 있음, 작업 폴더 `C:\Coding\work-out-mate`). 새 worktree를 만들지 않는다. 로컬 커밋만 한다. push·PR은 사용자 승인 뒤 컨트롤러가 한다.
- 동작을 바꾸지 않는다. 화면 글자, 판정 결과, 반복 세기, 저장 형식, 코치 말이 모두 그대로다.
- 기존 시험의 기대값을 바꾸지 않는다. import 경로와 이름을 바꾸는 것만 허용한다. 기대값을 바꿔야 한다면 동작이 바뀐 것이므로 그 항목을 되돌리고 보고서에 적는다.
- 고정 사진 파일(`packages/core/test/fixtures/refactor/*.json`)은 Task 1 뒤로 고치지 않는다. 시험이 이 파일과 달라지면 코드가 잘못된 것이다.
- `ml/llm_coach`는 고치지 않는다. 코치 결론 문구, `COACH_RULES_VERSION`, `COACH_MODEL_FILE`도 그대로다.
- npm install/ci 금지, 새 패키지 금지.
- 사용자에게 보이는 문장은 모두 "다."로 끝나고 "~하시길 바랍니다"를 쓴다(문구를 새로 쓰지 않으므로 옮기기만 한다).
- 시험 명령(커밋 전마다):
  - `packages/core`에서 `npx vitest run --maxWorkers=3`와 `npm run -s typecheck`
  - `apps/app`에서 `npx vitest run --maxWorkers=3`와 `npm run -s typecheck`
  - 저장소 위에서 `python -m pytest ml/llm_coach/tests -q`(코치나 vocab을 건드린 Task만)
- 커밋 끝 줄: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. 커밋 제목은 한국어, `refactor:` 머리.
- 하지 않는 것(설계 8절): A4 정강이·위팔 각도, B6 긴 판정 함수, B7 무릎 모임 코드(남긴다), A8 `shootViews` 합치기(결과가 달라서 뺌), 코치 13·14, 앱 23·26~29.

## Review Focus

1. 알 수 없는 운동 id(옛 기록, 시험용 `'x'`, `'toString'` 같은 Object 속성 이름)가 들어와도 지금처럼 "모르는 운동"으로 다뤄야 한다. → Task 4 시험.
2. 빈 배열의 중앙값: 지금 `null`을 돌려주는 곳과 `segment.ts`처럼 `NaN`이 되는 곳이 있다. 합친 뒤에도 각자 같은 값이어야 한다. → Task 2 시험.
3. 결론 종류가 `camera`가 아닌데 결론에 "판정하지 못했습니다"가 든 코치 사실: 템플릿은 지금 카메라 문장으로 다룬다. 합친 뒤에도 같은 글이 나와야 한다. → Task 6 시험.
4. 오류 문구는 글자 하나 다르지 않아야 한다(시험에 박힌 문구도 있다). → Task 8 시험.
5. 확인 창을 `ConfirmDialog`로 바꾼 두 곳에서 단추 글자, 뒤로 가기, 바깥 누르기 동작이 그대로여야 한다. → Task 9 시험.

---

### Task 1: 고정 사진 시험

**Files:**
- Create: `packages/core/test/refactorSnapshot.test.ts`
- Create(시험이 만듦): `packages/core/test/fixtures/refactor/specs.json`, `guides.json`, `coach-rows.json`, `labels.json`

**Interfaces:**
- Produces: 위 JSON 4개. 뒤 Task는 이 파일을 읽기만 한다.

- [ ] **Step 1: 시험 쓰기.** Vitest의 `expect(text).toMatchFileSnapshot(path)`로 찍는다. JSON은 `JSON.stringify(v, null, 1)`로 쓰고, 함수 값은 `'[fn]'`으로 바꾼다(`replacer`).
  - `specs.json`: `registerBuiltinSpecs()` 뒤 `listSpecs()` 전부, 각 스펙을 운동의 모든 도구 × 방식(`equipmentsOf`, `variantsOf`)으로 `specFor`해 얻은 결과까지. 키는 `` `${id}/${eq}/${variant}` ``.
  - `guides.json`: 모든 운동 × 도구 × 방식의 `formGuideFor(...)`와 `guideViews(...)`.
  - `labels.json`: 모든 운동 × 도구 × 방식의 `exerciseLabel`, `weightFieldLabel`, `safetyNote`, `isUnilateral`, `inV2CoachScope`, `coachUsesLlm`, `resolveVariant(ex, undefined, eq)`, 그리고 `resolveEquipment(ex, undefined, 0)`, `resolveEquipment(ex, undefined, 60)`.
  - `coach-rows.json`: `makeInputRows({ specs: listSpecs(), dists, seed: 20261217, split: 'eval', perExercise: 6 })`의 각 줄과, 줄의 사실로 만든 `renderTemplate(...)` 글. `dists`는 `test/coach/synth.test.ts`가 쓰는 방식(`parseReview`)을 따르고, 모든 운동이 줄을 만들 수 있게 한다. 줄이 0개인 운동이 있으면 시험이 실패하게 한다.
- [ ] **Step 2: 처음 실행해 파일을 만든다.** `packages/core`에서 `npx vitest run test/refactorSnapshot.test.ts --maxWorkers=3`. 파일 4개가 생긴다.
- [ ] **Step 3: 다시 실행해 통과를 확인한다.** 같은 명령. 같은 결과가 두 번 나와야 한다(난수·시각에 기대지 않는지 확인).
- [ ] **Step 4: 전체 시험 뒤 커밋.** `refactor: 정리 전 결과를 고정 사진 시험으로 저장`

### Task 2: core 통계·각도 도우미와 같은 상수 한 곳에 (A1·A2·A3)

**Files:**
- Create: `packages/core/src/form/stats.ts`, `packages/core/test/formStats.test.ts`
- Modify: `form/engine.ts`, `form/geometry.ts`, `form/segment.ts`, `form/squatRules.ts`, `form/review.ts`, `form/specs/common.ts`, `form/specs/deadHang.ts`, `form/specs/plank.ts`

**Interfaces:**
- Produces(`form/stats.ts`):
  - `median(xs: readonly number[]): number | null` — 빈 배열이면 `null`, 짝수 개면 가운데 둘의 평균
  - `mean(xs: readonly number[]): number | null`
  - `percentile(xs: readonly number[], q: number): number | null` — 지금 `review.ts`의 선형 보간 방식
  - `nearestRankPercentile(xs: readonly number[], q: number): number | null` — `plank.ts`의 `s[Math.ceil(n*q)-1]` 방식(오름차순 정렬은 함수 안에서)
- Produces(`form/geometry.ts`): `angle2d(a: Kp2, b: Kp2, c: Kp2): number`(길이 0이면 `NaN`), `MEDIAN_WINDOW_MS = 150`, 기존 `MIN_SCORE`, `FOOT_MIN_SCORE`

- [ ] **Step 1: `formStats.test.ts` 쓰기.** 시험 이름과 기대값:
  - `median([])` → `null`, `median([3,1,2])` → `2`, `median([4,1,3,2])` → `2.5`
  - `mean([])` → `null`, `mean([1,2,3,4])` → `2.5`
  - `percentile([1,2,3,4,5], 0.9)` → `4.6`(지금 `review.ts`와 같은 값)
  - `nearestRankPercentile([5,1,4,2,3], 0.9)` → `5`, `nearestRankPercentile([], 0.9)` → `null`
  - `angle2d({x:1,y:0},{x:0,y:0},{x:0,y:1})` → `90`, 길이 0 → `NaN`
- [ ] **Step 2: 실행해 실패 확인.** `npx vitest run test/formStats.test.ts` → 모듈 없음.
- [ ] **Step 3: `stats.ts`를 만들고 7곳의 `median`, `engine.ts`의 `mean`, `review.ts`의 `percentile`, `plank.ts` `hipShift`의 백분위를 바꾼다.**
  - `segment.ts`는 지금 빈 배열에서 `NaN`이 된다. `median(xs) ?? NaN`으로 바꿔 같은 값을 유지한다.
  - `common.ts`의 `straightDeviationP90`은 공식이 `nearestRankPercentile`과 같을 때만 바꾼다. 다르면 그대로 두고 보고서에 적는다.
- [ ] **Step 4: `angle2d`를 `geometry.ts`로 모은다.** `engine.ts`·`common.ts`가 가져다 쓴다. `squatRules.ts`의 `angleDeg`는 `angle2d`를 불러 `NaN`이면 `null`을 돌려주는 한 줄로 줄인다.
- [ ] **Step 5: 상수를 모은다.** `engine.ts`·`common.ts`의 `WINDOW_MS`를 `MEDIAN_WINDOW_MS`로 바꾼다. `SQUAT_RULES`의 `medianWindowMs`, `minScore`, `footMinScore`는 그 상수를 값으로 쓴다(칸 이름은 그대로).
- [ ] **Step 6: 전체 시험(고정 사진 포함) 통과 뒤 커밋.** `refactor: 중앙값·백분위·각도 계산과 같은 상수를 한 곳에 모은다`

### Task 3: 스펙의 반복 속도 저하 항목 하나로 (B1)

**Files:**
- Create: `packages/core/src/form/specs/checks.ts`
- Modify: `fatigue` 항목이 있는 스펙 18개(`grep -rln "id: 'fatigue'" packages/core/src/form/specs`)

**Interfaces:**
- Produces: `export const FATIGUE_CHECK` — 값은 지금 리터럴과 글자까지 같다: `{ id: 'fatigue', label: '반복 속도 저하', tier: 'info', source: 'provisional', kind: 'fatigue', minReps: 5, op: 'gte', threshold: 1.4 }`. 타입은 스펙 항목 타입(`form/spec.ts`)을 `satisfies`로 맞춘다.

- [ ] **Step 1: 18곳을 `FATIGUE_CHECK`로 바꾼다.** 값이 하나라도 다른 곳은 바꾸지 않고 보고서에 적는다. 항목 순서는 그대로다.
- [ ] **Step 2: 전체 시험 통과 확인.** `specs.json` 고정 사진이 그대로여야 한다.
- [ ] **Step 3: 커밋.** `refactor: 스펙마다 복사된 반복 속도 저하 항목을 하나로 모은다`

### Task 4: 운동 id 확인 하나로, 안 쓰는 코드와 export 지우기 (A5·A6·A7·A10·코치 5·6)

**Files:**
- Modify: `packages/core/src/exercises/definitions.ts`, `packages/core/src/index.ts`, `form/engine.ts`, `form/alternating.ts`, `form/review.ts`, `exercises/equipment.ts`, `session/recommend.ts`, `session/routineRunner.ts`, `form/squatRules.ts`(주석만), 코치 파일들(`checkAnswer.ts`, `checkBatch.ts`, `evalSetD.ts`, `evidence.ts`, `recheck.ts`, `synth.ts`, `buildFacts.ts`, `route.ts`), 앱 `apps/app/src/form/analysisQueue.ts`, `apps/app/src/form/exportData.ts`, `apps/app/src/coach/coachQueue.ts`
- Modify(시험): `packages/core/test/exercises.test.ts`(`UNILATERAL_EXERCISES` 시험을 `isUnilateral` 기준으로)
- Test: `packages/core/test/exercises.test.ts`

**Interfaces:**
- Produces: `export function isExerciseId(x: string): x is ExerciseId` (`exercises/definitions.ts`, `Object.prototype.hasOwnProperty.call(EXERCISES, x)`), `index.ts`에서 내보냄.
- Changes: `judgeSet(spec, view, items, reps)` — `frames` 인자가 빠진다. `coachUsesLlm(ex, eq)` — `_variant`가 빠진다.

- [ ] **Step 1: 시험 쓰기**(`exercises.test.ts`에 `describe('isExerciseId')`): `isExerciseId('squat')` → `true`, `'x'` → `false`, `'toString'` → `false`, `'constructor'` → `false`, `''` → `false`.
- [ ] **Step 2: 실패 확인 → `isExerciseId` 구현 → 통과 확인.**
- [ ] **Step 3: 운동 id 확인 11곳을 바꾼다.** core `buildFacts.ts:332`, `recheck.ts:16`, `route.ts:16`; 앱 `coach/summarize.ts:46`, `domain/format.ts:7`, `form/setEquipment.ts:8·17`, `screens/FormFindings.tsx:336`, `screens/RoutineEdit.tsx:40`, `screens/SetWeightEdit.tsx:17`. `coachQueue.ts:96`의 `COACH_NOTE_RETRIES` 확인은 운동 id가 아니므로 그대로 둔다.
- [ ] **Step 4: 안 쓰는 것을 지운다.**
  - `UNILATERAL_EXERCISES`를 지운다. `routineRunner.ts:104` 주석을 고치고, 시험은 같은 운동 목록이 `isUnilateral`로 참인지 확인하는 것으로 바꾼다. 목록은 지금 값 그대로다.
  - `judgeSet`의 `frames`(호출 4곳), `coachUsesLlm`의 `_variant`를 지운다.
  - 파일 밖에서 쓰지 않는 export의 `export`를 뗀다. 대상은 `.superpowers/sdd/refactor-audit/core.md` A5와 `coach.md` 7절 목록이다. 떼기 전에 `packages/core/src`, `packages/core/test`, `packages/core/scripts`, `apps/*/src`, `apps/*/test`를 검색해 0곳인지 확인한다. 시험이 쓰는 것은 남긴다.
  - `recommend.ts`, `squatRules.ts`의 주석을 설명하는 함수 바로 위로 옮긴다(A7).
- [ ] **Step 5: `index.ts`를 줄인다(A10·코치 6).** `apps/app/src`, `apps/spike/src`, `packages/core/scripts`가 `@wom/core`에서 가져오는 이름만 남긴다. 시험이 `index`로 가져오는 이름은 시험의 import를 `../src/...` 경로로 바꾼다. `EVIDENCE*`, `evidenceFor`, `EXERCISE_VOCAB` 등은 core 안에 그대로 두고 재수출만 뺀다. `factsKey`를 앱이 쓰면 남긴다.
- [ ] **Step 6: 낡은 주석을 지운다.** `coach/route.ts`의 "앱 연결은 나중에 한다" 문장.
- [ ] **Step 7: 전체 시험(core·app·pytest) 통과 뒤 커밋.** 커밋을 둘로 나눈다: `refactor: 운동 id 확인을 isExerciseId 하나로 모은다`, `refactor: 안 쓰는 코드와 밖에서 안 쓰는 export를 지운다`

### Task 5: RoutineRunner 중복, 이름 없는 숫자, 도구·방식 해석 (B5·C5·A9)

**Files:**
- Create: `packages/core/src/exercises/resolveItem.ts`
- Modify: `session/routineRunner.ts`, `session/setRunner.ts`, `session/model.ts`, `exercises/definitions.ts`, `index.ts`, 앱 `apps/app/src/domain/format.ts`
- Test: `packages/core/test/exercises.test.ts`

**Interfaces:**
- Produces: `resolveItem(item: { exercise: ExerciseId; equipment?: string; weightKg?: number; variant?: string }): { equipment: Equipment; variant: Variant; unilateral: boolean }` — `resolveEquipment` → `resolveVariant(ex, v, eq)` → `isUnilateral(ex, eq, variant)` 순서.
- Produces: `cloneSetResult(r: SetResult): SetResult` (`session/model.ts`) — `RoutineRunner`의 `copyLog`와 `SetRunner`의 `copyResult` 대신.

- [ ] **Step 1: 시험 쓰기.** `resolveItem({ exercise: 'squat', weightKg: 60 })` → `{ equipment: 'barbell', variant: resolveVariant('squat', undefined, 'barbell'), unilateral: false }`, `resolveItem({ exercise: 'lunge', equipment: 'dumbbell' })`의 `unilateral`이 `isUnilateral('lunge','dumbbell', ...)`과 같음, 바벨 컬에 `variant: 'alternating'`을 주면 기본 방식으로 돌아옴(지금 `resolveVariant` 동작).
- [ ] **Step 2: 실패 확인 → 구현 → 통과 확인.**
- [ ] **Step 3: 호출처를 바꾼다.** `routineRunner.ts:364·380-381`, 앱 `format.ts`의 `equipmentOf`/`variantOf`(알 수 없는 id는 지금처럼 `undefined`).
- [ ] **Step 4: RoutineRunner 중복을 합친다.** 쉬는 시간 객체를 만드는 `private makeRest(t: number, ms: number, next: Pos, switchSide: boolean)`(돌려주는 타입은 지금 `this.rest` 칸의 타입)(`nextUpSent`는 쪽 전환일 때 `true`, 아니면 `false`), `record()`의 `reps`·`armReps` 시각 변환 중복은 `mapTimings` 함수 하나로, `copyLog`·`copyResult`는 `cloneSetResult`로.
- [ ] **Step 5: 숫자에 이름을 붙인다(C5).** `SetRunner` 기본값 6개를 `DEFAULT_SET_TIMING` 객체로(값 그대로), 위 주석의 "기본 N" 숫자는 지운다. 쉬는 시간 알림 규칙 `sec % 10 === 0 || sec <= 5`를 `shouldTickRest(sec: number): boolean` 함수로. `definitions.ts`의 `>= 20`, `>= 150` 같은 준비 자세 각도에 이름을 붙인다.
- [ ] **Step 6: 전체 시험 통과 뒤 커밋.** `refactor: 도구·방식 해석을 resolveItem 하나로 모으고 RoutineRunner 중복을 줄인다`

### Task 6: 코치 작은 중복 (코치 1·3·4·16·20)

**Files:**
- Create: `packages/core/src/coach/shared.ts`
- Modify: `coach/buildFacts.ts`, `coach/synth.ts`, `coach/evalSetD.ts`, `coach/template.ts`, `coach/checkAnswer.ts`, `apps/app/src/coach/summarize.ts`
- Rename: `apps/app/src/coach/splitSentences.ts` → `splitForDisplay.ts`, `apps/app/test/splitSentences.test.ts` → `splitForDisplay.test.ts`
- Modify: `apps/app/src/screens/CoachNotes.tsx`
- Test: `packages/core/test/coach/template.test.ts`

**Interfaces:**
- Produces(`coach/shared.ts`): `passes(value: number, op: Op, threshold: number): boolean`, `type Change = 'better' | 'worse' | 'same'`, `isGraded(c: { tier: string }): boolean`(`tier !== 'info'`), `COACH_TEXT_MIN_LEN = 120`, `COACH_TEXT_MAX_LEN = 600`.
- Produces: 앱 `splitForDisplay(text: string): string[]`(이름만 바뀜, 동작 그대로).

- [ ] **Step 1: 템플릿 경계 시험 쓰기(Review Focus 3).** `template.test.ts`에 `kind: 'first'`이고 `결론`에 "판정하지 못했습니다"가 든 사실, `kind: 'camera'`인 사실, 둘 다 아닌 사실로 `renderTemplate` 결과를 지금 값으로 고정(`toMatchInlineSnapshot`).
- [ ] **Step 2: 통과 확인(지금 코드로).**
- [ ] **Step 3: `shared.ts`로 모은다.** `passes` 두 벌(`buildFacts.ts:604`, `synth.ts:322`), `Change` 두 벌, `graded`·`gradedOf`(`buildFacts.ts:252`, `synth.ts:286`, `evalSetD.ts:35`), 길이 한도 두 벌(`template.ts:22-23`, `checkAnswer.ts:44-45`).
- [ ] **Step 4: 카메라 결론 판정.** `template.ts:74`를 `isCameraConclusion`으로 바꿔 본다. Step 1 시험이나 `coach-rows.json`이 하나라도 달라지면 되돌리고, 두 판정이 왜 다른지 `template.ts:74` 위에 한 줄 주석만 단다. 어느 쪽이었는지 보고서에 적는다.
- [ ] **Step 5: 앱 이름 정리.** `splitSentences` → `splitForDisplay`(파일·함수·시험). `summarize.ts`의 `equipmentOfSets`/`variantOfSets`는 `equipmentFromSets`/`variantFromSets`로, `blockEquipment`/`blockVariant`는 `equipmentOfBlock`/`variantOfBlock`으로.
- [ ] **Step 6: 전체 시험(core·app·pytest) 통과 뒤 커밋.** `refactor: 코치의 비교·길이 한도·결론 종류 도우미를 한 곳에 모은다`

### Task 7: 앱 도메인 중복 (앱 1·2·4·6·7·15)

**Files:**
- Create: `apps/app/src/form/deleteVideos.ts`, `apps/app/src/domain/dateText.ts`, `apps/app/src/domain/weightField.ts`
- Modify: `form/types.ts`, `form/setEquipment.ts`, `form/analysisQueue.ts`, `form/exportData.ts`, `screens/Settings.tsx`, `screens/SessionDetail.tsx`, `screens/RepPlayer.tsx`, `screens/FormFindings.tsx`, `screens/History.tsx`, `screens/Home.tsx`, `screens/RoutineEdit.tsx`, `screens/SetWeightEdit.tsx`, `domain/historyStats.ts`, `domain/formPhrases.ts`, `domain/summary.ts`
- Test: `apps/app/test/domainHelpers.test.ts`

**Interfaces:**
- Produces:
  - `deleteVideosOf(store: MediaStore, keys: readonly SetKey[]): Promise<void>` — 지금 두 곳과 같은 순서로 `deleteVideo` → `deleteClipsOfSet`. 오류 처리도 지금 두 곳과 같게(둘이 다르면 각자 호출부에 남기고 보고서에 적는다).
  - `parseSetKey(key: SetKey): [exerciseIndex: number, setIndex: number]`, `sessionIdOfKey(key: SetKey): string` (`form/types.ts`). `analysisQueue.ts:209`처럼 직접 이어 붙인 곳은 `setKey(...)`를 쓴다.
  - `pad2(n: number): string`, 그리고 지금 `History.tsx`의 `formatDateTime`, `Home.tsx`의 `dateText`, `historyStats.ts`의 `clockText`를 `dateText.ts`로 옮긴다(이름·출력 그대로). `SessionDetail`은 이제 화면 파일이 아닌 `dateText.ts`에서 가져온다.
  - `showsWeightField(...)`: `RoutineEdit.tsx:52 showsWeight`와 `SetWeightEdit.tsx:14-20 hasWeightField`를 하나로. 두 규칙이 어떤 입력에서든 결과가 다르면 합치지 않고 보고서에 적는다.
  - `setEquipment(log)`/`setVariant(log)`가 `FormFindings.tsx:340-350 logEquipment/logVariant`, `RepPlayer.tsx:180-181`의 삼항식을 대신한다. "판정한 운동과 기록의 운동이 다르면 `undefined`" 규칙은 `setEquipment(log, judgedExercise?: string)` 둘째 인자로.
- [ ] **Step 1: `domainHelpers.test.ts` 쓰기.** `parseSetKey('s1/2/3')` → `[2, 3]`, `sessionIdOfKey('s1/2/3')` → `'s1'`, `setKey` 왕복, `pad2(3)` → `'03'`, `formatDateTime`·`dateText`·`clockText`에 고정 시각 하나씩 넣어 지금 출력과 같은 문자열, `showsWeightField`가 RoutineEdit 시험이 다루는 경우들에서 지금 두 함수와 같은 값.
- [ ] **Step 2: 실패 확인 → 옮기기 → 통과 확인.**
- [ ] **Step 3: 안 쓰는 `ManualErrorKind`(`form/types.ts:54`)를 지우고, RepPlayer의 `{kind,label}[]` 리터럴 타입 다섯 번을 `type KindChip` 하나로.**
- [ ] **Step 4: 전체 앱 시험 통과 뒤 커밋.** `refactor: 앱의 영상 지우기·세트 키·날짜·무게 칸 규칙 중복을 한 곳에 모은다`

### Task 8: 앱 오류 문구와 포트 위치 (앱 5·8)

**Files:**
- Create: `apps/app/src/domain/messages.ts`
- Modify: 오류 문구 12곳(`History.tsx:31`, `Home.tsx:36·68`, `RoutineEdit.tsx:200·208`, `SessionDetail.tsx:56`, `Settings.tsx:55·68·87·123·137`, `SetWeightEdit.tsx:55`, `form/exportData.ts:53`)
- Move: `VideoFrameReader`(`form/analysisQueue.ts:10`), `ClipCutter`(`form/retention.ts:14`), `ExportFile`(`form/exportData.ts:46`) → `apps/app/src/ports/`의 파일 하나씩. `platform/`의 구현과 시험이 새 위치에서 가져온다.
- Test: `apps/app/test/messages.test.ts`

**Interfaces:**
- Produces: `retryText(what: string): string` — `` `${what} 다시 시도해 주시길 바랍니다.` ``처럼 지금 문구 틀을 그대로 만든다. 12곳의 문구를 모두 이 함수로 만들 수 있을 때만 쓰고, 틀이 다른 문구는 `messages.ts`에 이름 있는 상수로 둔다.
- [ ] **Step 1: `messages.test.ts` 쓰기.** 12곳 문구 하나하나를 지금 글자 그대로 기대값으로 적고, `messages.ts`가 같은 글을 내는지 확인한다(Review Focus 4).
- [ ] **Step 2: 실패 확인 → 구현·교체 → 통과 확인.**
- [ ] **Step 3: 포트 세 개를 `ports/`로 옮기고, `form/`이 `ports/`를 가져다 쓰게 한다.** `platform/`에서 `form/`을 가져오는 import가 남지 않아야 한다(`grep -rn "from '../form" apps/app/src/platform` 결과 없음).
- [ ] **Step 4: 전체 앱 시험 통과 뒤 커밋.** `refactor: 앱 오류 문구를 한 곳에 두고 포트 인터페이스를 ports로 옮긴다`

### Task 9: 앱 작은 화면 조각 (앱 9·10·11)

**Files:**
- Modify: `apps/app/src/screens/ConfirmDialog.tsx`, `screens/Workout.tsx:139-161`, `screens/RoutineEdit.tsx:365-383`, `screens/FormFindings.tsx`, `screens/JudgementFindings.tsx`, `screens/RepPlayer.tsx`, `screens/Summary.tsx`, `screens/SessionDetail.tsx`
- Create: `apps/app/src/screens/FindingRow.tsx`(`FindingRow`, `NoteLine`, `VerdictButtons`), `apps/app/src/screens/SessionReport.tsx`
- Test: 기존 `Workout.test.tsx`, `RoutineEdit.test.tsx`, `FormFindings*.test.tsx`, `Summary`·`SessionDetail` 시험 + `ConfirmDialog.test.tsx`에 시험 추가

**Interfaces:**
- Changes: `ConfirmDialog`에 선택 속성 `cancelLabel?: string`(기본 `'취소'`), `role?: 'dialog' | 'alertdialog'`(기본은 지금 값). 두 곳이 지금 쓰는 단추 글자·role을 그대로 넘긴다.
- Produces: `SessionReport` — Summary와 SessionDetail이 같이 쓰는 SessionStats + CoachNotes + FormFindings + SetTable 순서와 `mediaStore && coachQueue` 조건. 다른 부분(무게 고치기)은 `children`이나 슬롯 속성으로 받는다.
- [ ] **Step 1: `ConfirmDialog.test.tsx`에 시험을 더한다(Review Focus 5).** `cancelLabel`을 주면 그 글자, 안 주면 "취소", 뒤로 가기가 취소와 같게 동작.
- [ ] **Step 2: 실패 확인 → 구현 → 통과 확인.**
- [ ] **Step 3: 두 확인 창, 지적 한 줄·참고 한 줄·맞음/틀림 단추, Summary·SessionDetail 공통 부분을 바꾼다.** 만들어지는 DOM(글자, 클래스, 순서, aria 속성)이 바뀌지 않아야 한다. 기존 화면 시험이 그대로 통과해야 하고, 인라인 style 금지 시험(styleScan)도 통과해야 한다.
- [ ] **Step 4: 전체 앱 시험 통과 뒤 커밋.** `refactor: 확인 창·지적 줄·기록 보고 칸을 작은 컴포넌트로 묶는다`

### Task 10: 앱 시험 데이터 만드는 함수 하나로 (앱 12)

**Files:**
- Create: `apps/app/test/fixtures.ts`
- Modify: `setLog/log/mkSet`, `session/mk/mkSession`을 따로 가진 시험 약 11개(`CoachNotes`, `FormFindings`, `FormFindingsJudgement`, `History`, `analysisQueue`, `coachQueue`, `coachSummarize`, `exportData`, `retention`, `summary`, `unilateralScreens`)

**Interfaces:**
- Produces: `makeSetLog(over?: Partial<SetLog>): SetLog`, `makeSession(over?: Partial<Session>): Session`. 기본값은 지금 가장 많이 쓰는 꼴을 따른다.
- [ ] **Step 1: 시험 파일마다 지금 함수가 만드는 기본값과 `fixtures.ts` 기본값이 다르면, 그 파일에서 다른 칸을 `over`로 넘긴다.** 시험 기대값은 바꾸지 않는다. 바꾸지 않고는 맞출 수 없는 파일은 그대로 두고 보고서에 적는다.
- [ ] **Step 2: 전체 앱 시험 통과 뒤 커밋.** `refactor: 앱 시험의 기록 만드는 함수를 하나로 모은다`

### Task 11: 버전과 마무리 확인

**Files:**
- Modify: `apps/app/package.json`(`version` → `1.0.1`), `package-lock.json`의 `apps/app` 항목(같은 번호), `docs/versioning.md`

- [ ] **Step 1: 버전을 1.0.1로 올린다.** `docs/versioning.md` 표의 "고침" 줄 예 옆에 한 줄을 더한다: "동작을 바꾸지 않는 코드 정리 PR도 고침 자리를 올립니다."
- [ ] **Step 2: 전체 시험.** core·app 시험과 타입 검사, pytest. 고정 사진 4개가 Task 1 커밋과 같은지 `git diff <Task1 커밋> -- packages/core/test/fixtures/refactor` 결과가 비어 있는지 확인한다.
- [ ] **Step 3: 커밋.** `chore: 버전 1.0.1(코드 정리 1단계)`
