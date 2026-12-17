### Task 5: 루틴 편집 화면과 입력 검증 (spec 6.2-2, 10 (k))

**Files:** Create `apps/app/src/domain/validate.ts`, `apps/app/src/screens/RoutineEdit.tsx`, Tests `apps/app/test/validate.test.ts`, `apps/app/test/RoutineEdit.test.tsx`

**Interfaces:**
- Produces: `validateRoutine(r: Routine): string[]`(한국어 오류 문구 목록, 비면 통과), `newRoutine(name: string, order: number, now: number, id: string): Routine`
- 검증 값(spec 6.2)
  - 이름: 1~20자(앞뒤 공백 제거 후)
  - 운동: 1개 이상
  - 세트: 1~10(정수)
  - 횟수: 1~100(정수)
  - 초: 5~600
  - 쉬는 시간: 0~600(정수)
  - 목표 종류: deadHang이면 `seconds`만, 나머지는 `reps`만
- 운동 이름 표시: 스쿼트, 푸시업, 덤벨 벤치프레스, 턱걸이, 네거티브, 매달리기

- [ ] **Step 1: 실패 테스트**
  - validate: 각 경계값 안쪽·바깥쪽(예: 세트 0과 11, 횟수 1과 101, 쉬는 시간 −1과 601, 이름 빈칸과 21자), deadHang에 reps 목표면 오류
  - RoutineEdit(메모리 저장소 주입)
    - 이름 입력 → 운동 추가 → 세트·목표·쉬는 시간 입력 → 저장하면 storage에 들어간다.
    - 잘못된 값이면 저장 버튼을 눌러도 저장되지 않고 오류 문구가 보인다.
    - 운동 순서 위아래 이동
    - 루틴 삭제는 확인 대화상자에서 "삭제"를 눌러야만 지워진다.
    - 매달리기를 고르면 목표 입력이 "초"로 바뀐다.
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: GREEN**
- [ ] **Step 5: 커밋** — `feat(app): 루틴 편집 화면과 입력 검증`

