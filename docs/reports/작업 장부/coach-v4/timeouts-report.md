# 코치 대기열 시간 상한 두 가지 — 보고

브랜치 `feat/coach-v4`, 커밋 `1d2f3b8` (로컬만, push 안 함)

## 바꾼 파일
- `apps/app/src/coach/coachModel.ts` — 상수 추가
  - `COACH_LOAD_TIMEOUT_MS = 30_000` (불러오기 시간 상한)
  - `COACH_LOAD_RETRY_MS = 60_000`, `COACH_LOAD_RETRY_MAX_MS = 600_000` (재시도 간격: 1분부터 두 배, 최대 10분)
  - `COACH_LOAD_MAX_TRIES = 3` (앱 실행 하나에서 허용하는 시간 초과 횟수)
  - `COACH_ANALYSIS_WAIT_MS = 180_000` (분석 없는 영상을 기다리는 상한)
- `apps/app/src/coach/coachQueue.ts` — 동작 변경
- `apps/app/test/coachQueue.test.ts` — 새 시험 4개(가짜 시계)

## 바꾼 동작

### 1. 코치 모델 불러오기 시간 상한과 재시도
- `engine.load`를 30초 타이머와 경주시킨다. 시간 안에 오류로 끝나면 지금처럼 `loadFailed` 템플릿을 저장한다(CPU 재시도 없음, 그대로).
- 30초를 넘기면
  - 그 블록은 저장하지 않고 대기열 맨 앞에 남긴다(`'loadRetry'`).
  - 분석 잠금(`analysis.hold()`)을 푼다.
  - 멈춘 load 약속을 `stalledLoad`로 들고 있는다. 나중에 성공으로 끝나면 바로 `engine.unload()`를 불러 메모리를 비우고, 실패로 끝나면 경고만 남긴다. 어느 쪽이든 끝나면 `stalledLoad`를 비운다.
  - `loaded`는 거짓으로 남으므로, 대기열의 평소 `unload()`는 엔진을 부르지 않는다. 멈춘 load 뒤에 unload가 줄을 서서 함께 멈추는 일이 없다.
- 재시도
  - 시간 초과 횟수를 앱 실행 전체로 센다(`loadTimeouts`). n번째 초과 뒤에는 `min(1분 × 2^(n-1), 10분)` 뒤에 다시 시도한다. 기회가 3번이라 실제로 쓰이는 간격은 1분과 2분이다.
  - 재시도 때가 오면 지금 규칙(`waitReady`: 화면 숨김, 분석 바쁨, 분석 없는 영상)을 그대로 거친 뒤 다시 불러온다.
  - 시간 안에 불러오면 횟수와 재시도 때를 0으로 되돌린다.
  - 3번째 초과가 나면 그 블록을 `loadTimeout` 템플릿으로 저장한다. 그 뒤로 이 실행에서 불러와야 하는 블록은 엔진을 부르지 않고 곧바로 `loadTimeout` 템플릿으로 저장한다(남은 블록이 계속 "살펴보는 중"에 머물지 않게).
  - 앱을 다시 켜면 횟수가 0부터 다시 시작한다. 저장되지 않고 남은 블록은 `resumePending`이 다시 시도하고, 템플릿으로 저장한 블록은 지금 규칙대로 다시 만들지 않는다.

### 2. 분석이 영영 생기지 않는 영상 대기 상한
- `waitReady`가 세션마다 "분석이 쉬고 화면도 보이는데 분석 없는 영상이 남아서" 기다린 시간만 더한다(`missingWaited`). 화면이 숨었거나 분석이 바빠서 기다린 시간은 더하지 않는다. 시간은 `Date.now()`로 nap 한 번의 앞뒤를 잰다.
- 더한 시간이 3분을 넘기면 그 세션은 더 이상 분석 없는 영상을 기다리지 않고, 있는 분석만으로 말을 만든다. 그 세션의 다른 블록도 같다.
- 나중에 그 분석이 저장되면, 이미 있는 `analysis.onProgress` → `ensure`가 factsKey가 달라진 말을 지우고 다시 만든다. 시험(analysis_wait_limit)으로 확인했다.

## 시험 (`apps/app/test/coachQueue.test.ts`, 묶음 "createCoachQueue 시간 상한(가짜 시계)")
- `load_timeout_releases_hold_then_retries` — 30초 직전까지 잠금이 잡혀 있고, 30초에 풀리며 말은 저장되지 않는다. 40초에 늦게 성공하면 바로 unload된다. 시간 초과 뒤 1분이 되는 순간 다시 load해서 llm 말을 저장한다. 순서는 `releaseModel, load, unload, releaseModel, load, generateRaw, save:0, unload`.
- `load_timeout_three_times_saves_template` — 매번 40초 걸리는 불러오기. 0초, 90초, 240초에 load하고, 270초 세 번째 초과에서 두 블록 모두 `loadTimeout` 템플릿으로 저장한다. generateRaw는 부르지 않고, 늦게 끝난 불러오기 3번 모두 unload한다.
- `no_reload_while_stalled` — 영영 끝나지 않는 불러오기. 재시도 때(90초, 210초)가 와도 load를 다시 부르지 않고 unload도 부르지 않는다. 210초에 기회를 다 써서 `loadTimeout` 템플릿을 저장한다.
- `analysis_wait_limit` — 분석이 바쁜 100초는 세지 않는다. 쉬면서 178초를 기다릴 때까지는 만들지 않고, 3분을 넘기면 그 영상 없이 llm 말을 만든다. 그 뒤 분석을 저장하고 알리면 factsKey가 다른 말로 다시 만든다.

## 명령과 결과 (`apps/app`에서)
- `npx vitest run --maxWorkers=3` → Test Files 45 passed, Tests 691 passed
- `npm run typecheck` (`tsc --noEmit`) → 오류 없음
- `npx vitest run test/coachQueue.test.ts` 세 번 반복 → 매번 32 passed

## 판단해서 정한 것과 걱정
- **재시도 때까지 앞 load가 끝나지 않으면:** load를 다시 부르지 않고 시도 기회 하나를 쓴 것으로 센다. "앞 load가 끝난 뒤에만 다시 시도"를 지키면서, 영영 멈춘 load 때문에 블록이 계속 "살펴보는 중"에 머무는 일을 막으려는 선택이다. 결과적으로 영영 멈추면 약 3분 30초(30초 + 1분 + 2분) 뒤 `loadTimeout` 템플릿이 저장된다.
- **늦은 성공은 횟수를 되돌리지 않는다.** 불러오기가 늘 40초쯤 걸리는 폰에서 "초과 → 늦은 성공 → 되돌림"이 끝없이 반복되지 않게 하려는 것이다. 그래서 그런 폰에서는 이번 실행의 코치 말이 모두 템플릿이 된다.
- **기회를 다 쓴 뒤에는 이번 실행 안의 새 세션도 `loadTimeout` 템플릿이 된다.** 템플릿은 다시 만들지 않으므로, 앱을 다시 켜도 그 세션들은 템플릿으로 남는다.
- **잠금을 푼 뒤 늦게 성공하면 코치 모델과 자세 모델이 잠깐 함께 메모리에 오를 수 있다.** 영구 정지보다 낫다는 결정을 따른 것이다. 늦게 성공하면 바로 unload해서 그 시간을 줄인다.
- **분석 대기 시간의 정밀도:** 재확인 간격(기본 1초) 단위로 잰다. nap 도중에 분석이 바빠지면 그 nap 시간은 통째로 "쉬는데 기다림"으로 셀 수 있다(최대 1초 남짓 오차).
- **지금 규칙에 맞춘 작은 수정:** 재시도 대기 함수를 기다릴 게 없을 때도 부르면, 한 박자 늦게 nap에 들어가 화면 보임 알림을 놓쳤다(기존 시험 "화면이 숨은 동안…"이 실패). 재시도 때가 있을 때만 부르게 고쳤다.
- 설계 문서(`docs/superpowers/specs/2026-12-16-llm-coach-app-connect-design.md`)와 보고서(`docs/reports/LLM 코치 앱 연결 결과.md`)는 고치지 않았다. 필요하면 위 내용을 옮기면 된다.
- 네이티브(`apps/app/android/`), `koNumbers.ts`, `packages/core/src/guide/`는 건드리지 않았다.

## 수정 1회차 — loadTimeout 템플릿을 다시 시도한다(걱정 3)

### 바꾼 동작
- `ensure`가 저장된 말을 볼 때, reasons에 `loadTimeout`이 들어 있으면 factsKey가 같아도 영구한 말로 보지 않는다. 그 말을 지우고 블록을 다시 대기열에 넣는다.
  - 다음 앱 실행에서는 `resumePending` → `ensure`로 다시 넣는다(새 대기열이라 시도 횟수가 0부터 시작한다).
  - 같은 실행 안에서도 기록 화면을 열어 `ensure`를 부르면 다시 넣는다. 분석 저장 알림으로 부르는 `ensure`도 같다.
  - 단, 같은 실행에서 3번을 이미 다 써서 엔진이 멈췄다고 본 상태(`loadTimeouts >= COACH_LOAD_MAX_TRIES`)라면 그 실행 안에서는 다시 넣지 않는다.
- 다른 템플릿 이유(`loadFailed`, `noModel`, checkAnswer 불통, `timeout`, `error` 등)는 지금처럼 다시 만들지 않는다.
- 걱정 1·2·4·5는 결정대로 그대로 둔다.

### 더한 시험
- `load_timeout_note_retried_next_run` — `loadTimeout` 템플릿이 있는 세션(s1)과 `loadFailed` 템플릿이 있는 세션(s2)을 둔다. 새 대기열에서 `resumePending`을 부르면 s1은 다시 만들어 llm 말로 바뀌고, s2는 그대로다(load 1번).
- `load_timeout_note_not_retried_when_exhausted` — 가짜 시계로 같은 실행에서 3번을 다 써 `loadTimeout` 템플릿이 저장된 뒤 `ensure`를 부른다. 대기열 알림이 없고, 10분이 지나도 load는 3번 그대로이며, 말도 그대로다.

### 명령과 결과 (`apps/app`에서)
- `npx vitest run --maxWorkers=3` → Test Files 45 passed, Tests 693 passed
- `npm run typecheck` → 오류 없음

## 수정 2회차 — 검토 반영

### 바꾼 동작
- **재시도 횟수의 뜻을 분명히 했다.** `COACH_LOAD_MAX_TRIES = 3`을 `COACH_LOAD_RETRIES = 3`으로 바꿨다. 첫 시도 1번이 시간을 넘긴 뒤 1분·2분·4분 뒤에 3번 다시 시도하므로, load는 모두 4번 부른다. 네 번째 초과가 나면 `loadTimeout` 템플릿을 저장한다(`loadExhausted()` = 초과 횟수 > `COACH_LOAD_RETRIES`).
  - 앞의 "판단해서 정한 것"에 적은 시간도 바뀐다. 영영 멈춘 load는 약 7분 30초(30초 + 1분 + 2분 + 4분) 뒤 템플릿이 된다.
  - 수정 1회차의 "같은 실행에서 기회를 다 쓴 상태"도 같은 `loadExhausted()`로 판단한다.
- **dispose 때 30초 타이머를 남기지 않는다.** 불러오는 중에 dispose되면 그 타이머를 바로 지우고 즉시 시간 초과로 처리한다. 그래서 잠금을 풀고, 늦게 성공하면 unload한다. 기존 시험 "불러오는 중에 dispose"는 그대로 통과한다(dispose 호출 직후 동기 시점에는 아직 잠금이 잡혀 있다). 그 주석만 고쳤다.
- **시간은 주입된 `deps.now` 하나로 잰다.** 분석 대기 누적과 재시도 때 계산에 쓰던 `Date.now()`를 `now()`로 바꿨다. 앱은 `now: () => Date.now()`를 넘기므로 실제 동작은 같다. 시험 준비 함수 `setup`에 `clock` 선택값을 더해, 가짜 시계 시험이 가짜 `Date.now`를 따르게 했다.
- 성공하면 횟수를 0으로 되돌리는 규칙과, 재시도를 기다리는 동안 대기열 전체가 멈추는 동작은 그대로 둔다.

### 고친 시험
- `load_timeout_three_times_saves_template` — load를 0·90·240·510초에 모두 4번 부르고, 540초 네 번째 초과에서 두 블록 모두 `loadTimeout` 템플릿을 저장한다. 늦게 끝난 4번 모두 unload한다.
- `no_reload_while_stalled` — 재시도 때를 90·210·450초로 고쳤다. 450초에 템플릿을 저장하며, load는 1번뿐이다.
- `load_timeout_note_not_retried_when_exhausted` — load 4번 뒤 `ensure`를 불러도 4번 그대로다.

### 더한 시험
- `late_load_failure_retries_without_unload` — 멈춘 load가 40초에 늦게 실패하면 unload를 부르지 않는다. 90초 재시도에서 다시 load해 llm 말을 저장한다.
- `dispose_while_waiting_retry_leaves_no_timer` — 재시도를 기다리는 중에 dispose하면 `vi.getTimerCount()`가 0이다.
- `dispose_during_load_releases_hold` — 불러오는 중에 dispose하면 남는 타이머가 0이다. 30초 뒤에는 잠금이 풀려 있고, 말은 저장되지 않는다.

### 명령과 결과 (`apps/app`에서)
- `npx vitest run --maxWorkers=3` → Test Files 45 passed, Tests 696 passed
- `npm run typecheck` → 오류 없음
- `npx vitest run test/coachQueue.test.ts` 두 번 반복 → 매번 37 passed
