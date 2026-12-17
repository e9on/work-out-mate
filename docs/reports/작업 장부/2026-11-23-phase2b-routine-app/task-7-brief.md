### Task 7: 음성 문구 (spec 6.3, 10 (h))

**Files:** Create `apps/app/src/domain/{koNumbers.ts,phrases.ts}`, Test `apps/app/test/phrases.test.ts`

**Interfaces:**
- Consumes: `RoutineEvent`, `SetEvent`(core)
- Produces:
  - `koCount(n: number): string`: 1~10은 하나·둘·셋·넷·다섯·여섯·일곱·여덟·아홉·열, 11 이상은 숫자 문자열
  - `phraseFor(e: RoutineEvent, ctx: { routine: Routine }): string | null`
- 문구(spec 6.3 원문)

| 이벤트 | 문구 |
|---|---|
| countdown n | 셋/둘/하나 |
| start | 시작 |
| rep | koCount(count) |
| hold | 매 10초마다 "○초"(그 사이는 null) |
| goalReached(reps 목표) | 목표 달성, 세트 끝 |
| goalReached(seconds 목표) | 목표 달성 |
| finished idle | 세트를 마칠게요, ○회 |
| finished released | ○초 버텼어요 |
| finished manual / target | null |
| 반복 0인 finished | null |
| restStart | 쉬는 시간 ○초 |
| restTick 30 | 30초 남았어요 |
| restTick 5~1 | 다섯/넷/셋/둘/하나 |
| 그 밖의 restTick | null |
| nextUp | 다음은 {운동 이름} {setIndex+1}세트, {횟수}회 또는 {초}초 |
| hint notReady | 옆에서 찍어 주세요 |
| hint notVisible | 몸이 화면에 다 보이게 해 주세요 |
| hint calibratedByDefault | 준비 자세를 잡지 못해 기본값으로 셀게요 |
| backToReady | 준비가 되면 다시 자세를 잡아 주세요 |
| exerciseStart | {운동 이름}, {세트 수}세트 |
| routineEnd(completed) | 루틴 완료, 수고했어요 |
| routineEnd(미완료) | 운동을 마쳤어요 |
| restEnd | null |

- [ ] **Step 1: 실패 테스트** — 표의 모든 행, koCount 1·10·11·25, 매달리기 hold 10·20만 문구가 있고 15는 null
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: GREEN**
- [ ] **Step 5: 커밋** — `feat(app): 음성 안내 문구`

