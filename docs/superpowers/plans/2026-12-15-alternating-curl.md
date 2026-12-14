# 번갈아 컬 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 덤벨 컬과 해머 컬에 방식 '번갈아'(`alternating`)를 더한다. 이 방식은 한 세트 안에서 두 팔을 번갈아 들고, 한 팔 다음 다른 팔이 이어져야 1회로 센다. 세트 뒤 자세 분석은 양팔을 따로 해서 합친다.

**Architecture:**
- 방식은 지난번 인클라인 푸시업·친업과 같은 틀(`exercises/variant.ts`)에 얹는다.
- 반복 세기는 `createTracker`가 번갈아 방식일 때 팔마다 `AdaptiveRepCounter`를 두는 추적기를 낸다. 짝이 맞으면 반복 하나를 낸다.
- 세트 기록에는 짝이 된 팔 반복(`armReps`)을 남긴다. 세트 뒤 분석은 쪽을 정해 줄 수 있게 고친 엔진으로 팔마다 계산해 합친다.

**Tech Stack:** TypeScript, React(Capacitor 앱), Vitest, tsx 스크립트, Python(`ml/llm_coach` 테스트만)

**Spec:** `docs/superpowers/specs/2026-12-15-alternating-curl-design.md`

## Global Constraints

**언어**
- 앱 문구는 한국어 다나까체다. 코치 문장에는 논문 이름, 저자, 연도를 쓰지 않는다.

**방식**
- 방식 값: `'alternating'`
- 방식 목록
  - `dumbbellCurl: ['standard', 'alternating']`
  - `hammerCurl: ['standard', 'alternating']`
  - 번갈아는 덤벨 도구일 때만이다. 덤벨 컬의 바벨 도구(바벨 컬)는 `['standard']`뿐이다.
  - 프리처 컬과 그 밖의 운동은 바꾸지 않는다.
- 방식 이름(`exerciseLabel`·학습 이름)
  - 덤벨 컬 번갈아: `'얼터네이트 덤벨 컬'`
  - 해머 컬 번갈아: `'얼터네이트 해머 컬'`
- 루틴 편집 선택칸 이름: `alternating: '번갈아'`

**세기 규칙(사용자 결정, 순서를 지켜야 1회)**
- 기다리는 팔이 없을 때 한 팔의 반복이 끝나면, 그 팔이 기다리는 팔이 된다. 어느 팔이 먼저 해도 된다.
- 다른 팔의 반복이 끝나면 1회를 더하고, 기다리는 팔을 비운다.
- 기다리는 팔과 같은 팔이 또 반복하면 세지 않는다. 기다리는 팔은 그대로 둔다.
- 팔 카운터 설정은 그 운동의 지금 컬 설정(`ADAPTIVE_CFG.dumbbellCurl` / `hammerCurl`)을 그대로 쓴다.
- 팔 신호는 그 팔의 어깨–팔꿈치–손목 world 각도다(`angleOf(f, L_ARM)` / `angleOf(f, R_ARM)`, 보이는지 확인 포함).

**기존 동작을 지키는 규칙**
- 기본 방식 컬은 지금과 똑같이 동작해야 한다. 한쪽씩 하위 세트로 나뉘고, 옆에서 찍고, 판정 항목도 같다.
- 옛 기록은 변환하지 않는다. `variant`가 없으면 기본 방식으로 읽고, `armReps`가 없으면 지금처럼 분석한다.
- `npm run export-vocab -w packages/core` 뒤 `ml/llm_coach/vocab.json`은 바뀌지 않거나, 새 이름 두 개만 추가돼야 한다.

**판정(번갈아 방식, 모두 provisional)**
- 보기: `front`. 기본 보기도 `front`다.
- 항목: `bottomExtension`, `topFlexion`, `torsoSwing`, `descent`, `fatigue`
  - `upperArmDrift`는 뺀다.
  - `bottomExtension`은 강도를 `guide`로 낮춘다. 정면 2D에서 기준값을 확인한 연구가 없기 때문이다.
- 문턱값은 기본 방식 값을 그대로 쓴다.

**앱 문구**
- 번갈아 방식 촬영·시작 안내: `'정면에서 양팔이 다 보이게 서십시오. 한 팔씩 번갈아 드십시오'`
- 쪽 전환 안내는 없다.

**테스트 실행**
- 이 PC에서는 `npx vitest run --maxWorkers=3`로 돌린다. 기본 병렬로 돌리면 CLI 테스트가 부하로 시간 초과될 때가 있다.

## Review Focus

1. **세트 중 반복 되돌리기(일시정지·다시 시작 포함):** 되돌린 반복이 `reps`에서 빠지면 그 짝의 팔 반복도 `armReps`에서 빠져야 한다. 이 조건은 `count === reps.length === armReps.length / 2`다. → Task 2 테스트
2. **세트가 짝 없이 끝남(마지막 한 팔만 하고 끝냄):** 횟수에 넣지 않는다. `armReps`에도 남기지 않는다. → Task 2 테스트
3. **한 팔이 세트 내내 안 보임(정면에서 몸에 가림):** 0회로 셀 뿐 오류가 나지 않는다. 진단은 `notVisible`이다. → Task 2 테스트
4. **방식 없는 옛 컬 기록과 기본 방식 루틴:** 지금처럼 왼쪽·오른쪽 하위 세트로 펼친다. 세트 이름도 '1세트 왼쪽'처럼 지금 그대로다. → Task 1·Task 4 테스트
5. **`armReps`는 있는데 영상 프레임에 한쪽 팔 점수가 낮음:** 그 팔 항목은 건너뜀(skipped)으로 두고 다른 팔 값으로 판정한다. 세트 전체가 실패하지 않는다. → Task 3 테스트

---

### Task 1: 방식 모델과 한쪽 판단, 이름·학습 이름

**Files:**
- Modify: `packages/core/src/exercises/variant.ts` (`Variant`, `VARIANTS`, `VARIANT_LABELS`)
- Modify: `packages/core/src/exercises/equipment.ts:130` (`isUnilateral`)
- Modify: `packages/core/src/session/routineRunner.ts:378-381` (`unilateral(i)`가 방식을 넘김)
- Modify: `packages/core/test/coach/templateAllSpecs.test.ts:63` (방식 넘기기)
- Modify: `ml/llm_coach/vocab.json` (export-vocab 결과, 추가만)
- Test: `packages/core/test/variant.test.ts`, `packages/core/test/equipment.test.ts`, `packages/core/test/routineRunner*.test.ts` 중 한쪽 운동 펼치기를 시험하는 파일

**Interfaces:**
- Produces
  - `type Variant = 'standard' | 'incline' | 'overhand' | 'chinup' | 'alternating'`
  - `variantsOf(ex: ExerciseId, eq?: Equipment): readonly Variant[]`
    - `eq`가 `'barbell'`이면 덤벨 컬은 `['standard']`다.
    - `eq`를 주지 않으면 지금처럼 운동의 전체 목록이다.
  - `resolveVariant(ex: ExerciseId, v: string | undefined, eq?: Equipment): Variant`: `variantsOf(ex, eq)` 기준으로 해석한다. 바벨인데 저장된 값이 번갈아면 기본 방식이다.
  - `isUnilateral(ex: ExerciseId, eq: Equipment, variant?: Variant): boolean`: 번갈아 방식이면 false, 그 밖에는 지금과 같다.
  - `exerciseLabel('dumbbellCurl', 'dumbbell', 'alternating') === '얼터네이트 덤벨 컬'`

- [ ] **Step 1: 실패하는 테스트 쓰기**

```ts
// variant.test.ts
it('덤벨 컬·해머 컬은 기본과 번갈아 방식을 가진다', () => {
  expect(variantsOf('dumbbellCurl')).toEqual(['standard', 'alternating']);
  expect(variantsOf('hammerCurl')).toEqual(['standard', 'alternating']);
  expect(variantsOf('preacherCurl')).toEqual(['standard']);
  expect(resolveVariant('dumbbellCurl', undefined)).toBe('standard');
  expect(resolveVariant('preacherCurl', 'alternating')).toBe('standard');
  expect(variantsOf('dumbbellCurl', 'barbell')).toEqual(['standard']);
  expect(variantsOf('dumbbellCurl', 'dumbbell')).toEqual(['standard', 'alternating']);
  expect(resolveVariant('dumbbellCurl', 'alternating', 'barbell')).toBe('standard');
});
it('번갈아 방식 이름', () => {
  expect(exerciseLabel('dumbbellCurl', 'dumbbell', 'alternating')).toBe('얼터네이트 덤벨 컬');
  expect(exerciseLabel('hammerCurl', 'dumbbell', 'alternating')).toBe('얼터네이트 해머 컬');
  expect(exerciseLabel('dumbbellCurl', 'dumbbell')).toBe('덤벨 컬');
  expect(coachUsesLlm('dumbbellCurl', 'dumbbell', 'alternating')).toBe(false);
  expect(coachUsesLlm('dumbbellCurl', 'dumbbell')).toBe(true);
});
// equipment.test.ts
it('번갈아 방식은 한쪽 운동이 아니다', () => {
  expect(isUnilateral('dumbbellCurl', 'dumbbell', 'alternating')).toBe(false);
  expect(isUnilateral('hammerCurl', 'dumbbell', 'alternating')).toBe(false);
  expect(isUnilateral('dumbbellCurl', 'dumbbell', 'standard')).toBe(true);
  expect(isUnilateral('dumbbellCurl', 'dumbbell')).toBe(true);
});
```

routineRunner 테스트를 하나 더한다. 이름은 `'번갈아 컬은 하위 세트로 펼치지 않는다'`다.
- 3세트짜리 `{ exercise: 'dumbbellCurl', variant: 'alternating' }` 루틴은 세트 3개로 진행하고 `side`가 없다.
- 같은 루틴에서 `variant`를 빼면 하위 세트 6개다.

- [ ] **Step 2: 실패 확인**

Run: `cd packages/core && npx vitest run test/variant.test.ts test/equipment.test.ts --maxWorkers=3`
Expected: FAIL(`variantsOf('dumbbellCurl')`가 `['standard']`)

- [ ] **Step 3: 구현**
  - `variant.ts`의 목록과 이름표에 위 값을 넣는다.
  - `isUnilateral`은 `variant === 'alternating'`이면 false를 낸다.
    - 방식 해석은 부르는 쪽 책임이다. routineRunner는 해석한 도구를 넘겨 `resolveVariant(ex.exercise, ex.variant, eq)`로 읽는다. SetRunner에 넘기는 방식도 이 값이다.
    - `resolveVariant`를 부르는 다른 곳(summarize, coach 입구, 앱 `variantOf`, `setVariant`)도 도구를 알 수 있으면 넘긴다.
  - `templateAllSpecs.test.ts`도 방식을 넘기게 고친다.
    - 이 테스트가 방식별로 돈다면 번갈아 방식은 하위 세트 없는 모양을 기대해야 한다.

- [ ] **Step 4: 낱말 내보내기**

Run: `npm run export-vocab -w packages/core && git diff --stat ml/llm_coach/vocab.json`
Expected: 바뀌지 않거나 새 이름 두 개만 추가된다. 기존 줄은 지워지지 않는다.

- [ ] **Step 5: 통과 확인**

Run: `cd packages/core && npx vitest run --maxWorkers=3 && npm run typecheck`
Expected: 모두 통과, 타입 오류 없음

- [ ] **Step 6: 커밋**

`feat(core): 덤벨 컬·해머 컬 번갈아 방식과 한쪽 판단`

---

### Task 2: 번갈아 반복 세기와 세트 기록

**Files:**
- Create: `packages/core/src/counter/alternatingPairer.ts` (짝짓기 규칙만, 순수)
- Modify: `packages/core/src/exercises/runner.ts` (`createTracker`가 번갈아 방식이면 팔 둘 추적기)
- Modify: `packages/core/src/exercises/definitions.ts` (팔별 신호 `armAngleOf(f, side)`를 내보내거나 runner에서 쓸 수 있게 함)
- Modify: `packages/core/src/session/model.ts` (`ArmRepTiming`, `SetResult.armReps?`)
- Modify: `packages/core/src/session/setRunner.ts` (`armReps` 기록, 되돌리기·복사 경로 포함, 482행 복사)
- Modify: `packages/core/src/index.ts` (새 타입 내보내기)
- Test: `packages/core/test/alternatingPairer.test.ts`, `packages/core/test/alternatingTracker.test.ts`, `packages/core/test/setRunner*.test.ts`의 번갈아 경우

**Interfaces:**
- Consumes: Task 1의 `Variant`의 `'alternating'`
- Produces
  - `type ArmRepTiming = RepTiming & { side: SetSide }`
    - `index`는 그 팔의 몇 번째 짝인지(1부터)다. 짝 번호와 같다.
  - `SetResult.armReps?: ArmRepTiming[]`
    - 번갈아 세트에만 있다.
    - 짝이 된 팔 반복만 담고, 시각순이다. 길이는 `count × 2`다.
  - `class AlternatingPairer { push(side: SetSide, ev: RepEvent): { pair: RepEvent; first: { side: SetSide; ev: RepEvent }; second: { side: SetSide; ev: RepEvent } } | null; reset(): void }`
  - `RepTrackerState.lastArmPair?: { first: { side: SetSide; rep: RepEvent }; second: { side: SetSide; rep: RepEvent } } | null`
    - 번갈아 추적기만 채운다. 바뀌면 `lastRep`과 같은 때에 바뀐다.
  - 짝 반복 `pair`의 값
    - `startT`는 첫 팔의 `startT`
    - `turnT`, `endT`, `valley`, `valleyT`, `outMs`, `backMs`는 둘째 팔 값
    - `index`는 짝 번호(1부터)

- [ ] **Step 1: 짝짓기 실패 테스트**

```ts
// alternatingPairer.test.ts (ev(i)는 startT=i*1000, endT=i*1000+800인 가짜 RepEvent)
it('오른팔·왼팔을 번갈아 6번씩 하면 6회', () => { /* R,L × 6 → pair 6개, index 1..6 */ });
it('왼팔로 시작해도 센다', () => { /* L,R → pair 1개, first.side 'left' */ });
it('같은 팔을 연달아 하면 두 번째는 세지 않는다', () => { /* R,R,L → pair 1개, first.ev는 첫 R */ });
it('한 번 놓쳐도 다음 짝에서 맞춰진다', () => { /* R,(L 놓침),R,L → pair 1개 */ });
it('짝 반복 시각은 첫 팔 시작부터 둘째 팔 끝', () => { /* pair.startT === first.startT, pair.endT === second.endT */ });
```

- [ ] **Step 2: 실패 확인**

Run: `cd packages/core && npx vitest run test/alternatingPairer.test.ts --maxWorkers=3`
Expected: FAIL(모듈 없음)

- [ ] **Step 3: `AlternatingPairer` 구현** (`counter/alternatingPairer.ts`)

- [ ] **Step 4: 추적기 실패 테스트** (`alternatingTracker.test.ts`)
  - 합성 프레임으로 시험한다. 두 팔의 world 각도를 170°↔50°로 번갈아 움직이고, 몸은 똑바로 선다.
  - `replay('dumbbellCurl', frames, 'alternating')`
    - 오른팔 3번과 왼팔 3번을 번갈아 하면 `count === 3`
    - 오른팔만 3번 하면 `count === 0`
    - 마지막에 오른팔만 한 번 더 하고 끝나면 `count`는 그대로다.
    - 왼팔 점이 세트 내내 안 보이면(visibility 0) `count === 0`이고 `diagnosis === 'notVisible'`이다. 예외는 나지 않는다.
  - 회귀 확인: `replay('dumbbellCurl', 같은 프레임)`(방식 없음)는 지금처럼 한쪽 팔만 본다.
    - 기존 컬 replay 테스트 결과가 바뀌지 않아야 한다.

- [ ] **Step 5: 추적기 구현** (`runner.ts`)
  - `def.id`가 덤벨 컬이나 해머 컬이고 `variant === 'alternating'`이면, 팔마다 `Ema`와 `AdaptiveRepCounter`를 하나씩 두고 각 팔의 world 각도를 넣는다.
  - 보정 중 `ready`는 그 운동 정의의 `ready`를 쓴다.
  - 팔 반복이 끝날 때마다 `AlternatingPairer.push`를 부른다. 짝이 나오면 `count`, `lastRep`, `lastArmPair`를 바꾼다.
  - 상태를 합치는 규칙(이 값으로 테스트를 고정한다)
    - `phase`
      - 한 팔이라도 `'calibrating'`이면 `'calibrating'`
      - 아니면 한 팔이라도 `'out'`이나 `'turned'`이면 그 값(`'turned'`가 우선)
      - 아니면 두 팔이 모두 `'paused'`면 `'paused'`
      - 그 밖에는 `'rest'`
    - `diagnosis`
      - 한 팔이라도 신호가 null이면 `'notVisible'`
      - 아니면 보정 중 준비 자세가 아니면 `'notReady'`
      - 아니면 한 팔이라도 기본값으로 보정됐으면 `'calibratedByDefault'`
      - 그 밖에는 `'ok'`
    - `baseline`: 두 팔이 모두 보정을 마쳤으면 두 기준값 중 작은 값, 아니면 null

- [ ] **Step 6: 세트 기록 실패 테스트** (setRunner)
  - 번갈아 세트를 끝내면 `count === reps.length`, `armReps.length === count * 2`다.
  - `armReps`는 시각순이고, 짝마다 `side`가 서로 다르다.
  - 기본 방식 세트에는 `armReps`가 없다(`undefined`).
  - Review Focus 1: setRunner에 반복을 되돌리는 경로가 있으면(일시정지 뒤 추적기를 다시 만드는 경로 포함, 246행·447행), 그 경로를 거친 뒤에도 위 길이 관계가 지켜진다.

- [ ] **Step 7: `setRunner` 구현**
  - `lastArmPair`가 바뀔 때 두 팔 반복을 `ArmRepTiming`으로 바꿔 쌓는다. 바꾸는 방식은 `reps`와 같다(`bottomT = valleyT`, `bottomSignal = valley`).
  - `reps`를 비우거나 되돌리는 곳에서는 `armReps`도 똑같이 처리한다.
  - 결과에는 번갈아 세트일 때만 `armReps`를 넣는다. 482행의 복사 경로도 `armReps`를 깊게 복사한다.

- [ ] **Step 8: 통과 확인**

Run: `cd packages/core && npx vitest run --maxWorkers=3 && npm run typecheck`
Expected: 모두 통과

- [ ] **Step 9: 커밋**

`feat(core): 번갈아 컬 반복 세기(순서를 지켜야 1회)와 팔 반복 기록`

---

### Task 3: 번갈아 세트 뒤 자세 분석

**Files:**
- Modify: `packages/core/src/form/spec.ts` (`SpecDiff`에 `views?`·`defaultView?`, `applyDiff`·`validateSpec` 반영)
- Modify: `packages/core/src/form/specs/curl.ts` (`byVariant.alternating`)
- Modify: `packages/core/src/form/specs/common.ts:54` (`signalTrace(signal, frames, side?)`)
- Modify: `packages/core/src/form/refine.ts:35` (`refineRepTimings(spec, frames, reps, side?)`)
- Modify: `packages/core/src/form/engine.ts:128` (`computeRepItems(spec, view, frames, reps, side?)`)
- Create: `packages/core/src/form/alternating.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/alternatingForm.test.ts`, 기존 curl spec 테스트(회귀)

**Interfaces:**
- Consumes: Task 2의 `ArmRepTiming`
- Produces
  - `type SpecDiff = { checks?: string[]; labels?: Record<string, string>; tiers?: Record<string, Tier>; views?: { view: View; checks: string[] }[]; defaultView?: View }`
    - `views`를 주면 그 목록으로 바꾼 뒤 `checks`로 거른다.
  - `computeRepItems(spec, view, frames, reps, side?: Side): RepItem[]`
    - `side`를 주면 `nearSide` 대신 그 쪽을 쓴다.
    - `refineRepTimings`와 `signalTrace`도 같은 뜻의 `side?`를 받는다.
  - `analyzeAlternatingSet(spec: ExerciseSpec, view: View, frames: KpFrame[], armReps: ArmRepTiming[], pairReps: RepTiming[]): { items: RepItem[]; judgement: SetJudgement }`
  - 쪽 번호: `'left'` → `0`, `'right'` → `1` (`geometry.ts`의 `JOINT_NAMES` 순서)

- [ ] **Step 1: 실패하는 테스트 쓰기** (`alternatingForm.test.ts`)

```ts
it('번갈아 컬 판정 설정은 정면, 위팔 움직임 없음, 덜 폄은 안내', () => {
  registerBuiltinSpecs();
  const s = specFor('dumbbellCurl', 'dumbbell', 'alternating')!;
  expect(s.defaultView).toBe('front');
  expect(s.views.map((v) => v.view)).toEqual(['front']);
  expect(s.checks.map((c) => c.id)).toEqual(['bottomExtension', 'topFlexion', 'torsoSwing', 'descent', 'fatigue']);
  expect(s.checks.find((c) => c.id === 'bottomExtension')!.tier).toBe('guide');
  expect(validateSpec(specFor('hammerCurl', 'dumbbell', 'alternating')!)).toEqual([]);
});
it('기본 방식 컬 판정 설정은 그대로', () => {
  const s = specFor('dumbbellCurl', 'dumbbell')!;
  expect(s.defaultView).toBe('side');
  expect(s.checks.map((c) => c.id)).toContain('upperArmDrift');
});
```

분석 테스트는 합성 Halpe 프레임으로 짠다. 두 팔이 번갈아 굽는 프레임이다.
- 짝 3개에서 오른팔만 2번째 짝에서 덜 편다(아래 각도 140°).
  - `analyzeAlternatingSet` 결과에서 `bottomExtension`의 `hitIndexes`가 `[2]`다.
  - `items.length === 3`, `judged === 3`이다.
- Review Focus 5: 왼팔 점수를 모든 프레임에서 `MIN_SCORE` 아래로 둔다.
  - 예외가 나지 않는다.
  - 오른팔 값으로 판정한다. `judged`는 3이고, 걸리는 짝은 `[2]` 그대로다.

- [ ] **Step 2: 실패 확인**

Run: `cd packages/core && npx vitest run test/alternatingForm.test.ts --maxWorkers=3`
Expected: FAIL

- [ ] **Step 3: 구현**
  - **설정:** `SpecDiff`에 `views`와 `defaultView`를 더하고, `curl.ts`의 `makeCurlSpec`에 `byVariant.alternating`을 단다. 값은 Global Constraints대로다.
  - **쪽 지정:** `side?`를 끝까지 전달한다. 주지 않으면 지금과 같다.
  - **`analyzeAlternatingSet`**
    1. 쪽마다 `armReps`를 거르고 `refineRepTimings(spec, frames, armRepsOfSide, side)`로 다듬는다.
    2. `computeRepItems(spec, view, frames, refined, side)`로 계산한다.
    3. 짝 번호(`index`)마다 두 팔 항목을 하나로 합친다.
       - 두 값 중 더 나쁜 쪽을 쓴다. 그 항목의 `op`이 `lt`/`lte`면 작은 값, `gt`/`gte`면 큰 값이다.
       - 한쪽만 값이 있으면 그 값을 쓴다.
       - 둘 다 없으면 왼쪽의 skipped 이유를 쓴다.
       - `op`이 null인 info 항목은 평균이다.
       - `bottomT`는 짝 반복(`pairReps`)의 `bottomT`다.
    4. `judgeSet(spec, view, merged, frames, pairReps)`로 판정한다.
  - **커스텀 항목:** `computeCustom`에 쪽을 넘기는 길은 만들지 않는다. 번갈아 방식에 남는 커스텀은 `torsoSwing`뿐이고, 이 값은 쪽과 상관없다.

- [ ] **Step 4: 통과 확인**

Run: `cd packages/core && npx vitest run --maxWorkers=3 && npm run typecheck`
Expected: 모두 통과. 기존 curl·engine·refine 테스트가 바뀌지 않는다.

- [ ] **Step 5: 커밋**

`feat(form): 번갈아 컬 정면 판정과 팔마다 분석해 합치기`

---

### Task 4: 앱(방식 칸, 세트 이름, 안내, 분석 연결)

**Files:**
- Modify: `apps/app/src/screens/RoutineEdit.tsx:34` (`VARIANT_NAMES`에 `alternating: '번갈아'`)
- Modify: `apps/app/src/domain/format.ts:35-45` (`isUnilateralItem`, 세트 이름이 방식을 따름)
- Modify: `apps/app/src/domain/phrases.ts` (`exerciseStart`·`nextUp`에서 번갈아 안내)
- Modify: 운동별 촬영 안내가 있는 곳(행잉 니 레이즈 "옆에서 철봉부터 발끝까지 보이게 두십시오"가 있는 파일, Placement 쪽)
- Modify: `apps/app/src/form/analysisQueue.ts:267-274` (`armReps`가 있으면 `analyzeAlternatingSet`)
- Modify: 세트 기록 저장·복사에서 `reps`를 다루는 곳(`armReps`도 저장되는지 확인, 없으면 더함)
- Test: `apps/app/src/**/format*.test.ts`, `phrases*.test.ts`, `analysisQueue*.test.ts`, `RoutineEdit*.test.tsx`

**Interfaces:**
- Consumes
  - Task 1의 `isUnilateral(ex, eq, variant?)`
  - Task 2의 `SetLog.armReps`
  - Task 3의 `analyzeAlternatingSet`

- [ ] **Step 1: 실패하는 테스트 쓰기**
  - **format**
    - `isUnilateralItem({ exercise: 'dumbbellCurl', variant: 'alternating' })`는 false다.
    - 방식이 없으면 true다.
    - 세트 이름: 번갈아 덤벨 컬은 `setIndex` 1에서 `'2세트'`다.
    - 기본 방식은 지금 테스트 그대로다(Review Focus 4).
  - **phrases**
    - 번갈아 덤벨 컬 3세트의 `exerciseStart`는 `'얼터네이트 덤벨 컬, 3세트. 정면에서 양팔이 다 보이게 서십시오. 한 팔씩 번갈아 드십시오'`다.
    - `nextUp`은 `'다음은 얼터네이트 덤벨 컬 2세트, …'`이고, 쪽 말이 없다.
  - **RoutineEdit**
    - 덤벨 컬을 고르면 방식 칸에 '기본'과 '번갈아'가 보인다.
    - 번갈아로 바꿔도 무게가 남는다.
    - 프리처 컬과 바벨 컬(도구 바벨)에는 방식 칸이 없다. 방식 칸은 `variantsOf(ex, eq)`의 길이로 보인다.
    - 번갈아를 고른 뒤 도구를 바벨로 바꾸면 방식은 기본으로 저장된다(기본은 저장하지 않는 지금 규칙).
  - **analysisQueue**: `armReps`가 있는 번갈아 세트 기록은 `analyzeAlternatingSet` 결과(`view 'front'`)로 저장된다. `armReps`가 없으면 지금 경로를 탄다.

- [ ] **Step 2: 실패 확인**

Run: `cd apps/app && npx vitest run --maxWorkers=3`
Expected: 새 테스트 FAIL

- [ ] **Step 3: 구현**
  - `variantOf(item)`과 `setVariant(log)`는 도구를 넘겨 `resolveVariant`를 부른다. 그래서 바벨인데 번갈아가 저장된 기록은 기본 방식으로 읽힌다. 이 규칙을 테스트로 고정한다.

- [ ] **Step 4: 통과 확인**

Run: `cd apps/app && npx vitest run --maxWorkers=3 && npm run typecheck`
Then: `cd packages/core && npx vitest run --maxWorkers=3`
Expected: 모두 통과

- [ ] **Step 5: 커밋**

`feat(app): 번갈아 컬 방식 칸·세트 이름·정면 안내와 팔마다 자세 분석`
