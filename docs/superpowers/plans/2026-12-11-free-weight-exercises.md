# 프리웨이트 운동 추가와 도구 바꾸기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동 하나가 여러 도구(바벨·덤벨·맨몸)를 가질 수 있게 하고, 기존 5개 운동에 도구 선택을 붙이고, 새 운동 6개를 반복 세기·자세 판정·코치 사실까지 넣는다.

**Architecture:** 도구 정보는 core `exercises/equipment.ts` 한 곳에 둔다. 이 파일이 맡는 것은 다음과 같다.
- 운동별 도구 목록
- 옛 기록 해석
- 한쪽 운동 여부
- 표시 이름
- 무게 칸 이름
- 안전 안내
- LLM 사용 여부

나머지 코드는 이 함수들만 부른다. 루틴(`RoutineExercise`)과 세트 기록(`SetResult`)에는 선택 칸 `equipment?`를 더한다. 자세 판정 spec에는 도구별 차이(`byEquipment`)를 더하고, `specFor(exercise, equipment?)`가 도구에 맞춘 spec을 낸다.

**Tech Stack:** TypeScript, React(Capacitor 앱), Vitest, tsx 스크립트, Python(ml/llm_coach 테스트만)

**Spec:** `docs/superpowers/specs/2026-12-11-free-weight-exercises-design.md`

## Global Constraints

**언어와 출처**
- 사용자에게 보이는 앱 문구는 한국어 다나까체다. 코치 문장에는 논문 이름, 저자, 연도를 쓰지 않는다.
- 근거는 본문을 읽은 논문만 쓴다. 초록만 확인한 연구는 근거로 세지 않는다.

**기존 데이터와 학습 범위를 지키는 규칙**
- 운동 id는 바꾸지 않는다. `dumbbellBench`, `dumbbellCurl`도 그대로다.
- 옛 데이터는 변환하지 않는다. `equipment`가 없으면 읽을 때 해석한다.
  - 스쿼트: 무게가 있으면 `barbell`, 없으면 `bodyweight`
  - 그 밖의 운동: 도구 목록의 첫째
  - 알 수 없는 값: 도구 목록의 첫째
- 기본 도구의 표시 이름은 지금 코치가 학습한 이름과 **한 글자도 다르면 안 된다**.
  - '바벨 스쿼트', '맨몸 스쿼트', '덤벨 벤치프레스', '덤벨 컬', '런지', '바벨 루마니안 데드리프트'
  - 나머지 11개 운동은 지금 `COACH_EXERCISE_NAMES` 값과 같다.

**무게(사용자 결정)**
- 덤벨 무게는 그 세트에서 손에 든 덤벨 무게를 모두 더한 값이다.
- 무게 칸 이름은 다음과 같다.
  - 바벨: '무게(kg)'
  - 덤벨 두 개: '덤벨 합계(kg)'
  - 덤벨 하나: '덤벨 무게(kg)'
  - 맨몸: 칸을 숨긴다.
- 덤벨 하나로 하는 경우: `oneArmRow`, 덤벨 `squat`(고블릿), `overheadTricepsExtension`, 덤벨 `hipThrust`

**도구를 바꾸는 규칙**
- 도구는 루틴 편집에서만 바꾼다.
- 루틴 편집에서 맨몸으로 바꾸면 무게 값을 지운다.
- 지난번 비교는 같은 운동이면서 같은 도구인 가장 최근 기록과 한다. 과거로 거슬러 찾는다.
- 다른 도구끼리는 무게 비교 결론(`weightUp*`, `weightDown*`)을 내지 않는다.
- 바벨이나 덤벨인데 무게가 비어 있으면 무게 비교 결론을 내지 않는다.

**안전 안내** (늘 보이고 "다시 보지 않기"로 숨길 수 없다)
- 바벨 벤치프레스: `안전 바를 설치하거나 보조자와 함께 하십시오. 혼자라면 실패 지점까지 하지 마십시오.`
- 오버헤드 트라이셉스 익스텐션: `덤벨이 머리 뒤로 지나갑니다. 실패 지점까지 하지 마십시오.`

**LLM 재학습 전 범위**
- 학습한 17개 운동의 기본 도구(스쿼트는 바벨·맨몸 둘 다)만 LLM에 보낸다.
- 새 운동 6개와 기본이 아닌 도구는 템플릿으로 말한다.

**작업 범위**
- 데이터셋 파일은 받지 않는다. 받으려면 사용자 허락이 필요하다.
- 비상업 데이터(FLEX, Fitness-AQA, MBP)는 쓰지 않는다.

**테스트 명령**
- core: `npm test -w packages/core`, `npm run typecheck -w packages/core`
- 앱: `npm test -w apps/app`, `npm run typecheck -w apps/app`

## Review Focus

1. **옛 루틴·세션 읽기:** `equipment` 칸이 없는 루틴과 세션을 열면 이름, 한쪽 세트 펼치기, 무게 칸, 지난번 비교가 지금과 같아야 한다. 검증은 Task 2·4 테스트가 맡는다.
2. **도구가 다른 지난번:** 바벨 RDL 60kg 다음 덤벨 RDL 20kg이면 지난번은 없음(첫 기록)이다. 그 다음 바벨 RDL은 두 세션 전의 바벨 기록과 비교한다. 검증은 Task 4가 맡는다.
3. **바벨 컬:** 바벨 컬은 한쪽 세트로 펼치지 않는다. 같은 루틴의 덤벨 컬은 펼친다. 검증은 Task 2(routineRunner)와 Task 5(화면)가 맡는다.
4. **루틴 편집에서 도구 바꾸기:** 운동을 바꾸면 도구가 그 운동의 기본으로 돌아간다. 맨몸으로 바꾸면 무게 칸이 사라지고 저장값에 무게가 없다. 검증은 Task 5가 맡는다.
5. **안전 안내:** 바벨 벤치프레스의 안전 안내는 "다시 보지 않기"를 눌러도 다음에 또 보인다. 덤벨 벤치프레스에는 보이지 않는다. 검증은 Task 8이 맡는다.

---

## 파일 구조

| 파일 | 맡는 일 |
|---|---|
| `docs/reports/새 프리웨이트 운동 판정 기준.md` (+ .pdf) | 새 운동 6개와 바벨 벤치의 판정 항목·기준값·근거(사람 말) |
| `packages/core/src/exercises/equipment.ts` (새) | 도구 목록·해석·이름·무게 칸·한쪽 여부·안전 안내·LLM 여부 |
| `packages/core/src/session/model.ts` | `RoutineExercise.equipment?`, `SetResult.equipment?` |
| `packages/core/src/session/routineRunner.ts` | 한쪽 판단을 `isUnilateral(ex, eq)`로 |
| `packages/core/src/form/spec.ts` | `ExerciseSpec.byEquipment?`, `specFor(exercise, equipment?)` |
| `packages/core/src/form/specs/*.ts` | 새 spec 6개, RDL·벤치 도구별 차이 |
| `packages/core/src/exercises/definitions.ts` | `ExerciseId` +6, `EXERCISES` 반복 세기 |
| `packages/core/src/coach/*` | 이름표, 근거, 낱말, synth 무게 범위, 비교 방어 |
| `apps/app/src/workout/engine.ts` | 세트 기록에 도구 넣기 |
| `apps/app/src/coach/summarize.ts` | 도구별 요약·지난번 찾기 |
| `apps/app/src/domain/*` | 이름, 검증, 세트 이름, 문구 |
| `apps/app/src/screens/*` | 루틴 편집 도구 칸, 이름 표시, 촬영 안내·안전 안내 |

---

### Task 1: 새 운동 판정 기준 문서

**Files:**
- Create: `docs/reports/새 프리웨이트 운동 판정 기준.md`, 같은 이름 `.pdf`(`python ml/scripts/md2pdf.py "<md>"`)

**Interfaces:**
- Consumes: 연구 노트 `docs/reports/research_notes/추가할 프리웨이트 운동 후보/*.md`, 보고서 `docs/reports/추가할 프리웨이트 운동 후보.md`, 형식 견본 `docs/reports/남은 운동 11개 판정 기준.md`, 기존 spec 예 `packages/core/src/form/specs/dumbbellBench.ts`, `lunge.ts`, `curl.ts`
- Produces: 운동마다 아래 내용이 담긴 표. Task 6·7이 이 표를 그대로 옮긴다.
  - spec id(`shoulderPress`, `overheadPress`, `oneArmRow`, `bulgarianSplitSquat`, `hipThrust`, `overheadTricepsExtension`)
  - 촬영 view
  - 반복 신호 관절과 쉬는 쪽(high/low)
  - 항목 id(camelCase 영문), 한국어 label, tier(judge/guide/info), kind(angle/contact/tempo/fatigue/custom), 관절, 시점(bottom/top), 비교, 기준값, 출처(paper/provisional)
  - 바벨 벤치프레스에서 남길 항목 id 목록(덤벨 벤치 spec의 항목 중 팔꿈치 각도 항목만)

- [ ] **Step 1: 운동별 초안을 쓴다.**
  - 사람 말 절과 맨 끝 '만드는 사람용 표' 절로 나눈다. 견본은 `남은 운동 11개 판정 기준.md`이다.
  - 항목 후보는 설계 4.2절이다.
  - 노트가 2D로 볼 수 없다고 한 항목은 넣지 않는다. 허리 굽힘, 어깨 각도가 그렇다.
  - 논문 숫자가 없으면 '임시 값'으로 표시하고, 왜 그 값인지 한 줄로 적는다.
- [ ] **Step 2: 표기를 점검한다.** 사람 말 절에 op, gt, lt, id 같은 기호식 표기가 없는지 본다. `grep -nE "\b(op|gt|lt)\b"`가 사람 말 절에서 0줄이어야 한다.
- [ ] **Step 3: PDF를 만든다.** 실행: `python ml/scripts/md2pdf.py "docs/reports/새 프리웨이트 운동 판정 기준.md"` 기대 결과는 같은 이름의 .pdf가 생기는 것이다.
- [ ] **Step 4: 커밋한다.** `git add "docs/reports/새 프리웨이트 운동 판정 기준."* && git commit -m "docs(form): 새 프리웨이트 운동 판정 기준"`

### Task 2: core 도구 모델

**Files:**
- Create: `packages/core/src/exercises/equipment.ts`, `packages/core/test/equipment.test.ts`
- Modify: `packages/core/src/session/model.ts`(`RoutineExercise`, `SetResult`), `packages/core/src/session/routineRunner.ts:377`, `packages/core/src/index.ts`(다시 내보내기), `packages/core/src/form/spec.ts:21`(`Equipment`는 여기 그대로 두고 equipment.ts가 import)

**Interfaces:**
- Produces(이후 모든 작업이 쓴다):
  - `equipmentsOf(ex: ExerciseId): readonly Equipment[]`: 첫째가 기본 도구다.
  - `resolveEquipment(ex: ExerciseId, eq: string | undefined, weightKg: number | undefined): Equipment`
  - `isUnilateral(ex: ExerciseId, eq: Equipment): boolean`
  - `exerciseLabel(ex: ExerciseId, eq: Equipment): string`
  - `weightFieldLabel(ex: ExerciseId, eq: Equipment): string | null`: 맨몸이면 null이다.
  - `safetyNote(ex: ExerciseId, eq: Equipment): string | null`
  - `coachUsesLlm(ex: ExerciseId, eq: Equipment): boolean`
  - `RoutineExercise.equipment?: Equipment`, `SetResult.equipment?: Equipment`
- 이 작업의 도구 목록(새 운동 6개는 Task 6·7이 이 표에 더한다):
  - `squat`: `['barbell','dumbbell','bodyweight']`
  - `romanianDeadlift`: `['barbell','dumbbell']`
  - `dumbbellCurl`: `['dumbbell','barbell']`
  - `lunge`: `['bodyweight','dumbbell','barbell']`
  - `dumbbellBench`: `['dumbbell','barbell']`
  - 나머지: 지금 spec의 `equipment` 하나
- 이름 표: 기본 도구는 Global Constraints의 학습 이름을 그대로 쓴다. 나머지 도구는 다음과 같다.
  - squat.dumbbell: '고블릿 스쿼트'
  - romanianDeadlift.dumbbell: '덤벨 루마니안 데드리프트'
  - dumbbellCurl.barbell: '바벨 컬'
  - lunge.dumbbell: '덤벨 런지', lunge.barbell: '바벨 런지'
  - dumbbellBench.barbell: '바벨 벤치프레스'
- `UNILATERAL_EXERCISES`는 지우지 않는다. "어느 도구로든 한쪽일 수 있는 운동"이라는 뜻으로 남기고 주석을 고친다. 판단하는 곳은 모두 `isUnilateral`로 바꾼다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `equipment.test.ts`에 아래를 넣는다.
```ts
expect(resolveEquipment('squat', undefined, 60)).toBe('barbell');
expect(resolveEquipment('squat', undefined, undefined)).toBe('bodyweight');
expect(resolveEquipment('romanianDeadlift', undefined, 60)).toBe('barbell');
expect(resolveEquipment('dumbbellCurl', 'kettlebell', 10)).toBe('dumbbell'); // 알 수 없는 값
expect(resolveEquipment('squat', 'dumbbell', undefined)).toBe('dumbbell');   // 칸이 있으면 칸을 따름
expect(exerciseLabel('squat', 'barbell')).toBe('바벨 스쿼트');
expect(exerciseLabel('squat', 'dumbbell')).toBe('고블릿 스쿼트');
expect(exerciseLabel('romanianDeadlift', 'barbell')).toBe('바벨 루마니안 데드리프트');
expect(exerciseLabel('lunge', 'bodyweight')).toBe('런지');
expect(isUnilateral('dumbbellCurl', 'dumbbell')).toBe(true);
expect(isUnilateral('dumbbellCurl', 'barbell')).toBe(false);
expect(weightFieldLabel('dumbbellBench', 'dumbbell')).toBe('덤벨 합계(kg)');
expect(weightFieldLabel('squat', 'dumbbell')).toBe('덤벨 무게(kg)');
expect(weightFieldLabel('lunge', 'bodyweight')).toBeNull();
expect(safetyNote('dumbbellBench', 'barbell')).toBe('안전 바를 설치하거나 보조자와 함께 하십시오. 혼자라면 실패 지점까지 하지 마십시오.');
expect(safetyNote('dumbbellBench', 'dumbbell')).toBeNull();
expect(coachUsesLlm('squat', 'bodyweight')).toBe(true);
expect(coachUsesLlm('romanianDeadlift', 'dumbbell')).toBe(false);
```
  - 모든 `ExerciseId`의 기본 도구 이름이 지금 `COACH_EXERCISE_NAMES`의 값(스쿼트는 '바벨 스쿼트')과 같은지 도는 테스트도 넣는다.
- [ ] **Step 2: 실패를 확인한다.** `npx vitest run test/equipment.test.ts`(packages/core). 기대 결과: 모듈이 없어서 FAIL.
- [ ] **Step 3: `equipment.ts`를 구현하고 model.ts에 칸을 더한다.**
- [ ] **Step 4: routineRunner의 한쪽 판단을 바꾼다.** 줄 펼치기 판단(`:377`)을 `isUnilateral(ex.exercise, resolveEquipment(ex.exercise, ex.equipment, ex.weightKg))`로 바꾼다.
  - `routineRunner.test.ts`에 테스트 이름 `'바벨 컬은 한쪽 세트로 펼치지 않고 덤벨 컬은 펼친다'`를 더한다.
  - 같은 루틴에 `{exercise:'dumbbellCurl', equipment:'barbell', sets:2}`와 `{exercise:'dumbbellCurl', sets:2}`를 넣는다. 앞의 것은 세트 2개이고 side 없음, 뒤의 것은 하위 세트 4개이고 left/right다.
- [ ] **Step 5: 통과를 확인한다.** `npm test -w packages/core && npm run typecheck -w packages/core` 기대 결과: 모두 PASS.
- [ ] **Step 6: 커밋한다.** `feat(core): 운동별 도구 모델과 옛 기록 해석`

### Task 3: 자세 판정 spec의 도구별 차이

**Files:**
- Modify: `packages/core/src/form/spec.ts`(`ExerciseSpec`, `specFor`, `validateSpec`), `packages/core/src/form/specs/deadlifts.ts`(RDL)
- Test: `packages/core/test/formSpec.test.ts`
- 호출처: `specFor(` 를 쓰는 앱 쪽 `analysisQueue.ts`, `exportData.ts`, `judgementView.ts`, `engine.ts`, `FormFindings`, `RepPlayer`. 도구를 넘기는 일은 Task 4가 한다. 이 작업에서는 두 번째 인자를 선택으로 둬서 기존 호출이 그대로 돌게 한다.

**Interfaces:**
- Produces:
  - `ExerciseSpec.byEquipment?: Partial<Record<Equipment, { checks?: string[]; labels?: Record<string, string> }>>`
    - `checks`: 이 도구에서 남길 항목 id다. views의 checks도 같이 걸러진다.
    - `labels`: 항목 label을 바꾼다.
  - `specFor(exercise: string, equipment?: Equipment): ExerciseSpec | null`: 도구를 주면 거르고 바꾼 **새 객체**를 낸다. 등록된 원본은 바꾸지 않는다.
- RDL: `byEquipment.dumbbell.labels`에서 `barDistance` → `'덤벨이 몸에서 멂'`

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
expect(specFor('romanianDeadlift', 'dumbbell')!.checks.find(c => c.id === 'barDistance')!.label).toBe('덤벨이 몸에서 멂');
expect(specFor('romanianDeadlift')!.checks.find(c => c.id === 'barDistance')!.label).toBe('바가 몸에서 멂');
expect(specFor('romanianDeadlift', 'barbell')).toEqual(specFor('romanianDeadlift'));
```
  - 테스트 이름 `'byEquipment.checks가 없는 항목 id를 가리키면 validateSpec이 문제로 알린다'`도 넣는다.
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** `npm test -w packages/core && npm run typecheck -w packages/core`
- [ ] **Step 4: 커밋한다.** `feat(form): spec의 도구별 항목·이름 차이`

### Task 4: 앱 기록·요약·코치 이름표에 도구 넣기

**Files:**
- Modify:
  - `apps/app/src/workout/engine.ts:326`(`withWeights` → 도구도 넣기)
  - `apps/app/src/coach/summarize.ts`(`summarizeExercise`, `findLastSummary`)
  - `packages/core/src/coach/names.ts`(`coachExerciseLabel`)
  - `packages/core/src/coach/types.ts`(`ExerciseSummary.equipment?`)
  - `packages/core/src/coach/buildFacts.ts:159`(`compare`)
  - `packages/core/src/coach/synth.ts:406`
  - 앱의 `specFor(` 호출처: 세트 기록의 도구를 넘긴다.
- Test: `apps/app/test/coachSummarize.test.ts`, `apps/app/test/engine.test.ts`, `packages/core/test/coach/buildFacts.test.ts`

**Interfaces:**
- Consumes: Task 2의 `resolveEquipment`, `exerciseLabel`; Task 3의 `specFor(ex, eq)`
- Produces:
  - `coachExerciseLabel(exercise: ExerciseId, equipment: Equipment): string`: `exerciseLabel`을 그대로 부른다. 옛 시그니처 `(exercise, weightKg)`는 없앤다. 호출처는 `resolveEquipment(ex, eq, weightKg)`로 바꾼다.
  - `ExerciseSummary.equipment?: Equipment`
  - 세트의 도구는 `resolveEquipment(set.exercise, set.equipment, set.weightKg)`로 구한다.
- 엔진: `withWeights`가 루틴 운동의 `equipment`를 세트에 복사한다. 루틴에 없으면 넣지 않는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `coachSummarize.test.ts`
    - `'도구가 다른 지난 기록은 지난번으로 고르지 않는다'`: 세션1 바벨 RDL 60kg, 세션2 덤벨 RDL 20kg. 세션2의 `findLastSummary`는 null이다.
    - `'같은 도구의 더 오래된 기록까지 거슬러 찾는다'`: 세션1 바벨 60, 세션2 덤벨 20, 세션3 바벨 62.5. 세션3의 지난번은 세션1이고 weightKg는 60이다.
    - `'도구 칸 없는 옛 기록은 지금과 같은 label이다'`: 옛 스쿼트 60kg은 '바벨 스쿼트', 무게 없음은 '맨몸 스쿼트'다.
  - `buildFacts.test.ts`
    - `'equipment가 다르면 무게 비교 결론을 내지 않는다'`: today barbell 60, last dumbbell 20. kind가 `weightUpOk`, `weightUpWorse`, `weightDownBetter`가 아니다.
    - `'무게가 null이면 무게 비교 결론을 내지 않는다'`
  - `engine.test.ts`
    - `'루틴 운동의 equipment를 세트 기록에 넣는다'`
    - `'루틴에 equipment가 없으면 세트에도 없다'`
- [ ] **Step 2: 실패를 확인한다.** `npm test -w apps/app -- coachSummarize engine`과 `npm test -w packages/core -- buildFacts`
- [ ] **Step 3: 구현한다.**
  - `findLastSummary`는 같은 운동이면서 같은 도구인 세트가 있는 이전 세션을 최신순으로 찾는다.
  - 그 세션 안에서도 같은 도구 블록만 후보로 삼는다.
  - 그 뒤의 블록 고르기 규칙(분석이 있는 블록, 마지막 블록)은 지금대로 둔다.
- [ ] **Step 4: 통과를 확인한다.** core·앱 전체 테스트와 타입 검사를 돌린다.
- [ ] **Step 5: 커밋한다.** `feat(app): 세트 기록·지난번 비교·코치 이름표가 도구를 안다`

### Task 5: 화면 — 루틴 편집 도구 칸과 도구 붙은 이름

**Files:**
- Modify:
  - `apps/app/src/screens/RoutineEdit.tsx`(`Row`, `newRow`, `toRows`, `changeExercise`, `save`, 무게 칸)
  - `apps/app/src/domain/validate.ts`(`EXERCISE_NAMES`를 도구 없는 기본 이름으로, `validateRoutine`이 equipment를 검사)
  - `apps/app/src/domain/format.ts`(`setName(ex, setIndex, eq)`)
  - `apps/app/src/domain/phrases.ts`(`isUnilateral` 사용)
  - `apps/app/src/screens/Placement.tsx`, `Workout.tsx:71`, `Rest.tsx`, `SetTable.tsx`, `FormFindings.tsx`, `Home.tsx`, `SetWeightEdit.tsx`: 운동 이름은 `exerciseLabel(ex, resolveEquipment(...))`
  - `packages/core/src/coach/names.ts`(`COACH_EXERCISE_NAMES`도 새 기본 이름으로 맞춤, `coachExerciseName.test.ts` 유지). 단 코치 문장·synth 결과·`vocab.json`에 나오는 운동 이름은 `exerciseLabel`이 정하므로 바뀌면 안 된다. `npm run export-vocab -w packages/core` 뒤 `git diff ml/llm_coach/vocab.json`이 비어 있어야 한다.
- Test: `apps/app/test/RoutineEdit.test.tsx`, `apps/app/test/validate.test.ts`, `apps/app/test/unilateralScreens.test.tsx`

**Interfaces:**
- Consumes: Task 2 전체
- 기본 이름(목록에 보이는 이름, 도구 없음):
  - squat '스쿼트', romanianDeadlift '루마니안 데드리프트', dumbbellCurl '컬', lunge '런지', dumbbellBench '벤치프레스'
  - 나머지는 지금과 같다.
- `setName(exercise: ExerciseId, setIndex: number, equipment: Equipment): string`
- `validateRoutine`: 운동의 도구 목록에 없는 `equipment`면 오류 문구 `'고를 수 없는 도구입니다.'`

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `RoutineEdit.test.tsx`에 다음을 넣는다.
  - `'도구가 둘 이상인 운동만 도구 선택칸이 보인다'`: 루마니안 데드리프트는 보이고 해머 컬은 안 보인다.
  - `'운동을 바꾸면 도구가 그 운동의 기본으로 돌아간다'`
  - `'맨몸으로 바꾸면 무게 칸이 사라지고 저장값에 weightKg가 없다'`
  - `'덤벨을 고르면 무게 칸 이름이 덤벨 합계(kg)이다'`(벤치프레스)
  - `'같은 운동을 도구만 달리해 두 번 넣어 저장할 수 있다'`
  - 개수 테스트(`toHaveLength(17)`)는 그대로 둔다. 운동 수는 Task 8에서 바뀐다.
  - `unilateralScreens.test.tsx`: `'바벨 컬 세트 이름에는 왼쪽·오른쪽이 붙지 않는다'`
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** `npm test -w apps/app && npm run typecheck -w apps/app`, core 테스트
- [ ] **Step 4: 커밋한다.** `feat(app): 루틴 편집에서 도구 고르기와 도구 붙은 이름 표시`

### Task 6: 새 운동 ① 상체 3개와 바벨 벤치프레스 판정

**Files:**
- Create: `packages/core/src/form/specs/shoulderPress.ts`, `overheadPress.ts`, `overheadTricepsExtension.ts`
- Modify:
  - `packages/core/src/exercises/definitions.ts`(`ExerciseId`, 반복 세기 설정, `EXERCISES`)
  - `packages/core/src/form/specs/index.ts`, `packages/core/src/index.ts`
  - `packages/core/src/form/specs/dumbbellBench.ts`(`byEquipment.barbell.checks`)
  - `packages/core/src/exercises/equipment.ts`(새 운동 도구·이름·안전 안내)
  - `Record<ExerciseId>` 표 전부: `COACH_EXERCISE_NAMES`, `EXERCISE_VOCAB`, `EVIDENCE_BY_CHECK`, `EVIDENCE_BY_CHECK_SOURCES`, 앱 `EXERCISE_NAMES`, spike `KO_NAMES`
  - 근거와 낱말의 본 문장은 Task 9에서 채운다. 이 작업에서는 타입 검사와 기존 테스트(`evidenceByCheck.test.ts` 등)가 통과하는 최소값만 넣는다. 기존 테스트가 항목마다 근거를 요구하면 Task 1 문서의 근거 한 줄을 그대로 쓴다.
- Test: `packages/core/test/formSpecsWave4.test.ts`(새), `packages/core/test/exercises.test.ts`

**Interfaces:**
- Consumes: Task 1 표(항목 id, 관절, 기준값), Task 2·3
- 새 운동
  - `shoulderPress`: 이름 '덤벨 숄더 프레스', 도구 `['dumbbell']`, 정면, 양쪽
  - `overheadPress`: 이름 '바벨 오버헤드 프레스', 도구 `['barbell']`, 측면
  - `overheadTricepsExtension`: 이름 '덤벨 오버헤드 트라이셉스 익스텐션', 도구 `['dumbbell']`, 측면, 덤벨 하나, 안전 안내는 Global Constraints 문장

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `formSpecsWave4.test.ts`는 기존 `formSpecsWave3.test.ts`처럼 합성 몸(`test/helpers/sideBody.ts`)을 쓴다. 운동마다 다음을 확인한다.
  - (a) 바른 반복은 judge 항목에 걸리지 않는다.
  - (b) Task 1 표의 judge 항목마다 그 오류를 만든 반복이 걸린다.
  - (c) `validateSpec`의 문제가 0개다.
  - 바벨 벤치 테스트 `'바벨 벤치프레스는 Task 1이 남긴 항목만 판정한다'`: `specFor('dumbbellBench','barbell').checks`의 id 목록이 Task 1 목록과 같다.
  - `exercises.test.ts`의 개수를 20으로 바꾼다.
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** core 테스트와 타입 검사. 앱 타입 검사는 Record 표 때문에 같이 통과해야 한다.
- [ ] **Step 4: 커밋한다.** `feat(form): 덤벨 숄더 프레스·바벨 오버헤드 프레스·오버헤드 트라이셉스 익스텐션과 바벨 벤치 판정`

### Task 7: 새 운동 ② 원암 로우·불가리안·힙 쓰러스트

**Files:**
- Create: `packages/core/src/form/specs/oneArmRow.ts`, `bulgarianSplitSquat.ts`, `hipThrust.ts`
- Modify: Task 6과 같은 표들
- Test: `formSpecsWave4.test.ts`에 더함, `exercises.test.ts`(개수 23)

**Interfaces:**
- 새 운동
  - `oneArmRow`: 이름 '원암 덤벨 로우', 도구 `['dumbbell']`, 측면, 한쪽, 덤벨 하나
  - `bulgarianSplitSquat`: 도구 `['bodyweight','dumbbell','barbell']`, 측면, 한쪽
    - 이름: '불가리안 스플릿 스쿼트' / '덤벨 불가리안 스플릿 스쿼트' / '바벨 불가리안 스플릿 스쿼트'
    - 런지 spec의 계산을 `specs/common.ts`로 옮겨 함께 쓴다.
  - `hipThrust`: 도구 `['barbell','dumbbell']`, 측면
    - 이름: '바벨 힙 쓰러스트' / '덤벨 힙 쓰러스트'
    - 덤벨이면 덤벨 하나다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 형식은 Task 6과 같다(바른 반복, 항목별 오류, validateSpec).
  - 더할 테스트: `'불가리안은 런지 덜 내려감 기준을 같이 쓴다'`
  - 더할 테스트: `'원암 로우는 isUnilateral이 true다'`
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** core·앱 타입 검사와 테스트
- [ ] **Step 4: 커밋한다.** `feat(form): 원암 덤벨 로우·불가리안 스플릿 스쿼트·힙 쓰러스트`

### Task 8: 앱에서 새 운동 쓰기와 안전 안내

**Files:**
- Modify:
  - `apps/app/src/domain/validate.ts`(`EXERCISE_IDS` 순서: 기존 17개 뒤에 새 6개)
  - `apps/app/src/domain/phrases.ts`(새 view 문구가 필요하면 넣음, `limbOf`에서 불가리안은 '다리가')
  - `apps/app/src/screens/Placement.tsx`(새 운동 촬영 안내, 안전 안내 상자)
  - `apps/app/src/domain/checkAdvice.ts`(새 운동 조언, 선택)
- Test:
  - `apps/app/test/validate.test.ts`, `RoutineEdit.test.tsx`의 개수 17을 23으로
  - `apps/app/test/Placement.test.tsx`(있으면 더하고, 없으면 새로)
  - `apps/app/test/phrases.test.ts`

**Interfaces:**
- Consumes: Task 2의 `safetyNote`, Task 6·7의 새 id
- 안전 안내 상자
  - `safetyNote`가 있으면 촬영 안내 화면 위쪽에 늘 보인다.
  - 운동별 "다시 보지 않기"(`placementHidden`)와 상관없이 보인다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `'바벨 벤치프레스는 다시 보지 않기를 눌러도 안전 안내가 보인다'`
  - `'덤벨 벤치프레스에는 안전 안내가 없다'`
  - `'불가리안은 limbOf가 다리가'`
  - 개수 23
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** 앱·core 테스트와 타입 검사
- [ ] **Step 4: 커밋한다.** `feat(app): 새 운동 6개 선택·촬영 안내와 안전 안내`

### Task 9: 코치 — 근거·낱말·LLM 갈림길·학습 생성기

**Files:**
- Modify:
  - `packages/core/src/coach/evidence.ts`(새 운동 근거 문장과 출처 키)
  - `packages/core/src/coach/vocab.ts`(`EXERCISE_VOCAB`, `EXERCISE_NAME_KEYS`: 도구 붙은 이름은 운동 id로 매칭)
  - `packages/core/src/coach/synth.ts`(`WEIGHT_RANGES`를 운동과 도구별로, 덤벨은 두 손 합 기준)
  - `packages/core/src/coach/template.ts`(`EXTRA_EVIDENCE` 필요 시)
  - `ml/llm_coach/vocab.json`(`npm run export-vocab -w packages/core`)
  - `ml/llm_coach/teacher_prompt.md` 55–72행 낱말 목록
  - `ml/llm_coach/tests/test_checks.py:30`(17을 23으로)
  - `packages/core/test/coach/synth.test.ts:38,129`(17을 23으로)
- Test: `packages/core/test/coach/evidenceByCheck.test.ts`, `templateAllSpecs.test.ts`, `otherExercise.test.ts`, `synth.test.ts`, `packages/core/test/coach/coachRoute.test.ts`(새)

**Interfaces:**
- Consumes: Task 2의 `coachUsesLlm`, Task 6·7의 spec 항목 id
- 근거 문장
  - 본문 확인 근거만 쓰고, 논문 이름·저자·연도는 쓰지 않는다.
  - 오버헤드 트라이셉스 근거에는 "케이블로 한 연구"임을 밝힌다.
  - 근육 크기 연구가 없는 운동(숄더 프레스, 원암 로우)은 기준 문장(자세 원리)으로 쓴다.
- `synth.ts`의 덤벨 무게 범위는 두 손 합 기준으로 다시 잡는다. 지금 값의 2배를 바탕으로 하고, 덤벨 하나인 경우는 그대로 둔다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `coachRoute.test.ts`
    - `'학습한 운동의 기본 도구만 LLM을 쓴다'`: `coachUsesLlm('squat','bodyweight')`는 true, `coachUsesLlm('hipThrust','barbell')`은 false
  - `templateAllSpecs.test.ts`
    - 새 운동 6개와 바벨 벤치·덤벨 RDL·고블릿 스쿼트에 대해 템플릿 답이 `checkAnswer`를 통과한다.
  - `test_checks.py`
    - `len(checks.VOCAB) == 23`
- [ ] **Step 2: 실패를 확인하고 구현한다.** export-vocab을 다시 돌려 `vocab.json`을 갱신한다.
- [ ] **Step 3: 통과를 확인한다.** core·앱 테스트와 타입 검사, `python -m pytest ml/llm_coach/tests -q`(`-I` 없이, `PYTHONIOENCODING=utf-8`)
- [ ] **Step 4: 커밋한다.** `feat(coach): 새 운동 근거·낱말, 학습 전 템플릿 갈림길, 도구별 무게 범위`

---

## 자체 점검 메모

설계의 각 절이 어느 작업에 들어갔는지 확인했다.
- 설계 4.1 → Task 2, 3, 5
- 설계 4.2 → Task 1, 6, 7
- 설계 4.3 → Task 1, 6, 8
- 설계 5절 → Task 2, 4, 5
- 설계 6절 → Task 4, 9
- 설계 7절 → Task 5, 8
- 설계 8절 → Task 1(데이터 검토 스크립트는 Mendeley 운동에만 쓰며, 받는 것은 이미 보유분만)
- 설계 10절 → Task 2, 4 테스트
