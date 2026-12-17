### Task 2: RoutineRunner 조회와 중간 스냅샷 (spec 10 (d)(i))

**Files:** Modify `packages/core/src/session/routineRunner.ts`, `packages/core/src/index.ts`, Test `packages/core/test/routineRunner.test.ts`

**Interfaces:**
- Produces:
  ```ts
  type RoutineSnapshot = {
    phase: RoutinePhase; paused: boolean; exerciseIndex: number; setIndex: number;
    set: { phase: SetPhase; tracker: TrackerState; count: number; heldMs: number } | null;   // 세트 중일 때만
    rest: { remainingMs: number; totalMs: number; next: NextSet } | null;                    // 쉬는 시간일 때만
  };
  // RoutineRunner
  snapshot(t: number): RoutineSnapshot;          // t 기준 남은 쉬는 시간(일시정지 반영), 상태를 바꾸지 않는다
  sessionSoFar(t: number): WorkoutSession;       // 지금까지 기록된 세트로 completed:false 세션(저장용, toEpoch 적용)
  ```
- `set.count`는 start 이후 센 반복 수다. waitingReady와 countdown에서는 0이다.

- [ ] **Step 1: 실패 테스트**
  - 세트 중 snapshot의 count와 tracker.kind가 맞다.
  - 60초 쉬는 시간 시작 25초 뒤 `remainingMs`가 35000(±1)이다. pause 10초 뒤에도 35000이다.
  - snapshot을 불러도 이벤트나 상태가 바뀌지 않는다(호출 전후 phase가 같고, 이후 이벤트 순서도 같다).
  - **2세트 끝난 뒤 `sessionSoFar` → sets 2, completed false, id는 생성자의 sessionId**. routineEnd의 session id와 같다(중간 저장을 덮어쓰기 위해).
  - routineEnd 뒤 snapshot.phase는 'done'이다.
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: GREEN**(전체, typecheck)
- [ ] **Step 5: 커밋** — `feat(core): RoutineRunner snapshot·sessionSoFar (화면 조회, 중간 저장)`

