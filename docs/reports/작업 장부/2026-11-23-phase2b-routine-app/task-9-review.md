# 작업 9 리뷰: 운동 화면들 (7fc390c..d9464b9)

리뷰 방식: 지시서·보고서·검토 묶음을 읽고 `engine.ts`, `useWorkout.ts`, `routineRunner.ts`, `style.css`, 설계 6.2절과 맞춰 봤다. 테스트는 다시 돌리지 않았다(보고서의 161개 통과를 그대로 믿음).

## 판정
- **스펙: ✅** — 화면 4개와 오류 화면, 문구(세트 +1, 매달리기 초, 보정·카운트다운·hint 우선순위, Rest "다음: …" 문구, 카메라 오류 3종), 컨트롤러 결정(WorkoutFlow 선택 순서, Placement 겹침, deps 한 번 생성, 오버레이 직접 구독, `workoutDeps?` 주입)이 모두 들어 있다. 인라인 style 없음(`strokeStyle`·`fillStyle`은 canvas API라 해당 없음). 좌표 저장 없음.
- **품질: 양호(Important 1건 고치면 승인)** — 수명 주기와 경쟁 처리는 엔진이 대부분 맡고 있고, WorkoutFlow는 얇고 맞게 붙어 있다. 테스트는 순수 컴포넌트와 실제 엔진을 쓴 흐름을 둘 다 검증한다.

## 중점별 확인
1. **WorkoutFlow 수명 주기** — 문제 없음.
   - 첫 렌더는 engine이 null이라 `start`가 아무것도 안 한다. engine이 생기면 `start`가 바뀌어 effect가 한 번 부른다. video는 늘 마운트돼 있어 ref가 effect 전에 붙는다.
   - StrictMode: useWorkout effect가 mount → cleanup → mount로 엔진1을 dispose하고 엔진2를 만든다. 두 setState는 한 번에 처리돼 engine2로만 렌더되고, 혹시 엔진1로 렌더돼도 `start`가 `disposed`에서 바로 돌아온다. useState 초기화 함수가 dev에서 두 번 불려도 `createMediapipePose`·`createSpeech`·`createKeepAwake`는 만들 때 부작용이 없다(lazy).
   - deps: `useState(() => buildDeps(...))`이고, useWorkout도 `depsRef`로 mount 값만 쓴다. 엔진은 다시 만들어지지 않는다.
   - 다시 시도: 오류 뒤 `starting=false`, `live=false`라 `start`를 다시 부를 수 있다. 연타는 `starting`이 막는다.
   - 언마운트: useWorkout cleanup → `dispose` → `teardown`(pose.stop·keepAwake.off). start 도중 언마운트도 엔진의 `gone()` 검사가 처리한다.
2. **화면 선택 경계** — paused면 Workout·Rest 모두 "다시 시작"이 보인다. rest 중 paused면 Rest에 "일시정지" 문구와 "다시 시작"이 보인다. ended면 `handle`에서 `ended`를 넣고 바로 notify하므로 즉시 Summary가 뜨고, Placement는 숨는다.
3. **Placement** — 처음에 열린다. `exerciseIndex` 변화나 `exerciseStart`면 다시 열리고, countdown·active면 닫힌다. rest 중에도 마운트를 유지해서 같은 운동 다음 세트에서는 다시 열리지 않는다(runner의 rest 중 `exerciseIndex`는 끝난 세트 것이다). 아래 Important 1건이 있다.
4. **오버레이 구독 해제** — `useEffect`가 `pose.onFrame`이 돌려준 해제 함수를 그대로 반환한다. deps `[pose, getVideo]`는 둘 다 안정적이다. Rest로 가면 Workout이 언마운트되면서 해제된다. 테스트로 listeners 1 → 0을 확인한다.
5. **테스트 실효성** — 지시서 10항목 모두 실제로 검증한다. WorkoutFlow 4개는 가짜 시계·프레임으로 실제 엔진을 돌려 Rest 전환까지 확인해서 가치가 크다. 빈 곳은 Minor에 적었다.

## Critical
없음.

## Important
- **I-1. 백그라운드에서 돌아왔을 때 Placement가 "다시 시작" 버튼을 가린다** — `apps/app/src/screens/Placement.tsx:36`, `apps/app/src/workout/WorkoutFlow.tsx:75,81`
  - 이유: Placement는 `!open || started || phase !== 'set'`일 때만 숨는다. `paused`는 보지 않는다. `.placement`는 `inset: 0`으로 Workout 위를 통째로 덮는다(버튼 줄 포함).
  - 실패 시나리오: 운동 시작 직후나 다음 운동으로 넘어간 직후(waitingReady, 안내가 열린 상태)에 앱을 내리면 `onVisibilityChange`가 pause한다. 돌아와도 배치 안내 카드만 보이고 "다시 시작"은 그 아래에 가려진다. 일시정지 중에는 countdown으로 가지 않으므로 안내가 저절로 닫히지도 않는다. 사용자가 "확인"을 눌러야 비로소 일시정지 상태와 "다시 시작"이 보인다. Review Focus 1("돌아오면 '다시 시작'이 보인다")을 이 경우에 어긴다.
  - 제안: `view.paused`이면 Placement를 그리지 않는다(open 상태는 그대로 두어, 다시 시작하면 다시 보이게 한다). 아니면 카드 안에 "다시 시작"을 같이 보여 준다. 테스트도 하나 추가한다: waitingReady + paused → "다시 시작" 버튼이 보이고, 안내는 안 보인다.

## Minor
- **M-1. 그만하기가 `await stop` 전에 Summary로 간다** — `WorkoutFlow.tsx:71` `onStop={() => void engine.stop()}`
  - `handle`이 notify를 먼저 해서, 저장이 끝나기 전에 Summary가 뜬다. 바로 "홈으로"를 누르면 홈·기록이 아직 저장 안 된 세션을 기준으로 추천("N번째")을 읽을 수 있다.
  - 저장 사슬은 dispose돼도 계속 이어지므로 데이터는 남는다. IDB라면 사람 손보다 빨라서 실제로는 드물다. 컨트롤러 결정("await stop 후 Summary")과 문자 그대로는 다르다.
- **M-2. getContext 스파이를 되돌리지 않는다** — `apps/app/test/WorkoutScreens.test.tsx:129`
  - vitest 설정에 `restoreMocks`가 없어 같은 파일의 뒤 테스트로 새어 나간다(지금은 영향 없음).
  - jsdom의 getContext는 원래 null이라 이 스파이는 없어도 결과가 같다. 그리기 경로(`drawPose`)는 한 번도 실행되지 않는다. 가짜 2D context로 `clearRect`·`arc` 호출을 한 번 확인하면 더 좋다.
- **M-3. WorkoutFlow 수준 테스트의 빈 곳**
  - StrictMode로 감싼 렌더에서 `pose.videos`가 1개인지 확인하지 않는다. 훅 수준 StrictMode 테스트는 `engine.test.ts:585`에 있고 코드 분석상 문제는 없다.
  - 언마운트 때 `pose.stop`·`keepAwake.off`, 화면 수준의 paused → "다시 시작"도 테스트하지 않는다.
- **M-4. 200ms tick마다 렌더 중 setState로 추가 렌더가 생긴다** — `Placement.tsx:26-32`, `Workout.tsx` `useLastHint`
  - 엔진이 빈 이벤트로도 tick마다 notify하고, `lastEvents`가 매번 새 배열이라 `seen`·`st`가 매번 갱신된다. 기능 문제는 없고, 저사양 기기에서 렌더가 두 배로 는다. `lastEvents.length === 0`이면 state 갱신을 건너뛰면 된다.
- **M-5. Placement가 화면 전체를 어둡게 덮어서, waitingReady 동안 "준비 자세를 잡아 주세요"와 카메라 미리보기가 잘 안 보인다.** 배치를 맞추려면 미리보기가 중요하므로, 실기기에서 카드 위치(아래쪽)와 배경 투명도를 확인하면 좋겠다.

## 구현자 이탈 판단
- `<video>`를 늘 마운트(쉬는 시간에도 카메라가 돎): **수용.** 엔진이 rest 중에도 pose를 끄지 않도록 설계돼 있고(Task 8), 세트마다 카메라를 다시 켜면 권한·초기화 지연이 생긴다. 영상은 저장하지 않는다. 배터리 영향은 실기기에서 볼 것.
- `.danger` 색 변경: **수용.** 이전에는 `.danger` 규칙이 아예 없었다(클래스만 있었다). RoutineEdit 삭제 버튼이 빨개지는 것은 오히려 의도에 맞다.
- 오류 화면 "홈으로" 추가: **수용.** 다시 시도만 있으면 갇힌다.
- SetTable·format.ts 공용화: **수용.** 동작은 같고, 기존 History 테스트가 통과한다고 보고됐다.

## ⚠️ 확인할 수 없는 항목
- 지시서 Step 5(브라우저 확인·스크린샷)를 컨트롤러 결정으로 건너뛰었다. 실제 화면 배치, 오버레이와 영상의 정렬(`object-fit: contain` + `.mirror`, 세로 영상 회전), 큰 숫자 크기는 확인하지 못했다.
- 실제 브라우저 StrictMode에서 MediaPipe·getUserMedia가 한 번만 켜지는지는 코드 분석으로만 확인했다.
- TTS가 없는 실기기에서의 진행: 코드상 화면은 음성에 의존하지 않고 `say`가 예외를 삼킨다. 실기기 확인은 못 했다.
- 테스트·타입 검사·빌드 통과는 다시 돌리지 않았다. 보고서 기준이다.
