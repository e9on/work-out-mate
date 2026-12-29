# 실패 지점 잡기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 폰 운동 중 반복 세기가 반복을 놓치는 문제를 고치고, 운동 뒤 2D 분석(MediaPipe Heavy)으로 세트 마지막 시도의 실패를 잡아 코치 결론(목표보다 모자란 정도별 권유, 위험 운동 안전 안내)에 넣고 피로 결론을 뺀다.

**Architecture:** 먼저 개발용 기록으로 폰 운동 중 lite 관절 값을 세트마다 저장해, 같은 영상을 PC에서 돌린 값과 비교해 놓치는 원인을 찾는다(Task 1~2). 운동 뒤 분석은 세트 전체를 읽고 이미 있는 2D 반복 나누기(`segmentReps`)로 반복을 다시 센 뒤, 순수 함수 `detectFailure`로 마지막 시도를 판정해 분석 기록에 남긴다(Task 3~4). 판정 기준은 동작 유형(밀기·당기기·하체)별 표에 있고 처음에는 모두 꺼져 있다. 앱 요약이 세트별 실패를 넘기면 core `buildCoachFacts`가 실패 결론을 만든다(Task 5). 기준값은 사용자가 찍은 예시로 정한다(Task 6).

**Tech Stack:** TypeScript, vitest(core·app), React 앱(Capacitor Android), MediaPipe lite(운동 중)·Heavy(운동 뒤).

**Spec:** `docs/superpowers/specs/2026-12-29-failure-point-design.md`

## Global Constraints

- 사용자에게 보이는 글은 한국어. 코치 말은 모두 "다."로 끝나고 "~하십시오" 대신 "~하시길 바랍니다", 안전 경고는 "~해야 합니다". 논문 저자·연도를 넣지 않는다.
- 코치 말의 숫자는 기록에 있는 값만 쓴다(목표 횟수, 해낸 횟수, 시도 번호, 세트 번호).
- 판정은 코드 규칙이다. Claude는 실패 여부를 판정하거나 라벨을 붙이지 않는다. 예시 라벨은 사용자가 붙인다.
- 개인 영상·관절 기록·라벨 목록은 `D:/work-out-mate-data/` 아래에 두고 커밋하지 않는다. 저장소(PUBLIC)에는 요약 수치만 올린다.
- 비상업 데이터·비상업 모델(RTMPose 등)을 출시판에 쓰지 않는다. 새 관절 모델·학습 모델을 쓰지 않는다.
- 실패 대상이 아닌 것: 버티기 운동, 목표가 `seconds`인 세트, `negative`, `nordicCurl`, 번갈아 방식 세트, 영상이 없거나 분석이 없는 세트. 한쪽 운동은 쪽마다 세트로 본다.
- 기준값은 실패가 아닌 세트를 실패로 잡는 일이 0이 되는 쪽으로 고른다. 예시로 확인한 동작 유형만 켠다(유형마다 실패 3세트 이상, 실패 아님 3세트 이상).
- 바닥 근처에서 머문 시간만으로는 실패로 보지 않는다(천천히 다 올린 반복은 실패가 아니다).
- 개발용 기록은 `import.meta.env.DEV || import.meta.env.VITE_DEV_TRACE === '1'`일 때만 켜고 출시판에서는 꺼져 있다.
- 시험: core·app 각 폴더에서 `npx vitest run --maxWorkers=3`와 `npm run -s typecheck`, app `npm run -s build`. 앱 버전: 기능 PR은 부 버전(`apps/app/package.json` 3번째 줄, `package-lock.json` 앱 항목).
- 작업마다 새 검토자가 점검한다. 깨끗한 코드(죽은 코드·중복 없음, 이름이 뜻과 맞음)를 지킨다.

## Review Focus

1. 세트 끝 버튼·그만하기를 누르려고 움직인 동작 → 실패로 잡지 않는다(끝 시각 직전 되돌리기 창 안에서 시작한 움직임 무시). Task 4에 시험.
2. 천천히 버티다 끝까지 올린 마지막 반복 → 실패 아님. Task 4에 시험.
3. Heavy가 관절을 자주 놓친 세트 → 2D 횟수와 실패 판정을 쓰지 않고 운동 중 횟수를 쓴다(`trusted: false`). Task 3에 시험.
4. 옛 기록(`recount`·`failure` 없음)과 꺼진 유형 → 요약·코치가 예전과 똑같이 동작한다. Task 5에 시험.
5. 자세 결론과 실패가 함께 있을 때 → 자세 결론의 권유를 쓰고 실패 사실 문장은 결론 앞에 넣는다. 위험 운동 실패는 자세 결론보다 먼저 안전 안내. Task 5에 시험.

---

### Task 1: 개발용 운동 중 관절 기록

**Files:**
- Modify: `apps/app/src/form/setCapture.ts`(세트마다 lite 프레임 모으기, boxes를 모으는 같은 자리), `apps/app/src/form/types.ts`(SetVideo에 필드), 저장소 스키마가 필요하면 `apps/app/src/storage/idbStorage.ts`
- Create: `apps/app/src/form/devTrace.ts`(켬 여부와 프레임 줄이기)
- Test: `apps/app/test/devTrace.test.ts`

**Interfaces:**
- Produces: `DEV_TRACE_ENABLED: boolean`, `toTraceFrame(f: PoseFrame, epochT: number): TraceFrame`, `type TraceFrame = { t: number; image: [number, number, number, number][]; world: [number, number, number, number][] }`(x, y, z, visibility, 소수 4자리), `SetVideo.devFrames?: TraceFrame[]` — 켜져 있을 때만 세트 동안 카운터에 넘긴 모든 프레임을 담는다. 꺼져 있으면 필드가 없다.

- [ ] **Step 1: 실패하는 시험** — `trace_off_no_field`: 꺼져 있으면 저장한 SetVideo에 `devFrames`가 없다. `trace_on_records_all_frames`: 켜져 있으면 세트 동안 넣은 프레임 수와 `devFrames` 길이가 같고, 첫 프레임 image[13]이 입력값을 소수 4자리로 반올림한 값이다. `trace_frame_size`: 33점 프레임 하나의 JSON 길이가 2,000자 이하다.
- [ ] **Step 2: 실패 확인** — `cd apps/app && npx vitest run test/devTrace.test.ts` FAIL
- [ ] **Step 3: 구현**
- [ ] **Step 4: 확인** — 새 시험 PASS, app 전체 시험·타입 검사·빌드 통과, core 시험 통과.
- [ ] **Step 5: 개발판 APK** — `VITE_DEV_TRACE=1`로 빌드한 APK를 만든다(지금 개발판 빌드 방식 그대로). 설치는 사용자가 폰을 연결한 뒤 한다.
- [ ] **Step 6: 커밋** — `feat(app): 개발용 운동 중 관절 기록`

### Task 2: 폰에서만 반복을 놓치는 원인 찾고 고치기 (사용자와 함께)

**Files:** 원인에 따라 정한다(후보: `packages/core/src/counter/*`, `packages/core/src/exercises/signals.ts`의 가시성 기준, 앱이 카운터에 프레임을 넘기는 곳).
- Test: 원인을 재현하는 core 또는 app 시험(손으로 만든 신호 열, 개인 기록을 그대로 넣지 않는다)

- [ ] **Step 1: 기록 모으기** — 사용자가 Task 1 개발판으로 벤치(바벨 또는 덤벨)와 티바 로우를 몇 세트 한다. 기록·영상을 `D:/work-out-mate-data/phone-pull/<날짜>/`로 가져온다(`devFrames` 포함).
- [ ] **Step 2: 원인 찾기(superpowers:systematic-debugging)** — 세트마다 (a) 폰 `devFrames`를 core `replay`에 넣은 횟수, (b) 폰이 실제 기록한 횟수, (c) 같은 영상을 PC lite로 돌려 `replay`한 횟수를 비교한다. (a)≠(b)면 앱이 카운터에 프레임을 넘기는 과정, (a)=(b)≠(c)면 폰 lite 값 자체(가시성·좌표)가 원인이다. 갈리는 지점의 값을 그래프로 본다.
- [ ] **Step 3: 실패하는 시험** — 원인을 재현하는 입력으로 지금 코드가 반복을 놓치는 시험.
- [ ] **Step 4: 원인 하나만 고치기** — 기존 반복 세기 고정 시험이 모두 그대로 통과해야 한다.
- [ ] **Step 5: 확인** — core·app 전체 시험·타입 검사·빌드 통과. 고친 개발판으로 사용자가 같은 운동을 다시 해, 폰 횟수와 영상 횟수가 같은지 요약 수치로 보고한다.
- [ ] **Step 6: 커밋** — `fix: (원인) 때문에 폰에서 반복을 놓치던 문제 고치기`

### Task 3: 운동 뒤 2D로 세트 전체 반복 다시 세기

**Files:**
- Modify: `apps/app/src/form/analysisQueue.ts`(readFrames가 세트 전체를 읽음, 다시 센 결과 저장), `apps/app/src/form/types.ts`(분석 기록 필드)
- Create: `packages/core/src/form/recount.ts`
- Test: `packages/core/test/form/recount.test.ts`, `apps/app/test/analysisQueueRecount.test.ts`

**Interfaces:**
- Produces: `recountSet(spec: ExerciseSpec, view: View, frames: KpFrame[]): { reps: RepTiming[]; trusted: boolean; gapRatio: number }` — `segmentReps` 결과와, 신호 관절이 안 보인 프레임 비율 `gapRatio`. `trusted`는 `gapRatio ≤ RECOUNT_MAX_GAP_RATIO`(처음 값 0.2, Task 6에서 확인)일 때 true.
- Produces: 분석 기록 `recount?: { count: number; trusted: boolean; gapRatio: number }`. 세트 기록의 `count`는 바꾸지 않는다(기록을 2D 횟수로 바로잡을지는 Task 6 뒤 사용자와 정한다).

- [ ] **Step 1: 실패하는 시험(core)** — `recount_clean`: 손으로 만든 팔꿈치 각도 열(170°↔50°, 8회)로 8회·trusted true. `recount_gappy`: 같은 열에서 바닥 근처 프레임 30%의 점수를 0으로 → trusted false. `recount_hold`: 버티기 설정은 `segmentReps`와 같은 가짜 반복 하나.
- [ ] **Step 2: 실패하는 시험(app)** — 분석 대기열이 반복 시각 앞뒤 3초가 아니라 세트 시작~끝 프레임을 모두 읽는다(가짜 모델이 받은 시각 범위로 확인). 분석 기록에 `recount`가 저장된다. 기존 판정 결과(items)는 그대로다.
- [ ] **Step 3: 구현** — `REP_MARGIN_MS` 범위 대신 세트 기록의 `startT`~`endT`를 읽는다. 판정(items)은 지금처럼 운동 중 반복 시각을 쓴다.
- [ ] **Step 4: 확인** — 새 시험 PASS, core·app 전체·타입 검사·빌드 통과.
- [ ] **Step 5: 저장된 세트로 보고** — PC에 있는 본인 세트(벤치 33kg, 티바 로우 등)의 Heavy 프레임으로 `recountSet`을 돌린 횟수·trusted를 요약 수치만 보고한다(스크립트는 스크래치에).
- [ ] **Step 6: 커밋** — `feat: 운동 뒤 2D로 세트 전체 반복 다시 세기`

### Task 4: 마지막 시도 실패 판정

**Files:**
- Create: `packages/core/src/form/failure.ts`, `packages/core/src/exercises/failureGroups.ts`
- Modify: `packages/core/src/exercises/catalog/types.ts`(운동 항목 `failureGroup`), 대상 운동 파일들, `apps/app/src/form/analysisQueue.ts`(판정 결과 저장)
- Test: `packages/core/test/form/failure.test.ts`, `apps/app/test/analysisQueueFailure.test.ts`

**Interfaces:**
- Consumes: `recountSet`(Task 3).
- Produces: `type FailureGroup = 'push' | 'pull' | 'legs'`, `type FailureConfig = { minAttemptDeg: number; partialRatio: number }`, `FAILURE_GROUPS: Record<FailureGroup, FailureConfig & { enabled: boolean }>`(처음 셋 다 `enabled: false`, 시험용 값 `minAttemptDeg: 20, partialRatio: 0.6`), 운동 항목 `failureGroup?: FailureGroup`.
- Produces: `type SetFailure = { attempt: number; reason: 'notCompleted' | 'partialLast' }`, 분석 기록 `failure?: SetFailure | null`.
- Produces: `detectFailure(input: { trace: { t: number; deg: number }[]; restSide: 'high' | 'low'; reps: RepTiming[]; targetReps: number | null; setEndT: number; ignoreAfterT: number; config: FailureConfig | null }): SetFailure | null`.

`detectFailure` 규칙(이 순서):
1. `config === null`, `targetReps === null`, `reps.length === 0` → null.
2. **끝까지 못 함(`notCompleted`)**: `reps.length < targetReps`이고, 마지막 반복 끝 뒤 `ignoreAfterT` 전에 신호가 쉬는 값(앞 반복들 쉬는 쪽 극값 중앙값)에서 `minAttemptDeg` 넘게 벗어났다가 세트 끝까지 쉬는 값 15° 안으로 돌아오지 못했다 → `{ attempt: reps.length + 1, reason: 'notCompleted' }`.
3. **크게 다른 마지막 반복(`partialLast`)**: `reps.length ≥ 3`이고 마지막 반복의 움직임 범위가 앞 반복들 중앙값의 `partialRatio`배보다 작고, 그 반복 뒤 쉬는 값 15° 안으로 돌아오지 못했다 → `{ attempt: reps.length, reason: 'partialLast' }`. 돌아왔으면(천천히 다 올림) null.
4. 아니면 null.

`ignoreAfterT`는 세트가 `manual`·`button`으로 끝났으면 `setEndT − 1500`(되돌리기 창), 그 밖은 `setEndT`. 대상: `failureGroup`이 있고 그 유형이 `enabled`이며 `recount.trusted`인 세트. 유형: 밀기(벤치·인클라인·푸시업·숄더·오버헤드 프레스·플라이·로프 푸시다운·오버헤드 트라이셉스 익스텐션), 당기기(턱걸이·랫풀다운·원암 랫풀다운·로우들·컬들·레터럴 레이즈·인버티드 로우·행잉 니 레이즈), 하체(스쿼트·런지·불가리안·데드리프트·RDL·힙 쓰러스트·글루트 브리지·카프 레이즈). 버티기·`negative`·`nordicCurl`은 넣지 않는다.

- [ ] **Step 1: `failure.test.ts` 쓰기** — 손으로 만든 각도 열로:
  - `not_completed_press`: 목표 10, 9회 뒤 170°→60°로 내려가 세트 끝까지 못 올라옴 → `{ attempt: 10, reason: 'notCompleted' }`
  - `not_completed_pull`: 목표 12, 7회 뒤 움직이기 시작해 끝 지점에 못 닿고 멈춘 채 끝 → `{ attempt: 8, reason: 'notCompleted' }`
  - `slow_but_completed`: 마지막 반복이 바닥 근처 4초 머문 뒤 끝까지 올라옴 → null
  - `partial_not_returned`: 마지막 반복 범위 50%, 돌아오지 못함 → `partialLast`
  - `partial_returned`: 범위 50%이지만 돌아옴 → null
  - `stop_motion_ignored`: `ignoreAfterT` 뒤 시작한 움직임 → null
  - `small_wiggle`: 15° 흔들림 → null
  - `target_reached_clean`: 목표 도달, 마지막 반복 정상 → null
  - `no_target` / `config_off` / `zero_reps` → null
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — `failure.ts`, `failureGroups.ts`, 운동 파일의 `failureGroup`.
- [ ] **Step 4: 분석 대기열 연결** — `recount.trusted`이고 유형이 켜진 세트만 `detectFailure`를 부르고 `failure`를 저장한다. 그 밖은 `null`. app 시험: 꺼진 유형은 null, 켠 유형(시험에서 표를 바꿔 켬)은 판정값, trusted false는 null.
- [ ] **Step 5: 확인** — core·app 전체 시험·타입 검사·빌드 통과.
- [ ] **Step 6: 커밋** — `feat: 세트 마지막 시도 실패 판정(유형별 기준, 처음에는 꺼짐)`

### Task 5: 코치 실패 결론과 피로 결론 빼기

**Files:**
- Modify: `packages/core/src/coach/types.ts`(KINDS, ExerciseSummary), `packages/core/src/coach/buildFacts.ts`, `packages/core/src/exercises/catalog/squat.ts`(안전 문구), `apps/app/src/coach/summarize.ts`, `apps/app/src/coach/coachModel.ts`(`COACH_RULES_VERSION` 5), `packages/core/src/coach/train/synth.ts`(새 kind를 만들지 않게)
- Test: `packages/core/test/coach/buildFactsFailure.test.ts`, `packages/core/test/coachBranchesSnapshot.test.ts`, `apps/app/test/coachSummarize.test.ts`

**Interfaces:**
- Consumes: 분석 기록 `failure`, `recount`(Task 3·4).
- Produces: `ExerciseSummary.failedSets?: { setNo: number; side?: 'left' | 'right'; targetReps: number; done: number }[]` — `done`은 `notCompleted`면 2D로 센 반복 수, `partialLast`면 그보다 1 적다. `setNo`는 루틴 세트 번호(1부터). 실패 없는 블록·옛 기록은 없음.
- Produces: `KINDS`에 `'failure'`(`'fatigue'`는 옛 기록 호환으로 남기되 만들지 않는다).

결론 규칙(`buildCoachFacts`):
- 고를 세트: `targetReps − done`이 가장 큰 세트(같으면 앞 세트).
- 사실 문장: 세트가 하나면 `목표 {t}회 중 {d}회를 하고 {d+1}번째 시도에서 실패했습니다`, 둘 이상이면 앞에 `{setNo}세트에서 `(한쪽 운동은 `{setNo}세트 왼쪽에서 `).
- 위험 운동(안전 문구에 "실패 지점"이 든 운동·도구): `{사실 문장}. 혼자 할 때는 실패 지점까지 하지 마시길 바랍니다. 다음 운동은 한두 회 남기고 세트를 끝내시길 바랍니다`. 순서: 촬영 문제 바로 다음.
- 그 밖, 모자람 1~2회: `{사실 문장}. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`(맨몸이면 `다음 운동도 목표 횟수를 채워 보시길 바랍니다`).
- 3회 이상, 무게 있음: `{사실 문장}. 무게가 무거웠던 것으로 보입니다. 다음 운동은 무게를 한 단계 내려 목표 횟수를 채워 보시길 바랍니다`.
- 3회 이상, 맨몸: `{사실 문장}. 다음 운동은 목표 횟수를 줄여 보시길 바랍니다`.
- 순서: 촬영 → 위험 운동 실패 → (무게 올림·무게 내림·판정 나빠짐·안내 나빠짐) → 실패 → 오늘 걸린 자세 항목 → 모두 좋아짐 → 이어 가기. 첫 기록도 실패가 있으면 실패 결론.
- 실패보다 앞선 자세 결론이 나오면 그 결론 앞에 실패 사실 문장을 붙인다.
- 피로 결론(`fatigueRule`)을 뺀다.
- 바벨 스쿼트 안전 문구: `squat.ts`에 `safety: { note: '안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다.', onlyEquipment: 'barbell' }`.

- [ ] **Step 1: `buildFactsFailure.test.ts` 쓰기** — 결론 문자열 그대로:
  - `failure_short_1`: 덤벨 컬 10kg, 목표 10, done 9 → `목표 10회 중 9회를 하고 10번째 시도에서 실패했습니다. 다음 운동도 같은 무게로 목표 횟수를 채워 보시길 바랍니다`
  - `failure_short_4_weighted`: 목표 12, done 8 → `…무게가 무거웠던 것으로 보입니다. 다음 운동은 무게를 한 단계 내려 목표 횟수를 채워 보시길 바랍니다`
  - `failure_short_4_bodyweight`: 푸시업 목표 12, done 8 → `…다음 운동은 목표 횟수를 줄여 보시길 바랍니다`
  - `failure_unsafe_barbell_bench`: 바벨 벤치 실패 + 판정 항목 나빠짐 → kind 'failure', 안전 안내
  - `failure_unsafe_barbell_squat` / 덤벨 스쿼트 → 안전 안내 / 일반 실패 결론
  - `failure_after_posture`: 판정 나빠짐 + 실패(위험 운동 아님) → kind 'judgeWorse', 결론이 실패 사실 문장으로 시작
  - `failure_multi_set`: 2세트 done 9/10, 3세트 done 7/10 → `3세트에서 목표 10회 중 7회를…`
  - `no_failed_sets_unchanged`: failedSets 없음 → 지금 결과와 같다(피로 갈래 제외)
  - `fatigue_not_produced`: 반복 속도 저하 항목이 걸린 요약 → kind가 'fatigue'가 아니다
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현** — summarize의 `failedSets`(한쪽 운동은 쪽을 `side`로), buildFacts 규칙, 안전 문구, synth가 'failure'를 만들지 않게, 규칙판 5.
- [ ] **Step 4: 고정 입력 갱신** — `coachBranchesSnapshot.test.ts`에 갈래 넷(1~2회, 3회 이상 무게, 3회 이상 맨몸, 위험 운동)을 더하고 `-u`로 고정. 실패 갈래 renderTemplate 문장을 보고서에 그대로 옮긴다(사용자 확인용).
- [ ] **Step 5: 확인** — core·app 전체 시험·타입 검사·빌드 통과.
- [ ] **Step 6: 커밋** — `feat: 실패 결론 넣고 피로 결론 빼기`

### Task 6: 예시 모으기와 기준값 정하기 (사용자와 함께)

**Files:**
- Create: `packages/core/scripts/failureReplay.ts`(분석 기록을 다시 판정, 개인 자료 경로는 인자)
- Modify: `packages/core/src/exercises/failureGroups.ts`(값과 `enabled`), `packages/core/src/form/recount.ts`(`RECOUNT_MAX_GAP_RATIO` 확인)
- Create: `docs/reports/실패 지점 기준값.md`와 PDF(요약 수치만)

**Interfaces:**
- Consumes: `recountSet`, `detectFailure`, `FAILURE_GROUPS`.
- Produces: `npx tsx packages/core/scripts/failureReplay.ts <session.json…> --labels <labels.json>` → 유형별 실패·실패 아님 세트 수, `minAttemptDeg`·`partialRatio` 후보마다 잘못 잡음·놓침 표. `labels.json`: `{ "<sessionId>/<exerciseIndex>/<setIndex>": "fail" | "notFail" }`.

- [ ] **Step 1: 사용자 촬영** — Task 1~5가 들어간 개발판으로, 유형마다 실패까지 간 세트와 실패하지 않은 세트(목표 채움, 천천히 다 올림, 그냥 그만둠)를 찍는다. 바벨 벤치·바벨 스쿼트는 실패까지 하지 않는다. 기록을 PC로 가져오고 사용자가 `labels.json`에 표시한다.
- [ ] **Step 2: 스크립트와 시험** — 손으로 만든 session·labels로 표 숫자가 맞는지 `packages/core/test/scripts/failureReplay.test.ts`.
- [ ] **Step 3: 값 고르기** — 유형마다 실패 아님에서 잘못 잡음 0인 값 중 놓침이 가장 적은 값. 실패 3세트·실패 아님 3세트 이상이고 Heavy `trusted`인 유형만 `enabled: true`. 모자란 유형은 꺼 둔다.
- [ ] **Step 4: 보고서** — 유형별 세트 수, 고른 값, 잘못 잡음·놓침(세션 이름·날짜 없이), 사람 말로 쓴 PDF를 사용자에게 보낸다. 2D 횟수로 세트 기록을 바로잡을지 사용자에게 묻는다.
- [ ] **Step 5: 확인·커밋** — core·app 시험·타입 검사 통과 후 `feat: 실패 판정 기준값 정하고 확인된 유형 켜기`
