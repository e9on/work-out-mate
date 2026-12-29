# 실패 지점 잡기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 세트의 마지막 시도가 실패했는지 운동 중 반복 세기에서 잡아 세트 기록에 남기고, 운동 뒤 코치 말에 실패 결론(목표보다 모자란 정도별 권유, 위험 운동은 안전 안내)을 넣고 피로 결론을 뺀다.

**Architecture:** 반복 세기 엔진(`RepEngine`)이 "시작했지만 확정 못 한 시도"와 반복마다 움직임 범위를 내놓는다. `SetRunner`가 세트를 끝낼 때 순수 함수 `detectFailure`로 `SetResult.failure`를 정한다. 판정 기준값은 동작 유형(밀기·당기기·하체)별 표에 있고, 예시로 확인한 유형만 켠다(처음에는 모두 꺼짐). 앱 요약이 세트별 실패를 `ExerciseSummary.failedSets`로 넘기면 core `buildCoachFacts`가 실패 결론을 만든다.

**Tech Stack:** TypeScript, vitest(core·app), React 앱(Capacitor Android).

**Spec:** `docs/superpowers/specs/2026-12-29-failure-point-design.md`

**시작 조건:** 브랜치 `feat/coach-template-wording`(문장 틀 다듬기)이 main에 병합된 뒤, main에서 `feat/failure-point` 브랜치를 만들어 시작한다(Task 4가 같은 `buildFacts.ts`·`template.ts`를 고친다).

## Global Constraints

- 사용자에게 보이는 글은 한국어. 코치 말은 모두 "다."로 끝나고 "~하십시오" 대신 "~하시길 바랍니다", 안전 경고는 "~해야 합니다"를 쓴다. 논문 저자·연도를 넣지 않는다.
- 코치 말의 숫자는 세트 기록에 있는 값만 쓴다(목표 횟수, 해낸 횟수, 시도 번호, 세트 번호).
- 판정은 코드 규칙이다. Claude는 실패 여부를 판정하거나 라벨을 붙이지 않는다. 예시 라벨은 사용자가 붙인다.
- 개인 영상·신호 기록·라벨 목록은 `D:/work-out-mate-data/` 아래에 두고 커밋하지 않는다. 저장소에는 요약 수치만 올린다(저장소는 PUBLIC).
- 비상업 데이터를 쓰지 않는다. 새 관절 모델·학습 모델을 쓰지 않는다.
- 실패 대상이 아닌 것: 버티기 운동(kind 'hold'), 목표가 `seconds`인 세트, `negative`, `nordicCurl`, 번갈아 방식(`armReps`가 있는 세트). 한쪽 운동은 쪽마다 세트로 본다.
- 기준값은 실패가 아닌 세트를 실패로 잡는 일이 0이 되는 쪽으로 고른다. 예시로 확인한 동작 유형만 켠다(사용자 결정).
- 세트 기록의 `count`는 바꾸지 않는다. `partialLast`일 때 코치 말만 해낸 횟수를 `count − 1`로 말한다.
- 시험: core·app 각 폴더에서 `npx vitest run --maxWorkers=3`와 `npm run -s typecheck`. 앱 버전은 기능 PR이므로 부 버전을 올린다(`apps/app/package.json` 3번째 줄, `package-lock.json` 16번째 줄).

## Review Focus

1. 세트 끝 버튼·그만하기를 누르려고 움직인 동작 → 실패로 잡지 않는다(`stop`의 되돌리기 창 안에서 시작한 시도는 무시). Task 3에 시험.
2. 목표를 채워 자동으로 끝난 세트에서 마지막 반복이 정상 → 실패 아님. 목표 횟수째 반복이 크게 다름 → `partialLast`, 해낸 횟수 = 목표 − 1. Task 3에 시험.
3. 첫 반복 전에 손을 대다 끝난 세트(반복 0회) → 실패 아님(앞 반복이 없어 "실패"로 말할 근거가 없다). Task 3에 시험.
4. 옛 세트 기록(`failure`·`signalTrace` 없음)과 꺼진 유형 → 요약·코치가 예전과 똑같이 동작한다. Task 4에 시험.
5. 자세 결론과 실패가 함께 있을 때 → 자세 결론의 권유를 쓰고 실패 사실 문장은 결론 앞에 넣는다. 위험 운동 실패는 자세 결론보다 먼저 안전 안내. Task 4에 시험.

---

### Task 1: 운동 중 신호 기록 남기기

기준값을 정하려면 반복 세기가 본 신호가 필요한데 지금은 저장하지 않는다(영상 분석 프레임은 2D라 같은 신호를 다시 만들 수 없다). 세트마다 신호를 줄여 저장해, 예시 모으기(Task 5)와 반복 세기 버그 조사(Task 2)에 쓴다.

**Files:**
- Modify: `packages/core/src/session/model.ts`(SetResult에 필드), `packages/core/src/session/setRunner.ts`(프레임마다 기록, finish에서 넣기)
- Test: `packages/core/test/session/setRunnerSignalTrace.test.ts`(새 파일)

**Interfaces:**
- Produces: `SetResult.signalTrace?: Array<[t: number, v: number | null]>` — 세트 시작(start 이벤트)부터 끝까지, 반복 세기에 넣은 신호를 100ms 이상 간격으로 줄여 담는다. 시각은 SetResult의 다른 시각과 같은 시계. 버티기 운동·번갈아 방식에는 넣지 않는다. 옛 기록에는 없다.

- [ ] **Step 1: 실패하는 시험 쓰기** — `signal_trace_recorded`: 스쿼트 세트에 33ms 간격 프레임을 3초 넣고 끝내면 `signalTrace` 길이가 28~31이고, 이웃 시각 차가 모두 ≥ 100이고, 값은 트래커 신호와 같다. `signal_trace_absent_for_hold`: 플랭크 세트에는 `signalTrace`가 없다.
- [ ] **Step 2: 실패 확인** — `cd packages/core && npx vitest run test/session/setRunnerSignalTrace.test.ts` → FAIL
- [ ] **Step 3: 구현** — SetRunner가 active 동안 트래커에 넘긴 신호를 마지막 저장 시각에서 100ms 이상 지났을 때만 담는다. `cloneSetResult`가 배열을 복사하게 한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 PASS, 그리고 core 전체 `npx vitest run --maxWorkers=3`·`npm run -s typecheck` 통과
- [ ] **Step 5: 앱 저장 확인** — 앱은 SetLog를 그대로 IndexedDB에 넣는다. `apps/app`에서 `npx vitest run --maxWorkers=3`·`npm run -s typecheck` 통과(저장·내보내기 시험이 새 필드로 깨지지 않는지).
- [ ] **Step 6: 커밋** — `feat: 세트마다 반복 세기 신호 기록 남기기`

### Task 2: 반복을 놓치는 버그 조사·고치기

12/17 바벨 벤치 33kg 세트(목표 6, 기록 4, `manual`)는 영상에 다 편 반복이 6번(바닥 약 8, 13.5, 17.8, 22.5, 27.8, 33초) 보이는데 기록은 8.4, 13.7, 17.7, 28.1초 넷이다.

**Files:** 조사 결과에 따라 정한다(후보: `packages/core/src/counter/repEngine.ts`의 `maxBackMs`·`minRepMs`·재무장, `packages/core/src/exercises/catalog/dumbbellBench.ts`의 tracker 설정, `packages/core/src/exercises/signals.ts`).
- Test: `packages/core/test/counter/benchMissedReps.test.ts`(새 파일)

**Interfaces:** 없음(동작 고침).

- [ ] **Step 1: superpowers:systematic-debugging으로 원인 찾기.** 자료: `D:/work-out-mate-data/phone-pull/2026-12-17-push/session.json`(세트 1/0의 `reps`, 분석 `frames`의 2D 관절), 같은 폴더 `1-0.webm`. 운동 중 신호(MediaPipe 3D)는 저장돼 있지 않으므로, 2D 팔꿈치 각도로 놓친 두 반복(22.5초, 33초 근처) 구간의 모양을 보고 엔진 상태(rest/out/turned, 재무장, maxBackMs, 신호 끊김 pauseAfterMs)를 따라가 어느 조건에서 버려졌는지 가설을 세운다. 가설이 2D로 확인되지 않으면 Task 1이 들어간 앱으로 같은 운동을 다시 찍어(사용자) `signalTrace`로 확인한다.
- [ ] **Step 2: 실패하는 시험** — 원인을 재현하는 신호 열(손으로 만든 숫자열, 개인 기록을 그대로 넣지 않는다)을 벤치 카운터에 넣으면 6회가 세어져야 한다. 지금은 4회.
- [ ] **Step 3: 고치기** — 원인 하나만 고친다.
- [ ] **Step 4: 확인** — 새 시험 PASS. core·app 전체 시험·타입 검사 통과(기존 반복 세기 고정 시험이 그대로 통과해야 한다). 고친 뒤 `D:/work-out-mate-data/phone-pull/*/session.json`의 다른 세트를 같은 2D 방식으로 다시 보고 횟수가 바뀌지 않는지 요약 수치만 보고한다.
- [ ] **Step 5: 커밋** — `fix: (원인) 때문에 반복을 놓치던 문제 고치기`

### Task 3: 시도·움직임 범위 내놓기와 실패 판정

**Files:**
- Modify: `packages/core/src/counter/repEngine.ts`, `packages/core/src/counter/adaptiveRepCounter.ts`(그리고 고정 카운터가 RepEngine을 쓰면 그것도), `packages/core/src/exercises/runner.ts`(트래커가 넘겨주기), `packages/core/src/session/setRunner.ts`(finish에서 판정), `packages/core/src/session/model.ts`
- Create: `packages/core/src/session/failure.ts`, `packages/core/src/exercises/failureGroups.ts`
- Modify: `packages/core/src/exercises/catalog/types.ts`(운동 항목에 `failureGroup`), 대상 운동 파일들
- Test: `packages/core/test/session/failure.test.ts`, `packages/core/test/session/setRunnerFailure.test.ts`

**Interfaces:**
- Produces(engine): `RepEvent.topBefore: number` — 이 반복이 시작될 때의 rest 최고값(원래 신호 단위). `RepEngine.probe(): { pending: { startT: number; depth: number } | null; lastAbort: { startT: number; endT: number; depth: number } | null; restPeak: number }` — `pending`은 지금 out·turned 상태인 시도(depth = 시작 최고값에서 지금까지 가장 많이 움직인 양, 양수), `lastAbort`는 마지막 확정 반복 뒤 turn에 못 가고 돌아온 시도 중 가장 늦은 것(새 반복이 확정되면 지움), `restPeak`은 지금 rest 최고값(원래 단위).
- Produces(tracker): 반복 트래커가 `failureProbe(): ReturnType<RepEngine['probe']> | null`을 넘긴다(버티기·번갈아는 null).
- Produces(types): `type FailureGroup = 'push' | 'pull' | 'legs'`, `type FailureConfig = { minAttemptDepth: number; partialRatio: number }`, `FAILURE_GROUPS: Record<FailureGroup, FailureConfig & { enabled: boolean }>`(처음에는 셋 다 `enabled: false`, 값은 Task 5가 정한다. 시험용 기본값 `minAttemptDepth: 20, partialRatio: 0.6`), 운동 항목 `failureGroup?: FailureGroup`.
- Produces: `type SetFailure = { attempt: number; reason: 'notCompleted' | 'partialLast' }`, `SetResult.failure?: SetFailure | null`.
- Produces: `detectFailure(input: { count: number; target: Target; roms: number[]; pending: { startT: number; depth: number } | null; lastAbort: { startT: number; endT: number; depth: number } | null; ignoreAfterT: number; config: FailureConfig | null }): SetFailure | null` in `failure.ts`.

`detectFailure` 규칙(이 순서):
1. `config === null` 또는 `target.kind !== 'reps'` 또는 `count === 0` → null.
2. `count < target.reps`이고, `pending`(시작 시각 < ignoreAfterT, depth ≥ minAttemptDepth) 또는 `lastAbort`(같은 조건)가 있으면 → `{ attempt: count + 1, reason: 'notCompleted' }`.
3. `count ≥ 3`이고 `roms[count-1] < partialRatio × median(roms[0..count-2])` → `{ attempt: count, reason: 'partialLast' }`.
4. 아니면 null.

`roms[i]` = `|topAfter_i − valley_i|`, `topAfter_i`는 다음 반복의 `topBefore`(마지막 반복은 끝날 때의 `restPeak`). `ignoreAfterT`는 `stop`이면 `ref − undoMs`(되돌리기 창), 그 밖의 끝(target·idle)은 `Infinity`.

대상: `failureGroup`이 있는 운동만. 넣지 않는 운동: 버티기 운동, `negative`, `nordicCurl`. 번갈아 방식 세트는 `config`를 null로 넘긴다. 나머지 반복 운동은 밀기(벤치·인클라인·푸시업·숄더·오버헤드 프레스·플라이·로프 푸시다운·오버헤드 트라이셉스 익스텐션)·당기기(턱걸이·랫풀다운·원암 랫풀다운·로우들·컬들·레터럴 레이즈·인버티드 로우·행잉 니 레이즈)·하체(스쿼트·런지·불가리안·데드리프트·RDL·힙 쓰러스트·글루트 브리지·카프 레이즈)로 운동 파일에 적는다.

- [ ] **Step 1: `failure.test.ts` 쓰기** — 다음 각각 `detectFailure` 결과:
  - `notCompleted_pending`: count 9, 목표 12, pending depth 30 → `{ attempt: 10, reason: 'notCompleted' }`
  - `notCompleted_abort`(컬처럼 turn 못 감): count 7, 목표 10, lastAbort depth 25 → `{ attempt: 8, reason: 'notCompleted' }`
  - `stop_motion_ignored`: pending.startT ≥ ignoreAfterT → null
  - `too_small_attempt`: pending depth 10(< 20) → null
  - `partialLast_at_target`: count 10, 목표 10, roms 앞 9개 100, 마지막 50 → `{ attempt: 10, reason: 'partialLast' }`
  - `normal_last_rep`: 마지막 rom 90 → null
  - `zero_reps`: count 0, pending 있음 → null
  - `seconds_target`: target seconds → null
  - `config_off`: config null → null
- [ ] **Step 2: 실패 확인** — `npx vitest run test/session/failure.test.ts` FAIL
- [ ] **Step 3: `detectFailure`와 `FAILURE_GROUPS`·`failureGroup` 구현**
- [ ] **Step 4: 엔진 `probe`·`topBefore`와 트래커 `failureProbe`, SetRunner 연결.** SetRunner는 finish에서 `FAILURE_GROUPS[group]`이 `enabled`일 때만 config를 넘긴다(시험은 이 표를 바꿔 켠다). `setRunnerFailure.test.ts`: 벤치 신호 열로 6회 뒤 내려가서 멈춘 채 idle로 끝나면 `failure: { attempt: 7, reason: 'notCompleted' }`(유형을 켠 경우), 꺼진 경우 `failure: null`; 목표 도달 세트는 null; 세트 끝 버튼 직전 움직임은 null.
- [ ] **Step 5: 확인** — core 전체 시험·타입 검사 통과(기존 카운터 시험은 그대로).
- [ ] **Step 6: 커밋** — `feat: 세트 마지막 시도 실패 판정(유형별 기준, 처음에는 꺼짐)`

### Task 4: 코치 실패 결론과 피로 결론 빼기

**Files:**
- Modify: `packages/core/src/coach/types.ts`(KINDS, ExerciseSummary), `packages/core/src/coach/buildFacts.ts`, `packages/core/src/coach/evidence.ts`(필요하면), `packages/core/src/exercises/catalog/squat.ts`(안전 문구), `apps/app/src/coach/summarize.ts`, `packages/core/src/coach/train/synth.ts`(새 kind를 만들지 않게)
- Test: `packages/core/test/coach/buildFactsFailure.test.ts`(새 파일), `packages/core/test/coachBranchesSnapshot.test.ts`(갈래 더하기), `apps/app/test/coachSummarize.test.ts`

**Interfaces:**
- Consumes: `SetLog.failure`(Task 3).
- Produces: `ExerciseSummary.failedSets?: { setNo: number; side?: 'left' | 'right'; targetReps: number; done: number }[]` — `done`은 `notCompleted`면 count, `partialLast`면 count − 1. `setNo`는 루틴 세트 번호(1부터). 실패 없는 블록·옛 기록은 없음.
- Produces: `KINDS`에 `'failure'`를 더한다(`'fatigue'`는 옛 기록 호환으로 남기되 `buildCoachFacts`는 만들지 않는다).

결론 규칙(`buildCoachFacts`):
- 고를 세트: `targetReps − done`이 가장 큰 세트(같으면 앞 세트).
- 사실 문장: 세트가 하나면 `목표 {t}회 중 {d}회를 하고 {d+1}번째 시도에서 실패했습니다`, 둘 이상이면 앞에 `{setNo}세트에서 `(한쪽 운동은 `{setNo}세트 왼쪽에서 `).
- 위험 운동(안전 문구에 "실패 지점"이 든 운동·도구. 노르딕 컬은 실패 대상이 아니라 해당 없음): 결론 `kind: 'failure'`, `{사실 문장}. 혼자 할 때는 실패 지점까지 하지 마시길 바랍니다. 다음 운동은 한두 회 남기고 세트를 끝내시길 바랍니다`. 순서: 촬영 문제 바로 다음(자세 결론보다 먼저).
- 그 밖(`targetReps − done`이 1~2): `{사실 문장}. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`(맨몸이면 `같은 무게로` 대신 `다음 운동도 목표 횟수를 채워 보시길 바랍니다`).
- 3 이상, 무게 있음: `{사실 문장}. 무게가 무거웠던 것으로 보입니다. 다음 운동은 무게를 한 단계 내려 목표 횟수를 채워 보시길 바랍니다`.
- 3 이상, 맨몸: `{사실 문장}. 다음 운동은 목표 횟수를 줄여 보시길 바랍니다`.
- 순서: 촬영 → 위험 운동 실패 → (무게 올림·무게 내림·판정 나빠짐·안내 나빠짐: 지금 그대로) → 실패 → 오늘 걸린 자세 항목 → 모두 좋아짐 → 이어 가기. 첫 기록도 실패가 있으면 첫 기록 결론 대신 실패 결론을 쓴다(첫 기록 머리말은 문장 틀이 붙인다).
- 실패보다 앞선 결론이 나오면 그 결론 앞에 실패 사실 문장을 사실 문장으로 붙인다(위험 운동 안전 안내는 앞서므로 해당 없음).
- 피로 결론(`fatigueRule`)을 뺀다. 반복 속도 저하 항목은 기록 칸에만 남는다.
- 바벨 스쿼트 안전 문구: `squat.ts`에 `safety: { note: '안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다.', onlyEquipment: 'barbell' }`.

- [ ] **Step 1: `buildFactsFailure.test.ts` 쓰기** — 결론 문자열 그대로 확인:
  - `failure_short_1`: 덤벨 컬 10kg, 목표 10, done 9 → 결론 `목표 10회 중 9회를 하고 10번째 시도에서 실패했습니다. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`
  - `failure_short_4_weighted`: 목표 12, done 8 → `…무게가 무거웠던 것으로 보입니다. 다음 운동은 무게를 한 단계 내려 목표 횟수를 채워 보시길 바랍니다`
  - `failure_short_4_bodyweight`: 푸시업 목표 12, done 8 → `…다음 운동은 목표 횟수를 줄여 보시길 바랍니다`
  - `failure_unsafe_barbell_bench`: 바벨 벤치 실패 + 판정 항목 나빠짐 → kind 'failure', 안전 안내 결론
  - `failure_unsafe_barbell_squat`: 바벨 스쿼트 실패 → 안전 안내. 덤벨 스쿼트 실패 → 일반 실패 결론
  - `failure_after_posture`: 판정 항목 나빠짐 + 실패(위험 운동 아님) → kind 'judgeWorse', 결론이 실패 사실 문장으로 시작
  - `failure_multi_set`: 2세트 done 9/10, 3세트 done 7/10 → `3세트에서 목표 10회 중 7회를…`
  - `no_failed_sets_unchanged`: failedSets 없음 → 같은 입력의 지금 결과와 같다(피로 갈래 제외)
  - `fatigue_not_produced`: 반복 속도 저하 항목이 걸린 요약 → kind 'fatigue'가 아니다
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — `summarize.ts`의 `failedSets`(한쪽 운동은 하위 세트 쪽을 `side`로), `buildFacts.ts` 규칙, 안전 문구, synth가 'failure'를 만들지 않게.
- [ ] **Step 4: 고정 입력 갱신** — `coachBranchesSnapshot.test.ts`에 갈래 넷(일반 1~2, 3 이상 무게, 3 이상 맨몸, 위험 운동)을 더하고 `npx vitest run test/coachBranchesSnapshot.test.ts -u`로 고정. 바뀐 `coach-branches.json`의 실패 갈래 renderTemplate 문장을 보고서에 그대로 옮긴다(사용자 확인용).
- [ ] **Step 5: 확인** — core·app 전체 시험·타입 검사 통과.
- [ ] **Step 6: 커밋** — `feat: 실패 결론 넣고 피로 결론 빼기`

### Task 5: 예시 모으기와 기준값 정하기(사용자와 함께)

**Files:**
- Create: `packages/core/scripts/failureReplay.mts`(신호 기록을 카운터에 다시 넣어 판정하는 스크립트, 개인 자료 경로는 인자로 받는다)
- Modify: `packages/core/src/exercises/failureGroups.ts`(값과 `enabled`)
- Create: `docs/reports/실패 지점 기준값.md`와 PDF(요약 수치만)

**Interfaces:**
- Consumes: `SetLog.signalTrace`(Task 1), `detectFailure`·`FAILURE_GROUPS`(Task 3).
- Produces: 스크립트 사용법 `npx tsx packages/core/scripts/failureReplay.mts <session.json…> --labels <labels.json>` → 유형별 실패 세트 수·실패 아닌 세트 수·잘못 잡음·놓침을 `minAttemptDepth`·`partialRatio` 후보 값마다 표로 출력. `labels.json` 형식: `{ "<sessionId>/<exerciseIndex>/<setIndex>": "fail" | "notFail" }`.

- [ ] **Step 1: 사용자에게 예시 촬영을 부탁** — Task 1~4가 들어간 앱을 폰에 설치한 뒤, 유형마다 실패까지 간 세트와 그냥 그만둔 세트·목표를 채운 세트를 찍는다(바벨 벤치·바벨 스쿼트는 실패까지 하지 않는다). 폰 기록을 `D:/work-out-mate-data/phone-pull/<날짜>/`로 가져오고, 세트마다 실패였는지 사용자가 직접 `labels.json`에 표시한다.
- [ ] **Step 2: 스크립트 쓰기와 시험** — 손으로 만든 session·labels로 표 숫자가 맞는지 `packages/core/test/scripts/failureReplay.test.ts`에서 확인.
- [ ] **Step 3: 값 고르기** — 유형마다 실패 아닌 세트에서 잘못 잡음이 0인 값 가운데 놓침이 가장 적은 값. 실패 세트와 실패 아닌 세트가 유형마다 각각 3개 이상일 때만 그 유형을 `enabled: true`로 한다. 모자란 유형은 꺼 둔다.
- [ ] **Step 4: 보고서** — 유형별 세트 수, 고른 값, 잘못 잡음·놓침 수(세션 이름·날짜 없이). 사람 말로 쓴 PDF를 사용자에게 보낸다.
- [ ] **Step 5: 확인·커밋** — core·app 시험·타입 검사 통과 후 `feat: 실패 판정 기준값 정하고 확인된 유형 켜기`
