### Task 2: 대상(운동 × 도구 × 방식) 단위 입력 생성과 평가 세트 C 고르기

**Files:**
- Modify: `packages/core/src/coach/synth.ts`, `packages/core/scripts/coach-inputs.ts`, `packages/core/src/index.ts`(내보내기)
- Test: `packages/core/test/coach/synthTargets.test.ts`(새로)

**Interfaces**
- Produces (synth.ts):
  - `export type CoachTarget = { exercise: ExerciseId; equipment: Equipment; variant: Variant }`
  - `export function targetKey(t: CoachTarget): string` → `"{exercise}/{equipment}/{variant}"`
  - `export function coachTargets(which: 'trained' | 'untrained' | 'all'): CoachTarget[]`
    - `all`: `Object.keys(EXERCISES)` × `equipmentsOf(ex)` × `variantsOf(ex, eq)`. 순서는 그 순서 그대로다.
    - `trained`/`untrained`: `coachUsesLlm(ex, eq, variant)`가 true/false인 것
  - `MakeInputsOptions.targets?: { target: CoachTarget; n: number }[]`
    - 주면 `specs`·`total`·`perExercise`를 무시하고 대상마다 n개를 만든다.
    - 없으면 지금 길(기존 테스트와 같은 결과)이다.
  - `InputRow.target?: string` (대상 모드에서만, `targetKey`)
  - `export function pickEvalCasesC(rows: InputRow[], n: number, avoid: Set<string>): InputRow[]`
    - 결론을 돌아가며 고르고, 한 대상은 한 번만 쓴다.
    - `factsKey`가 `avoid`에 있으면 건너뛴다.
    - 같은 입력이면 같은 결과다.
- **대상 모드의 요약 만들기(앱 `apps/app/src/coach/summarize.ts`와 같은 모양)**
  - spec은 `specFor(ex, eq, variant)`(항목 거르기·이름 바꾸기 포함)
  - `label = coachExerciseLabel(ex, eq, variant)`, 요약에 `equipment: eq`, `variant: variant`를 넣는다.
  - 한쪽 여부는 `isUnilateral(ex, eq, variant)`다. 얼터네이트는 한쪽이 아니라 일반 세트 모양이다.
  - 무게는 `weightRange(ex, eq)`다. `eq === 'bodyweight'`면 무게가 없다. `optional`은 무시하고 범위가 있으면 늘 무게를 든다. 대상이 이름을 정하므로 "무게 없으면 맨몸 스쿼트" 같은 바꾸기가 없다.
  - 무게에 따라 되는 결론(`feasibleKinds`, `weights`)도 대상의 범위를 쓴다.
  - 분포는 `dists[exercise]`다. 없으면 지금처럼 합성한다.
  - 오늘·지난번은 같은 대상이다.
- **스크립트 인자(coach-inputs.ts)**
  - `--targets untrained|trained` (대상 모드)
  - `--per-target <n>` (기본 85)
  - `--counts <json 파일>`: `{ "<targetKey>": n }`이면 그 수를 쓴다. `--per-target`보다 앞선다.
  - `--exclude-inputs <파일들…>`: 그 jsonl들의 `facts`로 `factsKey` 겹침을 막는다.
  - `--pairs`: `pairs.jsonl`에 `{ id, today, last }`를 쓴다(다음 재확인을 정확히 하기 위해).
  - `--eval-per-target <n>` (기본 10): 평가 입력
  - `--eval-cases-c <파일>`: 평가 입력에서 `pickEvalCasesC(…, 20, A·B의 factsKey)`로 골라 `toEvalCase` 형식으로 쓴다.
  - `--targets`가 없으면 지금 동작 그대로다.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`synthTargets.test.ts`)
  - `untrained_is_28`: `coachTargets('untrained').length === 28`, `coachTargets('trained').length === 18`, `all`은 46
  - `untrained_membership`: `dumbbellCurl/dumbbell/alternating`, `hammerCurl/dumbbell/alternating`, `pushup/bodyweight/incline`, `pullup/bodyweight/chinup`, `squat/dumbbell/standard`, `sidePlank/bodyweight/standard`이 들어 있다. `dumbbellCurl/dumbbell/standard`가 없다. `dumbbellCurl/barbell/alternating`이 없다(Review Focus 1).
  - `target_pairs_same_target`: 대상 모드로 대상마다 20개를 만들고 `--pairs` 쌍을 보면, `today.equipment === last.equipment`, `today.variant === last.variant`, `today.label === coachExerciseLabel(...)`다. 무게 결론(`weightUp*`, `weightDown*`)이 나오는 대상에서 무게가 둘 다 있다(Review Focus 2).
  - `target_counts`: `{target: 고블릿, n: 85}` 하나로 만들면 85줄이다. `target`이 `squat/dumbbell/standard`다. `facts.운동 === '고블릿 스쿼트'`다.
  - `alternating_not_sided`: 얼터네이트 덤벨 컬 쌍에 `sides`가 없다. 원암 덤벨 로우 쌍에는 `sides`가 있다.
  - `bodyweight_no_weight`: 인클라인 푸시업·친업·사이드 플랭크 쌍은 `weightKg === null`이다.
  - `untrained_template_passes_check`: 새 대상 28개 각각 결론 종류마다 하나씩 만든 입력에서 `checkAnswer(facts, renderTemplate(facts)).ok === true`다. 실패하면 대상·결론·사유를 메시지에 넣는다(Review Focus 3).
  - `legacy_path_unchanged`: `targets` 없이 부른 `makeInputs`가 기존 `synth.test.ts`의 고정 기대값과 같다(기존 테스트가 이미 있으면 그것으로 갈음한다).
  - `pickC_distinct_targets`: 대상 28개 × 10개 평가 입력에서 20개를 고르면 대상이 겹치지 않는다. `avoid`의 열쇠는 하나도 없다. 결론 종류가 6가지 이상이다.
- [ ] **Step 2: 실패 확인** `npx vitest run test/coach/synthTargets.test.ts` → FAIL(함수 없음)
- [ ] **Step 3: synth.ts 구현.** 위 인터페이스를 따른다. 지금 길(`specs`)의 결과는 바꾸지 않는다.
- [ ] **Step 4: 통과 확인** 같은 명령 → PASS
  - `untrained_template_passes_check`가 실패하면 원인이 생성기인지, 근거·낱말(core)인지 가른다.
  - 낱말·근거를 고쳐야 하면 `vocab.ts`·`evidence.ts`에서 최소로 고친다. 근거 문장은 `docs/reports/운동별 근성장 수행 방법 종합.md`에 있는 내용만 쓴다.
  - 고쳤으면 `npm run export-vocab -w packages/core`로 `ml/llm_coach/vocab.json`을 다시 쓴다.
- [ ] **Step 5: 스크립트 인자 더하기.**
  - 시험 실행: `npx tsx scripts/coach-inputs.ts --review D:/work-out-mate-data/ml-data/review --out <scratchpad>/v3try --targets untrained --per-target 5 --pairs --eval-per-target 2`
  - Expected: `train_inputs.jsonl` 140줄, `pairs.jsonl` 140줄, `counts.json`에 대상별 개수가 있다.
- [ ] **Step 6: 전체 확인** core vitest·typecheck, Python pytest → 통과
- [ ] **Step 7: 커밋** `feat(coach): 운동·도구·방식 대상 단위 학습 입력 생성과 평가 세트 C 고르기`

---

