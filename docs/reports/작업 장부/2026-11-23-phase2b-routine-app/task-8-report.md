# 작업 8 보고: 운동 엔진과 플랫폼 구현

- 상태: DONE_WITH_CONCERNS(우려는 아래 "우려 사항"에 있어요. 막히는 것은 없어요)
- 커밋: `2037c98 feat(app): 운동 엔진·자세 인식·음성·화면 켜짐`
- 브랜치: `feat/phase2b`

## RED / GREEN

### RED
`engine.ts`·`useWorkout.ts`를 빈 껍데기로 두었어요. 생성자는 RoutineRunner를 만들고, 메서드는 아무것도 하지 않고, 훅은 `{view: null, engine: null}`을 돌려줘요. 이 상태에서 `npx vitest run test/engine.test.ts`를 돌렸어요.

```
 Test Files  1 failed (1)
      Tests  22 failed (22)
```
- 22개 모두 판정 실패였어요(import 실패 없음). 예:
  - `expected false to be true`(세트가 끝나지 않음)
  - `expected [] to have a length of 1`(저장 없음)
  - `expected "saveSession" to be called 1 times, but got 0 times`
  - `Cannot read properties of undefined (reading 'cameraError')`: 알림이 한 번도 오지 않아 마지막 view가 없음

### GREEN
- 구현한 직후 첫 실행에서는 21/22였어요. 실패한 "쉬는 시간 중 hidden" 테스트는 테스트 쪽 오류였어요. 기준값 `before`를 마지막 tick 시점의 view에서 읽고 있었어요. pause 직후 view에서 읽도록 고친 뒤 22/22가 됐어요.
- 플랫폼 테스트(`test/platform.test.ts`, 13개)는 구현을 쓴 뒤에 작성했어요. 이 부분은 RED를 먼저 보지 않았어요.

최종 확인(커밋 전):

| 명령 | 결과 |
|---|---|
| `npm test -w apps/app` | 12 files, **134 passed**(기존 99 + engine 22 + platform 13) |
| `npm run typecheck -w apps/app` | 통과 |
| `npm run build -w apps/app` | 통과 |
| `npm test -w packages/core` | 13 files, **329 passed**(회귀 없음) |

- 빌드에는 아직 엔진·플랫폼이 들어가지 않아요. App 연결은 작업 9에서 해요.
- 그래서 esbuild로 `platform/*`와 `useWorkout`을 따로 번들해 봤어요(scratchpad). import가 풀리고, `@mediapipe/tasks-vision`이 동적 import로 별도 청크가 되는 것을 확인했어요.

## 테스트 목록(engine.test.ts)

지시서 8개 항목:
1. squat 1세트 → "셋, 둘, 하나, 시작, 하나, 둘" 순서. 첫 음성은 "스쿼트, 1세트"
2. 세트마다 같은 id(`s1`) 세션 덮어쓰기. 2세트를 마치면 sets 2, completed true, 목록 1개
3. 세트 하나 뒤 dispose → 저장소에 sets 1, completed false 1개. interval·구독·카메라·화면 켜짐 정리, 이후 알림 없음
4. routineEnd → ended(completed true) 설정과 저장, 정리(pose.stop 1회, keepAwake.off 1회), "루틴 완료, 수고했어요"
5. 세트 중 hidden → paused. visible(false)로는 재개하지 않음. 30초 가려진 뒤 resume하고 4초 동안 idle 종료 없음. 1.5초를 더 두면 idle로 끝남(4초 확인이 헛것이 아님을 보이려고)
6. `CameraError('denied')` → cameraError 'denied', 예외 새지 않음
7. speak가 'unsupported'·reject·동기 throw일 때도 세트와 루틴이 끝까지 진행
8. 프레임 없이 tick만으로 쉬는 시간이 끝남
9. skipRest·skipExercise·stop이 `RoutineRunner.prototype`의 같은 메서드를 `now()`로 부름

결정 경계:
- 결정 3: 호출 순서가 keepAwake.on → pose.start → keepAwake.off(실패 시)인지 확인해요. 다시 start하면 cameraError가 null로 돌아가고 루프가 시작돼요. notFound, 일반 Error, 문자열 예외는 각각 'notFound', 'other', 'other'가 돼요. start를 기다리는 중에 dispose하면 pose.stop과 keepAwake.off를 부르고 루프는 시작하지 않아요.
- 결정 4: 첫 프레임은 `[exerciseStart]`를 알려요. 이벤트가 없는 프레임은 알리지 않아요. tick은 `lastEvents: []`로 알리고, pause와 resume도 직후에 알려요. subscribe 해제도 확인해요.
- 결정 5: stop은 flush 없이도 저장이 끝나 있어요. 저장이 실패하면 console.warn만 남기고 진행을 이어 가서 2세트·routineEnd까지 가요. stop()도 resolve해요. 반복이 0인 세트(그만하기)는 중간 저장하지 않아요.
- 결정 6: 쉬는 시간 중 hidden이면 남은 시간이 멈춰요. 이미 일시정지면 무시해요. 카메라 시작 전과 끝난 뒤에는 아무것도 하지 않아요.
- 결정 7: `<StrictMode>` 안에서 useWorkout을 테스트해요(아래).

## 바뀐 파일
- `apps/app/package.json`
  - 의존성 4개: `@capacitor-community/keep-awake ^8.0.1`, `@capacitor-community/text-to-speech ^8.0.2`, `@capacitor/core ^8.6.2`, `@mediapipe/tasks-vision 1.2`(시험용 앱과 같은 범위)
  - `copy-wasm` 스크립트
- `package-lock.json`: `@wom/app`의 dependencies 선언 4줄만 늘었어요. `npm install --offline`으로 설치했고, 새로 내려받은 패키지는 없어요.
- `.gitignore`: `apps/app/public/mediapipe/`
- `apps/app/scripts/copy-wasm.mjs`: node_modules의 wasm과 `apps/spike/public/mediapipe/pose_landmarker_lite.task`를 `apps/app/public/mediapipe/`로 복사해요. 인터넷은 쓰지 않아요. 실행해 보니 정상 복사됐어요. 빌드와 테스트는 이 자산 없이도 통과해요.
- `apps/app/src/workout/engine.ts`
  - `EngineDeps`, `EngineView`, `WorkoutEngine`(지시서 시그니처 그대로)
  - 추가로 `view(): EngineView`를 공개했어요. 훅의 초기 view에 써요.
- `apps/app/src/workout/useWorkout.ts`
- `apps/app/src/platform/mediapipePose.ts`
  - `createMediapipePose()`: lite, GPU 실패 시 CPU, 이전 추론 중이면 그 프레임 건너뜀, `performance.now()` 시계
  - `toCameraError()`(순수 함수), `blockTelemetry()`(시험용 앱 main.ts와 같은 fetch 차단, 한 번만 설치)
- `apps/app/src/platform/webSpeech.ts`: `createWebSpeech(env?)`. ko 음성이 없거나 speechSynthesis가 없으면 'unsupported'
- `apps/app/src/platform/nativeSpeech.ts`: `createNativeSpeech()`. Capacitor TTS ko-KR, Flush, 실패하면 'unsupported'
- `apps/app/src/platform/createSpeech.ts`: `createSpeech(isNative = Capacitor.isNativePlatform())`. 지시서 파일 목록에는 없지만 결정 8에 따라 작은 파일로 두었어요.
- `apps/app/src/platform/keepAwake.ts`: `createKeepAwake(env?)`. 네이티브는 플러그인, 아니거나 플러그인이 실패하면 Wake Lock. 화면이 다시 보이면 Wake Lock을 다시 잡아요. 모두 실패해도 조용히 넘어가요.
- `apps/app/test/engine.test.ts`(22개), `apps/app/test/platform.test.ts`(13개)

코어 src는 건드리지 않았어요. 가짜 프레임은 `packages/core/test/helpers/poseBuilder.ts`를 상대 경로로 import해요.

## 결정 7의 선택(useWorkout과 StrictMode)
- **엔진을 `useEffect` 안에서 만들고 cleanup에서 dispose해요.**
  - StrictMode의 mount → cleanup → mount에서 첫 엔진은 dispose되고, 두 번째 mount가 새 엔진을 만들어 state에 넣어요.
  - 첫 엔진은 start 전에 버려져요. RoutineRunner 생성자는 부작용이 없어서 남는 자원도 없어요(newId·now를 한 번 더 부르는 것뿐이에요).
- **반환 타입은 `{ view: EngineView | null; engine: WorkoutEngine | null }`이에요.** effect가 돌기 전의 첫 렌더에서는 둘 다 null이에요. 작업 9의 화면은 null이면 빈 화면(또는 로딩)을 그리면 돼요.
- deps는 mount 때 값만 써요(`useRef`). 루틴을 바꾸려면 `key`로 다시 mount해요.
- `document`의 `visibilitychange`를 구독해서 `engine.onVisibilityChange(document.hidden)`를 불러요.
- 테스트(`useWorkout` describe)는 `<StrictMode>`로 감싼 Probe에서 다음을 확인해요.
  - 엔진이 null이 아니에요.
  - start 뒤 interval 1개, 프레임 구독 1개가 돌아요. 죽은 엔진이 아니라 살아 있는 엔진이에요.
  - tick 뒤 view.lastEvents가 `[exerciseStart]`로 갱신돼요.
  - visibilitychange(hidden)로 paused가 돼요.
  - unmount하면 모두 정리돼요.

## 우려 사항
1. **visibility 자동 pause는 카메라가 켜진(live) 동안만 해요.** 결정 6에는 이 조건이 없어요. 카메라 권한 대화상자 때문에 hidden 이벤트가 오면, 시작도 전에 일시정지된 채로 운동이 시작될 수 있어서 이렇게 했어요. 시작 전에는 시간도 흐르지 않아서 잃는 것이 없어요. 컨트롤러 의도와 다르면 알려 주세요.
2. **시계 맞추기는 작업 9의 책임이에요.** mediapipePose의 프레임 t는 `performance.now()`예요. 그래서 엔진 deps는 다음처럼 넘겨야 해요. 다른 시계를 쓰면 push와 tick의 시각이 어긋나요.
   - `now: () => performance.now()`
   - `epochOffset: Date.now() - performance.now()`
3. **실제 카메라·음성·Wake Lock 동작은 이번에 확인하지 못했어요.** 결정 8에 따라 typecheck와 build, 순수 함수 테스트로만 확인했어요. 작업 9에서 화면을 연결한 뒤 기기 확인이 필요해요.
   - webSpeech는 시험용 앱처럼 새 문구마다 `cancel()` 후 말해요. 그래서 끊긴 이전 문구의 promise는 'unsupported'로 끝날 수 있어요. 엔진은 결과를 보지 않아서 문제는 없어요.
4. **mediapipe 자산이 있으면 dist에 들어가요.** `copy-wasm`을 실행한 PC에서는 `public/mediapipe/`(wasm 약 10MB와 모델)가 vite 빌드의 `dist/`에 복사돼요. 자산이 없는 CI에서는 빌드는 통과하지만, 그 빌드로는 카메라가 동작하지 않아요. 안드로이드 빌드 전에 `npm run copy-wasm -w apps/app`이 필요해요(작업 9나 안드로이드 작업에서 절차를 적어 두면 좋겠어요).
5. **라이브러리 번들 안에 텔레메트리 주소 문자열이 남아요.** `@mediapipe/tasks-vision` 번들에 `https://odml.pa.googleapis.com/v1/log`가 들어 있어요. 런타임에는 fetch 차단(첫 `pose.start`에서 설치)과 CSP `connect-src 'self' blob: data:`로 막혀요.
6. **플랫폼 테스트 13개는 TDD 순서가 아니에요.** 구현 뒤에 썼어요.
7. **코드 밖의 변경:** `npm install --offline` 때문에 lock 파일이 바뀌었어요. 변경은 `@wom/app` dependencies 선언 4줄뿐이에요.

## 수정 1회차

- 커밋: `7fc390c fix(app): 시작 중 종료·정리 경쟁 처리`
- 리뷰: `task-8-review.md`의 Important 1건과 Minor 1·3·4를 고쳤어요. 나머지 Minor는 장부로 넘겨서 손대지 않았어요.

### 고친 것
- **Important 1** `engine.ts`
  - start를 기다린 뒤 확인하는 조건이 `disposed`뿐이었어요. 이제 `gone()`(`disposed || ended !== null`)을 확인해요.
  - 그래서 start 대기 중에 stop이나 마지막 skipExercise로 루틴이 끝나도 `pose.stop()`과 `keepAwake.off()`를 불러요. 프레임 구독과 interval은 시작하지 않아요.
  - 실패 경로와 `canControl()`도 같은 `gone()`을 써요.
- **Minor 1**: `keepAwake.on()`을 기다린 뒤 `gone()`이면 `pose.start`를 부르지 않고 `keepAwake.off()`만 불러요.
- **Minor 3**: `dispose()`에서 `speech.cancel()`을 불러요(예외는 삼켜요).
- **Minor 4** `mediapipePose.ts`
  - denied·notFound 변환은 getUserMedia 단계에서만 해요.
  - `video.play()`나 모델 로드가 실패하면 `CameraError('other')`를 던지고, 트랙을 멈춰요.

### 추가 테스트(7개)
engine.test.ts:
- start 대기 중 `stop` → 루틴 끝(ended), start가 끝난 뒤 interval 0, listeners 0, pose.stop 1회, 마지막 호출이 keepAwake.off, 이후 알림 없음
- start 대기 중 마지막 운동의 `skipExercise` → 위와 같음
- keepAwake.on 대기 중 `dispose` → pose.start 0회, 호출은 `['keepAwake.on', 'keepAwake.off']`
- keepAwake.on 대기 중 `stop` → 위와 같음
- dispose → `speech.cancel` 1회

platform.test.ts:
- getUserMedia `NotAllowedError` → denied(회귀 확인용이라 RED 전에도 통과)
- `video.play()`의 `NotAllowedError` → other, 트랙 stop

### RED(구현 전, `npx vitest run test/engine.test.ts test/platform.test.ts`)
```
 Test Files  2 failed (2)
      Tests  6 failed | 36 passed (42)
```
- 6개 모두 판정 실패였어요. 예:
  - `expected 1 to be +0`(pose.start가 불림)
  - `expected "vi.fn()" to be called 1 times, but got 0 times`(cancel 없음)
  - `expected 'denied' to be 'other'`

### GREEN
| 명령 | 결과 |
|---|---|
| `npx vitest run test/engine.test.ts test/platform.test.ts` | 2 files, 42 passed |
| `npm test -w apps/app` | 12 files, **141 passed** |
| `npm run typecheck -w apps/app` | 통과 |
