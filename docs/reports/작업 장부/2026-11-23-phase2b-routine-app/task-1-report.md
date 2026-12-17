# 작업 1 보고: SetRunner 보강 — 안내 지속 시간, 복귀 여유, 다시 시작 규칙

상태: DONE
브랜치: `feat/phase2b`

## 구현 요약 (`packages/core/src/session/setRunner.ts`)

- `SetConfig`에 `hintAfterMs?`(기본 1500), `notReadyGraceMs?`(기본 3000)를 추가했어요. 다른 공개 API는 그대로예요.
- **(a) hint 지속 시간**
  - `diagSince: { d, t }`에 지금 이어지는 ok가 아닌 진단과 그 진단이 시작된 시각을 둬요. 진단이 바뀌면 다시 재고, ok 프레임이 하나라도 끼면 지워요.
  - `t - since >= hintAfterMs`일 때만 hint를 내요. 그 뒤에는 기존 `hintRepeatMs`(10초) 규칙과 `calibratedByDefault` 세트당 1회 규칙을 그대로 써요.
  - notReady 유예: waitingReady에 있을 때 notReady는 `since = max(since, readyEnteredAt + notReadyGraceMs)`로 봐요. 그래서 들어간 뒤 4500ms에 첫 hint가 나와요. notVisible에는 유예가 없어요.
  - `readyEnteredAt`(waitingReady에 들어간 시각): 세트 처음은 첫 push·tick 시각이고, backToReady 시각, waitingReady에서 resume한 시각에도 다시 잡아요(컨트롤러 결정 2).
  - begin(start)과 resume 때 `diagSince`를 지워요. 일시정지 전 진단을 이어 보지 않게 하려는 거예요.
- **(b) 복귀 여유**: resume에서 `idleFrom = max(idleFrom + d, resumeT)`로 바꿨어요. 이 값 하나가 idle과 noStart 기준이라 둘 다 같은 식이 적용돼요. 카운트다운 기준 시각은 예전처럼 `+= d`예요.
- **(c) 다시 시작 규칙**: backToReady(`toWaitingReady`) 때 `needBreak = true`로 둬요.
  - `needBreak`인 동안 waitingReady 프레임은 **트래커에 넣지 않고 시작 판정도 하지 않아요**(컨트롤러 결정 1에서 단순한 쪽을 골랐어요). hint는 판정 관절이 안 보일 때만 `notVisible`로 봐요(`visibleDiagnosis`).
  - 흐트러짐 판정(`isBreak`)
    - calibrate: `signal`이 null·NaN(진단 notVisible에 해당)이거나 `ready(f) === false`(notReady에 해당)
    - pose(pullup): `startPose(f) !== true`
    - hold(deadHang): `holding(f) !== true`. 다만 hold 운동에는 noStart가 없어 실제로는 쓰이지 않아요.
  - 흐트러진 프레임이 오면 플래그를 내리고, 그 프레임부터는 보통처럼 트래커에 넣어 보정·시작 판정을 해요. 트래커는 backToReady 때 새로 만들었고 그 사이에 프레임을 넣지 않았기 때문에, 보정은 흐트러진 뒤부터 처음 시작해요.
  - 이 규칙 덕분에 backToReady도 한 번만 나와요(start가 다시 없으니 noStart도 다시 돌지 않아요).
- `src`에서는 Node·DOM을 쓰지 않았어요. 시간은 t로만 다뤄요.

## 테스트

새 테스트 10개를 `packages/core/test/setRunner.test.ts`의 `describe('SetRunner: 2b 보강 (spec 10 (a)(b)(c))')`에 넣었어요.
- (a) notVisible 1400ms → hint 없음, 1500ms → 1번 / ok 1프레임이 끼면 다시 잼 / notReady는 2900ms까지 없고 4500ms(3000+1500)에 나옴 / notVisible은 유예 없음 / backToReady 뒤 유예도 그 시각부터 잼
- (b) 반복 2회 → 4초 → pause 10초 → resume: `tick(resume+4999)` 빈 배열, `tick(resume+5000)` finished(idle) / noStart: `tick(resume+19999)` 빈 배열, `tick(resume+20000)` backToReady
- (c) squat: backToReady 뒤 1분 서 있기 → countdown·start·backToReady 없음 → 신호 null 200ms → 준비 자세 → countdown 3·2·1 → start / squat: ready false(몸통 수평)로 흐트러져도 같은 결과 / pullup: 매달린 채 backToReady → 30초 매달림 동안 start 없음 → 내려옴 300ms → 다시 매달림 300ms 뒤 start

### RED (`npm test -w packages/core -- setRunner`, 구현 전)
```
 FAIL  ... 2회 직후 10초 일시정지 → resume 뒤 4초에는 안 끝나고 5초에 idle(복귀 여유) ...
AssertionError: expected 4620 to be greater than or equal to 5000
 FAIL  ... 관절이 안 보이는 30초 동안 notVisible hint가 1.5, 11.5, 21.5초에 한 번씩 ...
AssertionError: expected 0 to be greater than or equal to 1500
 FAIL  ... start 뒤 pause 5초 → resume: backToReady는 resume 시각 + 20초(복귀 여유)
AssertionError: expected 25000 to be greater than or equal to 26000
 FAIL  ... (a) 같은 진단(notVisible)이 1400ms 이어지면 hint 없음 ...
AssertionError: expected [ { t: +0, …(1) } ] to deeply equal []
 FAIL  ... (a) 중간에 1프레임 ok가 끼면 처음부터 다시 잰다
AssertionError: expected [ { t: +0, …(1) } ] to deeply equal []
 FAIL  ... (a) waitingReady에 들어간 뒤 2900ms 동안은 notReady ...
AssertionError: expected [ { t: +0, …(1) } ] to deeply equal []
 FAIL  ... (a) backToReady 뒤에도 notReady 유예는 ...
AssertionError: expected [ { t: 25245, …(1) } ] to deeply equal []
 FAIL  ... (b) 반복 2회 → 4초 → pause 10초 → resume ...
AssertionError: expected [ { type: 'finished', …(2) } ] to deeply equal []
 FAIL  ... (b) noStart도 같다 ...
AssertionError: expected [ { type: 'backToReady' } ] to deeply equal []
 FAIL  ... (c) squat: backToReady 뒤 서 있기만 1분 ...
AssertionError: expected [ 'countdown', 'countdown', …(12) ] to not include 'countdown'
 FAIL  ... (c) squat: ready false(몸통 수평)로 흐트러져도 다시 시작한다
AssertionError: expected [ 'countdown', 'countdown', …(2) ] to not include 'start'
 FAIL  ... (c) pullup: 매달린 채 20초 → backToReady ...
AssertionError: expected [ 'start', 'backToReady', 'start' ] to not include 'start'
 Test Files  1 failed (1)
      Tests  12 failed | 48 passed (60)
```
12개 모두 새 규칙이 없어서 실패했어요(설정·타이핑 오류 아님).

### GREEN과 회귀
- 구현 직후 `(a) backToReady 뒤에도 notReady 유예는…` 1개가 실패했어요. 원인은 테스트 쪽이었어요. `c.frames(hold(175, 21000))`가 21초치 프레임을 미리 만들어 두기 때문에 `feed`가 backToReady에서 멈춰도 `c.t`는 훨씬 뒤에 가 있었어요. 디버그로 보니 구현은 backToReady 23760 → hint 28281(+4521ms)로 맞았어요. 그래서 테스트에서 `c.t = backT + DT`로 시계를 되돌렸어요.
- `npm test -w packages/core`: **Test Files 13 passed, Tests 304 passed (304)**(기존 294 + 새 10)
- `npm run typecheck -w packages/core`: 오류 없음
- 합격 테스트(실제 녹화) 6개, `SetRunner: 실녹화 (countdownMs 0)` 6개(squat 3, negative, pushup, deadHang) 모두 통과. manifest가 있어 건너뛰지 않고 돌았어요.

## 바꾼 기존 테스트와 이유

1. `setRunner.test.ts` › hint › "관절이 안 보이는 30초 동안 notVisible hint…": 첫 hint 시각 `toBe(0)` → `[1500, 1540)`. 제목도 "1.5, 11.5, 21.5초"로 바꿨어요. (a) 지속 시간 1500ms 규칙 때문이에요. 횟수 3번과 10초 간격 검사는 그대로예요.
2. `setRunner.test.ts` › 일시정지 › "2회 직후 10초 일시정지 → resume 뒤…5초에 idle": `remain = 5000 - (pauseT - rep2T)` → `remain = 5000`. (b) `idleFrom = max(idleFrom + d, resumeT)` 때문에 일시정지 전에 흐른 약 160ms가 버려지고, resume 시각부터 5초를 재요.
3. `setRunner.test.ts` › 수정 1회차 › "start 뒤 pause 5초 → resume": backToReady 기대 시각 startT+25000 → startT+26000(= resume 시각 + 20초). 이유는 2와 같아요. 제목도 바꿨어요.
4. `setRunner.test.ts` › 수정 1회차 › "backToReady 뒤 다시 start하면 rep이 1부터 센다": backToReady 뒤 다시 서기 전에 다리가 안 보이는 200ms(흐트러짐)를 넣었어요. (c) 규칙 때문이에요. 기대값(start 1번, rep [1])은 그대로예요.
5. `routineRunner.test.ts` › 수정 1회차 › "backToReady 뒤에도 같은 세트 번호를 유지한다": 4와 같은 이유로, backToReady 뒤 `doSet` 전에 다리가 안 보이는 프레임 5개를 넣었어요(`LM` import 추가). 기대값은 그대로예요. 브리프가 말한 파일 밖이지만, 같은 규칙 때문에 깨진 테스트라 같은 방식으로 고쳤어요.

## spec 갱신 (`docs/specs/2026-11-20-phase2-routine-app-design.md` 5.4)
- `backToReady` 이벤트: 흐트러졌다가 다시 잡혀야 다시 시작하고, 서 있기만 하면 한 번만 나온다는 내용을 넣었어요.
- `hint` 이벤트: hintAfterMs·notReadyGraceMs 규칙을 넣었어요.
- `resume`: 복귀 여유 식을 넣었어요. 카운트다운만 `+d`로 민다는 것과 hint 지속 시간을 다시 잰다는 것도 적었어요.
- 세부 규칙 2개를 새로 넣었어요: hint 지속 시간·유예 기준 시각, "흐트러짐"의 정의와 트래커를 넣지 않는 방식.

## 바뀐 파일
- `packages/core/src/session/setRunner.ts`
- `packages/core/test/setRunner.test.ts`
- `packages/core/test/routineRunner.test.ts`
- `docs/specs/2026-11-20-phase2-routine-app-design.md`

## 우려 사항
- `needBreak`인 동안에는 트래커에 프레임을 넣지 않아요. 그래서 그동안 `tracker` getter는 새로 만든 보정 중 상태(진단 ok)를 보여 줘요. 앱 화면이 이 값을 그대로 쓰면 "보정 중"으로 보일 수 있어요. 필요하면 나중에 getter를 추가할 수 있어요(지금 공개 API는 그대로예요).
- calibrate 운동에서 `ready(f)`가 null(몸통 관절이 안 보임)이면서 신호는 보이는 프레임은 흐트러짐으로 치지 않아요. 트래커가 notReady로 보는 조건(`ready === false`)과 맞춘 거예요.
- 유예 중에 시작된 notReady는 유예가 끝난 시각부터 1500ms를 재요(브리프의 "3000ms + 1500ms 이후"를 이렇게 해석했어요). 유예 중에 이미 1500ms 이어졌으면 유예가 끝나자마자 내는 해석도 가능했지만, 브리프 문구에 맞춰 4500ms로 했어요.
- hint 지속 시간은 push(프레임)로만 재요. tick만 들어오는 동안에는 hint가 나오지 않아요(예전과 같아요).

---

# 수정 1회차 (작업 1 검토 지적 반영)

상태: DONE

## 구현 (`packages/core/src/session/setRunner.ts`)
1. **흐트러짐은 400ms 연속일 때만 인정**: 상수 `BREAK_MS = 400`과 `breakSince`(지금 이어지는 흐트러짐의 첫 프레임 시각)를 두었어요. 흐트러진 프레임에서 `f.t - breakSince >= 400`이면 기다림을 풀고, 그 프레임부터 보통처럼 처리해요. 흐트러지지 않은 프레임이 하나라도 오면 `breakSince = null`로 처음부터 다시 재요.
2. **스쿼트 굽힘도 흐트러짐으로 침**: calibrate(adaptive) 운동은 `k * v < k * minBaseline`도 흐트러짐으로 봐요. 여기서 `k = restSign(adaptive.restSide)`이고 `repEngine`의 기존 함수를 가져다 썼어요. 스쿼트는 무릎 150° 미만, 푸시업과 벤치는 140° 미만이에요. 신호는 EMA를 거치지 않은 raw 값이고, 400ms 연속 규칙이 적용돼요.
   - `get waitingForBreak(): boolean`을 추가했어요(`phase === 'waitingReady' && needBreak`).
3. **ready null도 흐트러짐**: 조건을 `ready(f) === false`에서 `ready(f) !== true`로 바꿨어요.
4. **`visibleDiagnosis` 삭제**: 기다리는 동안에는 hint를 내지 않고 `diagSince`만 지워요.
5. **기다리는 중 resume하면 기다림을 풂**: waitingReady에서 resume하면 `needBreak = false`, `breakSince = null`로 둬요.

## 테스트
새 테스트 10개를 `describe('SetRunner: 작업 1 수정 1회차 (…)')`에 넣었어요.
- waitingForBreak가 처음엔 false, backToReady 뒤 서 있으면 true이고 시작 없음
- 1프레임 흐트러짐 → 시작 없음, 399ms → 시작 없음, 400ms → 보정·countdown 3·2·1 → start
- 중간에 정상 프레임 1개가 끼면 다시 잼(300ms + 정상 1프레임 + 300ms → 여전히 waitingForBreak)
- 무릎 120°로 500ms → 인정 → 다시 서서 start / 무릎 155°는 흐트러짐이 아님
- 어깨를 숨겨 ready null로 500ms → waitingForBreak false
- 기다리는 15초 동안 hint 없음 / 기다리는 중 pause → resume → waitingForBreak false, 서 있으면 start

399ms·400ms 경계는 헬퍼 `brokenSpan`으로 마지막 프레임 시각을 정확히 `t0+399`·`t0+400`에 맞춰 검사했어요.

### RED (구현 전, `npm test -w packages/core -- setRunner`)
```
 FAIL  ... waitingForBreak: 처음 false, backToReady 뒤 서 있으면 true이고 시작 없음
AssertionError: expected undefined to be false
 FAIL  ... 1프레임 흐트러짐(visibility 깜빡임)으로는 다시 시작하지 않는다
AssertionError: expected true to be false
 FAIL  ... 399ms 흐트러짐으로는 다시 시작하지 않는다
AssertionError: expected undefined to be true
 FAIL  ... 400ms 흐트러짐 → 다시 준비 자세 → 보정 → countdown → start
AssertionError: expected undefined to be false
 FAIL  ... 흐트러짐 중간에 흐트러지지 않은 프레임이 하나 끼면 처음부터 다시 잰다
AssertionError: expected undefined to be true
 FAIL  ... squat: 무릎 120°(minBaseline 150 미만)로 400ms 이상 → ...
AssertionError: expected undefined to be false
 FAIL  ... squat: 무릎 155°(minBaseline 이상)는 흐트러짐이 아니다
AssertionError: expected undefined to be true
 FAIL  ... ready null(어깨가 화면 밖, 다리는 보임)로 400ms 이상 → 흐트러짐 인정
AssertionError: expected undefined to be false
 FAIL  ... 흐트러짐을 기다리는 중 pause → resume(직접 누른 다시 시작)이면 기다림을 푼다
AssertionError: expected undefined to be true
      Tests  9 failed | 61 passed (70)
```
- 8개는 `waitingForBreak` getter가 없어서 실패했어요(undefined).
- "1프레임 흐트러짐" 1개는 동작 때문에 실패했어요(1프레임 깜빡임으로 다시 start).
- "기다리는 동안 hint 없음"은 고치기 전에도 통과했어요(기존 `visibleDiagnosis`가 사실상 항상 ok였기 때문). 동작을 고정하려고 남겨 두었어요.

### GREEN
- `npm test -w packages/core`: **13 files, 314 passed (314)**
- 합격 테스트 6개, 실녹화 SetRunner 테스트(countdownMs 0) 6개 모두 통과
- `npm run typecheck -w packages/core`: exit 0

## 바꾼 기존 테스트와 이유 (모두 400ms 연속 규칙 때문이에요. 기대값은 그대로예요)
- `setRunner.test.ts` (c) squat 서 있기 1분 테스트: 다리 숨김 200ms → 500ms
- `setRunner.test.ts` (c) ready false 테스트: 몸통 수평 100ms → 500ms
- `setRunner.test.ts` (c) pullup 테스트: 내려옴 300ms → 500ms, 제목도 맞춤
- `setRunner.test.ts` 수정 1회차 "backToReady 뒤 다시 start하면 rep이 1부터": 다리 숨김 200ms → 500ms
- `routineRunner.test.ts` "backToReady 뒤에도 같은 세트 번호를 유지한다": 다리 숨김 프레임 5개 → 16개(약 495ms)

## spec 5.4
- 조회 목록에 `waitingForBreak`를 넣었어요.
- "흐트러짐" 세부 규칙을 다시 썼어요: 400ms 연속, calibrate의 세 조건(신호 없음 / ready가 true 아님 / minBaseline 안쪽), ready null 반복은 받아들인다는 점.
- "기다리는 동안 notVisible hint만 본다"를 "hint 없음, 앱이 waitingForBreak로 안내"로 고쳤어요. resume하면 기다림을 푼다는 내용도 넣었어요.

## 바뀐 파일
- `packages/core/src/session/setRunner.ts`
- `packages/core/test/setRunner.test.ts`
- `packages/core/test/routineRunner.test.ts`
- `docs/specs/2026-11-20-phase2-routine-app-design.md`

## 우려 사항
- minBaseline 판정에는 raw 신호를 써요. 서 있는데 각도 잡음이 400ms 넘게 150° 아래로 이어지면 흐트러짐으로 잡혀요. 실녹화 squat 서 있기 구간은 보통 170° 근처라 위험은 낮아 보이지만, 실기기에서 확인할 필요가 있어요.
- 몸통이 계속 화면 밖(ready null)이면 흐트러짐 → 기본값 보정 → start → 20초 → backToReady → 다시 흐트러짐 인정이 반복될 수 있어요. 지시대로 이 반복은 받아들였어요.
- `BREAK_MS`는 `SetConfig`로 열지 않은 상수예요(START_POSE_MS와 같은 방식).
