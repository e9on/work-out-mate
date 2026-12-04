# LLM 코치 계획 1: 앱 안 NPU 확인 + 코치 규칙(core) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 두 가지를 만든다.
1. 일반 앱 프로세스에서 llama.cpp Hexagon NPU로 Kanana를 돌릴 수 있는지 확인한다. 이 결과가 계획 2·3으로 넘어갈지를 정하는 관문이다.
2. 규칙이 코치 사실·결론을 만들고, LLM 답을 검사하고, 정해진 문장 틀로 대신 보여 주는 core 모듈을 만든다.

**Architecture**
- **Task 1 — 최소 Capacitor 플러그인:** 안드로이드 네이티브에서 llama.cpp 스냅드래곤 빌드를 JNI로 부르는 최소 플러그인을 만들어 S23에서 시간을 잰다. 실패하면 이 계획을 멈춘다.
- **Task 2~7 — 코치 모듈:** `packages/core/src/coach/`에 순수 TS로 만든다.
  - 사실 묶음 만들기
  - 결론 규칙표
  - 근거 문장표
  - 지시문 만들기
  - 답 검사
  - 정해진 문장 틀
  - 평가 세트(`ml/llm_coach/eval_cases.jsonl`)와 파이썬 검사기(`checks.py`)와 결과가 같아야 한다.
- **Task 8 — 운동 요약:** 앱 쪽 `apps/app/src/coach/summarize.ts`가 SetLog·SetAnalysis를 운동 요약으로 바꾼다.

**Tech Stack:** TypeScript(vitest), Python 3.11(평가 세트 생성·대조), Android(Java, Capacitor 8 플러그인, NDK r27 + CMake, JNI C++), llama.cpp b12950 안드로이드 스냅드래곤 빌드

**Spec:** `docs/specs/2026-12-04-llm-coach-design.md`
뒷받침 자료
- `docs/reports/LLM 코치 모델 성능 평가.md`
- `ml/llm_coach/CRITERIA.md`

## Global Constraints

- **글:** 사용자에게 보이는 글, 서브에이전트 지시, 보고는 모두 한국어로 쓴다. 앱 문구는 다나까체(`-습니다`, `-십시오`)로 쓴다.
- **브랜치:** `origin/main`에서 새 브랜치 `feat/llm-coach`를 만들어 원래 폴더(`C:\Coding\work-out-mate`)에서 작업한다.
  - 새 worktree를 만들지 않는다.
  - 프론트 세션은 `C:\Coding\work-out-mate-redesign`을 쓰므로 그 폴더의 파일은 건드리지 않는다.
- **커밋·푸시:** 사용자가 요청할 때만 한다. 각 Task의 "Commit" 단계는 사용자 승인을 받은 뒤 실행한다. 승인이 없으면 변경을 남겨 두고 다음 Task로 간다.
- **다운로드:** 받기 전에 사용자 허락을 받는다. Android NDK r27과 CMake는 2026-12-04에 허락과 약관 동의를 받았다.
- **환경:** conda 환경과 torch 버전은 바꾸지 않는다.
- **모델 파일:** git에 넣지 않는다. 위치는 `D:/work-out-mate-data/llm/gguf/kanana-1.5-2.1b-instruct-Q4_0.gguf`(1.27GB)와 `...-Q4_K_M.gguf`(1.41GB)다.
- **llama.cpp:** `D:/work-out-mate-data/llm/android_sd/llama-b12950/`(lib, include, bin)을 쓴다. 버전은 b12950으로 고정한다.
- **폰:** 갤럭시 S23(SM-S911N, Hexagon v73)
  - adb 경로는 `$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe`다.
  - Git Bash에서는 `MSYS_NO_PATHCONV=1`을 켜고 쓴다.
  - **폰 연결이 필요한 단계에서는 시작 전에 사용자에게 "폰을 USB로 연결하고 화면을 켠 채 최근 앱을 모두 닫아 주세요"라고 먼저 요청한다.**
- **사실 원칙:** 코치 사실·결론은 규칙만 정한다. LLM은 말로 풀기만 한다.
- **화면 표시:** 답은 검사를 통과한 것만 보여 준다. 글자를 흘려 보여 주지 않는다.
- **근거 문장:** `docs/reports/운동별 근성장 수행 방법 종합.md`에서만 가져온다(본문을 읽은 논문만).

## Review Focus

1. **첫 기록:** 지난번 기록이 없으면 비교 문장이 나오면 안 된다. 결론은 "첫 기록입니다"로 시작한다. → Task 3 테스트 `first session has no comparison`
2. **판정 못 한 반복이 많은 세션:** 50% 초과면 자세 비교 대신 촬영 안내 결론이 나와야 한다. 숫자로 좋아짐·나빠짐을 말하면 안 된다. → Task 3 테스트 `mostly unjudged gives camera conclusion`
3. **영상을 끈 세션:** 자세 지표가 모두 null이다. 반복·무게만으로 사실을 만들고 자세 항목은 건너뛴다. → Task 3 테스트 `no posture metrics skips posture items`
4. **LLM이 숫자 방향을 뒤집은 답:** 숫자는 입력과 같지만 "늘었습니다"를 "줄었습니다"로 쓴 답은 검사에서 걸려야 한다. → Task 5 테스트 `reversed direction is rejected`
5. **답 끝 토큰이 글자로 섞인 답:** `<|eot_id|>`가 섞여도 지우고 검사해야 한다. 지운 뒤 통과하면 표시한다. → Task 5 테스트 `leaked end token is stripped`

---

### Task 1: 앱 안 NPU 확인(관문) — 폰 연결 필요

**Files:**
- Create: `apps/app/android/app/src/main/cpp/CMakeLists.txt`
- Create: `apps/app/android/app/src/main/cpp/llm_jni.cpp`
- Create: `apps/app/android/app/src/main/java/com/workoutmate/app/llm/LlmPlugin.java`
- Create: `apps/app/src/platform/llm.ts`
- Create: `apps/app/src/screens/LlmProbe.tsx`(개발 빌드 전용 확인 화면)
- Modify: `apps/app/android/app/build.gradle`(externalNativeBuild, abiFilters `arm64-v8a`, jniLibs에 llama.cpp `.so` 복사)
- Modify: `apps/app/android/app/src/main/AndroidManifest.xml`
- Modify: `apps/app/android/app/src/main/java/com/workoutmate/app/MainActivity.java`(플러그인 등록)
- Create: `docs/reports/llm-npu-probe.md`(결과 기록)

**Interfaces:**
- **Produces(JS):** `apps/app/src/platform/llm.ts`

  ```ts
  export type LlmDevice = 'npu' | 'cpu';
  export type LlmTimings = { promptTokens: number; promptMs: number; genTokens: number; genMs: number; device: LlmDevice };
  export interface LlmEngine {
    load(modelPath: string, device: LlmDevice): Promise<void>;
    generate(system: string, user: string, opts: { maxTokens: number; temperature: number; stop: string[] }): Promise<{ text: string; timings: LlmTimings }>;
    unload(): Promise<void>;
  }
  export function createLlmEngine(): LlmEngine; // Capacitor 플러그인 'Llm' 래퍼
  ```

- **Produces(네이티브):** Capacitor 플러그인 이름 `Llm`, 메서드 `load`·`generate`·`unload`. 인자와 반환은 위 TS와 같다.

- [ ] **Step 1: NDK·CMake 설치(허락됨)**
  - 설치: Android SDK cmdline-tools의 `sdkmanager "ndk;27.2.12479018" "cmake;3.22.1"`. cmdline-tools가 없으면 구글 공식 zip을 받는다.
  - 확인: `ls $LOCALAPPDATA/Android/Sdk/ndk/27.2.12479018/` 가 보이면 끝이다.

- [ ] **Step 2: JNI 래퍼를 만든다**
  - `llm_jni.cpp`가 llama.cpp `include/llama.h` API로 할 일
    - 모델 불러오기
    - chat template 적용(`llama_chat_apply_template`)
    - 탐욕적이 아닌 온도 샘플링(`llama_sampler_chain`)
    - stop 문자열이 나오면 중단
    - 시간 측정
  - device가 `npu`이면 백엔드 장치 `HTP0`을 쓴다. 측정 때 `-dev HTP0 -ngl 99`와 같은 설정이다.
  - `CMakeLists.txt`는 `D:/work-out-mate-data/llm/android_sd/llama-b12950/lib/*.so`를 IMPORTED로 링크한다. 이 `.so`들(`libggml-htp-v73.so` 포함)을 `app/src/main/jniLibs/arm64-v8a/`로 복사하는 gradle 작업을 둔다.
  - **복사본은 git에 넣지 않는다.** `.gitignore`에 `apps/app/android/app/src/main/jniLibs/`를 추가한다.

- [ ] **Step 3: 매니페스트와 환경 변수**
  - `<application>` 안에 `<uses-native-library android:name="libcdsprpc.so" android:required="false"/>`를 추가한다.
  - 플러그인 `load` 전에 `Os.setenv("ADSP_LIBRARY_PATH", context.getApplicationInfo().nativeLibraryDir, true)`를 부른다.

- [ ] **Step 4: 확인 화면을 만든다**
  - `LlmProbe.tsx`는 개발 빌드에서만 보이게 한다. 기존 개발용 화면이 쓰는 표시 방식(`import.meta.env.DEV`)을 그대로 쓴다.
  - 모델 경로는 `/sdcard/Android/data/com.workoutmate.app/files/models/kanana-1.5-2.1b-instruct-Q4_0.gguf`다.
  - 지시문은 `ml/llm_coach/prompt.py`의 SYSTEM이고, 입력은 평가 세트 첫 사례다.
  - 화면 표시
    - 시간: 질문 읽기 ms, 답 만들기 ms, 토큰 수, 장치
    - 답 본문
  - 버튼 4개: Q4_0 NPU, Q4_0 CPU, Q4_K_M NPU, Q4_K_M CPU

- [ ] **Step 5: 빌드**
  - 실행: `npm run build -w apps/app && npx cap sync android`(apps/app에서), 그다음 `apps/app/android/gradlew.bat assembleDebug`
  - 기대: `app-debug.apk`가 생긴다.

- [ ] **Step 6: 사용자에게 폰 연결 요청 → 설치·측정**
  - 사용자에게 요청한다: "폰을 USB로 연결하고, 화면을 켠 채 최근 앱을 모두 닫아 주세요."
  - `adb install -r app-debug.apk`
  - 모델 두 개를 `adb push`로 앱 외부 파일 폴더에 넣는다.
  - 확인 화면에서 버튼 4개를 차례로 누른다. 사용자가 누르거나, `adb shell am`과 WebView 원격 디버깅으로 누른다.
  - 결과를 `docs/reports/llm-npu-probe.md`에 표로 적는다. 표에는 형식, 장치, 질문 읽기 tok/s, 답 만들기 tok/s, 전체 초, 배터리 온도를 넣는다.

- [ ] **Step 7: 관문 판정**
  - **통과 조건:** Q4_0이나 Q4_K_M 중 하나라도 NPU로 정상 한국어 답을 만들고, 전체가 10초 이하
  - **통과하면:** 사용자에게 결과를 보고하고 Task 2로 간다.
  - **실패하면** 이 경우들이다: HTP0 장치가 안 보임, `libcdsprpc` 접근 거부, 10초 초과, 깨진 답.
    - 이 계획을 멈춘다.
    - 원인(로그 첨부)과 선택지를 사용자에게 보고한다. 선택지는 CPU 허용, 작은 모델, 다른 엔진이다.
    - CPU로 그냥 진행하지 않는다(사용자 결정 2026-12-04).

- [ ] **Step 8: Commit(사용자 승인 후)**
  ```bash
  git add apps/app/android apps/app/src/platform/llm.ts apps/app/src/screens/LlmProbe.tsx docs/reports/llm-npu-probe.md .gitignore
  git commit -m "feat(llm-coach): 앱 안 llama.cpp Hexagon NPU 확인 플러그인"
  ```

---

### Task 2: 코치 타입과 근거 문장표

**Files:**
- Create: `packages/core/src/coach/types.ts`
- Create: `packages/core/src/coach/evidence.ts`
- Modify: `packages/core/src/index.ts`(coach 내보내기)
- Test: `packages/core/test/coach/evidence.test.ts`

**Interfaces:**
- **Produces**

  ```ts
  // types.ts
  export type MetricKey = 'shallow' | 'descent' | 'heel' | 'lateCollapse' | 'reps' | 'unjudged' | 'bias';
  export type ExerciseSummary = {
    exercise: ExerciseId; label: string;          // label: 화면 이름(예: '바벨 스쿼트', 무게 있으면 '바벨 ', 없으면 '맨몸 '을 앞에)
    date: string;                                  // 'MM/DD'
    weightKg: number | null;                       // 세트 무게의 최빈값, 없으면 null
    repsPerSet: number[];
    shallow: { count: number; total: number } | null;     // null = 자세 지표 없음(영상 끔 등)
    avgDescentSec: number | null;
    heel: { count: number; total: number } | null;
    lateCollapseDeg: number | null;               // 마지막 세트 마지막 3회 깊이 - 처음 3회 깊이(도, +면 얕아짐)
    unjudged: { count: number; total: number } | null;
    bias: 'hip' | 'neutral' | 'knee' | null;
  };
  export type ConclusionKind = 'camera' | 'first' | 'weightUpWorse' | 'weightUpOk' | 'weightDownBetter' | 'fatigue' | 'condition' | 'tempo' | 'heel' | 'allBetter' | 'biasInfo' | 'keepGoing';
  export type CoachFacts = {
    운동: string; 오늘: Record<string, string>; 지난번: Record<string, string> | null;
    '좋아진 점': string[]; '나빠진 점': string[]; 결론: string; 근거: string[];
    kind: ConclusionKind; mustTerms: string[]; forbidden: string[];
  };
  // evidence.ts
  export const EVIDENCE: Record<'squat_depth'|'squat_parallel'|'tempo'|'failure'|'heel'|'bias'|'pushup_depth'|'pushup_line'|'curl_rom'|'rdl_knee'|'pullup_bottom'|'negative'|'plank'|'lateral'|'shrug', string>;
  export function evidenceFor(kind: ConclusionKind, exercise: ExerciseId): string[]; // 1~2개
  ```

  CoachFacts의 한글 키는 `ml/llm_coach/cases.py` 입력 형식과 같게 쓴다. 학습 데이터와 앱이 같은 형식을 쓰게 하려는 것이다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**

  ```ts
  test('EVIDENCE matches ml/llm_coach/cases.py EV verbatim', () => {
    const py = readFileSync('../../ml/llm_coach/cases.py', 'utf-8');
    for (const v of Object.values(EVIDENCE)) expect(py).toContain(v);
  });
  test('every conclusion kind has evidence for squat', () => {
    for (const k of ['weightUpWorse','fatigue','tempo','heel','biasInfo','first','camera'] as const) expect(evidenceFor(k, 'squat').length).toBeGreaterThan(0);
  });
  ```

- [ ] **Step 2: 실행해서 실패를 확인한다**
  - 실행: `npm test -w packages/core -- coach/evidence`
  - 기대: FAIL(모듈 없음)

- [ ] **Step 3: 구현한다**
  - `EVIDENCE` 15개 문장은 `ml/llm_coach/cases.py`의 `EV`를 글자 그대로 옮긴다.
  - `evidenceFor`는 아래 표대로 고른다.

  | 결론 | 근거 |
  |---|---|
  | weightUpWorse, weightUpOk, weightDownBetter, keepGoing | squat_depth |
  | first, camera | squat_parallel |
  | tempo | tempo |
  | fatigue, condition, allBetter | failure |
  | heel | heel |
  | biasInfo | bias |

  pushup은 pushup_depth를 쓴다. 다른 운동은 같은 이름의 키를 쓴다.

- [ ] **Step 4: 실행해서 통과를 확인한다**
  - 실행: `npm test -w packages/core -- coach/evidence`
  - 기대: PASS

- [ ] **Step 5: Commit(사용자 승인 후)**
  - `git commit -m "feat(coach): 코치 타입과 근거 문장표"`

---

### Task 3: 코치 사실 만들기와 결론 규칙

**Files:**
- Create: `packages/core/src/coach/buildFacts.ts`
- Test: `packages/core/test/coach/buildFacts.test.ts`

**Interfaces:**
- **Consumes:** Task 2의 `ExerciseSummary`, `CoachFacts`, `ConclusionKind`, `evidenceFor`
- **Produces:** `export function buildCoachFacts(today: ExerciseSummary, last: ExerciseSummary | null): CoachFacts`

**문턱값(앱 기준, 숫자 근거 없음 — 코드 주석에 "앱 기준"으로 표시)**

| 항목 | 문턱 |
|---|---|
| 덜 앉은 반복 비율·뒤꿈치 들림 비율 | 10%p 이상 변하면 좋아짐·나빠짐 |
| 평균 내려가는 시간 | 0.3초 이상 변하면 좋아짐·나빠짐. 2.0초 미만으로 빨라지면 나빠짐 |
| 세트 후반 무너짐 | 5° 이상 커지면 나빠짐 |
| 총 반복 | 10% 이상 변하면 좋아짐·나빠짐 |
| 무게 | 0.5kg 이상 차이면 올림·내림 |

**결론 우선순위**(위에서부터 처음 맞는 것)

| 순서 | 조건 | 결론 |
|---|---|---|
| 1 | 오늘 unjudged 50% 초과 | camera |
| 2 | last가 null | first |
| 3 | 무게 올림 + 자세 나빠짐(shallow 또는 heel) | weightUpWorse |
| 4 | 무게 올림 + 자세 유지 | weightUpOk |
| 5 | 무게 내림 + 자세 좋아짐 | weightDownBetter |
| 6 | lateCollapse 나빠짐 + 무게 같음 | fatigue |
| 7 | 나빠짐이 2개 이상 + 반복 감소 | condition |
| 8 | descent만 나빠짐 | tempo |
| 9 | heel 나빠짐 | heel |
| 10 | 나빠짐 0개 + 좋아짐 2개 이상 | allBetter |
| 11 | bias만 바뀜 | biasInfo |
| 12 | 그 밖 | keepGoing |

결론 문장은 `ml/llm_coach/cases.py`의 같은 사례 결론 문장을 틀로 쓴다. 무게·숫자는 끼워 넣는다. 예: weightUpWorse → `아직 무게를 올릴 때가 아닙니다. 다음 운동은 ${last.weightKg}kg으로 평행 깊이를 먼저 지키십시오`

**mustTerms**
- weightUpWorse: `[\`${last.weightKg}kg\`]`
- tempo: `['2초']`
- first: `['첫']`
- camera: `['화면']`
- biasInfo: `['오류가 아']`
- heel: `['뒤꿈치']`
- fatigue: `['피로']`
- condition: `['쉬']`

**forbidden**
- first, camera: `['좋아졌', '나빠졌']`
- biasInfo: `['고치','잘못','교정']`
- weightUpWorse: `[\`${today.weightKg}kg을 유지\`, '무게를 더 올리']`

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 공통 도우미 `sum(overrides)`로 ExerciseSummary를 만든다.

  ```ts
  test('weight up and deeper shallow -> weightUpWorse, must last weight', () => {
    const f = buildCoachFacts(sum({ weightKg: 60, shallow: { count: 7, total: 28 } }), sum({ weightKg: 55, shallow: { count: 1, total: 30 } }));
    expect(f.kind).toBe('weightUpWorse'); expect(f.결론).toContain('55kg'); expect(f.mustTerms).toEqual(['55kg']);
    expect(f['나빠진 점'].join()).toContain('1회에서 7회');
  });
  test('first session has no comparison', () => {
    const f = buildCoachFacts(sum({}), null);
    expect(f.kind).toBe('first'); expect(f.지난번).toBeNull(); expect(f['좋아진 점']).toEqual([]); expect(f['나빠진 점']).toEqual([]);
  });
  test('mostly unjudged gives camera conclusion', () => {
    const f = buildCoachFacts(sum({ unjudged: { count: 27, total: 45 } }), sum({}));
    expect(f.kind).toBe('camera'); expect(f['좋아진 점']).toEqual([]); expect(f['나빠진 점']).toEqual([]);
  });
  test('no posture metrics skips posture items', () => {
    const f = buildCoachFacts(sum({ shallow: null, heel: null, avgDescentSec: null, lateCollapseDeg: null, unjudged: null, bias: null, repsPerSet: [12,12,12] }), sum({ shallow: null, heel: null, avgDescentSec: null, lateCollapseDeg: null, unjudged: null, bias: null, repsPerSet: [10,10,10] }));
    expect(Object.keys(f.오늘)).not.toContain('덜 앉은 반복'); expect(f['좋아진 점'].join()).toContain('30회에서 36회');
  });
  test('same weight late collapse grows -> fatigue', () => {
    expect(buildCoachFacts(sum({ weightKg: 60, lateCollapseDeg: 11 }), sum({ weightKg: 60, lateCollapseDeg: 3 })).kind).toBe('fatigue');
  });
  test('only descent faster -> tempo with 2초', () => {
    const f = buildCoachFacts(sum({ avgDescentSec: 0.9 }), sum({ avgDescentSec: 1.9 }));
    expect(f.kind).toBe('tempo'); expect(f.mustTerms).toEqual(['2초']);
  });
  test('bias change only -> biasInfo, forbidden 고치', () => {
    const f = buildCoachFacts(sum({ bias: 'hip' }), sum({ bias: 'neutral' }));
    expect(f.kind).toBe('biasInfo'); expect(f.forbidden).toContain('고치');
  });
  test('every number in facts strings comes from summaries', () => { /* 무작위 요약 50개에서 오늘/지난번/좋아진/나빠진/결론 숫자가 요약 숫자 집합 안에 있는지 */ });
  ```

- [ ] **Step 2: 실행해서 실패를 확인한다**
  - 실행: `npm test -w packages/core -- coach/buildFacts`
  - 기대: FAIL

- [ ] **Step 3: `buildCoachFacts`를 구현한다**
  - 문장 모양은 평가 세트와 같게 쓴다.
    - "덜 앉은 반복이 1회에서 7회로 늘었습니다"
    - "무게를 55kg에서 60kg으로 올린 뒤 깊이가 얕아졌습니다"
  - 오늘·지난번 키는 아래 이름을 쓰고, 값이 null이면 빼고 넣는다.
    - '날짜', '무게', '세트', '덜 앉은 반복', '평균 내려가는 시간', '뒤꿈치 들림', '세트 후반 무너짐', '판정한 반복', '스쿼트 유형'

- [ ] **Step 4: 실행해서 통과를 확인한다**
  - 실행: `npm test -w packages/core -- coach/buildFacts`
  - 기대: PASS

- [ ] **Step 5: Commit(사용자 승인 후)**
  - `git commit -m "feat(coach): 코치 사실과 결론 규칙"`

---

### Task 4: 지시문 만들기(파이썬과 같은 문자열)

**Files:**
- Create: `packages/core/src/coach/prompt.ts`
- Modify: `ml/llm_coach/prompt.py`(SYSTEM을 `ml/llm_coach/system_prompt.txt`에서 읽도록 바꾼다)
- Create: `ml/llm_coach/system_prompt.txt`(지금 SYSTEM 문자열 그대로)
- Test: `packages/core/test/coach/prompt.test.ts`

**Interfaces:**
- **Produces:** `export const COACH_SYSTEM: string; export function coachUserMessage(f: CoachFacts): string`
  - kind, mustTerms, forbidden은 빼고 한글 키만 JSON으로 만든다.
  - 줄바꿈과 들여쓰기는 파이썬 `json.dumps(ensure_ascii=False, indent=1)`과 같게 맞춘다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `COACH_SYSTEM === readFileSync('../../ml/llm_coach/system_prompt.txt','utf-8').trimEnd()`
  - 평가 세트 첫 사례의 input으로 만든 `coachUserMessage`가 파이썬 `user_message` 결과와 바이트 단위로 같은지 본다. 파이썬 결과는 픽스처 `packages/core/test/fixtures/coach_user_msg_0.txt`로 만든다.
- [ ] **Step 2: 실행해서 실패를 확인한다**
  - 실행: `npm test -w packages/core -- coach/prompt`
  - 기대: FAIL
- [ ] **Step 3: 구현하고 픽스처를 만든다**
  - 픽스처는 `python -c "from prompt import user_message; ..."`로 만든다.
  - `prompt.py`는 txt를 읽도록 바꾼다. 바꾼 뒤 `python ml/llm_coach/cases.py`가 그대로 도는지 본다.
- [ ] **Step 4: 실행해서 통과를 확인한다**
  - 실행: `npm test -w packages/core -- coach/prompt`
  - 기대: PASS
- [ ] **Step 5: Commit(사용자 승인 후)**
  - `git commit -m "feat(coach): 코치 지시문을 파이썬과 공유"`

---

### Task 5: 답 검사(checks.py와 같은 판정 + 방향어 검사)

**Files:**
- Create: `packages/core/src/coach/checkAnswer.ts`
- Create: `ml/llm_coach/export_check_fixture.py`(파이썬 판정 결과를 픽스처로 내보내기)
- Create: `packages/core/test/fixtures/coach_check_cases.json`
- Test: `packages/core/test/coach/checkAnswer.test.ts`

**Interfaces:**
- **Consumes:** `CoachFacts`
- **Produces**

  ```ts
  export type CheckResult = { ok: boolean; text: string; reasons: string[] }; // text = 끝 토큰·<think> 지운 답
  export function cleanAnswer(raw: string): string;
  export function checkAnswer(f: CoachFacts, raw: string): CheckResult;
  ```

- **통과 조건(답 하나 기준)**
  - 지어낸 숫자 0
  - 금지어 0
  - mustTerms 하나 이상 포함
  - 다나까체 비율 0.95 이상
  - 한자 0
  - 입력에 없는 영어 단어 0
  - 길이 120~600자
  - 목록 형식 없음
  - 방향어가 맞음
- **방향어 검사:** 좋아진 점·나빠진 점 문장마다 "A에서 B로" 숫자 쌍과 뒤따르는 동사(늘었/줄었/빨라졌/느려졌/짧아졌/길어졌)를 뽑는다. 답에 같은 "A에서 B로"가 나오면 그 뒤 동사의 방향이 입력과 같아야 한다.

- [ ] **Step 1: 픽스처를 만든다**
  - `export_check_fixture.py`가 할 일
    - `D:/work-out-mate-data/llm/eval_base/*.jsonl` 240개 답 중 무작위 60개(seed 0)를 고른다.
    - `checks.check()` 결과와 사실 왜곡 판정(`judge/result_*.jsonl`)을 붙인다.
    - JSON으로 저장한다.
- [ ] **Step 2: 실패하는 테스트를 쓴다**

  ```ts
  test('matches python checks on 60 real answers', () => { for (const c of fixture) { const r = checkAnswer(c.facts, c.raw); expect(r.reasons.includes('madeUpNumber')).toBe(c.py.made_up_numbers.length > 0); /* danakka, han, latin, len, markdown 동일 */ } });
  test('reversed direction is rejected', () => {
    const f = factsWith({ '나빠진 점': ['덜 앉은 반복이 1회에서 7회로 늘었습니다'] });
    expect(checkAnswer(f, okText.replace('1회에서 7회로 늘었습니다', '1회에서 7회로 줄었습니다')).reasons).toContain('reversedDirection');
  });
  test('leaked end token is stripped', () => { const r = checkAnswer(f, okText + '<|eot_id|>'); expect(r.ok).toBe(true); expect(r.text).not.toContain('eot'); });
  test('judged-distorted answers mostly rejected', () => { /* 픽스처 중 judge distortion=true인 답 수, 그중 ok=false 비율을 출력 — 통과 조건 아님, 기록용 */ });
  ```

- [ ] **Step 3: 실행해서 실패를 확인한다**
  - 실행: `npm test -w packages/core -- coach/checkAnswer`
  - 기대: FAIL
- [ ] **Step 4: 구현한다**
  - 정규식과 끝말(`니다`, `시오`, `니까`), 문장 나누기는 `checks.py`와 같게 만든다.
- [ ] **Step 5: 실행해서 통과를 확인한다**
  - 실행: `npm test -w packages/core -- coach/checkAnswer`
  - 기대: PASS. 4번째 테스트가 출력한 "왜곡 답 거절 비율"을 Task 끝 보고에 적는다.
- [ ] **Step 6: Commit(사용자 승인 후)**
  - `git commit -m "feat(coach): LLM 답 검사"`

---

### Task 6: 정해진 문장 틀(대체 문구)

**Files:**
- Create: `packages/core/src/coach/template.ts`
- Test: `packages/core/test/coach/template.test.ts`

**Interfaces:**
- **Produces:** `export function renderTemplate(f: CoachFacts): string`
  - 좋아진 점 문장들, 나빠진 점 문장들, 근거 첫 문장, 결론을 이 순서로 이은 다나까체 문단이다.
  - 지난번이 없으면 "첫 기록입니다." 뒤에 오늘 요약 한 문장을 쓴다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 평가 세트 20개 각각에 대해, Task 3 형식으로 만든 CoachFacts로 `renderTemplate`의 결과가 `checkAnswer(f, t).ok === true`인지 본다.
  - 정해진 문장 틀은 검사를 항상 통과해야 한다. 길이 120자 미만이면 근거 문장을 붙여 채운다.
- [ ] **Step 2: 실행해서 실패를 확인한다**
  - 실행: `npm test -w packages/core -- coach/template`
  - 기대: FAIL
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 실행해서 통과를 확인한다**
  - 실행: `npm test -w packages/core -- coach/template`
  - 기대: PASS
- [ ] **Step 5: Commit(사용자 승인 후)**
  - `git commit -m "feat(coach): 대체 문장 틀"`

---

### Task 7: 무게 기록 필드(core)

**Files:**
- Modify: `packages/core/src/session/model.ts`(`SetResult`에 `weightKg?: number`)
- Test: `packages/core/test/session/model.test.ts`(없으면 만든다)

**Interfaces:**
- **Produces:** `SetResult.weightKg?: number`
  - 단위는 kg이다. 0 이하면 저장하지 않는다(undefined).
  - 옛 기록에는 없다.
  - 입력 UI는 계획 3에서 만든다.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `weightKg`가 있는 SetLog가 기존 세션 저장·불러오기(JSON 왕복)에서 유지되는지 본다.
  - `weightKg`가 없는 옛 기록을 읽어도 오류가 없는지 본다.
- [ ] **Step 2: 실행해서 실패를 확인한다**
  - 실행: `npm test -w packages/core -- session/model`
  - 기대: FAIL(타입 오류 또는 필드 없음)
- [ ] **Step 3: 구현한다**
  - 타입 필드와 문서 주석을 추가한다.
  - `npm run typecheck -w packages/core`가 통과해야 한다.
- [ ] **Step 4: 실행해서 통과를 확인한다**
  - 실행: `npm test -w packages/core && npm run typecheck -w packages/core`
  - 기대: 모두 PASS
- [ ] **Step 5: Commit(사용자 승인 후)**
  - `git commit -m "feat(session): 세트 무게 기록 필드"`

---

### Task 8: 운동 요약 만들기(앱)

**Files:**
- Create: `apps/app/src/coach/summarize.ts`
- Test: `apps/app/test/coachSummarize.test.ts`

**Interfaces:**
- **Consumes**
  - core `ExerciseSummary`, `SetLog`, `WorkoutSession`
  - 앱 `SetAnalysis`(`apps/app/src/form/types.ts`)
- **Produces**

  ```ts
  export function summarizeExercise(session: WorkoutSession, exerciseIndex: number, analyses: SetAnalysis[]): ExerciseSummary;
  export function findLastSummary(sessions: WorkoutSession[], current: WorkoutSession, exercise: ExerciseId, analysesOf: (sessionId: string) => SetAnalysis[]): ExerciseSummary | null; // 같은 운동의 가장 최근 이전 세션
  ```

**계산 규칙**

| 항목 | 계산 |
|---|---|
| shallow | 모든 세트 `notes`의 `shallow`에서 count·total을 합친다 |
| avgDescentSec | `metrics[].descentMs` 중앙값 / 1000, 소수 한 자리 |
| heel | `findings` 중 heel 개수 / 판정된 반복 수 |
| lateCollapseDeg | 마지막 세트 metrics의 `kneeDeg`에서 처음 3회 평균과 마지막 3회 평균의 차. 3회 미만이면 null |
| unjudged | `uncertain.length + skipped != null` 반복 수 / 전체 |
| bias | 세트 notes의 `squatBias` 최빈값 |
| 분석 없음 | 분석이 하나도 없으면 모든 자세 필드를 null로 둔다 |
| weightKg | 세트 `weightKg` 최빈값 |
| label | weightKg가 있으면 '바벨 스쿼트', 없으면 '맨몸 스쿼트'(다른 운동은 기존 운동 이름) |

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 분석 2세트 픽스처에서 shallow 합, 중앙값, lateCollapse가 기대값과 같은지 본다.
  - 분석이 없는 세션은 자세 필드가 모두 null이어야 한다.
  - findLastSummary는 다른 루틴이라도 같은 운동이면 고르고, 현재 세션과 이후 세션은 고르지 않아야 한다.
- [ ] **Step 2: 실행해서 실패를 확인한다**
  - 실행: `npm test -w apps/app -- coachSummarize`
  - 기대: FAIL
- [ ] **Step 3: 구현한다**
- [ ] **Step 4: 실행해서 통과를 확인한다**
  - 실행: `npm test -w apps/app -- coachSummarize`, 그다음 `npm test`(저장소 전체)
  - 기대: 모두 PASS
- [ ] **Step 5: Commit(사용자 승인 후)**
  - `git commit -m "feat(coach): 세션 기록을 운동 요약으로"`

---

## 이 계획 뒤

Task 1 관문을 통과하고 Task 2~8을 마치면 이어서 쓴다.

- **계획 2: 학습·양자화**
  - CoachFacts 대량 생성 → 교사 문장 → 검사·판정 거르기
  - Kanana LoRA 학습
  - 병합 → GGUF → Q8_0/Q5_K_M/Q4_K_M/Q4_0 비교
  - 평가 세트 20개 + 새 20개로 평가, PDF 보고서
- **계획 3: 앱 연결**
  - 세트 끝 무게 입력 UI
  - 분석 큐가 끝난 뒤 코치 생성
  - `coachNotes` 저장
  - 결과 화면·기록 화면 표시(프론트 세션과 디자인 맞춤)
  - 분석 큐와 번갈아 5번 시험
