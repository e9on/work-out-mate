# 세트별 무게와 ±5 버튼 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 루틴의 운동 한 줄에서 세트마다 무게를 정하고(±5 버튼), 운동 중 쉬는 시간 화면에서 다음 세트 무게를 보고 ±5로 바꾸며, 기록과 코치가 세트별 무게를 쓰게 한다.

**Architecture:** 저장 모양은 `RoutineExercise.setWeightsKg?: number[]`를 더하고, 세트 무게 해석은 core의 `routineSetWeightKg` 한 곳에서 한다. 앱 엔진은 운동 중에 바꾼 무게를 세트별로 들고 있다가 세트 기록에 넣고, 쉬는 시간 화면에 `nextWeightKg`로 보낸다. 코치 요약은 운동 무게를 최빈값 대신 최댓값으로 모은다.

**Tech Stack:** TypeScript, React, Vitest, npm workspaces(`packages/core`, `apps/app`)

**Spec:** `docs/superpowers/specs/2026-12-19-set-weights-design.md`

## Global Constraints

- 모든 도구에서 버튼 단위는 ±5kg이다. 덤벨 2.5kg 단위는 만들지 않는다.
- 무게 범위와 단위는 지금 규칙 그대로: 0~500, 0.5kg 단위(`isValidWeightKg`), 오류 문구 `WEIGHT_ERROR`. 0은 "무게 없음"이고 저장하지 않는다(`normalizeWeightKg`).
- -5 버튼은 0 아래로 내려가지 않는다. +5 버튼은 500 위로 올라가지 않는다.
- 옛 루틴(`setWeightsKg` 없음)은 그대로 읽힌다: 모든 세트가 `weightKg`다.
- 모든 칸이 같으면 `setWeightsKg`를 저장하지 않고 `weightKg` 하나만 저장한다. 목록을 저장할 때 `weightKg`는 첫 세트 무게다(첫 세트가 0이면 `weightKg`를 두지 않는다).
- 세트 수를 늘리면 새 칸은 마지막 세트 무게로 채우고, 줄이면 뒤 칸을 지운다.
- 운동 중에 바꾼 무게는 그 세트 하나에만 적용하고 루틴은 바꾸지 않는다.
- 무게 칸이 없는 운동(`showsWeight`가 false: 매달리기·플랭크·맨몸을 고른 운동)은 칸도 버튼도 없고, 쉬는 시간 화면에도 무게를 보이지 않는다.
- 한쪽 운동의 왼쪽·오른쪽 하위 세트는 같은 무게다. 쪽 바꾸기 대기(`rest.switchSide`)에는 ±5를 두지 않는다.
- 코치 요약의 운동 무게는 세트 무게의 최댓값이다.
- 화면 문장은 "다."로 끝낸다. 버튼 글자는 `-5`, `+5`. 버튼의 읽기 이름(aria-label)은 `"<n>번 <s>세트 무게 5kg 빼기"`, `"<n>번 <s>세트 무게 5kg 더하기"`(루틴 편집), `"다음 세트 무게 5kg 빼기"`, `"다음 세트 무게 5kg 더하기"`(쉬는 시간).
- 버전은 기능이라 1.1.0(`apps/app/package.json`과 `package-lock.json`의 `apps/app` 항목 한 줄).
- 시험: 각 폴더에서 `npx vitest run --maxWorkers=3`, `npm run -s typecheck`.

## Review Focus

1. 세트 수를 줄였다 늘리면, 지운 칸의 옛 값이 되살아나지 않고 마지막 남은 세트 무게로 채워져야 한다 → Task 2 시험 `세트를 줄였다 늘리면 마지막 무게로 채운다`.
2. 도구를 바꾸면(바벨 → 덤벨) 지금처럼 무게가 모두 지워져야 한다(바벨 60과 덤벨 60은 뜻이 다르다) → Task 2 시험 `도구를 바꾸면 세트 무게를 모두 지운다`.
3. 쉬는 시간에 ±5를 누른 뒤 "바로 시작"으로 쉬는 시간을 건너뛰어도, 바꾼 무게가 그 세트 기록에 남아야 한다 → Task 3 시험 `바꾼 무게는 쉬는 시간을 건너뛰어도 그 세트 기록에 남는다`.
4. 다음 세트가 다른 운동이면(벤치 마지막 세트 → 인클라인 첫 세트) 쉬는 시간 화면은 다음 운동의 무게를 보이고, ±5는 그 운동 세트에 적용돼야 한다 → Task 3 시험 `다음 세트가 다른 운동이면 그 운동의 무게를 보인다`.
5. 무게가 0인 세트에서 -5를 눌러도 0에 머물고, 0에서 +5를 누르면 5가 돼야 한다 → Task 3 시험 `0에서 빼면 0에 머물고 더하면 5다`.

---

### Task 1: core 저장 모양과 세트 무게 해석

**Files:**
- Modify: `packages/core/src/session/model.ts` (`RoutineExercise`, 새 함수)
- Modify: `packages/core/src/index.ts` (내보내기, 이미 `model.ts`를 통째로 내보내면 그대로)
- Modify: `apps/app/src/domain/validate.ts` (`validateRoutine`)
- Test: `packages/core/test/routineSetWeight.test.ts` (새 파일), `apps/app/test/validate.test.ts`

**Interfaces:**
- Produces:
  - `RoutineExercise.setWeightsKg?: number[]` — 세트별 무게(kg). 길이는 `sets`. 0은 그 세트 무게 없음.
  - `routineSetWeightKg(re: RoutineExercise, setIndex: number): number | undefined` — `setWeightsKg`가 있고 그 칸이 있으면 그 값을, 없으면 `weightKg`를 `normalizeWeightKg`로 거른 값.
  - `STEP_KG = 5`, `stepWeightKg(kg: number, delta: 1 | -1): number` — 5를 더하거나 빼고 0~500으로 자른다. core `model.ts`에 둔다(앱의 두 화면이 함께 쓴다).

- [ ] **Step 1: 실패하는 시험 쓰기** (`packages/core/test/routineSetWeight.test.ts`)

```ts
const base = { exercise: 'dumbbellBench', sets: 4, target: { kind: 'reps', reps: 6 }, restSec: 60 } as const;
it('목록이 없으면 모든 세트가 weightKg다', () => {
  expect([0, 3].map((i) => routineSetWeightKg({ ...base, weightKg: 23 }, i))).toEqual([23, 23]);
});
it('목록이 있으면 세트마다 그 값이다', () => {
  const re = { ...base, weightKg: 23, setWeightsKg: [23, 33, 33, 23] };
  expect([0, 1, 2, 3].map((i) => routineSetWeightKg(re, i))).toEqual([23, 33, 33, 23]);
});
it('목록의 0은 무게 없음이다', () => {
  expect(routineSetWeightKg({ ...base, setWeightsKg: [0, 20, 20, 20] }, 0)).toBeUndefined();
});
it('목록보다 뒤 세트는 weightKg로 돌아간다', () => {
  expect(routineSetWeightKg({ ...base, weightKg: 23, setWeightsKg: [30] }, 2)).toBe(23);
});
it('stepWeightKg는 5씩, 0~500 안에서 움직인다', () => {
  expect([stepWeightKg(0, -1), stepWeightKg(0, 1), stepWeightKg(32.5, 1), stepWeightKg(498, 1), stepWeightKg(3, -1)]).toEqual([0, 5, 37.5, 500, 0]);
});
```

`apps/app/test/validate.test.ts`에 더한다:

```ts
it('세트별 무게 목록 길이가 세트 수와 다르면 오류다', () => {
  // 세트 3, 목록 2칸 → '1번 …: 세트별 무게 칸 수가 세트 수와 다릅니다.' 한 줄
});
it('세트별 무게 하나라도 범위 밖이면 WEIGHT_ERROR다', () => {
  // setWeightsKg [20, 600, 20] → `${label}: ${WEIGHT_ERROR}` 한 줄
});
```

- [ ] **Step 2: 시험이 실패하는지 확인**

Run: `cd packages/core && npx vitest run test/routineSetWeight.test.ts` — Expected: FAIL(`routineSetWeightKg`가 없음). `cd apps/app && npx vitest run test/validate.test.ts` — Expected: 새 두 시험 FAIL.

- [ ] **Step 3: 구현**

`model.ts`에 `setWeightsKg`, `routineSetWeightKg`, `STEP_KG`, `stepWeightKg`를 둔다. `validateRoutine`에서 목록이 있으면 길이가 `sets`와 다를 때 `${label}: 세트별 무게 칸 수가 세트 수와 다릅니다.`, 칸 하나라도 `!isValidWeightKg`면 `${label}: ${WEIGHT_ERROR}`를 한 번만 넣는다.

- [ ] **Step 4: 시험 통과 확인** — 두 폴더 전체 vitest와 typecheck.

- [ ] **Step 5: 커밋** — `feat(core): 루틴 세트별 무게(setWeightsKg)와 routineSetWeightKg·stepWeightKg`

---

### Task 2: 루틴 편집의 세트별 무게 칸과 ±5

**Files:**
- Modify: `apps/app/src/domain/routineRows.ts` (`Row`, `newRow`, `toRows`, `changeExercise`, `changeEquipment`, `rowsToExercises`, 새 함수)
- Modify: `apps/app/src/screens/RoutineEdit.tsx` (무게 칸 부분, 219~233줄 근처)
- Test: `apps/app/test/routineRows.test.ts`, `apps/app/test/RoutineEdit.test.tsx`

**Interfaces:**
- Consumes: Task 1의 `setWeightsKg`, `routineSetWeightKg`, `stepWeightKg`.
- Produces:
  - `Row.weights: string[]` — 세트별 무게 입력(문자열). `Row.weight`는 없앤다.
  - `withSets(r: Row, sets: string): Row` — 세트 수 입력을 바꾸고 `weights` 길이를 맞춘다. 숫자로 읽을 수 없거나 1~10 밖이면 `weights`는 그대로 둔다. 늘리면 마지막 칸 값으로 채우고(칸이 없으면 `''`), 줄이면 뒤를 지운다.
  - `stepRowWeight(r: Row, setIndex: number, delta: 1 | -1): Row` — 그 칸을 `stepWeightKg`로 바꾼다(빈칸은 0으로 본다). 결과 문자열은 `String(n)`.

- [ ] **Step 1: 실패하는 시험 쓰기** (`routineRows.test.ts`)

```ts
it('옛 루틴은 세트 수만큼 같은 무게 칸이다', () => {
  // weightKg 23, sets 3 → weights ['23','23','23']
});
it('목록이 있는 루틴은 그 값으로 칸을 채운다', () => {
  // setWeightsKg [23,33,33,23] → ['23','33','33','23']
});
it('모두 같으면 weightKg만 저장한다', () => {
  // weights ['33','33'] → { weightKg: 33 }이고 setWeightsKg 키 없음
});
it('다르면 목록과 첫 세트 weightKg를 저장한다', () => {
  // ['23','33','33','23'] → { weightKg: 23, setWeightsKg: [23,33,33,23] }
});
it('빈칸·0 칸은 목록에서 0이다', () => {
  // ['', '20'] → { setWeightsKg: [0, 20] }이고 weightKg 키 없음
});
it('세트를 줄였다 늘리면 마지막 무게로 채운다', () => {
  // weights ['23','33','33','23'] → withSets '2' → ['23','33'] → withSets '4' → ['23','33','33','33']
});
it('도구를 바꾸면 세트 무게를 모두 지운다', () => {
  // changeEquipment(barbell→dumbbell) → weights 모두 ''
});
it('stepRowWeight는 빈칸을 0으로 보고 0~500 안에서 5씩 바꾼다', () => {
  // '' +5 → '5', '0' -5 → '0', '497' +5 → '500'
});
```

`RoutineEdit.test.tsx`: 세트 수 3인 바벨 벤치 줄에서 `"1번 2세트 무게 5kg 더하기"` 버튼을 누르면 2세트 칸만 5 오르고, 저장하면 `setWeightsKg`가 담긴 루틴이 `onSave`로 간다.

- [ ] **Step 2: 실패 확인** — `cd apps/app && npx vitest run test/routineRows.test.ts test/RoutineEdit.test.tsx`

- [ ] **Step 3: 구현**

`rowsToExercises`는 `showsWeight(r)`가 false면 무게를 하나도 저장하지 않는다(지금 규칙 그대로). `changeExercise`가 맨몸 기본 운동으로 바꿀 때, `changeEquipment`가 도구를 바꿀 때 지금 `weight = ''` 하던 것을 `weights` 모든 칸 `''`로 바꾼다. `newRow`의 `weights`는 세트 수(3)만큼 `''`다. 칸 이름은 `${n}번 ${s}세트 ${weightLabel(r)}`(s는 1부터). 세트 수 칸의 `onChange`는 `withSets`를 쓴다. 칸 모양은 지금 `re-step re-step-weight`를 따르고, 칸 왼쪽에 `-5`, 오른쪽에 `+5` 버튼(`btn btn-ghost btn-sm`)을 둔다.

- [ ] **Step 4: 통과 확인** — app 전체 vitest와 typecheck.

- [ ] **Step 5: 커밋** — `feat(app): 루틴 편집에서 세트마다 무게 칸과 ±5 버튼`

---

### Task 3: 운동 엔진의 세트별 무게와 운동 중 바꾸기

**Files:**
- Modify: `apps/app/src/workout/engine.ts` (`EngineView`, `withWeights`, 새 메서드)
- Test: `apps/app/test/engine.test.ts`

**Interfaces:**
- Consumes: Task 1의 `routineSetWeightKg`, `stepWeightKg`.
- Produces:
  - `EngineView.nextWeightKg: number | null` — 쉬는 시간이고(쪽 바꾸기 대기는 아님) 다음 세트 운동에 무게 칸이 있을 때 그 세트의 무게(바꾼 값 우선, 없으면 `routineSetWeightKg`, 둘 다 없으면 0). 그 밖에는 `null`.
  - `WorkoutEngine.adjustNextWeight(delta: 1 | -1): void` — 쉬는 시간이 아니거나 `nextWeightKg`가 `null`이면 아무 일도 없다. 다음 세트(`exerciseIndex`·`setIndex`) 열쇠로 바꾼 값을 저장하고 화면에 알린다.
  - 세트 기록의 `weightKg`는 그 세트의 바꾼 값 → `routineSetWeightKg` 순서로 정한다(0은 저장하지 않음).
- 무게 칸이 있는지는 `showsWeightField`(`apps/app/src/domain/weightField.ts`)를 루틴 운동의 도구로 부른다. 루틴 편집과 같은 규칙이다.

- [ ] **Step 1: 실패하는 시험 쓰기** (`engine.test.ts`, 지금 파일의 가짜 시계·가짜 자세 도우미를 쓴다)

```ts
it('세트별 무게가 세트 기록에 들어간다', () => {
  // setWeightsKg [23,33] 2세트 → 기록 weightKg [23, 33]
});
it('쉬는 시간에 nextWeightKg가 다음 세트 무게다', () => {
  // 1세트 끝 → view().nextWeightKg === 33
});
it('바꾼 무게는 쉬는 시간을 건너뛰어도 그 세트 기록에 남는다', () => {
  // adjustNextWeight(1) 두 번 → nextWeightKg 43 → skipRest → 2세트 끝 → 기록 weightKg 43. 루틴 객체의 setWeightsKg는 [23,33] 그대로
});
it('다음 세트가 다른 운동이면 그 운동의 무게를 보인다', () => {
  // [벤치 1세트 33kg, 인클라인 1세트 20kg] → 벤치 끝 쉬는 시간에 nextWeightKg 20, adjustNextWeight(-1) → 인클라인 기록 15
});
it('0에서 빼면 0에 머물고 더하면 5다', () => {
  // 무게 없는 바벨 세트 다음 → nextWeightKg 0 → -1 → 0 → +1 → 5
});
it('무게 칸이 없는 다음 세트는 nextWeightKg가 null이고 adjustNextWeight는 아무 일도 없다', () => {
  // 다음이 플랭크(hold) 또는 맨몸 고른 스쿼트
});
it('쪽 바꾸기 대기에는 nextWeightKg가 null이다', () => {
  // 한쪽 운동(oneArmRow) 왼쪽 하위 세트 끝 → rest.switchSide → null
});
```

- [ ] **Step 2: 실패 확인** — `cd apps/app && npx vitest run test/engine.test.ts`

- [ ] **Step 3: 구현** — 바꾼 값은 `Map<string, number>`(열쇠 `${exerciseIndex}/${setIndex}`)로 엔진 안에 둔다. 한쪽 운동의 오른쪽 하위 세트도 같은 열쇠라 같은 무게다.

- [ ] **Step 4: 통과 확인** — app 전체 vitest와 typecheck.

- [ ] **Step 5: 커밋** — `feat(app): 운동 중 다음 세트 무게 바꾸기와 세트별 무게 기록`

---

### Task 4: 쉬는 시간 화면에 다음 세트 무게와 ±5

**Files:**
- Modify: `apps/app/src/screens/Rest.tsx` (`RestProps`, "다음" 칸)
- Modify: `apps/app/src/workout/WorkoutFlow.tsx` (136~142줄 `<Rest>`)
- Modify: 쉬는 시간 화면 CSS가 있는 파일(`rest-next` 규칙 옆)
- Test: `apps/app/test/Rest.test.tsx` (새 파일)

**Interfaces:**
- Consumes: Task 3의 `EngineView.nextWeightKg`, `WorkoutEngine.adjustNextWeight`.
- Produces: `RestProps.onAdjustWeight: (delta: 1 | -1) => void`.

- [ ] **Step 1: 실패하는 시험 쓰기** (`Rest.test.tsx`)

```tsx
it('다음 세트 무게를 보이고 ±5 버튼이 onAdjustWeight를 부른다', () => {
  // view.nextWeightKg 33 → '33 kg' 글자, '다음 세트 무게 5kg 더하기' 누르면 onAdjustWeight(1), 빼기면 (-1)
});
it('nextWeightKg가 null이면 무게와 버튼이 없다', () => {});
it('0이면 0 kg을 보이고 빼기 버튼은 누를 수 없다', () => {});
```

- [ ] **Step 2: 실패 확인** — `cd apps/app && npx vitest run test/Rest.test.tsx`

- [ ] **Step 3: 구현** — "다음" 칸 안, 다음 세트 이름 아래에 `[-5] 33 kg [+5]`를 한 줄로 둔다. 숫자는 `num` 글꼴로 크게. 0이면 빼기 버튼 `disabled`, 500이면 더하기 버튼 `disabled`. `WorkoutFlow`는 `onAdjustWeight={(d) => engine.adjustNextWeight(d)}`를 넘긴다.

- [ ] **Step 4: 통과 확인** — app 전체 vitest와 typecheck.

- [ ] **Step 5: 커밋** — `feat(app): 쉬는 시간 화면에 다음 세트 무게와 ±5 버튼`

---

### Task 5: 코치 요약은 가장 무거운 세트, 버전 1.1.0

**Files:**
- Modify: `apps/app/src/coach/summarize.ts` (`weightOf`)
- Modify: `apps/app/package.json`, `package-lock.json`(`apps/app` 항목 version 한 줄)
- Test: `apps/app/test/coachSummarize.test.ts`

**Interfaces:**
- Consumes: 없음(세트 기록의 `weightKg`만 읽는다).

- [ ] **Step 1: 실패하는 시험 쓰기**

```ts
it('세트 무게가 다르면 가장 무거운 값으로 모은다', () => {
  // 세트 weightKg [23, 33, 33, 23, 23] → 요약 weightKg 33 (지금 최빈값이면 23)
});
it('모든 세트가 같으면 그 값이다', () => {
  // [20, 20, 20] → 20
});
```

- [ ] **Step 2: 실패 확인** — `cd apps/app && npx vitest run test/coachSummarize.test.ts`

- [ ] **Step 3: 구현** — `weightOf`를 최댓값으로 바꾸고 이름도 `heaviestWeightOf`로, 주석은 "세트 무게(정규화)의 최댓값(탑세트). 없으면 null". 버전 1.0.x → 1.1.0(두 파일 한 줄씩, npm 명령 쓰지 않음).

- [ ] **Step 4: 전체 확인** — core·app vitest와 typecheck, spike typecheck, `python -m pytest ml/llm_coach/tests -q`.

- [ ] **Step 5: 커밋** — `feat: 코치 요약은 가장 무거운 세트 무게, 버전 1.1.0`
