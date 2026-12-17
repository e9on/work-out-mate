### Task 8: 운동 엔진과 플랫폼 구현 (spec 10 (e)(f)(g)(i), Review Focus 1~4)

**Files:**
- Create `apps/app/src/workout/{engine.ts,useWorkout.ts}`, `apps/app/src/platform/{mediapipePose.ts,webSpeech.ts,nativeSpeech.ts,keepAwake.ts}`
- Test `apps/app/test/engine.test.ts`
- 자산: `apps/app/public/mediapipe/`(시험용 앱의 copy-wasm과 모델 받기 절차를 옮기고, git 제외)

**Interfaces:**
- Consumes: `RoutineRunner`(snapshot, sessionSoFar), `PoseSource`, `Speech`, `KeepAwake`, `Storage`, `phraseFor`
- Produces:
  ```ts
  type EngineDeps = { routine: Routine; pose: PoseSource; speech: Speech; keepAwake: KeepAwake; storage: Storage;
    now: () => number; epochOffset: number; newId: () => string;
    setInterval: (cb: () => void, ms: number) => unknown; clearInterval: (h: unknown) => void };
  type EngineView = RoutineSnapshot & { lastEvents: RoutineEvent[]; cameraError: CameraError['kind'] | null; ended: WorkoutSession | null };
  class WorkoutEngine {
    constructor(d: EngineDeps);
    start(video: HTMLVideoElement): Promise<void>;
    pause(): void; resume(): void; skipRest(): void; skipExercise(): void; stop(): Promise<void>;
    onVisibilityChange(hidden: boolean): void;   // hidden=true면 자동 pause
    subscribe(cb: (v: EngineView) => void): () => void;
    dispose(): void;
  }
  function useWorkout(d: EngineDeps): { view: EngineView; engine: WorkoutEngine };
  ```
- 동작
  - pose의 프레임마다 `runner.push(f)`를 부르고, 200ms마다 `runner.tick(now())`를 부른다[제안].
  - 나온 이벤트는 각각 `phraseFor`로 문구를 만들어 `speech.speak`에 넘긴다. 결과를 기다리지 않고, 실패하면 무시한다.
  - 세트 `finished` 이벤트 뒤(반복이 1 이상인 세트) `storage.saveSession(runner.sessionSoFar(now()))`
  - `routineEnd` 때 `storage.saveSession(session)`를 부르고 `ended`를 설정한다.
  - 시작할 때 keepAwake.on, 끝나거나 dispose할 때 off
  - visibility hidden이면 pause(10.1 결정). 자동으로 다시 시작하지 않는다.
  - 카메라 오류는 `cameraError`에 담는다(denied/notFound/other).
- 플랫폼 구현
  - mediapipePose: 시험용 앱의 `pose.ts`를 옮긴다. lite, GPU를 쓰고 실패하면 CPU로 넘어간다. 텔레메트리 fetch는 막는다. 이전 추론이 끝나지 않았으면 그 프레임은 건너뛴다. `getUserMedia` 오류 `NotAllowedError`는 denied, `NotFoundError`는 notFound로 바꾼다.
  - webSpeech: `speechSynthesis`, ko 음성
  - nativeSpeech: Capacitor TTS(ko-KR)
  - keepAwake: Capacitor KeepAwake. 웹에서는 Wake Lock API를 쓰고, 둘 다 실패해도 오류 없이 넘어간다.

- [ ] **Step 1: 실패 테스트**(engine.test.ts, 가짜 PoseSource·Speech·시계·interval·메모리 저장소)
  - 가짜 프레임으로 squat 1세트를 진행하면 speech에 "셋", "둘", "하나", "시작", "하나", "둘"…이 순서대로 간다.
  - **세트가 끝날 때마다 저장소에 같은 id의 세션이 덮어써지고, 엔진을 dispose(앱 꺼짐 흉내)한 뒤 저장소에 sets 1, completed false 세션이 남는다**(Review Focus 3).
  - routineEnd에 completed true 세션이 저장된다.
  - **세트 중 visibility hidden이면 view.paused가 true다. resume 뒤 4초 동안 idle 종료가 없다**(Review Focus 1).
  - **pose.start가 CameraError('denied')를 던지면 view.cameraError가 'denied'이고 예외가 밖으로 새지 않는다**(Review Focus 2).
  - **speech.speak가 'unsupported'를 돌려주거나 reject해도 세트가 끝까지 진행된다**(Review Focus 4).
  - 프레임이 없어도 interval tick만으로 쉬는 시간이 끝난다.
  - skipRest·skipExercise·stop이 RoutineRunner의 같은 메서드를 부른다(버튼 짝, 10 (g)).
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: GREEN**
- [ ] **Step 5: 커밋** — `feat(app): 운동 엔진·자세 인식·음성·화면 켜짐`

