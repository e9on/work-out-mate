# LLM 코치 앱 연결 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동이 끝나면 운동 끝 화면과 기록 화면에 운동(블록)마다 코치 말이 보이게 합니다. 모델은 lora_v3e Q8_0이고, 검사에 걸리면 템플릿 문장을 씁니다.

**Architecture**
- 화면 쪽(WebView TS) 코치 대기열이 자세 분석 대기열 다음에 일합니다.
- 차례: core 입력 만들기(`buildCoachFacts`) → 갈림길(`coachRoute`) → 네이티브 llama.cpp 생성(`generateRaw`) → 검사(`checkAnswer`) → 저장(IndexedDB `coachNotes`).
- 화면은 저장된 말을 읽어 보입니다.
- 대화 문자열은 core가 학습 때 Jinja와 글자 하나까지 같게 만듭니다.

**Tech Stack:** TypeScript, React, Vitest, idb(IndexedDB), Capacitor 안드로이드 플러그인(Java), llama.cpp JNI(C++), Python(transformers, 픽스처 생성만)

**Spec:** `docs/superpowers/specs/2026-12-16-llm-coach-app-connect-design.md`

## Global Constraints

- 사용자에게 보이는 글은 한국어 다나까체다. 코치 칸 문구는 "코치", "기록을 살펴보는 중입니다"다. 설정 줄 문구는 "코치 모델", "준비됨", "없음 — 정해진 문장으로 말합니다"다.
- 모델 경로 상수는 한 곳에만 둔다: `/sdcard/Android/data/com.workoutmate.app/files/models/lora_v3e-Q8_0.gguf`.
- 장치는 NPU다. 불러오기가 실패하면 CPU로 다시 시도하지 않고 템플릿을 쓴다.
- 생성 설정: temperature 0.3, maxTokens 500, stop `['<|eot_id|>']`.
- 블록 하나에 60초를 넘기면 템플릿을 쓴다. 템플릿으로 저장한 블록은 다시 시도하지 않는다(factsKey가 바뀌면 다시 만든다).
- 검사(`checkAnswer`)를 통과하지 못한 모델 답은 화면에 절대 나오지 않는다.
- 코치 모델과 자세 모델은 동시에 메모리에 오르지 않는다.
- 세션 기록(`WorkoutSession`) 모양은 바꾸지 않는다.
- 모델 파일, `D:/work-out-mate-data/*`, `C:/llmtrain/*`는 커밋하지 않는다. 개인 영상·기록은 폰 밖으로 내보내지 않는다.
- 테스트
  - core: `packages/core`에서 `npx vitest run --maxWorkers=3`와 `npm run typecheck`
  - app: `apps/app`에서 `npx vitest run --maxWorkers=3`와 `npm run typecheck`
  - 저장소 맨 위에서 한꺼번에 돌리면 app 테스트가 "window is not defined"로 실패하므로 각 폴더에서 돌린다.
- git: 로컬 커밋만 한다. push·PR·병합은 사용자 승인이 필요하다. 커밋 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`를 단다.

## Review Focus

1. **모델 파일이 없는 폰:** 코치 칸이 "살펴보는 중"에 머물지 않고 템플릿 문장을 보여야 한다. 설정에는 "없음"이 보인다 → Task 5 테스트 `model_missing_saves_template`, Task 6 테스트 `settings_model_missing`
2. **분석이 실패했거나 녹화가 없는 세트:** 코치를 막지 않아야 한다. 영상은 있는데 분석이 끝나지 않은 세트만 기다린다 → Task 3 테스트 `session_pending_ignores_failed_final`, Task 5 테스트 `waits_for_pending_analysis`
3. **기록 화면에서 무게를 고친 세션:** 다시 열면 옛 코치 말 대신 새로 만든 말이 보여야 한다 → Task 5 테스트 `stale_facts_regenerates`
4. **코치가 만드는 도중 새 세트 분석이 들어올 때:** 지금 블록을 마치고 모델을 내린 뒤 분석에 양보해야 한다 → Task 5 테스트 `yields_to_analysis`
5. **같은 세션을 두 화면(운동 끝·기록)에서 연이어 열 때:** 같은 블록을 두 번 만들지 않아야 한다 → Task 5 테스트 `dedupes_same_block`

---

### Task 1: 학습과 같은 대화 문자열 `coachPrompt`

**Files**
- Create: `ml/llm_coach/make_prompt_fixture.py`
- Create: `packages/core/test/fixtures/coach_prompt_0.txt`(스크립트 출력)
- Modify: `packages/core/src/coach/prompt.ts`, `packages/core/src/index.ts`(`coachPrompt`, `factsKey` 내보내기)
- Test: `packages/core/test/coach/prompt.test.ts`

**Interfaces**
- Produces: `coachPrompt(system: string, user: string): string`(core에서 내보냄), `factsKey`(core 내보내기, `synth.ts`에 이미 있음)

**배경:** Kanana 공식 Jinja(`C:/llmtrain/base/tokenizer_config.json`의 `chat_template`)는 tools가 없을 때 이렇게 만든다.

```
bos + "<|start_header_id|>system<|end_header_id|>\n\n" + "\n" + "<|eot_id|>"
+ "<|start_header_id|>system<|end_header_id|>\n\n" + system + "<|eot_id|>"
+ "<|start_header_id|>user<|end_header_id|>\n\n" + user + "<|eot_id|>"
+ "<|start_header_id|>assistant<|end_header_id|>\n\n"
```

앞의 빈 system 블록이 앱 JNI(`llama_chat_apply_template`)와 다른 곳이다. 이 문자열을 손으로 믿지 말고 픽스처로 확인한다.

- [ ] **Step 1: 픽스처 스크립트**
  - `make_prompt_fixture.py`를 쓴다.
    - `--base`(기본 `C:/llmtrain/base`), `--user`(기본 `packages/core/test/fixtures/coach_user_msg_0.txt`), `--out`(기본 `packages/core/test/fixtures/coach_prompt_0.txt`)을 받는다.
    - system은 `ml/llm_coach/system_prompt.txt`에서 읽는다.
    - `AutoTokenizer.from_pretrained(base).apply_chat_template([{"role":"system",...},{"role":"user",...}], tokenize=False, add_generation_prompt=True)`의 결과를 UTF-8, 줄바꿈 변환 없이(`newline=''`) 쓴다.
  - 실행: `C:/llmtrain/venv/Scripts/python ml/llm_coach/make_prompt_fixture.py`
  - 기대: 파일이 `<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n\n<|eot_id|>`로 시작한다.
- [ ] **Step 2: 실패하는 테스트** (`prompt.test.ts`)

```ts
test('coachPrompt는 학습 Jinja 문자열과 같다', () => {
  const user = readFileSync(fixture('coach_user_msg_0.txt'), 'utf-8');
  const want = readFileSync(fixture('coach_prompt_0.txt'), 'utf-8');
  expect(coachPrompt(COACH_SYSTEM, user)).toBe(want);
});
test('coachPrompt는 빈 system 블록으로 시작하고 assistant 머리로 끝난다', () => {
  const p = coachPrompt('S', 'U');
  expect(p.startsWith('<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n\n\n<|eot_id|>')).toBe(true);
  expect(p.endsWith('<|start_header_id|>assistant<|end_header_id|>\n\n')).toBe(true);
});
```

  - 픽스처의 user가 `coachUserMessage(PROBE 사실)`과 다르면, 테스트는 파일의 user를 그대로 쓴다(위 코드처럼).
  - `COACH_SYSTEM`이 `system_prompt.txt`와 같은지는 기존 테스트가 이미 확인한다.
- [ ] **Step 3:** 실행 → FAIL(`coachPrompt` 없음)
- [ ] **Step 4:** `prompt.ts`에 `coachPrompt`를 구현하고, `index.ts`에서 `coachPrompt`와 `factsKey`를 내보낸다.
- [ ] **Step 5:** core vitest·typecheck → PASS
- [ ] **Step 6: 커밋** `feat(coach): 학습 Jinja와 같은 대화 문자열 coachPrompt`

### Task 2: 네이티브 `generateRaw`와 모델 파일 확인

**Files**
- Modify: `apps/app/android/app/src/main/cpp/llm_jni.cpp`(`nativeGenerate`)
- Modify: `apps/app/android/app/src/main/java/com/workoutmate/app/llm/LlmPlugin.java`
- Modify: `apps/app/src/platform/llm.ts`
- Test: `apps/app/test/llm.test.tsx`

**Interfaces**
- Produces(`llm.ts`)
  - `LlmEngine.generateRaw(prompt: string, opts: { maxTokens: number; temperature: number; stop: string[] }): Promise<{ text: string; timings: LlmTimings }>`
  - `LlmEngine.fileExists(path: string): Promise<boolean>`
  - `LlmPluginApi`에 `generateRaw(args: { prompt: string; opts })`와 `fileExists(args: { path: string }): Promise<{ exists: boolean }>`
- 기존 `generate`(system·user)는 LlmProbe용으로 그대로 둔다.

- [ ] **Step 1: 실패하는 테스트**
  - `generateRaw`는 `p.generateRaw({ prompt, opts })`를 부른다.
  - `fileExists('/x')`는 플러그인이 `{exists:true}`를 주면 `true`를 낸다.
- [ ] **Step 2:** app vitest → FAIL
- [ ] **Step 3: 구현**
  - **JNI:** `nativeGenerate`의 `jsystem`이 null이면 템플릿을 적용하지 않고 `user`를 조립된 문자열로 그대로 쓴다. 토큰화(`parse_special=true`)와 BOS 중복 검사는 지금 코드를 그대로 쓴다.
  - **Java:** `@PluginMethod generateRaw`를 더한다. 이것은 `nativeGenerate(null, prompt, ...)`를 부른다. 결과·시간 모양은 `generate`와 같다.
  - **Java:** `@PluginMethod fileExists`를 더한다. `new File(path).isFile()`로 확인한다.
  - **llm.ts:** 래퍼를 더한다.
- [ ] **Step 4:** app vitest·typecheck → PASS
- [ ] **Step 5: 네이티브 빌드 확인**
  - `apps/app/android`에서 `./gradlew :app:assembleDebug`(Windows는 `gradlew.bat`)가 성공해야 한다.
  - 빌드 환경이 없어서 실패하면 보고서에 적고 넘어간다. 컨트롤러가 폰 측정(Task 7) 때 빌드한다.
- [ ] **Step 6: 커밋** `feat(app): LLM 플러그인에 조립 문자열 생성(generateRaw)과 파일 확인`

### Task 3: 분석 대기열에 쉼·모델 내리기·세션 대기 판정

**Files**
- Modify: `apps/app/src/form/analysisQueue.ts`
- Test: `apps/app/test/analysisQueue.test.ts`

**Interfaces**
- Produces(`AnalysisQueue`에 더함)
  - `isIdle(): boolean`: 대기열이 비었고 지금 분석 중이 아니면 true
  - `releaseModel(): Promise<void>`: 쉬는 중이면 자세 모델을 `dispose`하고 다음 분석 때 다시 불러오게 한다. 일하는 중이면 아무것도 하지 않는다.
- Produces(내보내는 함수): `sessionAnalysisPending(store: MediaStore, sessionId: string): Promise<boolean>`
  - 그 세션의 영상 key 가운데 `needsAnalysis(분석)`이 true인 것이 하나라도 있으면 true다.
  - 영상 key의 세션 판별은 `listVideoKeys` key의 앞부분(`sessionId/`)으로 한다.

- [ ] **Step 1: 실패하는 테스트**
  - `idle_after_drain`: 대기열에 넣고 다 끝난 뒤 `isIdle()`이 true다. 넣은 직후는 false다.
  - `release_disposes_and_reloads`: 끝난 뒤 `releaseModel()`을 부르면 모델 `dispose`가 1번 불린다. 다음 `enqueue` 때 `deps.model`이 다시 불린다(총 2번).
  - `release_noop_while_busy`: 분석 중에 `releaseModel()`을 부르면 `dispose`가 불리지 않는다.
  - `session_pending_ignores_failed_final`
    - 영상 3개 가운데 분석 done 1, failed(reason `'noPose'`) 1, 분석 없음 1이면 true다.
    - 분석 없음을 done으로 바꾸면 false다.
    - failed `'error'` attempts 3도 false다.
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현. `releaseModel`은 `loadedModel?.dispose()` 뒤 `modelPromise = null`, `loadedModel = null`로 둔다.
- [ ] **Step 4:** app vitest·typecheck → PASS
- [ ] **Step 5: 커밋** `feat(app): 분석 대기열 쉼 판정과 자세 모델 내리기`

### Task 4: 코치 말 저장소

**Files**
- Modify: `apps/app/src/storage/idbStorage.ts`(`WOM_DB_VERSION` 3, `coachNotes` store)
- Modify: `apps/app/src/storage/idbMediaStore.ts`, `apps/app/src/storage/memoryMediaStore.ts`, `apps/app/src/ports/mediaStore.ts`
- Modify: `apps/app/src/form/types.ts`(`CoachNote` 타입, `AppSettings.coachSince?: number`)
- Test: `apps/app/test/mediaStore.test.ts`, `apps/app/test/storage.test.ts`(DB 버전 올림)

**Interfaces**
- Produces

```ts
export type CoachNote = {
  key: string; // `${sessionId}/${exerciseIndex}`
  sessionId: string;
  exerciseIndex: number;
  factsKey: string;
  text: string;
  source: 'llm' | 'template';
  reasons: string[]; // 템플릿으로 바꾼 사유(검사 사유, 'noModel', 'loadFailed', 'timeout', 'error')
  model: string | null; // llm이면 파일 이름, 아니면 null
  createdAt: number;
};
```

  - MediaStore에 더함: `putCoachNote(n)`, `listCoachNotes(sessionId)`(exerciseIndex 순), `deleteCoachNote(key)`
  - `AppSettings.coachSince?: number`: 코치 기능을 처음 켠 시각. 없으면 아직 안 켠 것이다.
- IndexedDB 버전 3 upgrade: `oldVersion < 3`이면 `coachNotes`(keyPath `key`, index `sessionId`)를 만든다. 옛 store는 그대로 둔다.

- [ ] **Step 1: 실패하는 테스트**(idb는 fake-indexeddb, 기존 테스트 방식을 따른다)
  - `coach_note_roundtrip`: put → list가 exerciseIndex 순이다. delete 뒤에는 없다.
  - `db_v2_upgrade_keeps_data`: 버전 2로 만든 DB에 세션 하나를 넣고 다시 열면, 세션은 남고 `coachNotes`를 쓸 수 있다.
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현(memory 저장소도 같이)
- [ ] **Step 4:** app vitest·typecheck → PASS
- [ ] **Step 5: 커밋** `feat(app): 코치 말 저장소(coachNotes, DB 버전 3)`

### Task 5: 코치 대기열

**Files**
- Create: `apps/app/src/coach/coachQueue.ts`
- Create: `apps/app/src/coach/coachModel.ts`(모델 경로 상수 `COACH_MODEL_PATH`, `COACH_GEN_OPTS`)
- Test: `apps/app/test/coachQueue.test.ts`

**Interfaces**
- Consumes
  - core: `buildCoachFacts`, `coachRoute`, `checkAnswer`, `renderTemplate`, `COACH_SYSTEM`, `coachUserMessage`, `coachPrompt`, `factsKey`
  - app: `summarizeExercise`, `findLastSummary`(`apps/app/src/coach/summarize.ts`), Task 2 `LlmEngine.generateRaw`·`fileExists`·`load`·`unload`, Task 3 `AnalysisQueue.isIdle`·`releaseModel`·`onProgress`·`sessionAnalysisPending`, Task 4 coachNotes
- Produces

```ts
export type CoachQueueDeps = {
  storage: Storage; store: MediaStore; analysis: AnalysisQueue; engine: () => LlmEngine;
  now: () => number; timeoutMs?: number; // 기본 60000
};
export type CoachQueue = {
  /** 세션의 블록마다 저장된 말을 확인하고, 없거나 factsKey가 다르면 지우고 대기열에 넣는다 */
  ensure(sessionId: string): Promise<void>;
  /** 앱을 켤 때: coachSince 뒤에 끝난, 세트가 하나 이상 있는 세션마다 ensure */
  resumePending(): Promise<void>;
  /** 블록 말을 저장했거나 대기열에 넣었을 때 세션 id로 부른다 */
  onProgress(cb: (sessionId: string) => void): () => void;
  dispose(): void;
};
export function createCoachQueue(deps: CoachQueueDeps): CoachQueue;
```

- **블록 하나의 일(차례)**
  1. 화면이 숨었거나, `analysis.isIdle()`이 false이거나, `sessionAnalysisPending`이 true면 기다린다. 분석 `onProgress`와 `visibilitychange`로 깨어난다.
  2. 입력 만들기: `summarizeExercise(session, exerciseIndex, analyses)` → `findLastSummary(sessions, session, exercise, analysesOf, exerciseIndex)` → `buildCoachFacts`
  3. `coachRoute`가 `'template'`이면 `renderTemplate`를 저장한다(reasons `[]`, source template).
  4. `'llm'`이면 차례로 한다.
     - 파일이 없으면(`fileExists` false) 템플릿을 저장한다(reasons `['noModel']`).
     - 모델이 안 올라 있으면 `analysis.releaseModel()`을 부른 뒤 `load(COACH_MODEL_PATH, 'npu')`를 한다. 실패하면 `['loadFailed']`로 템플릿을 저장한다.
     - `generateRaw(coachPrompt(COACH_SYSTEM, coachUserMessage(facts)), COACH_GEN_OPTS)`를 `timeoutMs`와 겨룬다. 시간이 넘으면 `['timeout']`, 오류면 `['error']`로 템플릿을 저장한다.
     - `checkAnswer(facts, text)`가 ok면 `cleaned text`를 llm으로 저장한다. 아니면 `reasons = 검사 사유`로 템플릿을 저장한다.
  5. 대기열이 비거나 분석 대기열이 일을 받으면(`isIdle()` false), 지금 블록을 마친 뒤 `unload()`한다.
- 같은 key(`sessionId/exerciseIndex`)는 대기열에 한 번만 들어간다.
- 운동 id를 모르는 블록은 `coachRoute`가 template으로 처리하므로 그대로 둔다.

- [ ] **Step 1: 실패하는 테스트**(가짜 engine·memory 저장소·가짜 analysis)
  - `llm_pass_saves_llm`
    - 가짜 engine이 검사를 통과하는 답을 준다(core 테스트의 okText 사실과 답 쌍을 쓴다).
    - 그러면 note의 source가 `'llm'`이고 model이 `'lora_v3e-Q8_0.gguf'`다.
    - `generateRaw`의 첫 인자는 `coachPrompt(COACH_SYSTEM, coachUserMessage(facts))`와 같다.
  - `check_fail_saves_template`: 답에 입력에 없는 숫자가 있으면 source가 `'template'`이고 reasons에 `'madeUpNumber'`가 있으며, text는 `renderTemplate(facts)`다.
  - `model_missing_saves_template`: `fileExists` false면 `load`가 불리지 않고 reasons가 `['noModel']`이다.
  - `load_fail_no_cpu_retry`: `load`가 throw하면 `load` 호출은 1번(`'npu'`)뿐이고 reasons가 `['loadFailed']`다.
  - `timeout_saves_template`: `generateRaw`가 끝나지 않고 `timeoutMs` 10이면 reasons가 `['timeout']`이다.
  - `waits_for_pending_analysis`: `sessionAnalysisPending` true면 아무것도 저장하지 않는다. false로 바꾸고 분석 onProgress를 쏘면 저장된다.
  - `yields_to_analysis`: 블록 둘이 있고, 첫 블록 생성 중에 `isIdle()`이 false가 되면 첫 블록 저장 → `unload` → `releaseModel` 이전 순서다. 둘째 블록은 다시 idle이 된 뒤 만든다.
  - `stale_facts_regenerates`: factsKey가 다른 note가 있으면 `ensure`가 지우고 다시 만든다. 같으면 engine을 부르지 않는다.
  - `dedupes_same_block`: `ensure`를 두 번 연달아 불러도 블록마다 `generateRaw`는 1번이다.
  - `releases_pose_before_load`: `load` 전에 `analysis.releaseModel`이 불린다.
  - `unload_when_drained`: 모든 블록을 마치면 `unload`가 1번 불린다.
  - `resume_skips_before_coachSince`: `coachSince` 앞에 끝난 세션은 `ensure`하지 않는다. 세트 0개 세션도 건너뛴다. `completed: false`인 세션은 대상이다.
  - `resume_sets_coachSince_first_time`: 설정에 `coachSince`가 없으면 `now()`로 저장하고, 그 앞 세션은 건너뛴다.
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** app vitest·typecheck → PASS
- [ ] **Step 5: 커밋** `feat(app): 코치 대기열(분석 뒤 LLM 답·검사·템플릿 저장)`

### Task 6: 코치 칸 화면과 연결

**Files**
- Create: `apps/app/src/screens/CoachNotes.tsx`
- Modify: `apps/app/src/screens/Summary.tsx`, `apps/app/src/screens/SessionDetail.tsx`, `apps/app/src/workout/WorkoutFlow.tsx`(coachQueue 전달), `apps/app/src/App.tsx`(생성·`resumePending`·전달), `apps/app/src/screens/Settings.tsx`(코치 모델 줄)
- Test: `apps/app/test/CoachNotes.test.tsx`, `apps/app/test/Settings.test.tsx`(있는 파일에 더함), `apps/app/test/summary.test.ts`가 깨지지 않는지

**Interfaces**
- Consumes: Task 5 `CoachQueue`, Task 4 `listCoachNotes`, Task 2 `fileExists`, Task 5 `COACH_MODEL_PATH`
- Produces
  - `CoachNotes({ store, queue, session }: { store: MediaStore; queue?: CoachQueue; session: WorkoutSession })`
  - `SummaryProps`·`SessionDetailProps`·`WorkoutFlowProps`에 `coachQueue?: CoachQueue`를 더한다. 없으면 코치 칸을 그리지 않는다. 기존 테스트가 그대로 돌아야 한다.
  - `SettingsProps`에 `coachModelExists?: () => Promise<boolean>`를 더한다. 없으면 줄을 그리지 않는다.

- **화면**
  - 자세 분석 칸(`FormFindings`) 위에 `<section aria-label="코치">`와 제목 "코치"를 둔다.
  - 블록마다 운동 이름(`summarizeExercise(...).label`과 같은 이름) 줄과 본문을 둔다.
  - note가 없으면 본문 자리에 "기록을 살펴보는 중입니다"를 둔다(`role="status"`).
  - 블록이 하나면 운동 이름 줄을 생략한다.
  - 처음 그릴 때 `queue.ensure(session.id)`를 부르고, `onProgress`가 같은 세션 id로 오면 다시 읽는다.
  - 스타일은 `FormFindings` 칸의 클래스(`form-findings`, `form-title`)를 따른다.
- **App**
  - `createCoachQueue({ storage, store: mediaStore, analysis: analysisQueue, engine: () => createLlmEngine(), now: Date.now })`를 한 번 만든다.
  - 켤 때 `resumePending()`을 부른다. 주입용 `AppProps.coachQueue?`도 둔다.
  - 테스트 환경(주입 없음, 웹)에서는 엔진 호출이 실패해 템플릿으로 저장되는 것이 맞다. 앱 테스트는 주입한 가짜를 쓴다.
- **설정:** "코치 모델" 줄에 `준비됨` 또는 `없음 — 정해진 문장으로 말합니다`를 보인다.

- [ ] **Step 1: 실패하는 테스트**
  - `shows_note_text`: 블록 2개에 note가 있으면 운동 이름 2줄과 본문 2개가 보인다.
  - `shows_waiting_then_text`: note가 없으면 "기록을 살펴보는 중입니다"가 보인다. note를 넣고 onProgress(세션 id)를 쏘면 본문으로 바뀐다.
  - `single_block_no_name`: 블록이 하나면 운동 이름 줄이 없다.
  - `calls_ensure_once`: 그릴 때 `ensure(session.id)`가 1번 불린다.
  - `no_queue_no_panel`: `coachQueue`가 없으면 `aria-label="코치"`가 없다(Summary·SessionDetail).
  - `settings_model_missing`: `coachModelExists`가 false면 "없음 — 정해진 문장으로 말합니다"가 보인다. true면 "준비됨"이 보인다.
- [ ] **Step 2:** → FAIL
- [ ] **Step 3:** 구현과 연결
- [ ] **Step 4:** app vitest·typecheck, core vitest → PASS
- [ ] **Step 5: 커밋** `feat(app): 운동 끝·기록 화면에 코치 칸`
- [ ] **Step 6:** `docs/superpowers/handoff/2026-12-16-coach-panel-front.md`의 "작업 6 뒤 채울 것"을 실제 파일·클래스 이름으로 채운다(스크린샷은 컨트롤러가 Task 7에서). 같은 커밋이나 다음 커밋 `docs(coach): 프론트 넘김 문서에 코치 칸 이름`

### Task 7 (컨트롤러): 폰에 올려 재기와 보고

- [ ] 디버그 APK를 빌드해 S23에 설치한다.
- [ ] `lora_v3e-Q8_0.gguf`와 `lora_v3e-Q4_K_M.gguf`를 adb로 모델 폴더에 복사한다.
- [ ] LlmProbe에서 v3e 두 형식의 불러오기·답 시간을 잰다. 세 운동짜리 루틴을 실제로 해 보고 다음을 확인한다.
  - 분석이 끝난 뒤 첫 코치 말이 20초 안에 보이는가
  - 앱이 메모리 부족으로 꺼지지 않는가(`adb shell dumpsys meminfo com.workoutmate.app`)
  - 같은 입력의 토큰 수가 PC(`llama-server --jinja`)와 같은가
- [ ] Q8_0이 기준을 못 넘으면 `COACH_MODEL_PATH`를 Q4_K_M으로 바꾸고 다시 잰다(커밋 `chore(coach): 코치 모델을 Q4_K_M으로`).
- [ ] 결과를 `docs/reports/LLM 코치 앱 연결 결과.md`로 쓰고 PDF로 보낸다. 기록은 `D:/work-out-mate-data/llm/plan_v3_ledger.md`에 남긴다.
