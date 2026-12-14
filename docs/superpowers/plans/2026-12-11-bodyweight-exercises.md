# 맨몸·덤벨 운동 8개와 운동 방식 고르기 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 새 운동 8개(인버티드 로우, 인클라인 덤벨 프레스, 프리처 컬, 행잉 니 레이즈, 사이드 플랭크, 카프 레이즈, 노르딕 햄스트링 컬, 글루트 브리지)를 반복·시간 세기와 자세 판정까지 넣고, 운동 안에서 "방식"(푸시업 기본/인클라인, 턱걸이 오버그립/친업)을 고를 수 있게 한다. 코치 근거·낱말·생성기 이름표까지 넣어 다음 재학습이 바로 쓰게 한다.

**Architecture:** 방식은 지난번 도구 틀과 똑같은 모양으로 만든다. 방식 정보는 core `exercises/variant.ts` 한 곳에 둔다(방식 목록, 옛 기록 해석). 표시 이름·LLM 여부는 `equipment.ts`의 `exerciseLabel`·`coachUsesLlm`이 방식을 세 번째 인자로 받는다. 루틴·세트 기록에 선택 칸 `variant?`를 더한다. 자세 판정 spec에는 `byVariant`를, 반복 세기 정의에는 방식별 덮어쓰기를 더한다.

**Tech Stack:** TypeScript, React(Capacitor 앱), Vitest, tsx 스크립트, Python(ml/llm_coach 테스트만)

**Spec:** `docs/superpowers/specs/2026-12-11-bodyweight-exercises-design.md`

## Global Constraints

**언어와 출처**
- 앱 문구는 한국어 다나까체다. 코치 문장에는 논문 이름, 저자, 연도를 쓰지 않는다.
- 근거는 본문을 읽은 논문만 쓴다(보고서 `docs/reports/추가할 맨몸 운동 후보.md`가 근거로 센 것). 초록만 확인한 연구는 쓰지 않는다.
- 각도 문턱은 모두 잠정값(`source: 'provisional'`)이다. 2D로 검증한 논문이 없다.

**기존 데이터를 지키는 규칙**
- 운동 id와 기존 23개 운동의 기본 이름(학습 이름)은 바꾸지 않는다. `npm run export-vocab -w packages/core` 뒤 `ml/llm_coach/vocab.json`의 기존 부분은 바뀌지 않아야 한다(추가만).
- 옛 데이터는 변환하지 않는다. `variant`가 없거나 알 수 없는 값이면 그 운동의 방식 목록 첫째(기본)로 읽는다.
- 방식 목록: `pushup` `['standard','incline']`, `pullup` `['overhand','chinup']`, 나머지 운동 `['standard']`.
- 방식 이름: 푸시업 인클라인 `'인클라인 푸시업'`, 턱걸이 친업 `'친업'`. 기본 방식은 지금 이름 그대로.

**새 운동(순서는 기존 23개 뒤에 이대로)**

| id | 목록 이름 | 도구 | 기본 도구 이름(학습 이름) | 세기 | 한쪽 |
|---|---|---|---|---|---|
| invertedRow | 인버티드 로우 | `['bodyweight']` | 인버티드 로우 | 반복 | 아니오 |
| inclineDumbbellPress | 인클라인 덤벨 프레스 | `['dumbbell']` | 인클라인 덤벨 프레스 | 반복 | 아니오 |
| preacherCurl | 프리처 컬 | `['dumbbell']` | 덤벨 프리처 컬 | 반복 | 예 |
| hangingKneeRaise | 행잉 니 레이즈 | `['bodyweight']` | 행잉 니 레이즈 | 반복 | 아니오 |
| sidePlank | 사이드 플랭크 | `['bodyweight']` | 사이드 플랭크 | 시간 | 예 |
| calfRaise | 카프 레이즈 | `['bodyweight','dumbbell']` | 카프 레이즈 (덤벨: 덤벨 카프 레이즈) | 반복 | 아니오 |
| nordicCurl | 노르딕 햄스트링 컬 | `['bodyweight']` | 노르딕 햄스트링 컬 | 반복 | 아니오 |
| gluteBridge | 글루트 브리지 | `['bodyweight']` | 글루트 브리지 | 반복 | 아니오 |

**무게(사용자 결정)**
- 덤벨 무게는 그 세트에서 손에 든 덤벨 무게의 합이다. 프리처 컬은 덤벨 하나(`SINGLE_DUMBBELL`에 넣음, 칸 이름 '덤벨 무게(kg)'). 인클라인 덤벨 프레스와 덤벨 카프 레이즈는 '덤벨 합계(kg)'.
- 방식을 바꿔도 무게는 지우지 않는다. 운동을 바꾸면 방식은 기본으로 돌아간다. 방식은 루틴 편집에서만 바꾼다.
- 지난번 비교는 같은 운동·같은 도구·같은 방식의 가장 최근 기록과 한다.

**안전 안내**(늘 보이고 "다시 보지 않기"로 숨길 수 없다. 이 문장 그대로)
- 노르딕 햄스트링 컬: `발을 단단히 고정하십시오. 처음에는 짧은 범위로 천천히 내려가십시오.`
- 행잉 니 레이즈: `허리가 아프면 멈추십시오. 무릎을 굽혀도 허리 부담은 줄지 않습니다.`
- 인버티드 로우: `튼튼한 바나 받침을 쓰십시오. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인하십시오.`

**LLM 재학습 전 범위**
- 새 운동 8개와 기본이 아닌 방식(인클라인 푸시업, 친업)은 템플릿으로 말한다(`coachUsesLlm`이 false).

**작업 범위**
- 데이터셋은 받지 않는다. 폰 촬영은 완료 조건이 아니다.

**테스트 명령**
- core: `npm test -w packages/core`, `npm run typecheck -w packages/core`
- 앱: `npm test -w apps/app`, `npm run typecheck -w apps/app`
- Python: `PYTHONIOENCODING=utf-8 python -m pytest ml/llm_coach/tests -q`

## Review Focus

1. **옛 푸시업·턱걸이 기록:** `variant` 칸이 없는 루틴·세션은 이름·세트 펼치기·지난번 비교가 지금과 같다. 검증: Task 2·3.
2. **방식이 다른 지난번:** 오버그립 턱걸이 → 친업 → 오버그립 순서면 친업 날은 첫 기록, 셋째 날은 첫째 날과 비교한다. 검증: Task 3.
3. **인클라인 푸시업 시작:** 몸통이 30~45° 기운 합성 몸에서 준비 자세가 잡히고 반복이 세지며, 바닥 기준 항목(가슴 바닥 닿음)은 판정하지 않는다. 검증: Task 2.
4. **사이드 플랭크 한쪽 버티기:** 루틴에 사이드 플랭크 2세트를 넣으면 왼쪽·오른쪽 하위 세트로 펼쳐지고 각 쪽이 시간으로 끝난다. 검증: Task 6.
5. **안전 안내:** 노르딕 컬·행잉 니 레이즈·인버티드 로우는 "다시 보지 않기"를 눌러도 안전 안내가 다시 보인다. 검증: Task 7.

---

## 파일 구조

| 파일 | 맡는 일 |
|---|---|
| `docs/reports/새 맨몸 운동 판정 기준.md` (+ .pdf) | 새 운동 8개와 인클라인 푸시업의 판정 항목·잠정 문턱·근거(사람 말) |
| `packages/core/src/exercises/variant.ts` (새) | 방식 목록·해석 |
| `packages/core/src/exercises/equipment.ts` | 이름·LLM 여부가 방식을 앎, 새 운동 도구·이름·안전 안내 |
| `packages/core/src/exercises/definitions.ts` | `ExerciseId` +8, 반복·시간 세기, 방식별 정의 덮어쓰기 |
| `packages/core/src/session/model.ts` | `RoutineExercise.variant?`, `SetResult.variant?` |
| `packages/core/src/form/spec.ts`, `form/specs/*.ts` | `byVariant`, `specFor(ex, eq?, variant?)`, 새 spec 8개 |
| `packages/core/src/coach/*` | 요약 방식 칸, 비교 방어, 근거, 낱말, synth 무게 범위 |
| `apps/app/src/workout/engine.ts`, `apps/app/src/coach/summarize.ts`, `apps/app/src/form/setEquipment.ts` | 세트 기록·요약·지난번 찾기가 방식을 앎 |
| `apps/app/src/domain/*`, `apps/app/src/screens/*` | 루틴 편집 방식 칸, 이름 표시, 촬영·안전 안내 |

---

### Task 1: 새 맨몸 운동 판정 기준 문서

**Files:**
- Create: `docs/reports/새 맨몸 운동 판정 기준.md`, 같은 이름 `.pdf`(`python ml/scripts/md2pdf.py "<md>"`)

**Interfaces:**
- Consumes: 보고서 `docs/reports/추가할 맨몸 운동 후보.md`와 노트 `docs/reports/research_notes/추가할 맨몸 운동 후보/*.md`, 인클라인 덤벨 프레스·프리처 컬은 `docs/reports/추가할 프리웨이트 운동 후보.md`. 형식 견본 `docs/reports/새 프리웨이트 운동 판정 기준.md`. 재사용할 spec: `form/specs/pushup.ts`(몸 일직선), `plank.ts`, `dumbbellBench.ts`, `curl.ts`, `hipThrust.ts`, `oneArmRow.ts`
- Produces: 운동마다 '만드는 사람용 표'. Task 2·5·6이 그대로 옮긴다.
  - 촬영 view, 반복 신호 관절과 쉬는 쪽(high/low) 또는 버티기 판정(holding) 조건, 준비 자세
  - 항목 id(camelCase), 한국어 label, tier, kind, 관절, 시점, 비교, 잠정 기준값, 출처
  - 인클라인 푸시업: 준비 자세 조건(몸통 기울기 범위)과 남길 항목 id(푸시업 항목 중 `chestFloor`·`knees`처럼 바닥 기준인 것을 뺀 목록)
  - 카프 레이즈: 판정 항목 없음(반복만). 반복 신호 후보와 "촬영으로 튐 비율 확인 뒤 '덜 내림' 항목을 켬"
  - 글루트 브리지: 힙 쓰러스트 항목 중 남길 것과 누운 준비 자세

- [ ] **Step 1: 운동별 초안을 쓴다.** 사람 말 절과 맨 끝 '만드는 사람용 표' 절. 판정 항목 후보는 설계 4.1절 표. 2D로 볼 수 없다고 한 항목은 넣지 않는다. 숫자가 없으면 '임시 값'과 그 이유 한 줄.
- [ ] **Step 2: 표기를 점검한다.** 사람 말 절에서 `grep -nE "\b(op|gt|lt|id)\b"`가 0줄.
- [ ] **Step 3: PDF를 만든다.** `python ml/scripts/md2pdf.py "docs/reports/새 맨몸 운동 판정 기준.md"` → 같은 이름 .pdf.
- [ ] **Step 4: 커밋한다.** `docs(form): 새 맨몸 운동 판정 기준`

### Task 2: core 방식 모델과 인클라인 푸시업·친업

**Files:**
- Create: `packages/core/src/exercises/variant.ts`, `packages/core/test/variant.test.ts`
- Modify: `packages/core/src/exercises/equipment.ts`(`exerciseLabel`, `coachUsesLlm`), `packages/core/src/session/model.ts`, `packages/core/src/form/spec.ts`(`byVariant`, `specFor`, `validateSpec`), `packages/core/src/form/specs/pushup.ts`, `packages/core/src/exercises/definitions.ts`(방식별 정의), `packages/core/src/exercises/runner.ts:47`, `packages/core/src/session/setRunner.ts:116`, `packages/core/src/index.ts`
- Test: `variant.test.ts`, `equipment.test.ts`, `formSpec.test.ts`, `formSpecsWave2.test.ts`(푸시업이 있는 파일, 없으면 새 `formSpecsVariant.test.ts`)

**Interfaces:**
- Produces:
  - `type Variant = 'standard' | 'incline' | 'overhand' | 'chinup'`
  - `variantsOf(ex: ExerciseId): readonly Variant[]` — 첫째가 기본
  - `resolveVariant(ex: ExerciseId, v: string | undefined): Variant`
  - `exerciseLabel(ex: ExerciseId, eq: Equipment, variant?: Variant): string` — 기본 방식이거나 없으면 지금과 같은 결과
  - `coachUsesLlm(ex: ExerciseId, eq: Equipment, variant?: Variant): boolean` — 기본 아닌 방식이면 false
  - `RoutineExercise.variant?: Variant`, `SetResult.variant?: Variant`
  - `ExerciseSpec.byVariant?: Partial<Record<Variant, { checks?: string[]; labels?: Record<string, string> }>>`
  - `specFor(exercise: string, equipment?: Equipment, variant?: Variant): ExerciseSpec | null` — 도구 거르기 뒤 방식 거르기, 새 객체
  - `exerciseDefFor(ex: ExerciseId, variant?: Variant): ExerciseDef` — `EXERCISES[ex]`에 방식별 덮어쓰기(지금은 푸시업 인클라인의 `ready`만)를 얹은 정의. `runner.ts`, `setRunner.ts`의 `EXERCISES[...]` 정의 조회를 이것으로 바꾸고, `SetConfig`(또는 그에 해당하는 설정)에 `variant?`를 더해 넘긴다.
- 인클라인 준비 자세: Task 1 표의 몸통 기울기 범위. 푸시업 `byVariant.incline.checks`: Task 1의 남길 항목 목록.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
```ts
expect(resolveVariant('pushup', undefined)).toBe('standard');
expect(resolveVariant('pullup', 'wide')).toBe('overhand');      // 알 수 없는 값
expect(resolveVariant('squat', 'incline')).toBe('standard');    // 그 운동에 없는 방식
expect(variantsOf('hammerCurl')).toEqual(['standard']);
expect(exerciseLabel('pushup', 'bodyweight', 'incline')).toBe('인클라인 푸시업');
expect(exerciseLabel('pullup', 'bodyweight', 'chinup')).toBe('친업');
expect(exerciseLabel('pullup', 'bodyweight')).toBe('턱걸이');
expect(coachUsesLlm('pushup', 'bodyweight', 'incline')).toBe(false);
expect(coachUsesLlm('pushup', 'bodyweight', 'standard')).toBe(true);
expect(specFor('pushup', undefined, 'incline')!.checks.some(c => c.id === 'chestFloor')).toBe(false);
expect(specFor('pushup')!.checks.some(c => c.id === 'chestFloor')).toBe(true);
```
  - `'byVariant.checks가 없는 항목 id를 가리키면 validateSpec이 문제로 알린다'`
  - `'인클라인 푸시업은 몸통이 기운 준비 자세에서 반복을 센다'`: 몸통이 수평에서 35° 기운 합성 몸으로 팔꿈치 각도를 5회 오르내리면 `exerciseDefFor('pushup','incline')`로 만든 세기가 5회, `exerciseDefFor('pushup')`은 준비 자세를 못 잡는다(합성 몸 도우미는 `test/helpers/sideBody.ts`).
  - `'인클라인 푸시업 바른 반복은 judge 항목에 걸리지 않는다'`
- [ ] **Step 2: 실패를 확인한다.** `npx vitest run test/variant.test.ts`(packages/core) → 모듈 없음으로 FAIL.
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 통과를 확인한다.** core 테스트·타입 검사, 앱 타입 검사.
- [ ] **Step 5: 커밋한다.** `feat(core): 운동 방식 모델과 인클라인 푸시업·친업`

### Task 3: 앱 기록·요약·지난번 비교·코치 이름표에 방식 넣기

**Files:**
- Modify: `apps/app/src/workout/engine.ts`(`withWeights`가 방식도 복사), `apps/app/src/form/setEquipment.ts`(`setVariant` 추가), `apps/app/src/coach/summarize.ts`(`summarizeExercise`, `findLastSummary`, `blockEquipment` 옆에 방식), `packages/core/src/coach/types.ts`(`ExerciseSummary.variant?`), `packages/core/src/coach/names.ts`(`coachExerciseLabel`), `packages/core/src/coach/buildFacts.ts`(`compare` 방어), `packages/core/src/coach/route.ts`, 앱의 `specFor(` 호출처(세트 기록의 방식을 넘김), 반복 세기를 만드는 앱 쪽 호출처(세트 설정에 방식을 넘김)
- Test: `apps/app/test/coachSummarize.test.ts`, `apps/app/test/engine.test.ts`, `packages/core/test/coach/buildFacts.test.ts`, `packages/core/test/coach/coachRoute.test.ts`

**Interfaces:**
- Consumes: Task 2 전체
- Produces:
  - `setVariant(log: Pick<SetLog, 'exercise' | 'variant'>): Variant | undefined` — 모르는 운동 id면 undefined
  - `coachExerciseLabel(exercise: ExerciseId, equipment: Equipment, variant?: Variant): string`
  - `ExerciseSummary.variant?: Variant`
  - `findLastSummary`는 지금 시그니처 그대로, 오늘 블록의 도구와 방식이 같은 기록만 찾는다.
- `buildFacts.compare`: 방식이 다르면 지난번이 없는 것처럼(비교 결론 없음) 다룬다.
- `coachRoute`: 요약의 방식이 기본이 아니면 'template'.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `'방식이 다른 지난 기록은 지난번으로 고르지 않는다'`: 세션1 턱걸이(오버그립) 8회, 세션2 친업 10회 → 세션2 `findLastSummary` null.
  - `'같은 방식의 더 오래된 기록까지 거슬러 찾는다'`: 세션1 오버그립 8, 세션2 친업 10, 세션3 오버그립 9 → 세션3의 지난번은 세션1.
  - `'방식 칸 없는 옛 턱걸이 기록은 오버그립으로 비교된다'`: 옛 세션(칸 없음) 다음 `variant:'overhand'` 세션의 지난번은 옛 세션.
  - `'루틴 운동의 variant를 세트 기록에 넣는다'`, `'루틴에 variant가 없으면 세트에도 없다'`(engine)
  - `'variant가 다르면 비교 결론을 내지 않는다'`(buildFacts)
  - `'인클라인 푸시업 요약은 template으로 간다'`(coachRoute)
- [ ] **Step 2: 실패를 확인한다.** `npm test -w apps/app -- coachSummarize engine`, `npm test -w packages/core -- buildFacts coachRoute`
- [ ] **Step 3: 구현한다.**
- [ ] **Step 4: 통과를 확인한다.** core·앱 전체 테스트와 타입 검사.
- [ ] **Step 5: 커밋한다.** `feat(app): 세트 기록·지난번 비교·코치 이름표가 방식을 안다`

### Task 4: 화면 — 루틴 편집 방식 칸과 방식 붙은 이름

**Files:**
- Modify: `apps/app/src/screens/RoutineEdit.tsx`(`Row`, `newRow`, `toRows`, `changeExercise`, `save`), `apps/app/src/domain/validate.ts`(`validateRoutine`이 variant 검사), `apps/app/src/domain/format.ts`(`exerciseName`, `setTitle`가 방식 반영, `variantOf(item)` 추가), 이름을 보이는 화면들(지난 도구 작업과 같은 곳: `Home`, `Workout`, `Rest`, `SetTable`, `FormFindings`, `SessionDetail`, `Placement`)
- Test: `apps/app/test/RoutineEdit.test.tsx`, `apps/app/test/validate.test.ts`, `apps/app/test/format.test.ts`(있으면)

**Interfaces:**
- Consumes: Task 2·3
- `validateRoutine`: 운동의 방식 목록에 없는 `variant`면 오류 문구 `'고를 수 없는 방식입니다.'`
- 방식 선택칸의 보이는 이름: standard `'기본'`, incline `'인클라인'`, overhand `'오버그립'`, chinup `'친업'`

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `'방식이 둘 이상인 운동만 방식 선택칸이 보인다'`: 푸시업·턱걸이는 보이고 스쿼트는 안 보인다.
  - `'운동을 바꾸면 방식이 기본으로 돌아간다'`
  - `'방식을 바꿔도 무게 값은 남는다'`(턱걸이 더한 무게 10kg → 친업으로 바꿔 저장해도 weightKg 10)
  - `'방식을 저장하면 홈 루틴 목록에 친업으로 보인다'`
  - `'고를 수 없는 방식이면 고를 수 없는 방식입니다 오류'`(validate)
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** 앱 테스트·타입 검사, core 테스트.
- [ ] **Step 4: 커밋한다.** `feat(app): 루틴 편집에서 방식 고르기와 방식 붙은 이름 표시`

### Task 5: 새 운동 ① 인버티드 로우·인클라인 덤벨 프레스·프리처 컬

**Files:**
- Create: `packages/core/src/form/specs/invertedRow.ts`, `inclineDumbbellPress.ts`, `preacherCurl.ts`
- Modify: `packages/core/src/exercises/definitions.ts`(`ExerciseId`, 반복 설정, `EXERCISES`), `packages/core/src/form/specs/index.ts`, `packages/core/src/exercises/equipment.ts`(도구·이름·`SINGLE_DUMBBELL`·`UNILATERAL_BY_TOOL`·`NO_LLM`·안전 안내), `Record<ExerciseId>` 표 전부(`COACH_EXERCISE_NAMES`, `EXERCISE_VOCAB`, `EVIDENCE_BY_CHECK`, `EVIDENCE_BY_CHECK_SOURCES`, 앱 `EXERCISE_NAMES`, spike `KO_NAMES` 등 — 타입 검사가 알려 줌)
  - 근거·낱말 본문은 Task 8에서 채운다. 이 작업은 타입 검사와 기존 테스트가 통과하는 최소값(Task 1 문서의 근거 한 줄)만 넣는다.
- Test: `packages/core/test/formSpecsWave5.test.ts`(새), `packages/core/test/exercises.test.ts`(개수 26), `packages/core/test/equipment.test.ts`

**Interfaces:**
- Consumes: Task 1 표, Task 2
- 이름·도구·한쪽 여부는 Global Constraints 표. 인클라인 덤벨 프레스는 `dumbbellBench` 항목 계산을 다시 쓰고, 프리처 컬은 `curl.ts` 계산을 다시 쓴다(공통으로 옮길 것은 `specs/common.ts`로).
- `safetyNote('invertedRow','bodyweight')`는 Global Constraints 문장.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `formSpecsWave4.test.ts`처럼 합성 몸으로 운동마다 (a) 바른 반복은 judge 항목에 안 걸림 (b) Task 1 표의 judge 항목마다 그 오류 반복이 걸림 (c) `validateSpec` 문제 0개.
  - `expect(weightFieldLabel('preacherCurl','dumbbell')).toBe('덤벨 무게(kg)')`, `expect(weightFieldLabel('inclineDumbbellPress','dumbbell')).toBe('덤벨 합계(kg)')`, `expect(isUnilateral('preacherCurl','dumbbell')).toBe(true)`, `expect(exerciseLabel('preacherCurl','dumbbell')).toBe('덤벨 프리처 컬')`
  - 개수 26.
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** core 테스트·타입 검사, 앱 타입 검사·테스트(개수 테스트는 Task 7에서 31로 맞추되, 이 작업에서 빨갛게 되면 실제 개수로 고친다).
- [ ] **Step 4: 커밋한다.** `feat(form): 인버티드 로우·인클라인 덤벨 프레스·프리처 컬`

### Task 6: 새 운동 ② 글루트 브리지·카프 레이즈·노르딕 컬·행잉 니 레이즈·사이드 플랭크

**Files:**
- Create: `packages/core/src/form/specs/gluteBridge.ts`, `calfRaise.ts`, `nordicCurl.ts`, `hangingKneeRaise.ts`, `sidePlank.ts`
- Modify: Task 5와 같은 표들, `definitions.ts`의 `HoldExerciseDef.id`(사이드 플랭크 추가), 한쪽 하위 세트 펼치기가 버티기 운동에도 되도록 `packages/core/src/session/routineRunner.ts`와 버티기 세트 진행(필요한 곳만)
- Test: `formSpecsWave5.test.ts`에 더함, `exercises.test.ts`(개수 31), `routineRunner.test.ts`, `holdTimer.test.ts`(필요 시)

**Interfaces:**
- Consumes: Task 1 표, Task 2
- 카프 레이즈: spec의 판정 항목은 없거나 info만(Task 1). 반복 세기만 확실히 한다.
- 글루트 브리지: `hipThrust.ts` 계산을 다시 쓰고 준비 자세는 누운 자세.
- 안전 안내: 노르딕 컬·행잉 니 레이즈 문장(Global Constraints).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 형식은 Task 5와 같다. 더할 테스트:
  - `'사이드 플랭크 2세트는 왼쪽·오른쪽 하위 세트 4개로 펼쳐지고 각 쪽이 시간 세트다'`(routineRunner)
  - `'사이드 플랭크는 엉덩이가 처지면 holding이 아니다'`(합성 몸, 정면 기준 어깨-엉덩이-발목 각)
  - `'카프 레이즈는 발목 신호로 5회를 센다'`
  - `'글루트 브리지는 누운 준비 자세에서 시작한다'`
  - 개수 31.
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** core·앱 타입 검사와 테스트.
- [ ] **Step 4: 커밋한다.** `feat(form): 글루트 브리지·카프 레이즈·노르딕 컬·행잉 니 레이즈·사이드 플랭크`

### Task 7: 앱에서 새 운동 쓰기와 촬영·안전 안내

**Files:**
- Modify: `apps/app/src/domain/validate.ts`(`EXERCISE_IDS` 순서), `apps/app/src/domain/phrases.ts`(새 view 문구, `limbOf`: 프리처 컬 '팔이', 사이드 플랭크는 쪽 전환 문구), `apps/app/src/screens/Placement.tsx`(새 운동 촬영 안내·준비 안내 줄), `apps/app/src/domain/checkAdvice.ts`(새 운동 조언, 있는 항목만)
- Test: `apps/app/test/validate.test.ts`, `RoutineEdit.test.tsx`(개수 31), `apps/app/test/Placement.test.tsx`, `apps/app/test/phrases.test.ts`

**Interfaces:**
- Consumes: Task 5·6의 id와 `safetyNote`, 지난 작업의 안전 안내 상자(늘 보임)
- 사이드 플랭크 촬영 안내는 정면(가슴이 카메라 쪽), 나머지 새 운동은 측면.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `'노르딕 컬은 다시 보지 않기를 눌러도 안전 안내가 보인다'`, 행잉 니 레이즈·인버티드 로우도 같은 테스트
  - `'카프 레이즈에는 안전 안내 상자가 없다'`
  - `'프리처 컬은 limbOf가 팔이'`
  - 개수 31, 순서는 Global Constraints 표.
- [ ] **Step 2: 실패를 확인하고 구현한다.**
- [ ] **Step 3: 통과를 확인한다.** 앱·core 테스트와 타입 검사.
- [ ] **Step 4: 커밋한다.** `feat(app): 새 운동 8개 선택·촬영 안내와 안전 안내`

### Task 8: 코치 — 근거·낱말·갈림길·학습 생성기

**Files:**
- Modify: `packages/core/src/coach/evidence.ts`(새 운동 근거, 친업 근거), `packages/core/src/coach/vocab.ts`(새 운동 낱말, 방식 이름 매칭), `packages/core/src/coach/synth.ts`(`WEIGHT_RANGES`), `packages/core/src/coach/template.ts`(필요 시), `ml/llm_coach/vocab.json`(export-vocab), `ml/llm_coach/teacher_prompt.md`(낱말 목록), `ml/llm_coach/tests/test_checks.py`(개수 31), `packages/core/test/coach/synth.test.ts`(개수)
- Test: `evidenceByCheck.test.ts`, `templateAllSpecs.test.ts`, `otherExercise.test.ts`, `synth.test.ts`, `coachRoute.test.ts`

**Interfaces:**
- Consumes: Task 2의 `coachUsesLlm(ex, eq, variant)`, Task 5·6의 항목 id
- 근거 문장(설계 6절): 노르딕 컬은 무릎 굽힘 근육, 카프 레이즈는 무릎 편 채 끝까지 내림, 행잉 레이즈는 무릎 굽혀도 허리 부담 안 줄어듦, 친업이 쉽다고 어깨에 편한 것 아님. "근육을 키운다는 연구가 있다"는 노르딕 컬·카프 레이즈·인클라인 덤벨 프레스·프리처 컬에만. 인버티드 로우·사이드 플랭크·행잉 니 레이즈는 근육이 일하는 정도 또는 원리 문장.
- `WEIGHT_RANGES`: `inclineDumbbellPress.dumbbell {min:12,max:72,step:4}`, `preacherCurl.dumbbell {min:4,max:24,step:2}`, `calfRaise.dumbbell {min:8,max:48,step:4}`. 맨몸 전용 새 운동은 넣지 않는다.
- 생성기가 새 운동을 학습 대상으로 넣는 일은 이 작업에서 하지 않는다(`coachUsesLlm` 거르기 그대로).

- [ ] **Step 1: 실패하는 테스트를 쓴다.**
  - `'새 운동 8개는 LLM을 쓰지 않는다'`(coachRoute, 8개 모두 template)
  - `templateAllSpecs`: 새 운동 8개와 인클라인 푸시업·친업의 템플릿 답이 `checkAnswer`를 통과한다.
  - `'근육을 키운다는 연구 문장은 네 운동에만 있다'`(evidence: 인버티드 로우·사이드 플랭크·행잉 니 레이즈 근거에 '키웠' '커졌' 같은 말이 없음)
  - `test_checks.py`: `len(checks.VOCAB) == 31`
- [ ] **Step 2: 실패를 확인하고 구현한다.** `npm run export-vocab -w packages/core`, `git diff --stat ml/llm_coach/vocab.json`은 추가만.
- [ ] **Step 3: 통과를 확인한다.** core·앱 테스트·타입 검사, Python 테스트.
- [ ] **Step 4: 커밋한다.** `feat(coach): 새 운동·방식 근거·낱말, 학습 전 템플릿 갈림길, 무게 범위`

---

## 자체 점검 메모

- 설계 4.1 → Task 1, 5, 6, 7 / 4.2 → Task 1, 2 / 5절 → Task 2, 3, 4 / 6절 → Task 3, 8 / 7절 → Task 4, 7 / 8절 → Task 1 / 10절 → Task 2, 3, 6 테스트.
- 이름 일관성: `variantsOf`, `resolveVariant`, `exerciseDefFor`, `setVariant`, `byVariant`, `specFor(ex, eq?, variant?)`를 모든 작업에서 같은 이름으로 썼다.
