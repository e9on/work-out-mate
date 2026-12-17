# 작업 8 리뷰: 운동 엔진과 플랫폼 구현

- 대상: `5187651..2037c98` (`feat(app): 운동 엔진·자세 인식·음성·화면 켜짐`)
- 방법: 지시서·보고서·diff와 주변 코드(`routineRunner.ts`, `setRunner.ts`, 시험용 앱 `main.ts`, 설계 10절·10.1절, `index.html` CSP)를 읽었어요. 테스트는 다시 돌리지 않았어요.

## 판정
- **스펙: ✅** 지시서의 인터페이스·동작·플랫폼 구현·테스트 8항목이 모두 있어요. 컨트롤러 결정 1~8과도 맞아요.
- **품질: 조건부 승인.** Important 1건(start 중 stop 경쟁)을 고치면 승인이에요. 나머지는 Minor예요.

## 스스로 밝힌 이탈에 대한 판단
1. **visibility 자동 pause를 live일 때만 함: 수용.** 시작 전에는 tick이 돌지 않아 시간이 흐르지 않고, `waitingReady`에는 시간 제한이 없어요(`setRunner.ts:297-298`은 active 단계). 그래서 잃는 것이 없어요. 다만 start가 진행되는 동안(모델 로드 2~3초) 사용자가 실제로 앱을 나가면 그 hidden은 버려져요. 시작 직후 `document.hidden`을 한 번 확인하는 보강을 작업 9에서 검토할 만해요(Minor 6).
2. **플랫폼 테스트 13개를 구현 뒤에 씀: 수용(Minor 기록).** 지시서 Step 1의 RED 대상은 `engine.test.ts`이고, 그 RED(22/22 실패, import 실패 없음)는 보고서에 남아 있어요. 플랫폼 테스트는 추가분이지만 전역 제약 "실패 테스트를 먼저"에는 어긋나요.
3. **`platform/createSpeech.ts` 추가: 수용.** 컨트롤러 결정 8("createSpeech를 둔다")을 따른 것이에요.

## Critical
없음.

## Important
1. **`apps/app/src/workout/engine.ts:101-108` — start가 끝나기 전에 루틴이 끝나면, 끝난 엔진에서 카메라·루프가 켜져요.**
   - 이유: start 완료 뒤 `this.disposed`만 확인하고 `this.ended`는 확인하지 않아요. `stop()`·`skipExercise()`는 `canControl()`(disposed·ended만 봄)을 통과하므로 start 대기 중에도 불릴 수 있어요. 이때 routineEnd → `ended` 설정 → `teardown()`은 `live=false`라서 아무것도 하지 않아요. 그 뒤 start가 끝나면 `live=true`가 되고, 프레임 구독과 200ms interval이 시작돼요. 이후 `teardown`을 부를 경로가 없어요(`canControl()`이 false라서 stop은 저장만 기다림). dispose 때까지 남아요.
   - 실패 시나리오: 카메라·모델 로드 중(수 초)에 "그만하기"를 누름 → 결과 화면이 나오지만 카메라 LED가 켜져 있고 Wake Lock이 잡혀 있어요. 200ms마다 notify가 와서 다시 그려요. 결과 화면이 같은 컴포넌트(useWorkout가 살아 있음)에 있으면 화면을 떠날 때까지 계속돼요.
   - 고칠 방향: 102줄 조건을 `this.disposed || this.ended !== null`로 바꿔요. 테스트에 "gate로 start를 붙잡은 채 stop → open → interval 0, listeners 0, pose.stop 1, keepAwake.off" 경우를 더해요. 중점 1의 경쟁 목록 중 이 경우만 테스트가 없어요.

## Minor
1. `engine.ts:83-89` — `keepAwake.on()`을 기다리는 동안 dispose돼도 `pose.start(video)`를 그대로 불러요. 화면을 떠난 뒤 잠깐 카메라가 켜지거나 권한 대화상자가 뜰 수 있어요. 결국 102줄에서 정리되므로 자원이 남지는 않아요. 89줄 앞에서 `disposed`를 확인하면 돼요.
2. `engine.ts:142-148` — 카메라를 켜기 전(예: denied 화면)에 stop을 부르면 `sets: []` 세션이 기록으로 저장돼요(`engine.test.ts:293`의 skipExercise 경우도 이를 기대해요). 기록 화면에 0세트 미완료 항목이 생겨요. 작업 9에서 "뒤로"는 dispose, "그만하기"는 live일 때만 보이게 하거나, 빈 세션은 저장하지 않게 정해야 해요(제품 결정).
3. `engine.ts:165-170` — dispose할 때 `speech.cancel()`을 부르지 않아요. 화면을 떠난 뒤에도 마지막 문구가 끝까지 나와요.
4. `mediapipePose.ts:155,163-165` — `video.play()`가 자동 재생 정책 때문에 `NotAllowedError`로 실패하면 `denied`(권한 거부)로 바뀌어요. muted·playsInline이라 드물지만, 나오면 사용자를 잘못 안내해요. getUserMedia 오류만 `toCameraError`를 쓰고, 나머지는 `other`로 두는 편이 맞아요.
5. `mediapipePose.ts:111` — `detectForVideo`가 동기라서 `busy`는 늘 false예요. "이전 추론 중이면 건너뜀"은 실제로는 rVFC/rAF가 해 줘요. 시험용 앱과 같고(주석에 재진입 방어라고 적혀 있음) 해는 없어요.
6. `engine.ts:151-155` — 이탈 1의 보강. start 진행 중 hidden은 버려지므로, `live=true` 직후 `document.hidden`이면 pause하는 처리를 useWorkout이나 작업 9에서 넣을 수 있어요.
7. `engine.ts:63` — RoutineRunner의 `startT`가 엔진을 만든 시각(mount)이라서 `startedAt`에 카메라 대기 시간이 들어가요. 컨트롤러 결정 3을 그대로 따른 것이라 기록만 해요.
8. 플랫폼 테스트를 TDD 순서로 쓰지 않음(이탈 2).

## 중점 항목별 확인
1. **경쟁 상황**
   - start 중 dispose: 성공 경로(`engine.ts:102-107`)와 실패 경로(92-95) 모두 정리하고, 테스트도 있어요. 위 Minor 1만 남아요.
   - stop 두 번: 두 번째 호출은 `canControl()` false → `await this.saving`. 첫 handle이 최종 저장을 사슬에 동기로 붙인 뒤라 같은 promise를 기다려요. ✅
   - routineEnd 뒤 프레임·tick: `teardown`이 구독과 interval을 끊고, 러너도 `done`이면 `[]`를 돌려줘요. onFrame 콜백 안에서 `pose.stop()`이 불려도 detect가 끝난 뒤이고, 다음 rVFC는 `gen` 비교로 멈춰요. ✅
   - pause 중 tick: 러너가 `pausedAt`이면 무시해요. 엔진은 빈 이벤트로 200ms마다 알리기만 해요. ✅
   - 저장 순서: `saving` 사슬로 직렬화돼요. routineEnd 뒤에는 handle이 다시 불리지 않아, 중간 저장이 최종 저장 뒤로 갈 수 없어요. 마지막 세트 finished와 routineEnd가 한 호출에 오면 최종만 저장해요. ✅
   - **start 중 stop: ❌(Important 1)**
2. **시계**: push·tick·snapshot·sessionSoFar 모두 `d.now()`를 써요. mediapipe 프레임은 `performance.now()`를 단조 보정해서 써요. `toEpoch = t + epochOffset`이에요. useWorkout이 mount 때 deps를 고정하므로 오프셋은 한 번만 쓰여요. 실제로 `now`·`epochOffset`을 `performance.now()` 기준으로 넘기는 것은 작업 9의 책임이에요(보고서 우려 2). ✅
3. **StrictMode**: 엔진을 effect 안에서 만들고 cleanup에서 리스너 해제 → 구독 해제 → dispose해요. 첫 엔진은 start 전에 버려져 부작용이 없어요. `<StrictMode>` 테스트가 살아 있는 엔진(interval 1, listener 1)을 확인해요. ✅
4. **리소스 정리**: track stop·`srcObject=null`·`landmarker.close()`(`mediapipePose.ts:91-99`), start 중 stop을 세대 번호로 처리(145-148, 157-160). Wake Lock release와 visibility 리스너 제거(`keepAwake.ts:252-273`), off 중 늦게 끝난 request도 놓아요(219-222). useWorkout의 `visibilitychange` 해제. ✅ (예외: Important 1)
5. **텔레메트리 차단**: 시험용 앱 `main.ts:12-15`와 같은 fetch 차단을 `blockTelemetry()`로 옮겼어요. 한 번만 설치하고, 동적 import 전에 첫 `pose.start`에서 설치해요. CSP `connect-src 'self' blob: data:`가 이중으로 막아요. ✅
6. **네트워크 0건**: wasm·모델은 `/mediapipe/`(로컬) 경로를 써요. copy-wasm은 node_modules와 시험용 앱에서만 복사해요. lock 변경은 선언 4줄뿐이고, 버전은 시험용 앱과 같아요. CSP에 `wasm-unsafe-eval`·`worker-src blob:`가 있어요. ✅(실행 중 요청 0건은 ⚠️ 참고)
7. **테스트의 Review Focus 검증**
   - RF1: 세트 중 hidden → paused, visible로 재개 안 함, 30초 tick 뒤 resume, 4초 동안 idle 종료 없음, 1.5초 더 두면 idle 종료(헛검사가 아님을 확인). ✅
   - RF2: denied → `cameraError='denied'`, resolve, 호출 순서·정리 확인, 재시도 성공. notFound·Error·문자열도 확인. ✅
   - RF3: 1세트 뒤 dispose → 저장소에 `s1`, completed false, sets 1. 정리와 이후 알림 없음도 확인. ✅
   - RF4: 'unsupported'·reject·동기 throw 세 경우 모두 루틴 끝까지 진행. ✅

## ⚠️ 확인할 수 없는 항목
- 실기기 동작: 카메라·MediaPipe GPU/CPU 전환, TTS, Wake Lock, Capacitor KeepAwake. 구현자도 확인하지 못했어요.
- Android WebView(Capacitor)에서 앱 전환·화면 끄기 때 `visibilitychange`가 실제로 오는지. 이것이 RF1의 전제예요.
- 백그라운드에서 돌아온 뒤 카메라 track이 ended/muted가 되거나 video가 멈추는지. `mediapipePose`는 track `ended`나 video 재개를 처리하지 않아요. 그렇게 되면 resume 뒤 프레임이 오지 않고, tick만으로 idle 종료가 나요.
- 실행 중 네트워크 요청 0건: 코드상 경로는 모두 로컬이지만, 실제 요청 목록은 작업 9 연결 뒤 기기에서 확인해야 해요.
- 테스트 결과(134·329 통과)는 지시대로 다시 돌리지 않았어요. 보고서 수치를 믿었어요.
