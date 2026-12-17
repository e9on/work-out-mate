### Task 9: 운동 화면들 (spec 6.2-3·4·5)

**Files:** Create `apps/app/src/screens/{Placement.tsx,Workout.tsx,Rest.tsx,Summary.tsx}`, Test `apps/app/test/WorkoutScreens.test.tsx`

**Interfaces:**
- Consumes: `EngineView`, `WorkoutEngine`(Task 8)
- 화면 규칙
  - **Placement**: 운동이 바뀔 때마다(`exerciseStart`) 운동별 배치 안내를 보여 준다. 그림은 간단한 SVG 실루엣이고, 문구는 "옆에서, 온몸이 보이게"다. 철봉 운동은 "철봉과 손이 보이게"다. 세트가 countdown이나 active로 바뀌면 자동으로 닫힌다.
  - **Workout**
    - 카메라와 관절 오버레이(canvas)
    - "{운동} {세트+1}/{세트 수}세트"
    - 큰 숫자: 횟수, 또는 매달리기면 초
    - 상태 문구: 보정 중이면 "준비 자세를 잡아 주세요", 카운트다운이면 숫자, 진단이면 Task 7 문구
    - 버튼: 일시정지/다시 시작, 건너뛰기(skipExercise), 그만하기(확인 대화상자)
  - **Rest**: 큰 카운트다운(`rest.remainingMs`를 올림한 초, 매초 갱신), "다음: {운동} {세트}세트 {목표}", 건너뛰기(skipRest), 일시정지
  - **Summary**: routineEnd 세션의 세트 표(목표 대비 실제, 쉰 시간), 총 시간, 홈으로
  - **카메라 오류**
    - denied: "카메라 권한이 필요해요. 설정에서 허용한 뒤 다시 시도해 주세요" + 다시 시도
    - notFound: "카메라를 찾을 수 없어요"
    - 그 밖의 오류는 "카메라를 켜지 못했어요"

- [ ] **Step 1: 실패 테스트**(가짜 EngineView를 주입한 컴포넌트 테스트)
  - 세트 표기 +1
  - 매달리기는 초를 크게 보여 준다
  - 보정 중 문구
  - 일시정지 버튼 문구가 바뀐다
  - 그만하기는 확인을 거쳐야 stop을 부른다
  - Rest 남은 초 올림(35400ms → 36)
  - Rest 건너뛰기 → skipRest
  - Summary 표
  - 카메라 오류 3종 문구와 다시 시도
  - Placement가 active가 되면 닫힌다
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현** — 스타일은 className과 `style.css`로만 한다(CSP).
- [ ] **Step 4: GREEN**, `npm run build -w apps/app`
- [ ] **Step 5: 브라우저 확인** — `npm run dev -w apps/app`로 띄워서 홈 → 루틴 만들기 → 운동 화면(카메라 권한 거부 화면 포함) 흐름이 보이는지 확인하고 스크린샷을 보고서에 남긴다.
- [ ] **Step 6: 커밋** — `feat(app): 운동·쉬는 시간·완료 화면과 카메라 배치 안내`

