# 작업 9 보고: 운동 화면들

## 상태
완료. `npm test -w apps/app`(161개 통과, 기존 141 + 새 20), `npm run typecheck -w apps/app`, `npm run build -w apps/app` 모두 통과.
지시서 Step 5(브라우저 확인)는 컨트롤러 결정에 따라 하지 않았다.

## 만든 것·바꾼 것
- 새 파일
  - `apps/app/src/screens/Workout.tsx`: 세트 중 화면.
    - 제목 "{운동} {세트+1}/{세트 수}세트"
    - 큰 숫자: 반복 운동은 "N회", 목표가 초인 운동(매달리기)은 버틴 초 "N초"(내림)
    - 상태 문구 우선순위: 일시정지 → 카운트다운(올림 숫자) → waitingReady "준비 자세를 잡아 주세요" → 마지막 hint 문구(`phraseFor` 그대로)
    - hint는 렌더 중에 lastEvents를 보고 상태로 기억하고, setPhase가 active로 바뀔 때 지운다.
    - 버튼: 일시정지/다시 시작, 건너뛰기(skipExercise), 그만하기(확인 대화상자 "그만하기"/"계속하기")
    - 관절 오버레이: `pose.onFrame`을 직접 구독해 canvas에 점·선을 그린다. 2D context는 첫 프레임에 한 번만 묻고 null이면 그리지 않는다. 영상 크기를 알면 canvas width/height 속성을 맞춘다. 좌표는 저장하지 않는다.
  - `apps/app/src/screens/Rest.tsx`: `Math.ceil(remainingMs/1000)` 큰 숫자, "다음: {운동} {setIndex+1}세트 {목표}", 일시정지/다시 시작, 건너뛰기(skipRest). 매초 갱신은 엔진의 restTick 알림으로 된다.
  - `apps/app/src/screens/Summary.tsx`: 제목(완료면 "루틴 완료", 아니면 "운동을 마쳤어요"), "총 시간 M분 S초", 세트 표, 홈으로. 세트가 없으면 "기록된 세트가 없어요".
  - `apps/app/src/screens/CameraErrorView.tsx`: denied·notFound·other 세 문구(지시서 그대로), 다시 시도, 홈으로(갇히지 않게 추가).
  - `apps/app/src/screens/Placement.tsx`: 처음과 운동이 바뀔 때(exerciseIndex 변화 또는 exerciseStart) 열리고, countdown·active가 되면 닫힌다. "확인"으로 직접 닫을 수도 있다. 바닥 운동은 "옆에서, 온몸이 보이게", 철봉 운동(pullup·negative·deadHang)은 "철봉과 손이 보이게". SVG 실루엣 2종(CSS 클래스로 선 색).
  - `apps/app/src/screens/SetTable.tsx`: SessionDetail의 세트 표를 공용 컴포넌트로 뺐다. SessionDetail과 Summary가 함께 쓴다(기존 History 테스트 통과).
  - `apps/app/src/domain/format.ts`: `targetText(Target)` "10회"/"30초". phrases.ts의 같은 함수도 이걸 쓰게 바꿨다.
  - `apps/app/src/workout/WorkoutFlow.tsx`: 컨테이너. props `{routine, storage, onHome, deps?}`.
    - deps는 `useState` 초기화 함수에서 한 번만 만든다: pose·speech·keepAwake(주입 없으면 실제 생성 함수), `now: performance.now`, `epochOffset: Date.now() - performance.now()`, `newId: crypto.randomUUID`, window.setInterval/clearInterval. useWorkout도 mount 때 deps만 쓰므로 엔진이 다시 만들어지지 않는다.
    - `<video>`는 화면이 바뀌어도 같은 요소를 쓰도록 늘 마운트하고, Rest·Summary·오류 화면은 그 위를 불투명하게 덮는다.
    - engine과 video가 준비되면 `engine.start(video)`. 다시 시도도 같은 함수.
    - 화면 선택: ended → Summary, cameraError → 오류, phase rest → Rest, 그 밖에는 Workout. Placement는 ended·오류가 아니면 늘 마운트해 Workout 위에 겹친다(쉬는 시간에는 그리지 않음. 마운트를 유지해야 같은 운동 다음 세트에서 다시 열리지 않는다).
    - 그만하기 확인 → `engine.stop()` → ended → Summary → "홈으로"에서 onHome.
- 바꾼 파일
  - `apps/app/src/App.tsx`: 자리표시를 `<WorkoutFlow key={routine.id} …/>`로 바꿨고, 테스트 주입용 `workoutDeps?` prop을 추가했다.
  - `apps/app/src/screens/SessionDetail.tsx`: 표를 `SetTable`로 바꿨다.
  - `apps/app/src/style.css`: 운동 흐름 스타일. 영상과 오버레이 모두 `object-fit: contain` + 좌우 반전(`.mirror`)으로 맞췄다. 큰 숫자는 `clamp(6rem, 32vw, 14rem)`. 인라인 style은 쓰지 않았다(src에서 `style` 단어는 `import './style.css'`뿐).
  - 테스트: `apps/app/test/WorkoutScreens.test.tsx`(20개), `apps/app/test/fakeWorkout.ts`(가짜 pose·시계·interval, 스쿼트 세트 프레임), `apps/app/test/App.test.tsx`의 자리표시 테스트를 "시작 → WorkoutFlow → 그만하기 → 완료 화면 → 홈" 테스트로 바꿨다.

## 테스트(지시서 10개 항목 + 화면 선택)
- 세트 표기 +1 / 매달리기 초 크게(12400ms → "12초") / 보정 중 문구와 카운트다운 올림(2100ms → "3") / hint 기억과 active에서 지움 / 일시정지 버튼 문구 전환 / 건너뛰기 → skipExercise / 그만하기 확인 거쳐야 stop / 오버레이 구독·해제와 context null 처리
- Rest 35400ms → "36", 다음 세트 문구(회·초), 건너뛰기 → skipRest, 일시정지·다시 시작
- Summary 표(목표·실제·쉰 시간 "-"/초·종료 사유), 총 시간, 홈으로
- 카메라 오류 3종 문구 + 다시 시도
- Placement: active에서 닫힘, 같은 운동 다음 세트에서는 안 열림, 철봉 운동으로 바뀌면 다시 열림, countdown에서 닫힘
- WorkoutFlow(실제 엔진 + 가짜 deps): 시작 시 video로 start·Workout+Placement / denied 오류 화면 → 다시 시도로 start 재호출 / 실제 프레임으로 세트를 끝내 Rest → 건너뛰기로 Workout 2/2세트 / 그만하기 → Summary → 홈으로에서만 onHome

## RED 출력(빈 껍데기 컴포넌트, 판정 실패)
```
 ❯ test/WorkoutScreens.test.tsx (20 tests | 20 failed) 77ms
     × 세트 번호는 1부터 센다: "스쿼트 2/3세트" 13ms
     × 반복 운동은 횟수를, 매달리기는 버틴 초를 크게 보여 준다 3ms
     × 준비 대기 중이면 "준비 자세를 잡아 주세요", 카운트다운이면 올림한 숫자를 보여 준다 2ms
     × hint 진단 문구를 기억해 보여 주고, active가 되면 지운다 1ms
     × 일시정지 버튼 문구가 바뀌고 각각 pause·resume을 부른다 28ms
     × 건너뛰기는 skipExercise를 부른다 2ms
     × 그만하기는 확인 대화상자를 거쳐야 stop을 부른다 2ms
     × pose 프레임을 구독하고, canvas context가 없어도(jsdom) 오류 없이 넘어간다 1ms
     × 남은 초를 올림해 크게 보여 주고 다음 세트를 알려 준다 2ms
     × 매달리기 목표는 초로 쓴다 1ms
     × 건너뛰기는 skipRest, 일시정지·다시 시작은 pause·resume을 부른다 1ms
     × 세트 표(목표 대비 실제, 쉰 시간), 총 시간, 홈으로 1ms
     × denied: 문구와 다시 시도 1ms
     × notFound: 문구와 다시 시도 1ms
     × other: 문구와 다시 시도 1ms
     × 운동이 시작되면 배치 안내를 보여 주고, countdown·active가 되면 닫힌다. 다음 운동에서 다시 열린다 1ms
     × 시작하면 video로 engine.start를 부르고 Workout 화면(배치 안내 겹침)을 보여 준다 4ms
     × 카메라 오류면 오류 화면, 다시 시도하면 start를 다시 부른다 2ms
     × 세트가 끝나면 Rest 화면, 건너뛰면 다시 Workout 화면 8ms
     × 그만하기를 확인하면 Summary로 가고, 홈으로를 눌러야 onHome을 부른다 2ms
 ❯ test/App.test.tsx (3 tests | 1 failed)
     × 시작하면 운동 화면(WorkoutFlow)이 뜨고, 그만하기 → 완료 화면 → 홈으로 돌아온다
      Tests  21 failed | 2 passed (23)
```

## GREEN
```
 Test Files  13 passed (13)
      Tests  161 passed (161)
> tsc --noEmit            (오류 없음)
✓ built in 112ms          (npm run build -w apps/app)
```

## 우려 사항·브라우저 확인 때 볼 것
- 오버레이 정렬: 영상과 canvas를 모두 `object-fit: contain`으로 두고 canvas 크기를 `videoWidth/videoHeight`에 맞춘다. 실제 휴대폰에서 세로 영상 회전·좌우 반전이 맞는지는 브라우저에서 봐야 한다.
- 쉬는 시간에도 카메라 영상은 뒤에서 계속 돌고(엔진이 끄지 않음) Rest 화면이 덮는다.
- `.danger` 클래스에 글자색을 새로 줬다. 기존 RoutineEdit 삭제 버튼도 같이 빨갛게 보인다.
- 오류 화면에 지시서에 없는 "홈으로" 버튼을 더했다(다시 시도만 있으면 갇힘).

## 수정 1회차

### I-1 일시정지 중 배치 안내가 "다시 시작"을 가림
- 수정: `Placement.tsx`에서 `view.paused`면 그리지 않는다. 열림 상태(open)는 그대로 두므로, 다시 시작한 뒤 아직 waitingReady면 안내가 다시 보인다.
- 테스트 2개 추가(`test/WorkoutScreens.test.tsx`)
  - Placement 단위: paused인 view(waitingReady)에서 안내 문구가 없다.
  - WorkoutFlow: 안내가 열린 상태에서 visibilitychange(hidden)로 일시정지 → "다시 시작" 버튼이 보이고 안내 문구는 없다 → "다시 시작"을 누르면 안내가 돌아온다.
- RED
```
     × paused인 view에서는 배치 안내를 그리지 않는다 6ms
     × 일시정지 중에는 배치 안내를 그리지 않아 "다시 시작" 버튼이 보이고, 다시 시작하면 안내가 돌아온다 6ms
      Tests  2 failed | 20 passed (22)
```
- GREEN
```
npm test -w apps/app        → Test Files 13 passed (13), Tests 163 passed (163)
npm run typecheck -w apps/app → tsc --noEmit 오류 없음
npm run build -w apps/app   → ✓ built in 99ms
```

### Minor: 그만하기 뒤 저장이 끝나기 전에 Summary가 뜸 → 그대로 둠
- 이유: Summary는 엔진이 메모리에 갖고 있는 `ended` 세션을 그대로 보여 주므로 저장 완료를 기다릴 필요가 없다. 저장은 엔진의 저장 사슬에서 계속 이어지고, 언마운트 때 부르는 dispose도 저장을 취소하지 않는다. 기다리면 저장소가 느릴 때 화면만 늦게 바뀐다.
- 남은 가능성: "홈으로"를 아주 빨리 누르고 바로 기록 화면을 열면, 저장이 끝나기 전에 목록을 읽어 방금 세션이 안 보일 수 있다(다시 열면 보인다).
