### Task 1: SetRunner 보강 — 안내 지속 시간, 복귀 여유, 다시 시작 규칙 (spec 10 (a)(b)(c))

**Files:** Modify `packages/core/src/session/setRunner.ts`, Test `packages/core/test/setRunner.test.ts`, Modify spec 5.4(동작 갱신)

**Interfaces:**
- Produces: `SetConfig`에 `hintAfterMs?: number`(기본 1500), `notReadyGraceMs?: number`(기본 3000) 추가. 그 밖의 공개 API는 그대로다.

- [ ] **Step 1: 실패 테스트**
  - (a) 같은 진단이 1400ms 이어지면 hint 없음, 1500ms 이어지면 hint 1번. 중간에 1프레임 ok가 끼면 다시 잰다.
  - (a) waitingReady에 들어간 뒤 2900ms 동안은 notReady가 이어져도 hint가 없다. 3000ms + 1500ms 이후에는 hint가 나온다. notVisible에는 유예가 없다(1500ms 규칙만 적용).
  - (b) 반복 2회 → 4초 지남 → pause 10초 → resume → **resume 뒤 4999ms 안에는 idle 종료가 없고**, 5000ms에 idle 종료. noStart도 같다.
  - (c) squat: start 뒤 20초 반복 없음 → `backToReady` 1번 → 그대로 서 있기만 1분 → **countdown과 start가 없고 backToReady도 다시 나오지 않음**. 그 뒤 자세를 흐트러뜨리고(ready false 또는 신호 null 1프레임 이상) 다시 준비 자세 → 보정 → countdown → start.
  - (c) pullup: 매달린 채 20초 → backToReady → 계속 매달림 → start 없음 → 내려왔다가(startPose false) 다시 매달림 300ms → start.
- [ ] **Step 2: RED 확인** — `npm test -w packages/core -- setRunner`
- [ ] **Step 3: 구현** — 진단별로 시작 시각을 기억하는 지속 타이머를 둔다. 유예는 waitingReady에 들어간 시각을 기준으로 잰다. resume은 `idleFrom = max(idleFrom + d, resumeT)`로 한다. backToReady 뒤에는 "흐트러짐을 봤는지" 플래그가 서야만 시작 판정을 받는다.
- [ ] **Step 4: GREEN과 회귀** — `npm test -w packages/core`(294개와 합격 테스트), typecheck. 실녹화 SetRunner 테스트(카운트다운 0)도 통과해야 한다.
- [ ] **Step 5: spec 5.4를 갱신하고 커밋** — `feat(core): 안내 지속 시간·복귀 여유·다시 시작 규칙 (#2 보강)`

