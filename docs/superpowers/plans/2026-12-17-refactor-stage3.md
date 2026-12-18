# 코드 정리 3단계(긴 함수와 화면 나누기) 실행 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 200줄이 넘는 함수와 화면을 이름 있는 작은 부분으로 나눈다. 동작은 한 글자도 바꾸지 않는다.

**Architecture:**
- 위험이 낮은 것부터 한다. 순서는 코치 학습 코드 옮기기, 코치 결론 규칙, 세트 진행기, 앱 화면, 설정, 코치 대기열이다.
- 항목마다 먼저 지금 동작을 고정하는 시험을 더하고, 그다음에 나눈다.
- 바깥에서 보는 이름(`@wom/core`가 내보내는 것, 화면 컴포넌트 이름과 prop)은 그대로 둔다. 안쪽만 나눈다.

**Tech Stack:** TypeScript, React, Vitest(가짜 시계 포함), Capacitor. 새 라이브러리는 없다.

**Spec:** `docs/superpowers/specs/2026-12-17-refactor-design.md`의 7절(3단계), 4절(공통 규칙), 2절(하지 않을 것), 8절(범위 밖).

**작업 폴더와 브랜치:** `C:\Coding\work-out-mate`, 브랜치 `refactor/3-split`. main 7d4dda3(v1.0.2)에서 땄다.

## Global Constraints

- **동작을 바꾸지 않는다.** 화면, 판정 결과, 반복 세기, 저장 형식, 코치 말이 모두 그대로여야 한다. 버그를 찾으면 고치지 않고 장부에 적는다.
- **실패로 치는 것:**
  - 코치 결론 문구나 학습 입력이 한 글자라도 달라지는 것
  - 같은 시드로 만든 학습 입력이 달라지는 것(난수를 부르는 순서가 바뀐 경우)
  - 저장된 기록이나 설정을 예전처럼 읽지 못하는 것
- **고정 사진 JSON은 고치지 않는다.** 1단계 5개, 2단계 2개, 이번 Task 1에서 만드는 것이 대상이다. 시험 코드의 import 경로는 고쳐도 된다.
- **시험의 기대값은 바꾸지 않는다.** 바꿔야 한다면 동작이 바뀐 것이므로 멈추고 장부에 적는다.
  - prop을 없애서 시험이 값을 넣는 방법을 바꾸는 것은 괜찮다(예: Task 8의 `nextOrder`). 기대값은 그대로 둔다.
- **시험 명령:**
  - `packages/core`와 `apps/app`에서 `npx vitest run --maxWorkers=3`, `npm run -s typecheck`
  - `apps/spike`에서 `npm run -s typecheck`
  - 저장소 위에서 `python -m pytest ml/llm_coach/tests -q`
  - 커밋 하나마다 모두 통과해야 한다.
- **버전은 1.0.3이다.** `apps/app/package.json`과 `package-lock.json`의 `apps/app` 항목을 바꾼다. `COACH_RULES_VERSION`과 `COACH_MODEL_FILE`은 그대로 둔다.
- **하지 않는 것:**
  - npm install, npm ci
  - git worktree, stash, reset, checkout
  - Python 쪽(`ml/llm_coach`)의 규칙 고치기
  - 학습 데이터와 모델을 다시 만들기
- **범위 밖(설계 8절):**
  - `synth.ts` 안쪽 나누기. 옮기기와 Task 5의 표 두 개만 한다.
  - 스쿼트 따로 길 없애기
  - Placement의 직접 `putSettings` 통일
  - 앱 분석 대기열 나누기
- **새 `await`를 넣지 않는다.** 코치 대기열, RoutineEdit 저장, App effect에서 약속이 이어지는 순서가 바뀌면 안 된다.
- **React 규칙:**
  - 계산을 함수로 뺄 때 `useMemo`를 새로 붙이지 않는다. 지금은 렌더마다 다시 계산한다.
  - 훅을 부르는 순서와 effect가 실행되는 순서는 그대로 둔다.
  - 뒤로 가기 처리기(`useBackHandler`)는 지금처럼 App 컴포넌트 안에서 등록한다. 처리기 자리는 처음 등록한 순서로 정해진다.
- **문서와 앱 문장의 말투:** 모든 문장을 "다."로 끝낸다. "~하십시오"는 쓰지 않는다. 논문 저자와 연도는 쓰지 않는다.
- **grep으로 경계를 확인하는 시험:** 찾는 범위를 `packages/core/src`와 `apps/app/src`로 좁힌다. 저장소 안에 옛 worktree `.claude/worktrees/`가 남아 있기 때문이다.

## Review Focus

1. **같은 시드로 만든 학습 입력이 같은가.** `planFor`·`viewAllows`를 표로 바꾸거나 결론 규칙의 순서를 건드리면, 난수를 부르는 횟수와 순서가 바뀔 수 있다. 그러면 학습 입력 전체가 달라진다.
   - 지금 고정 사진은 운동당 6줄이라 범위가 좁다. 그래서 Task 1에서 큰 생성 결과의 해시를 더 찍는다.
2. **고정 사진이 덮지 않는 결론 문구 갈래.** 아래 세 문장은 사진, 시험, 평가 세트 어디에도 글자가 없다. Task 1에서 찍는다.
   - 무게를 올렸지만 횟수가 모자란 경우(`buildFacts.ts:507`)
   - "견줄 자세 기록이 없습니다"(`:596`)
   - 버티기에서 `!keep`인 경우(`:599`)
3. **안드로이드 뒤로 가기.** 지금 App 시험은 detail→history, player→detail, llmProbe→settings를 덮지 않는다. Task 8에서 먼저 더한다.
4. **옛 설정 객체.** 칸이 없는 옛 설정을 읽었다가 저장했을 때 칸이 늘어나면 안 된다. Task 10에서 먼저 더한다.
5. **코치 대기열이 정리될 때.** 생성 중 dispose, 멈춘 내리기 뒤 멈춘 불러오기, 타이머가 남지 않는지를 본다. Task 11에서 먼저 더한다.

---

### Task 1: 3단계 고정 사진 더하기

**Files:**
- Create: `packages/core/test/coachBranchesSnapshot.test.ts`
- Create: `packages/core/test/fixtures/refactor/coach-branches.json`
- Create: `packages/core/test/fixtures/refactor/coach-rows-hash.json`

**Interfaces:**
- Produces: 고정 사진 두 개. 뒤 작업은 이 사진을 고치지 않는다.

- [ ] **Step 1: `coach-branches.json`을 만든다.**
  - 요약 쌍(today, last)을 손으로 만들어 `buildCoachFacts`에 넣고, 결과 전체(`CoachFacts`)를 찍는다. 템플릿 말(`renderTemplate`)도 함께 찍는다.
  - 결론 갈래마다 하나씩 만든다. 갈래 번호는 지도 2-3절(`buildFacts.ts` 388~608행) 기준이다.
    - camera
    - first 4갈래
    - weightUpWorse 2갈래
    - 무게를 올린 뒤의 stillHit
    - weightUpOk 3갈래(repsShort, anyHit, 그 밖)
    - 무게를 올렸지만 3a·3b에서 결론이 안 나고 아래 규칙으로 빠지는 경우
    - weightDownBetter 3갈래
    - judgeWorse
    - guideWorse 2갈래(버틴 시간, 그 밖)
    - stillHit
    - fatigue 2갈래
    - allBetter의 hold, repsShort, 맨몸, 무게 갈래
    - keepGoing의 "견줄 자세 기록 없음", 버티기 `keep`, 버티기 `!keep`, 그 밖
  - 각 줄에 `name`(갈래 이름)을 붙인다.
  - 만든 쌍이 정말 그 갈래로 가는지 확인한다. 시험 안에서 `kind`와, 결론에 들어 있어야 할 글자 조각을 `expect`로 본다.
- [ ] **Step 2: `coach-rows-hash.json`을 만든다.** 아래 세 결과를 각각 JSON 문자열로 만들고 SHA-256 해시를 찍는다(`node:crypto`).
  - `makeInputRows({ specs: listSpecs(), seed: 7, split: 'train', perExercise: 40 })`
  - `makeInputRows({ ..., seed: 99, split: 'eval', perExercise: 40 })`
  - `coachTargets('all')`의 대상마다 n 12개
- [ ] **Step 3: 고정 사진을 확인한다.**
  - 시험을 두 번 돌려 두 번 다 같은지 확인한다.
  - 사진 파일이 없으면 만들고, 있으면 비교하는 방식은 1단계 `refactorSnapshot.test.ts`와 같이 한다.
- [ ] **Step 4: 커밋한다.** 커밋 제목: `test: 3단계 고정 사진(코치 결론 갈래·큰 생성 해시)`

### Task 2: 2단계 뒤 남은 작은 정리

**Files:**
- Modify
  - `docs/새 운동 추가.md`
  - `packages/core/src/coach/items.ts`(주석)
  - `packages/core/src/coach/synth.ts:752`, `packages/core/src/exercises/signals.ts`
  - `packages/core/test/catalog.test.ts`
  - 운동 파일 `pushup.ts`, `dumbbellBench.ts`, `pullup.ts`
- Create: `packages/core/src/exercises/catalog/shared.ts`

**Interfaces:**
- Produces: `catalog/shared.ts`의 `export const FATIGUE_ADVICE = '반복이 뒤로 갈수록 느려졌습니다. 세트 끝에서도 자세가 무너지지 않게 횟수를 조절하시길 바랍니다.'`
  - 이 파일은 아무것도 값으로 import하지 않는다.
  - 카탈로그 파일이 값으로 import해도 되는 곳에 이 파일을 더한다.

- [ ] **Step 1: 빠뜨림 시험 두 개를 `catalog.test.ts`에 더한다.**
  - 운동마다 아래 칸의 키가 그 운동 spec의 항목 id 집합 안에 있어야 한다. 이렇게 하면 키 오타가 잡힌다.
    - `coach.itemActions`, `coach.itemNames`, `advice.byCheck`, `coach.evidence.byCheck`
  - 근거가 없는 판정 항목의 목록을 지금 값 그대로 시험 안에 적는다. `'<운동>.<항목>'` 23개다.
    - 실제 목록이 이 목록과 같아야 한다.
    - 그러면 새 항목이 근거 없이 들어올 때, 목록에 올리지 않으면 시험이 실패한다.
- [ ] **Step 2: 작은 정리를 한다.** 아래 다섯 가지다.
  - pushup·dumbbellBench·pullup의 `advice.byCheck.fatigue`를 `FATIGUE_ADVICE`로 바꾼다.
  - `items.ts`의 `ITEM_ACTIONS`와 `COACH_NAMES` 위에 주석 한 줄을 단다: "맨 위 운동 키 순서는 순서 A다. 순회하는 곳은 없다."
  - `synth.ts:752`의 `equipmentsOf(...) ?? []`에서 쓸모없는 `?? []`를 지운다.
  - `signals.ts`에서 운동 파일도 시험도 쓰지 않는 도우미의 `export`를 뺀다. grep으로 확인한 이름만 뺀다.
  - `catalog.test.ts`에서 같은 모듈을 두 줄로 import한 것을 한 줄로 합친다.
- [ ] **Step 3: 문서를 고친다.** `docs/새 운동 추가.md` 3절 표를 고친다.
  - "잡는 것 없음" 칸에 있던 항목 id 키 오타 줄을 고친다. 이제 Step 1의 시험이 잡는다고 적는다.
  - `advice` 안쪽 칸 오타는 "새 객체로 적으면 tsc가 잡는 때가 많지만, 늘 잡지는 않는다"로 고친다.
- [ ] **Step 4: 전체 시험을 돌린 뒤 커밋한다.** 커밋 제목: `refactor: 2단계 뒤 남은 작은 정리와 키 오타 시험`

### Task 3: 코치 학습 코드를 `coach/train/`으로 옮기기

**Files:**
- Move(`git mv`): `packages/core/src/coach/{synth,evalSetD,recheck,checkBatch}.ts` → `packages/core/src/coach/train/`
- Create: `packages/core/src/coach/factsKey.ts`, `packages/core/test/coach/trainBoundary.test.ts`
- Modify
  - `packages/core/src/index.ts:44`
  - 시험 8개 파일(import 11개), `packages/core/scripts/` 3개 파일(import 4개)
  - 목록은 지도 1-2절에 있다.

**Interfaces:**
- Produces
  - `coach/factsKey.ts`: `export function factsKey(f: CoachFacts): string`
    - 지금 `synth.ts:683~690`의 본문을 글자 그대로 옮긴다.
    - `train/synth.ts`는 `export { factsKey } from '../factsKey'`로 다시 내보낸다.
    - `factsKeysOf`는 synth에 남긴다.
  - `index.ts`는 `export { factsKey } from './coach/factsKey'`로 바꾼다.
  - 같은 일을 하는 `pad2`와 `padStart`가 `train/synth.ts`의 `pad2`와 `train/evalSetD.ts:92`에 있다.
    - 이것을 `train/` 안의 비공개 도우미 하나로 합친다. 1단계 때 미룬 일이다.
    - 같은 파일 303행의 id 번호 `padStart`는 그대로 둔다. 뜻이 다르다.

- [ ] **Step 1: 경계 시험을 쓴다.** `trainBoundary.test.ts`에 세 가지를 확인하는 시험을 둔다.
  - `src/index.ts` 글자에 `./coach/train/`이 없다.
  - `src/coach/train/`을 뺀 `src` 아래 `.ts` 파일에 `/train/`을 가리키는 import가 없다.
  - `apps/app/src` 아래 파일에 `coach/train`과 `packages/core/src`라는 글자가 없다.
  - 그리고 `Object.keys(await import('../../src/index'))`에 `makeInputRows`, `checkBatch`, `makeEvalSetD`가 없어야 한다. `KINDS`는 Task 4에서 `types.ts`로 옮기므로 이 목록에 넣지 않는다.
  - 이 시험은 지금 코드에서도 통과한다. 경계를 지키기 위한 시험이다.
- [ ] **Step 2: 파일을 옮긴다.** `git mv`로 옮긴 뒤 import 경로를 고친다. 이 작업에서는 파일 안의 코드를 바꾸지 않는다.
- [ ] **Step 3: 확인한다.**
  - 전체 시험을 돌린다. core의 `typecheck`가 `tsconfig.test.json`으로 `scripts/`까지 검사하므로, 스크립트의 import 경로도 여기서 확인된다.
  - 고정 사진 JSON이 그대로인지 확인한다.
- [ ] **Step 4: 커밋한다.** 커밋 제목: `refactor: 코치 학습 코드를 coach/train으로 옮기고 경계 시험`

### Task 4: 결론 종류를 한 곳에서 정하기와 `viewAllows`·`planFor` 표

**Files:**
- Modify: `packages/core/src/coach/types.ts:39-50`, `packages/core/src/coach/train/synth.ts:23-27, 251-271, 354-434`

**Interfaces:**
- Produces
  - `types.ts`
    - `export const KINDS = ['camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter', 'judgeWorse', 'guideWorse', 'stillHit', 'fatigue', 'allBetter', 'keepGoing'] as const;`
    - `export type ConclusionKind = (typeof KINDS)[number];`
    - 순서는 지금 `synth.ts`의 `KINDS`와 같다. `planSlots`와 `pickEvalCases`가 이 순서를 쓴다.
  - `synth.ts`
    - `export { KINDS } from '../types'`로 다시 내보낸다. 시험이 synth에서 가져온다.
    - `KINDS`의 타입이 `readonly`가 되어 생기는 타입 오류는 그 자리에서 고친다.
  - `synth.ts`의 `viewAllows`
    - `const VIEW_RULES: Record<ConclusionKind, (ctx: ViewCtx) => boolean>` 표 하나로 바꾼다.
    - 무게 3종의 규칙(`ctx.wr !== undefined && hasGraded`)과 지금 `default: true`인 first·keepGoing도 표에 적는다.
    - `ViewCtx`는 지금 함수 인자 모양 그대로다.
  - `synth.ts`의 `planFor`
    - `const PLANS: Record<ConclusionKind, (g: PlanGen) => Plan>` 표로 바꾼다.
    - 표 함수가 받는 `g`에는 지금 switch 안에서 쓰는 값이 모두 들어 있다. 미리 뽑은 `fatigueHit`·`hold`, `rng`, `set`·`one`·`pick` 도우미 등이다.
    - **난수를 부르는 순서는 그대로 둔다.**
      - switch 앞의 `rng()` 두 번(`:365-366`)은 표를 찾기 전에 부른다.
      - 각 갈래 안에서 부르는 순서는 글자 그대로 옮긴다.
      - switch 뒤에 camera만 부르는 `rng()`(`:433`)는 표를 부른 뒤에 부른다.

- [ ] **Step 1: 표로 바꾸고 확인한다.**
  - 표로 바꾼 뒤 `coach-rows.json`, `coach-rows-targets.json`, `coach-rows-hash.json`이 그대로인지 확인한다.
  - 셋 중 하나라도 달라지면 난수 순서가 바뀐 것이다. 원인을 찾을 때까지 다음 단계로 가지 않는다.
- [ ] **Step 2: 빠뜨림이 잡히는지 확인한다.**
  - 임시 파일에 `KINDS`에 없는 종류를 표에 넣거나 표에서 하나를 빼 본다. tsc가 오류를 내는지 확인한 뒤 그 파일만 지운다.
  - 결과는 보고서에 적는다.
- [ ] **Step 3: 커밋한다.** 전체 시험을 돌린 뒤 커밋한다. 커밋 제목: `refactor: 결론 종류를 한 곳에서 정하고 viewAllows·planFor를 표로`

### Task 5: `buildCoachFacts`를 규칙 함수로 나누기

**Files:**
- Modify: `packages/core/src/coach/buildFacts.ts:382-608`

**Interfaces:**
- Consumes: Task 4의 `ConclusionKind`
- Produces: 아래 이름은 모두 `buildFacts.ts` 안의 비공개 이름이다. 바깥 이름(`buildCoachFacts`, `toSummaryCheck`, `coachFixId`, `meaningfulHit`)은 그대로 둔다.
  - `finish`의 인자를 객체 하나로 바꾼다.
    - `finish(o: { kind: ConclusionKind; checkIds: string[]; 결론: string; better: string[]; worse: string[]; mustTerms?: string[]; forbidden?: string[]; ev?: EvidenceOpts }): CoachFacts`
    - 결과 객체의 키 순서는 지금과 같다(`:408-417`).
    - `[...new Set()]`로 중복을 빼는 순서도 같다.
  - `type BaseCx`
    - 오늘 기록, 지난번 기록, 운동, `hold`, `act`, `fixTerms`, `posture`, `anyHit`, `praiseBan`, `finish`를 담는다.
    - 지난번 기록이 없어도 만들 수 있는 값만 담는다.
  - `type LastCx = BaseCx & { … }`
    - `compare` 결과와 `better`, `worse`, `judgeWorse`, `guideWorse`, `target*`, `lk`, `tk`, `weightLead`, `weightPart`, `reps*`, `fix`, `lastHoldGoal`, `stillHit`를 더한다.
    - 지난번 기록이 있을 때만 만든다. 지금처럼 camera와 first 규칙 뒤에 만든다.
  - 규칙 목록
    - `const BASE_RULES: readonly ((cx: BaseCx) => CoachFacts | undefined)[] = [cameraRule, firstRule]`
    - `const LAST_RULES: readonly ((cx: LastCx) => CoachFacts | undefined)[] = [weightUpRule, weightDownRule, judgeWorseRule, guideWorseRule, stillHitRule, fatigueRule, allBetterRule]`
    - 아무 규칙도 맞지 않으면 `keepGoing(cx)`가 결론을 낸다.
    - `weightUpRule`은 지금 517행처럼 3a·3b 조건이 둘 다 아니면 `undefined`를 돌려준다. 그러면 아래 규칙으로 넘어간다.
  - 같은 문구 틀이 여러 번 나오는 곳은 비공개 도우미 함수로 모은다. 예를 들어 "다음 운동은 … 는 데 집중하시길 바랍니다"와 "무게를 A에서 B으로 올렸습니다"가 그렇다.
    - 띄어쓰기와 끝 공백까지 글자를 그대로 지킨다.
    - 모으면 글자가 달라질 위험이 있는 곳은 모으지 않고 그대로 둔다.

- [ ] **Step 1: 규칙을 하나씩 뺀다.**
  - 규칙 하나를 함수로 뺄 때마다 고정 사진 시험을 돌린다. 대상은 `coach-branches.json`, `coach-rows*.json`, `coach-rows-hash.json`이다. 그리고 `evalSetsV4.test.ts`도 돌린다. 이 시험은 공식 평가 세트 100쌍이 글자까지 같은지 본다.
  - 규칙 순서는 지금과 같다. 지도 2-4절에 있는 "먼저 맞는 규칙이 이기는 곳"을 지킨다.
- [ ] **Step 2: 함수 길이를 확인한다.**
  - `buildCoachFacts` 본문이 40줄 이하이고, 규칙 함수마다 60줄 이하인지 확인한다. `wc`나 눈으로 센다.
  - 넘는 규칙은 보고서에 적는다. 억지로 쪼개지 않는다.
- [ ] **Step 3: 커밋한다.** 전체 시험(pytest 포함)을 돌린 뒤 커밋한다. 커밋 제목: `refactor: buildCoachFacts를 결론 규칙 함수 목록으로`

### Task 6: SetRunner 나누기

**Files:**
- Create: `packages/core/src/session/hintThrottle.ts`, `holdPause.ts`, `breakGate.ts`
- Modify: `packages/core/src/session/setRunner.ts`
- Test: `packages/core/test/setRunner.test.ts`

**Interfaces:**
- Produces: 세 클래스는 `session/` 안에서만 쓴다. `index.ts`로 내보내지 않는다.
  - `class HintThrottle`
    - 필드: `hintRepeatMs`, `hintAfterMs`, `notReadyGraceMs`, `hintAt`, `diagSince`, `readyEnteredAt`
    - 메서드: 지금 `hint()`의 본문, `clearDiag()`, `enterReady(t)`, `reset()`
  - `class HoldPauseCompensator`
    - 필드: `pendingPauseMs`, `rawAtResume`, `pausedHoldMs`
    - 메서드
      - `onResume(rawHeldMs: number, d: number)`: 지금 `:263-271`
      - `onFrame(rawHeldMs: number)`: 지금 `:414-418`
      - `net(rawHeldMs: number): number`: 지금 `netHeldMs`
      - `reset()`
  - `class BreakGate`
    - 필드: `needBreak`, `breakSince`
    - 메서드
      - `arm()`: 지금 `toWaitingReady`의 `:486-487`
      - `release()`
      - `waiting`(getter)
      - `onFrame(f, isBreak: boolean, t: number): 'wait' | 'pass'`: 지금 `push`의 `:201-212`
    - 기다리는 동안 힌트의 `diagSince`를 지우는 일은 SetRunner가 한다. `BreakGate`가 `'wait'`를 돌려주면 SetRunner가 `hints.clearDiag()`를 부른다.
  - `isBreak`는 `def`를 읽으므로 SetRunner에 남긴다.
  - SetRunner의 공개 멤버와 `SetConfig`·`SetPhase`·`SetEvent` 타입은 그대로 둔다.
  - `resume()`과 `begin()`은 세 클래스의 메서드를 지금과 같은 순서로 부른다. 지도 3-2절의 "resume 순서"를 따른다.

- [ ] **Step 1: 시험을 먼저 더한다.** `setRunner.test.ts`의 `describe('매달리기 heldMs와 일시정지')`에 빠진 경계 경우 9개를 더한다. 지금 코드에서 통과해야 한다.
  1. 연달아 두 번 일시정지하고, 사이에 매달린 프레임이 없는 경우
  2. 두 번 일시정지하고, 사이에 매달린 프레임이 있는 경우
  3. `heldMs === rawAtResume`인 경계
  4. 0ms 일시정지
  5. 목표 초 직전에 일시정지하는 경우
  6. 일시정지 중에 멈추는 경우(resume 없이)
  7. 준비 단계에서 일시정지하는 경우
  8. 값이 음수로 갈 뻔한 경우
  9. resume 직후 grace 경계 ms
  - 경우마다 기대값은 지금 코드를 돌려서 얻는다. 기대값이 이상해 보여도 그 값을 그대로 쓴다. 이상한 점은 보고서에 적는다.
- [ ] **Step 2: 나누고 시험을 돌린다.** 세 클래스로 나눈 뒤 `setRunner.test.ts`, `setRunnerAlternating.test.ts`, `routineRunner.test.ts`와 1단계 고정 사진 시험을 돌린다.
- [ ] **Step 3: 커밋한다.** 전체 시험을 돌린 뒤 커밋한다. 커밋 제목: `refactor: SetRunner의 힌트·매달리기 일시정지·흐트러짐 기다리기를 작은 클래스로`

### Task 7: App.tsx 나누기

**Files:**
- Create
  - `apps/app/src/app/screens.ts`
  - `apps/app/src/app/useAppServices.ts`, `useSplash.ts`, `useFirstRun.ts`, `useScreenBack.ts`
- Modify
  - `apps/app/src/App.tsx`, `apps/app/src/screens/RoutineEdit.tsx:13,77,173`
- Test: `apps/app/test/App.test.tsx`, `apps/app/test/RoutineEdit.test.tsx:12,181`

**Interfaces:**
- Produces
  - `screens.ts`의 `Screen`
    - 지금 `App.tsx:32-41`의 타입을 옮기고 export한다.
  - `screens.ts`의 `SCREEN_TABS`
    - 모양: `export const SCREEN_TABS: Record<Screen['kind'], Tab | null>`
    - 값: home→'home', history→'history', settings→'settings', 나머지→`null`
  - `screens.ts`의 `backOf`
    - 모양: `export function backOf(s: Screen): Screen | 'exit' | 'stay'`
    - 지금 뒤로 가기 switch(`App.tsx:141-160`)를 글자 그대로 옮긴다. home은 `'exit'`(지금 `false`), workout은 `'stay'`(지금 `true`)다.
    - 함수 안은 빠뜨림을 tsc가 잡도록 `Record<Screen['kind'], …>` 표로 쓴다.
  - 화면 안 "뒤로" 버튼 세 개는 `backOf`를 써서 같은 곳으로 간다. 대상은 detail, player, llmProbe다(`App.tsx:218, 230, 206`).
  - `withTabs`는 탭 이름을 손으로 적지 않고 `SCREEN_TABS[screen.kind]`를 쓴다.
  - 훅 네 개는 모두 `App` 안에서 지금 effect 순서대로 부른다. 순서는 서비스, 시작 화면, 첫 실행, 뒤로 가기다.
    - `useAppServices()`: storage, mediaStore, analysisQueue, coachQueue, 이어하기 effect 두 개, coachModelExists
    - `useSplash(...)`
    - `useFirstRun(...)`
    - `useScreenBack(screen, setScreen)`: 안에서 `useBackHandler`를 부른다.
  - `nextOrder`를 RoutineEdit 안으로 옮긴다.
    - RoutineEdit의 `nextOrder` prop을 없앤다.
    - 화면이 열릴 때 effect에서 `storage.listRoutines()`를 읽어 가장 큰 order에 1을 더한다. 루틴이 없으면 0이다.
    - 처음 값은 0이고, 읽기에 실패하면 0이 남는다.
    - 지금은 앱을 켠 뒤 처음 편집할 때와 같다. 다만 "다른 편집에서 읽은 값이 남는" 경우는 사라진다. 이 차이는 읽기에 실패할 때만 드러나므로 받아들인다(내가 정함).

- [ ] **Step 1: 시험을 먼저 더한다.** `App.test.tsx`에 아래 시험을 더한다. 지금 코드에서 통과해야 한다.
  - 안드로이드 뒤로 가기: detail→history, player→detail, llmProbe→settings
  - 운동 중 뒤로 가기는 App이 받지 않는다.
  - 기존 루틴이 order 2와 5일 때, 새 루틴을 저장하면 order가 6이다.
- [ ] **Step 2: 나누고 시험을 고친다.**
  - 표와 훅으로 나눈다.
  - `RoutineEdit.test.tsx`의 `nextOrder={3}`과 `nextOrder={0}`을 바꾼다. storage에 order 2인 루틴을 넣는 방식이나 루틴이 없는 방식으로 넣는다. 기대값(order 3, order 0)은 그대로 둔다.
- [ ] **Step 3: 길이를 확인하고 커밋한다.**
  - `App` 함수가 100줄 이하인지 확인한다.
  - 전체 앱 시험을 돌린 뒤 커밋한다. 커밋 제목: `refactor: App을 화면 표와 훅으로 나누고 nextOrder를 RoutineEdit 안으로`

### Task 8: 긴 화면의 순수 계산 빼기

**Files:**
- Create: `apps/app/src/domain/repFlags.ts`, `apps/app/src/domain/routineRows.ts`
- Modify
  - `apps/app/src/domain/findingSummary.ts`
  - `apps/app/src/screens/RepPlayer.tsx:171-195`
  - `apps/app/src/screens/FormFindings.tsx:95-184`
  - `apps/app/src/screens/RoutineEdit.tsx:20-75,136-154,178-193`
- Test: `apps/app/test/repFlags.test.ts`, `findingSummary.test.ts`, `routineRows.test.ts`

**Interfaces:**
- Produces: 화면은 이 함수들을 부르기만 한다. `useMemo`는 붙이지 않는다.
  - `repFlags.ts`
    - `export function flagsOf(judgement, findings, rep, exercise, equipment, variant): string[]`
    - 지금 `RepPlayer.tsx:180-188`의 즉시 실행 함수다.
  - `findingSummary.ts`에 더할 함수
    - 지금 `FormFindings.tsx:126-184`의 세트 key 모으기, 판정 나누기, 요약 줄, `goodReps`, `firstRepOf`, `findTarget`, 반복 고르기
    - 함수 이름은 빌더가 정한다.
    - `registerBuiltinSpecs()` 호출은 지금처럼 계산 안에 둔다.
    - `if (!data) return null` 앞뒤의 훅 순서를 바꾸지 않는다.
  - `routineRows.ts`
    - `Row`, `toRows`, `newRow`, `rowsToExercises(rows): RoutineExercise[]`(지금 저장 때 하는 변환 `:178-193`)
    - 행 변환 `changeExercise(row, id)`, `changeEquipment(row, eq)`
    - `EQUIPMENT_NAMES`와 `VARIANT_NAMES`는 화면에 남긴다.

- [ ] **Step 1: 시험을 먼저 쓴다.** 빼낼 함수마다 단독 시험을 쓴다.
  - 시험 값은 지금 화면 시험이 쓰는 기록에서 가져온다.
  - 화면에서 함수를 뺀 직후 이 시험이 같은 값을 내야 한다.
  - 함수를 아직 빼지 않았으므로, 처음에는 import가 실패한다(RED).
- [ ] **Step 2: 함수를 빼고 시험을 돌린다.** 화면 시험(`RepPlayer*`, `FormFindings*`, `RoutineEdit`)과 새 시험을 돌린다.
- [ ] **Step 3: 커밋한다.** 커밋 제목: `refactor: RepPlayer·FormFindings·RoutineEdit의 순수 계산을 domain으로`

### Task 9: 라벨 저장을 화면별 훅으로

**Files:**
- Create: `apps/app/src/screens/useRepLabels.ts`, `apps/app/src/screens/useSetFindingLabels.ts`
- Modify: `apps/app/src/screens/RepPlayer.tsx:249-303`, `apps/app/src/screens/FormFindings.tsx:98-124`
- Test: `apps/app/test/RepPlayer.test.tsx`, `apps/app/test/FormFindings.test.tsx`

**Interfaces:**
- Produces: 두 훅은 합치지 않는다(설계 7절 5번).
  - `useRepLabels(...)`
    - 지금 RepPlayer의 `commit`, `save`, `vote`, `toggleKind`, `markNormal`을 담는다.
    - 지킬 것: 누르는 즉시 화면에 반영한다. 실패하면 그 key 전체를 누르기 전 라벨로 되돌린다. `toggleKind`와 `markNormal`은 렌더 값 `label`을 읽는다.
  - `useSetFindingLabels(...)`
    - 지금 FormFindings의 `vote`를 담는다.
    - 지킬 것: 저장 직전에 `listLabels`를 다시 읽는다. `await`한 뒤 화면에 반영한다. 실패하면 그 kind의 판정만 되돌린다.
  - `useBackHandler`는 RepPlayer의 첫 훅으로 그대로 둔다.

- [ ] **Step 1: 시험을 먼저 더한다.** 지금 코드에서 통과해야 한다.
  - RepPlayer: 저장 중에 연달아 누른 경우와, 실패한 저장이 그 뒤에 성공한 저장을 덮는 경우. 기대값은 지금 동작 그대로 쓴다.
  - FormFindings: 두 지적을 눌렀는데 한쪽만 실패하는 경우. 실패한 kind만 되돌아가야 한다.
- [ ] **Step 2: 훅으로 뺀다.** 훅으로 뺀 뒤 화면 시험을 돌린다.
- [ ] **Step 3: 길이를 확인하고 커밋한다.**
  - RepPlayer와 FormFindings의 컴포넌트 함수 길이를 보고서에 적는다.
  - 커밋 제목: `refactor: 라벨 저장을 RepPlayer·FormFindings 각자의 훅으로`

### Task 10: 설정 접근을 한 곳으로

**Files:**
- Create: `apps/app/src/form/settings.ts`, `apps/app/src/screens/useSettings.ts`
- Modify
  - `apps/app/src/App.tsx`(또는 Task 7의 `useFirstRun.ts`)
  - `apps/app/src/screens/Settings.tsx:63-91`, `apps/app/src/screens/Placement.tsx:110-113,146,153-156`, `apps/app/src/screens/Workout.tsx:29-53`
- Test: `apps/app/test/settings.test.ts`, `apps/app/test/mediaStore.test.ts`

**Interfaces:**
- Produces
  - `settings.ts`의 `resolveSettings(raw: AppSettings): ResolvedSettings`
    - 순수 함수다. 읽는 쪽에 흩어진 기본값을 한 곳에 모은다.
    - `placementHidden ?? []`, `poseOverlay !== false`, `firstRunPrompted ?? false`, `consent?.agreed ?? false`
    - **화면에 보여 줄 때만 쓴다. 저장할 때는 쓰지 않는다.**
  - `useSettings()`
    - 돌려주는 값: `{ raw: AppSettings | null; error: unknown; reload(): Promise<AppSettings | null>; update(fn: (s: AppSettings) => AppSettings): Promise<AppSettings> }`
    - 처음 그려질 때 한 번 읽는다. 다시 읽는 때는 부르는 쪽이 `reload`로 정한다. App은 홈에 올 때마다 다시 읽고, Workout은 `touched` 보호를 그대로 둔다.
    - `update`는 지금의 `updateSettings`를 그대로 부른다. "최신 값을 다시 읽어 합친다"는 규칙도 그대로다.
    - 읽기에 실패했을 때의 동작은 훅이 정하지 않는다. `error`를 넘기고, 화면마다 지금처럼 처리한다.
  - 지금처럼 두는 것
    - `coachQueue.ts`와 `setCapture.ts`(React 밖)
    - `Placement.tsx:133-140`에서 직접 `putSettings`를 부르는 곳(설계 범위 밖)

- [ ] **Step 1: 시험을 먼저 더한다.**
  - 옛 설정 왕복 시험: `{ videoEnabled: false, consent: null, guideSeen: 0 }`만 있는 객체를 저장한다. 그다음 Settings 화면에서 영상 설정을 바꾸고 저장한다. 저장된 객체의 키가 `videoEnabled`, `consent`, `guideSeen` 셋뿐이어야 한다.
  - 메모리 저장소와 IDB 저장소 둘 다 확인한다. IDB는 앱이 이미 가진 `fake-indexeddb`로 시험한다.
  - `resolveSettings`의 단독 시험도 쓴다.
- [ ] **Step 2: 훅으로 바꾼다.** 네 곳을 훅으로 바꾼 뒤 `Settings`, `Placement`, `WorkoutScreens`, `App`, `updateSettings` 시험을 돌린다.
- [ ] **Step 3: 커밋한다.** 커밋 제목: `refactor: 설정 읽기·기본값을 useSettings·resolveSettings로`

### Task 11: 앱 코치 대기열 나누기

**Files:**
- Create: `apps/app/src/coach/queue/state.ts`, `modelSlot.ts`, `speaker.ts`
- Modify: `apps/app/src/coach/coachQueue.ts`
- Test: `apps/app/test/coachQueue.test.ts`

**Interfaces:**
- Produces
  - `state.ts`
    - `type QueueState`: 세 부분이 함께 쓰는 변수를 담는 객체다(지금 `:106-139`).
      - 대상: `pending`, `known`, `running`, `disposed`, `loaded`, `loading`, `releaseHold`, `waiters`, `stalledLoad`, `unloadWait`, `retriedThisRun`, `retryCount`, `loadTimeouts`, `loadRetryAt`, `loadWait`, `missingWaited`
    - `wake`, `sleep`, `nap`도 이 파일에 둔다(지금 `:141-145, 237-250`).
  - `modelSlot.ts`의 `createModelSlot(state, deps)`
    - 모델 불러오기·내리기를 맡는다.
    - 돌려주는 값: `{ unload, waitLoadRetry, countLoadTimeout, watchStalled, acquire }`
    - `acquire`는 지금 `speak` 안의 불러오기 부분(`:401-450`)이다.
  - `speaker.ts`의 `createSpeaker(state, slot, deps)`
    - 말 만들기를 맡는다.
    - 돌려주는 값: `{ factsOf, save, speak, processOne }`
  - `coachQueue.ts`
    - `createCoachQueue`는 그대로 export한다. 대기열 부분(`waitReady`, `pump`, `enqueue`, `ensure`, `resumePending`, `onProgress`, `dispose`)과 공개 API를 그대로 둔다.
    - 밖에 있는 도우미(`noteKey` 등)의 export도 그대로 둔다.
  - **지킬 것**
    - 새 `await`를 넣지 않는다. `disposed` 검사는 await 뒤 지금과 같은 자리에 둔다.
    - `unload`의 finally에 있는 `!loading` 조건을 그대로 둔다.
    - dispose의 `expire()`는 바로 실행한다.
    - 가짜 시계 시험의 `flush`(30번)를 늘려야 한다면 멈추고 보고한다. 약속 순서가 바뀌었다는 뜻이다.

- [ ] **Step 1: 시험을 먼저 더한다.** 지도 7절의 제안 8가지를 더한다. 지금 코드에서 통과해야 한다.
  - 생성 중 dispose
  - 멈춘 내리기 뒤 멈춘 불러오기
  - 분석 없는 영상을 기다리는 sleep 중 dispose
  - pump가 도는 중에 새 블록이 들어오는 경우
  - 'retry'로 되돌리기가 연달아 두 번
  - 화면 숨김과 재시도 대기가 겹치는 경우
  - sleep 대기자 정리
  - 가짜 시계 시험이 끝날 때 남은 타이머가 0인지(`vi.getTimerCount() === 0`)
- [ ] **Step 2: 한 부분씩 나눈다.**
  - 순서는 state, modelSlot, speaker다.
  - 한 부분을 나눌 때마다 `coachQueue.test.ts` 전체를 돌린다.
- [ ] **Step 3: 길이를 확인하고 커밋한다.**
  - `createCoachQueue`가 200줄 이하인지 확인한다.
  - 전체 앱 시험을 돌린 뒤 커밋한다. 커밋 제목: `refactor: 앱 코치 대기열을 공유 상태·모델 자리·말 만들기로 나누기`

### Task 12: 버전과 마무리 확인

**Files:**
- Modify
  - `apps/app/package.json`
  - `package-lock.json`: `apps/app` 항목의 `version` 한 줄만 손으로 고친다.
  - `docs/superpowers/specs/2026-12-17-refactor-design.md`: 끝에 "3단계 뒤 남은 것" 절을 둔다.

- [ ] **Step 1: 버전을 1.0.3으로 올린다.**
- [ ] **Step 2: 모든 시험을 돌린다.**
  - core, app, spike typecheck, pytest를 돌린다.
  - `git diff 7d4dda3 HEAD -- packages/core/test/fixtures/refactor apps/app/test/fixtures/refactor ml/llm_coach/vocab.json`을 확인한다. Task 1에서 만든 두 파일 말고는 바뀐 것이 없어야 한다.
- [ ] **Step 3: 커밋한다.** 커밋 제목: `chore: 버전 1.0.3(코드 정리 3단계)`
- [ ] **Step 4: 폰으로 확인한다(컨트롤러가 한다).**
  - APK를 만들어 운동 하나를 돌려 본다. 확인할 것은 카메라 안내, 세기, 결과 화면, 코치 말, 뒤로 가기, 설정 저장이다.
  - 폰이 연결되어 있지 않으면 PR에 "폰 확인 못 함"이라고 적는다.
