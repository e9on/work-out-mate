# 실패 지점 잡기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 폰 운동 중 반복 세기가 반복을 놓치는 문제를 고치고, 사용자가 세트 끝에 버튼으로 남긴 실패를 코치 결론(목표보다 모자란 정도별 권유, 위험 운동 안전 안내)에 넣고 피로 결론을 뺀다.

**Architecture:** 개발용 기록으로 폰 운동 중 lite 관절 값을 세트마다 저장해, 같은 영상을 PC에서 돌린 값과 비교해 놓치는 원인을 찾는다(Task 1~2). 목표보다 적게 끝난 세트는 사용자가 "실패 지점 도달 / 그냥 그만둠"을 고르고 세트 기록 `shortEnd`에 남는다(Task 1b). 앱 요약이 실패 세트를 넘기면 core `buildCoachFacts`가 실패 결론을 만든다(Task 3). 영상 판정은 보류한다.

**Tech Stack:** TypeScript, vitest(core·app), React 앱(Capacitor Android), MediaPipe lite(운동 중)·Heavy(운동 뒤).

**Spec:** `docs/superpowers/specs/2026-12-29-failure-point-design.md`

## Global Constraints

- 사용자에게 보이는 글은 한국어. 코치 말은 모두 "다."로 끝나고 "~하십시오" 대신 "~하시길 바랍니다", 안전 경고는 "~해야 합니다". 논문 저자·연도를 넣지 않는다.
- 코치 말의 숫자는 기록에 있는 값만 쓴다(목표 횟수, 해낸 횟수, 시도 번호, 세트 번호).
- 실패 여부는 사용자가 버튼으로 정한다. Claude는 실패 여부를 판정하거나 라벨을 붙이지 않는다.
- 개인 영상·관절 기록·라벨 목록은 `D:/work-out-mate-data/` 아래에 두고 커밋하지 않는다. 저장소(PUBLIC)에는 요약 수치만 올린다.
- 비상업 데이터·비상업 모델(RTMPose 등)을 출시판에 쓰지 않는다. 새 관절 모델·학습 모델을 쓰지 않는다.
- 실패 대상이 아닌 것: 버티기 운동, 목표가 `seconds`인 세트, `negative`, `nordicCurl`, 번갈아 방식 세트, 영상이 없거나 분석이 없는 세트. 한쪽 운동은 쪽마다 세트로 본다.
- 기준값은 실패가 아닌 세트를 실패로 잡는 일이 0이 되는 쪽으로 고른다. 예시로 확인한 동작 유형만 켠다(유형마다 실패 3세트 이상, 실패 아님 3세트 이상).
- 바닥 근처에서 머문 시간만으로는 실패로 보지 않는다(천천히 다 올린 반복은 실패가 아니다).
- 개발용 기록은 `import.meta.env.DEV || import.meta.env.VITE_DEV_TRACE === '1'`일 때만 켜고 출시판에서는 꺼져 있다.
- 시험: core·app 각 폴더에서 `npx vitest run --maxWorkers=3`와 `npm run -s typecheck`, app `npm run -s build`. 앱 버전: 기능 PR은 부 버전(`apps/app/package.json` 3번째 줄, `package-lock.json` 앱 항목).
- 작업마다 새 검토자가 점검한다. 깨끗한 코드(죽은 코드·중복 없음, 이름이 뜻과 맞음)를 지킨다.

## Review Focus

1. 폰이 반복을 놓쳐 목표를 채운 세트에도 버튼이 뜬 경우 → 사용자가 고르지 않으면 실패로 보지 않는다. Task 3에 시험(버튼 없음은 실패 결론 아님).
2. "그냥 그만둠"을 고른 세트 → 실패 결론이 나오지 않고 지금 결론 그대로. Task 3에 시험.
3. 한쪽 운동에서 한쪽만 실패 → 사실 문장에 쪽 이름이 붙는다. Task 3에 시험.
4. 옛 기록(`shortEnd` 없음) → 요약·코치가 예전과 똑같이 동작한다(피로 갈래 제외). Task 3에 시험.
5. 자세 결론과 실패가 함께 있을 때 → 자세 결론의 권유를 쓰고 실패 사실 문장은 결론 앞에 넣는다. 위험 운동 실패는 자세 결론보다 먼저 안전 안내. Task 3에 시험.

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

### Task 1b: 세트 끝 버튼 (완료, 2026-12-30 사용자 결정으로 추가)

요구사항은 `.superpowers/sdd/2026-12-29-failure-point/task-1b-brief.md`에 있다. 목표보다 적게 끝난 반복 세트에 "실패 지점 도달 / 그냥 그만둠"을 남기고 세트 기록 `shortEnd?: 'failure' | 'stopped'`로 저장한다. 검토 통과(44bf439). 남은 사소: 요약 화면 저장이 엔진 저장 순서와 따로 도는 드문 덮어쓰기 틈, `ShortEndAsk` 타입 이름.

### Task 2: 폰에서만 반복을 놓치는 원인 찾고 고치기 (사용자와 함께)

**Files:** 원인에 따라 정한다(후보: `packages/core/src/counter/*`, `packages/core/src/exercises/signals.ts`의 가시성 기준, 앱이 카운터에 프레임을 넘기는 곳).
- Test: 원인을 재현하는 core 또는 app 시험(손으로 만든 신호 열, 개인 기록을 그대로 넣지 않는다)

- [ ] **Step 1: 기록 모으기** — 사용자가 Task 1 개발판으로 벤치(바벨 또는 덤벨)와 티바 로우를 몇 세트 한다. 기록·영상을 `D:/work-out-mate-data/phone-pull/<날짜>/`로 가져온다(`devFrames` 포함).
- [ ] **Step 2: 원인 찾기(superpowers:systematic-debugging)** — 세트마다 (a) 폰 `devFrames`를 core `replay`에 넣은 횟수, (b) 폰이 실제 기록한 횟수, (c) 같은 영상을 PC lite로 돌려 `replay`한 횟수를 비교한다. (a)≠(b)면 앱이 카운터에 프레임을 넘기는 과정, (a)=(b)≠(c)면 폰 lite 값 자체(가시성·좌표)가 원인이다. 갈리는 지점의 값을 그래프로 본다.
- [ ] **Step 3: 실패하는 시험** — 원인을 재현하는 입력으로 지금 코드가 반복을 놓치는 시험.
- [ ] **Step 4: 원인 하나만 고치기** — 기존 반복 세기 고정 시험이 모두 그대로 통과해야 한다.
- [ ] **Step 5: 확인** — core·app 전체 시험·타입 검사·빌드 통과. 고친 개발판으로 사용자가 같은 운동을 다시 해, 폰 횟수와 영상 횟수가 같은지 요약 수치로 보고한다.
- [ ] **Step 6: 커밋** — `fix: (원인) 때문에 폰에서 반복을 놓치던 문제 고치기`

### Task 3: 코치 실패 결론과 피로 결론 빼기

2026-12-30 근거 보고서(`reports/실패 근처 자세 무너짐 근거.md`)와 사용자 승인으로 갈래를 넓혔다. 요구사항 전문은 `.superpowers/sdd/2026-12-29-failure-point/task-3-brief.md`.
- 갈래: ① 위험 운동 안전 줄 덧붙임, ② 실패 직전 마지막 반복에서 자세 항목이 새로 걸림(덜 내려감·덜 올라감·정렬로 셋), ③ 자세 지킨 채 실패, ④ 앞 반복부터 자세 문제, ⑤ 자세 정보 없음. ②③⑤는 1~2회 / 3회 이상 모자람으로 권유가 갈린다.
- 덧붙임(하나만): ⑧ 연속 실패 > ⑦ 첫 세트 실패·마지막 세트만 실패 > ⑨ 짧게 쉬고 실패.
- 나중: ⑥ 속도로 본 실패(실패 기록이 쌓인 뒤 개인 기준), ⑩ 사람별 조정(컨디션 루틴과 함께).
- 피로 결론을 빼고 `COACH_RULES_VERSION` 5.

### 보류: 영상으로 실패 판정

설계 6절 단계 3. 이번 계획에서 만들지 않는다. 운동 뒤 2D로 세트 전체 다시 세기(`recountSet`)와 `detectFailure`는 Task 2 결과와 버튼 기록이 쌓인 뒤 다시 계획한다.
