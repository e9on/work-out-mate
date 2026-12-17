### Task 6: 홈·기록 화면 (spec 6.2-1, 6.2-6)

**Files:** Create `apps/app/src/screens/{Home.tsx,History.tsx,SessionDetail.tsx}`, Tests `apps/app/test/{Home,History}.test.tsx`

**Interfaces:**
- Consumes: `recommendNext`, `completedCount`(core), `Storage`
- Home에는 다음을 보여 준다.
  - 추천 루틴 이름과 "N번째"(N = completedCount + 1)
  - "시작" 버튼(→ 운동 화면, 루틴을 넘김)
  - 다른 루틴 목록(눌러서 시작하거나 편집)
  - "루틴 만들기"·"기록" 버튼
  - 루틴이 없으면 "루틴을 먼저 만들어 주세요" 안내와 만들기 버튼
- History는 endedAt 내림차순으로 날짜, 루틴 이름(세션에 저장된 `routineName`), "완료"/"미완료"를 보여 준다. 누르면 SessionDetail로 간다.
- SessionDetail은 세트 표를 보여 준다. 운동 이름, 세트(+1), 목표, 실제(횟수 또는 초), 실제 쉰 시간(초), 종료 사유(한국어: 목표 달성/멈춤/그만하기/손 놓음)가 들어간다.

- [ ] **Step 1: 실패 테스트**
  - 추천이 마지막 완료 루틴의 다음 순서로 나온다.
  - "하체데이 3번째"
  - 루틴 없음 안내
  - **지워진 루틴의 세션도 기록에 저장 당시 이름으로 보이고, 추천은 남은 루틴 중에서 나온다**(Review Focus 5).
  - 미완료 표시
  - 상세 표의 +1 표시와 종료 사유 한국어
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: GREEN**
- [ ] **Step 5: 커밋** — `feat(app): 홈·기록 화면`

