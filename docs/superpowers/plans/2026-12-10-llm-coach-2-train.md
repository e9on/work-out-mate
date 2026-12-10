# LLM 코치 계획 2(일반화·학습·양자화) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 코치가 17개 운동 전부의 공통 판정 결과로 말하게 하고, Kanana 1.5 2.1B를 LoRA로 학습한다. 4가지 양자화 형식을 품질·손실·속도로 비교해 하나를 고른다. 결과는 읽기용 PDF로 낸다.

**Architecture:**
- **core(TypeScript)**
  - 운동 요약을 판정 항목 목록으로 일반화한다.
  - 사실·결론 규칙, 근거 표, 대체 문장, 답 검사를 그 위에서 다시 만든다.
- **입력 만들기:** 학습·평가 입력은 core 스크립트가 같은 함수로 만든다. 앱과 학습의 입력이 글자 단위로 같아야 하기 때문이다.
- **Python(`ml/llm_coach/`)**
  - 학습: 별도 가상환경에서 peft로 LoRA를 학습한다.
  - 내보내기: 합치기 → GGUF → 양자화 4종 → 손실 측정을 한다.
  - 평가: 기존 `run_eval.py`를 넓힌다.
- **컨트롤러가 직접 하는 일:** 교사 정답 생성, 실제 학습 실행, 폰 측정, 보고서

**Tech Stack:** TypeScript·vitest·tsx(core), Python 3.11 + 기존 torch 2.11 CUDA + transformers 5 + peft·accelerate(·bitsandbytes), llama.cpp b12950(Windows CUDA 빌드, `D:/work-out-mate-data/llm/llamacpp-win/`)

**Spec:** `docs/specs/2026-12-04-llm-coach-design.md`(5·6·7절). 대화에서 정한 것은 아래 Global Constraints에 옮겼다. 운동별 근거는 `docs/reports/운동별 근성장 수행 방법 종합.md`에 있다.

## Global Constraints

- **언어:** 사용자에게 보이는 글과 코치 문장은 한국어 다나까체로 쓴다. 코드 주석도 한국어로 쓴다.
- **논문 표기 금지:** 코치 말과 근거 문장에 논문 이름·저자·연도를 넣지 않는다. 출처는 따로 보관한다(메모리 coach-no-citations).
- **역할 나눔:** 사실과 결론은 규칙(core)이 정하고 LLM은 말로만 풀어 쓴다. 답 검사를 통과하지 못한 답은 대체 문장으로 바꾼다.
- **입력 형식:** 앱·학습·평가가 같아야 한다. 지시문(`ml/llm_coach/system_prompt.txt` = core `COACH_SYSTEM`)과 사용자 메시지(`coachUserMessage` = `prompt.py user_message`)는 바이트 단위로 같아야 한다(기존 테스트가 확인한다).
- **환경**
  - conda와 기존 torch·파이썬은 바꾸지 않는다.
  - 학습용 패키지(peft, accelerate, 필요하면 bitsandbytes·datasets)는 별도 가상환경 `C:/llmtrain/venv`(`--system-site-packages`)에만 설치한다(사용자 허락 2026-12-10).
  - 학습 데이터·체크포인트·결과는 `C:/llmtrain/`(SSD)에 둔다. 모델 원본과 GGUF는 `D:/work-out-mate-data/llm/`에 둔다.
- **데이터 출처:** 학습·평가 입력에 개인 녹화를 쓰지 않는다. 받아 둔 공개 데이터셋에서 나온 판정 값과 합성 값만 쓴다. 데이터 파일은 git에 넣지 않는다.
- **정답 문장:** 약 1,200개를 만든다(사용자 결정). 교사 서브에이전트가 쓰고, core 답 검사와 왜곡 판정을 모두 통과한 것만 학습에 쓴다.
- **양자화와 선택:** 형식은 Q8_0, Q5_K_M, Q4_K_M, Q4_0이다. 형식마다 손실(KL 발산, 첫 순위 토큰 일치율, 퍼플렉시티 증가율, 평가 점수 차이)을 잰다. 합격 기준을 넘는 것 중 가장 빠른 형식을 고른다.
- **합격 기준(설계 7절):** `ml/llm_coach/CRITERIA.md` 7개 기준(사실 왜곡 0 포함). S23 앱 안 NPU에서 검사 통과까지 10초 안이어야 한다.
- **화면 파일:** `apps/app/src/screens`, `styles`는 고치지 않는다.
- **테스트 명령**
  - `packages/core`: `npm test`, `npm run typecheck`
  - `apps/app`: `npm test`, `npx tsc --noEmit`
  - Python: 기존 파이썬에서 `python -m pytest ml/llm_coach/tests -q`
  - 학습 코드는 가상환경 파이썬에서 실행한다.

## Review Focus

1. **판정 항목이 하나도 없는 요약:** 영상이 꺼졌거나 분석이 실패했거나 판정을 전부 못 한 경우다. 사실 만들기가 예외 없이 "camera" 또는 "first/keepGoing" 결론을 낸다. 테스트는 Task 1에 둔다.
2. **지난번과 오늘의 판정 항목 목록이 다름:** 촬영 방향이 바뀌었거나 옛 기록인 경우다. 공통 항목만 비교하고 없는 항목은 좋아짐·나빠짐에 넣지 않는다. 테스트는 Task 1에 둔다.
3. **다른 운동 말이 섞인 답:** 예: 푸시업 답에 "무릎을 굽히십시오". 답 검사가 걸러서 대체 문장이 나간다. 테스트는 Task 2에 둔다.
4. **한쪽 운동(런지·컬):** 왼쪽·오른쪽 하위 세트가 요약 한 개로 합쳐진다. 반복 수는 루틴 세트별로 "왼 n·오 m"으로 표시한다. 테스트는 Task 3에 둔다.
5. **교사 답이나 학습 데이터 파일 일부가 깨짐:** 빈 줄, 잘린 JSON, 검사 실패 답이 섞여 있어도 학습 데이터 만들기가 그 줄만 건너뛰고 개수를 보고한다. 테스트는 Task 5에 둔다.

---

### Task 1: 코치 요약과 사실 만들기를 판정 항목 기반으로 일반화

**Files:** `packages/core/src/coach/types.ts`, `packages/core/src/coach/buildFacts.ts`, `packages/core/src/coach/template.ts`, `packages/core/src/index.ts`. 테스트는 `packages/core/test/coach/*`를 새 정의에 맞게 고치고, `buildFactsGeneric.test.ts`를 새로 만든다.

**Interfaces**
- **`SummaryCheck`**
  - 필드: `{ id: string; label: string; tier: 'judge'|'guide'|'info'; kind: 'perRep'|'set'; hit: number; judged: number; value: number|null; unit: '도'|'초'|'배'|'' }`
  - perRep 항목은 hit/judged(반복 수)를 쓴다.
  - set 항목(세트 평균·중앙값·피로)은 value를 쓰고, hit는 0 또는 1이다.
- **`ExerciseSummary`**(바뀜): `{ exercise: ExerciseId; label: string; date: string; weightKg: number|null; repsPerSet: number[]; sides?: { left: number[]; right: number[] }; heldSec: number|null; checks: SummaryCheck[]; unjudged: { count: number; total: number } | null }`
  - 옛 스쿼트 전용 필드(shallow, heel, avgDescentSec, lateCollapseDeg, bias)는 없앤다.
  - 스쿼트도 SQUAT_SPEC 판정 항목으로 나온다.
- **`ConclusionKind`**: `'camera'|'first'|'weightUpWorse'|'weightUpOk'|'weightDownBetter'|'judgeWorse'|'guideWorse'|'fatigue'|'allBetter'|'keepGoing'`
- **`buildCoachFacts(today: ExerciseSummary, last: ExerciseSummary | null): CoachFacts`**: CoachFacts의 모양(한글 키 7개 + kind, mustTerms, forbidden)은 그대로다.
- **결정 규칙(순서대로, 처음 맞는 것)**
  1. **camera:** unjudged 비율이 0.5 초과
  2. **first:** last가 없음
  3. 무게 비교(0.5kg 이상 차이)
     - 올림이고 judge 단계 항목 중 하나라도 나빠짐 → **weightUpWorse**
     - 올림이고 나빠진 judge 항목 없음 → **weightUpOk**
     - 내림이고 judge 항목이 좋아짐 → **weightDownBetter**
  4. **judgeWorse:** judge 단계 항목이 나빠짐. 결론에 그 항목의 label을 넣는다.
  5. **guideWorse:** guide 단계 항목이 나빠짐
  6. **fatigue:** info `fatigue` 항목이 걸림
  7. **allBetter:** 공통 항목 중 하나 이상 좋아지고 나빠진 항목이 없음
  8. **keepGoing:** 그 밖
- **좋아짐·나빠짐 판정**
  - perRep 항목: 오늘과 지난번 모두 judged > 0일 때만 본다. 걸림 비율이 10%p 이상 늘면 나빠짐, 10%p 이상 줄면 좋아짐(기존 RATE_STEP).
  - set 항목: 걸림 여부가 바뀐 경우만 본다(걸림 → 안 걸림 = 좋아짐).
  - info 항목은 좋아짐·나빠짐에 넣지 않는다.
- **`오늘`·`지난번` 기록 키**
  - 날짜, 무게(있을 때)
  - 세트: "3세트 10·10·8회". 한쪽 운동은 "3세트 왼 10·9·8회, 오 10·10·8회", 버티기는 "버틴 시간 35초"
  - judged > 0인 judge·guide 항목: perRep은 `{label}`: "{judged}회 중 {hit}회", set은 `{label}`: "{value}{unit}"
  - info 항목: `{label}`: "{value}{unit}"
  - 판정 못 한 반복이 있으면 "판정 못 한 반복"
- **결론 문장:** 고정 문장(다나까체)이고 kind마다 하나다. 무게·항목 label 자리는 채운다. mustTerms와 forbidden은 기존 방식으로 둔다.
  - weightUpWorse: mustTerms에 지난번 무게
  - judgeWorse: label 핵심어
- **renderTemplate(f):** 새 kind 10개에서 모두 checkAnswer를 통과하고 길이가 120~600자다(기존 계약).

- [ ] **Step 1: 실패하는 테스트**
  - kind 10개 각각을 만드는 요약 쌍에서 기대 kind와 결론 핵심어가 나온다. 푸시업, 컬(한쪽), 플랭크(버티기), 스쿼트 사례를 섞는다.
  - **판정 항목이 0개이고 영상이 없는 요약:** 예외 없이 first 또는 keepGoing이다(Review Focus 1).
  - **unjudged 60%:** camera다.
  - **지난번에만 있는 항목:** 좋아짐·나빠짐에 들어가지 않는다(Review Focus 2).
  - **한쪽 운동:** 세트 문구가 "왼 …, 오 …"다.
  - **renderTemplate:** kind 10개 × 운동 5개 조합 모두 checkAnswer ok이고 120~600자다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** 기존 스쿼트 전용 테스트는 새 정의로 옮기거나 지운다. 지운 테스트와 이유는 보고에 적는다.
- [ ] **Step 4: core 전체와 typecheck 통과.** 앱은 Task 3에서 맞추므로 이 작업에서는 앱 tsc가 깨질 수 있다. 깨지면 보고한다.
- [ ] **Step 5: 커밋** `feat(coach): 운동 요약·사실 만들기를 판정 항목 기반으로 일반화`

---

### Task 2: 운동별 근거 표, 다른 운동 말 검사, 지시문

**Files:** `packages/core/src/coach/evidence.ts`, `packages/core/src/coach/vocab.ts`(새 파일), `packages/core/src/coach/checkAnswer.ts`, `packages/core/src/coach/prompt.ts`, `ml/llm_coach/system_prompt.txt`, `ml/llm_coach/checks.py`. 테스트는 core coach 테스트와 `ml/llm_coach/tests/test_checks.py`다.

**Interfaces**
- **`EVIDENCE_BY_CHECK: Record<ExerciseId, Record<string, string>>`**
  - 항목 id마다 근거 한 문장이다. 쉬운 말로 쓰고 출처는 쓰지 않는다.
  - 종합 보고서 3-1~3-17절의 ①·②에서 뽑는다. 근거가 없는 항목은 비워 둔다.
  - 출처는 `EVIDENCE_BY_CHECK_SOURCES`에 같은 키로 둔다.
- **`evidenceFor(kind, exercise, checkIds: string[]): string[]`**: 결론에 관련된 항목의 근거 최대 2문장과 kind 공통 근거를 낸다. 시그니처가 바뀐다.
- **`EXERCISE_VOCAB: Record<ExerciseId, string[]>`**: 그 운동에만 쓰는 말이다. 예: 스쿼트 "앉", 런지 "보폭·뒷무릎", 컬 "위팔", 턱걸이 "철봉·매달", 플랭크 "버티", 데드리프트 "바닥에서 들".
- **CheckReason에 `'otherExercise'` 추가:** 답에 다른 운동 VOCAB 낱말이 나오고 그 낱말이 입력 JSON에 없으면 걸린다.
- **지시문:** `system_prompt.txt`에 규칙 8 "다른 운동 이름이나 그 운동의 자세를 말하지 마십시오."를 더한다. core `COACH_SYSTEM`도 같은 글자로 바꾼다. 바이트 동일 테스트가 통과해야 한다.
- **`checks.py`:** `other_exercise` 필드를 더한다. TS와 같은 VOCAB을 쓴다. VOCAB은 core에서 JSON으로 내보낸 `ml/llm_coach/vocab.json`을 읽는다. 내보내는 스크립트나 테스트로 두 쪽이 같은지 확인한다.

- [ ] **Step 1: 실패하는 테스트**
  - 17개 운동 모두 judge 항목 중 하나 이상에 근거가 있다. 근거 문장에 4자리 연도와 영문 2자 이상 단어가 없다.
  - **푸시업 답에 "무릎을 굽혀 앉으십시오":** otherExercise로 걸린다(Review Focus 3).
  - **스쿼트 답에 "앉":** 걸리지 않는다.
  - 지시문 바이트 동일 테스트가 통과한다.
  - Python과 TS의 VOCAB이 같다.
- [ ] **Step 2~4: 실패 확인 → 구현 → core 전체·typecheck·pytest 통과**
- [ ] **Step 5: 커밋** `feat(coach): 운동별 근거 표와 다른 운동 말 검사, 지시문 규칙 8`

---

### Task 3: 앱 운동 요약을 판정 결과로

**Files:** `apps/app/src/coach/summarize.ts`, 테스트 `apps/app/test/coachSummarize.test.ts`

**Interfaces:** `summarizeExercise(session, exerciseIndex, analyses: SetAnalysis[]): ExerciseSummary`(Task 1 모양), `findLastSummary(...)`(기존 시그니처)

**구현 규칙**
- 운동의 모든 세트 분석에서 `judgement.checks`를 항목 id별로 합친다.
  - perRep 항목: hit·judged를 더한다.
  - set 항목: 세트 값의 중앙값을 쓴다. 걸림은 세트 다수결이다.
- `items`가 없는 옛 스쿼트 분석은 기존 SetAnalysis.metrics로 판정 항목을 만들지 않고 항목 없이 둔다.
- 한쪽 운동은 side로 `sides`를 채운다.
- 버티기는 `heldSec`(세트 heldMs 합 ÷ 1000)을 쓴다.
- `findLastSummary`는 같은 운동, 같은 label 블록을 고른다. 기존 규칙이다.

- [ ] **Step 1: 실패하는 테스트**
  - 푸시업 2세트 판정 합치기
  - 컬 하위 세트 4개가 "왼 …, 오 …"로 합쳐짐(Review Focus 4)
  - 플랭크 heldSec
  - 판정이 없는 옛 분석이 섞여도 예외가 나지 않음
- [ ] **Step 2~4: 실패 확인 → 구현 → app 전체·tsc 통과**
- [ ] **Step 5: 커밋** `feat(app): 코치 운동 요약을 공통 판정 결과로`

---

### Task 4: 학습·평가 입력 만들기

**Files:** `packages/core/scripts/coach-inputs.ts`, `packages/core/src/coach/synth.ts`(순수 함수), 테스트 `packages/core/test/coach/synth.test.ts`

**Interfaces**
- `synthSummaries(spec: ExerciseSpec, base: SummaryCheck[] | null, rng: () => number): { today: ExerciseSummary; last: ExerciseSummary | null }[]`
  - base는 데이터셋에서 나온 실제 항목 값이다. 없으면 문턱 근처에서 뽑은 값을 쓴다.
  - 지난번은 base를 좋아짐·나빠짐·같음으로 흔들어 만든다. 무게는 없음, 같음, 올림, 내림이다.
- **CLI:** `npm run coach-inputs -w packages/core -- --pose-root D:/work-out-mate-data/ml-data/interim/pose --penn ... --out C:/llmtrain/data --seed 7`
  - 데이터셋 영상 → segmentReps·refine·computeRepItems·judgeSet → 영상당 SummaryCheck 목록을 만든다. 이 값이 실제 값이다.
  - synth로 쌍을 만들고 buildCoachFacts에 넣는다.
  - 출력은 줄마다 `{ id, exercise, kind, user: coachUserMessage(facts), facts, mustTerms, forbidden, source: 'dataset'|'synthetic' }`다.
- **비율**
  - 학습 `train_inputs.jsonl`은 약 1,400개다(검사 탈락을 감안해 1,200개보다 많게).
    - 운동 17개를 고르게 섞는다. 한 운동이 9%를 넘지 않는다.
    - kind 10개를 고르게 섞는다.
    - 좋아지는 방향이 반대인 항목(버틴 시간, 내림 시간 등)을 포함한다.
  - 평가 `eval_inputs.jsonl`은 170개(운동당 10개)다. 시드가 다르고 데이터셋 실제 값 우선이다. 학습과 겹치는 facts가 없다.
  - 기존 평가 세트(`ml/llm_coach/eval_cases.jsonl`, 20개)는 새 입력 형식으로 다시 만든다(`cases.py`를 core 출력과 맞춤, 계획 1 남은 일).
- [ ] **Step 1: 실패하는 테스트**
  - 같은 시드면 같은 결과다.
  - 운동별 비율 상한 9%를 지킨다.
  - kind 10개가 모두 나온다.
  - 학습과 평가 facts가 겹치지 않는다.
  - 모든 출력의 renderTemplate이 checkAnswer ok다(입력이 정상이라는 증거).
- [ ] **Step 2~4: 실패 확인 → 구현 → core 통과**
- [ ] **Step 5: 커밋** `feat(coach): 학습·평가 입력 만들기(데이터셋 실제 값 + 합성)`

---

### Task 5: 교사 정답 생성 도구와 학습 데이터 조립

**Files**
- `packages/core/scripts/coach-check.ts`: 답 jsonl을 읽어 checkAnswer 결과를 붙인다.
- `ml/llm_coach/teacher_prompt.md`: 교사에게 줄 지시서다. 지시문, 말투 예시(`D:/work-out-mate-data/llm/eval_base/judge/style_picks.json`에서 골라 넣음), 금지 사항, 출력 형식을 담는다.
- `ml/llm_coach/build_sft.py`: 입력 + 통과 답 → `C:/llmtrain/data/sft_train.jsonl`, `sft_val.jsonl`(5%)
- 테스트: `ml/llm_coach/tests/test_build_sft.py`

**Interfaces**
- **교사 답 파일 형식:** 줄마다 `{ id, answer }`
- **`build_sft.py`**
  - 입력: `--inputs train_inputs.jsonl --answers 'answers/*.jsonl' --checked checked.jsonl --judge judge.jsonl`
  - 출력 줄: `{ messages: [{role:'system', content: SYSTEM}, {role:'user', content: user}, {role:'assistant', content: answer}] }`
  - 통과 조건: checkAnswer ok이고 왜곡 판정 "왜곡 없음"
  - 빈 줄, 깨진 JSON, 없는 id는 건너뛰고 사유별 개수를 출력한다(Review Focus 5).

- [ ] **Step 1: 실패하는 테스트(pytest와 vitest)**
  - 깨진 줄 섞인 입력에서 통과분만 나오고 사유별 개수가 맞다.
  - val 비율이 5%다.
  - SYSTEM 문자열이 `system_prompt.txt`와 같다.
- [ ] **Step 2~4: 실패 확인 → 구현 → 통과**
- [ ] **Step 5: 커밋** `feat(coach): 교사 정답 검사·학습 데이터 조립 도구`

**컨트롤러 실행(구현 뒤):**
1. 입력을 약 120개씩 나눠 교사 서브에이전트(Sonnet)에게 준다. 지시서는 `teacher_prompt.md`이고, 출력은 `C:/llmtrain/data/answers/*.jsonl`이다.
2. coach-check를 돌린다.
3. 통과분을 왜곡 판정 서브에이전트(입력과 답만 보고 판정, 모델 이름 숨김)에게 준다.
4. build_sft를 돌린다.
5. 통과가 1,200개에 못 미치면 실패한 입력만 다시 생성한다(최대 2번).

---

### Task 6: 학습 환경과 LoRA 학습 스크립트

**Files:** `ml/llm_coach/train_lora.py`, `ml/llm_coach/setup_venv.ps1`(가상환경 만들기와 설치, 사용법 주석), 테스트 `ml/llm_coach/tests/test_train_lora.py`(아주 작은 가짜 모델로 1스텝)

**Interfaces:** `python train_lora.py --base C:/llmtrain/base/kanana-1.5-2.1b-instruct-2505 --train C:/llmtrain/data/sft_train.jsonl --val .../sft_val.jsonl --out C:/llmtrain/runs/<이름> [--qlora]`

**고정 값(내 판단, 결과 보고서에 적음)**
- LoRA 대상: q,k,v,o,gate,up,down 프로젝션. r=16, alpha=32, dropout 0.05
- 학습률 2e-4(cosine, warmup 3%), 3 에폭, 최대 길이 1024 토큰
- 배치 2, 기울기 누적 8, bf16
- 손실은 assistant 토큰에만 건다. 채팅 템플릿은 모델 토크나이저의 것을 쓴다.
- 8GB를 넘으면 `--qlora`(4비트 불러오기)로 다시 실행한다.

**산출:** 어댑터, 에폭별 val 손실, 학습 시간과 최대 메모리 로그(`train_log.json`)

- [ ] **Step 1: 실패하는 테스트:** transformers의 작은 무작위 Llama 설정 모델로 2개 예시 1스텝을 돌리면 어댑터 파일과 로그가 생기고, 손실이 assistant 토큰에만 걸린다(라벨 −100 확인).
- [ ] **Step 2~4: 실패 확인 → 구현 → 가상환경 파이썬으로 pytest 통과**
- [ ] **Step 5: 커밋** `feat(coach): LoRA 학습 스크립트와 학습 환경 설치 스크립트`

**컨트롤러 실행:**
1. setup_venv를 돌린다. 패키지 설치는 사용자 허락 범위 안이다.
2. 원본을 C:로 복사한다.
3. 전체 학습을 백그라운드로 돌린다(예상 수 시간).

---

### Task 7: 합치기·GGUF·양자화·손실 측정 스크립트

**Files:** `ml/llm_coach/export_gguf.py`, `ml/llm_coach/quant_loss.py`, 테스트 `ml/llm_coach/tests/test_quant_loss.py`(llama-perplexity 출력 파싱)

**Interfaces**
- **`export_gguf.py --base ... --adapter ... --out D:/work-out-mate-data/llm/gguf_coach/<이름>`**
  1. LoRA를 합친다(F16 HF).
  2. `convert_hf_to_gguf.py`로 F16 GGUF를 만든다. Kanana 변환 주의점(토크나이저 해시 등록, transformers 5 검증 우회)은 `docs/reports/LLM 코치 모델 성능 평가.md` 5절과 `D:/work-out-mate-data/llm/src`의 수정본을 따른다.
  3. `llama-quantize.exe`로 Q8_0·Q5_K_M·Q4_K_M·Q4_0을 만든다.
- **`quant_loss.py --f16 ... --quants ... --text <평가 정답 문장 모음>`**
  - `llama-perplexity.exe`의 `--kl-divergence-base`와 `--kl-divergence`로 형식마다 값을 낸다.
    - KL 발산 평균
    - 첫 순위 토큰 일치율("Same top p")
    - 퍼플렉시티와 F16 대비 증가율
  - 결과는 `quant_loss.json`이다.
- [ ] **Step 1: 실패하는 테스트:** 실제 llama-perplexity 출력 예시 문자열(테스트 안에 고정)에서 세 값을 파싱한다. 형식이 깨진 출력은 None이다.
- [ ] **Step 2~4: 실패 확인 → 구현 → 통과**
- [ ] **Step 5: 커밋** `feat(coach): 학습 모델 GGUF 내보내기·양자화·손실 측정`

---

### Task 8: 평가 넓히기(운동별·다른 운동 말·형식 비교)

**Files:** `ml/llm_coach/run_eval.py`, `ml/llm_coach/rescore.py`, `ml/llm_coach/checks.py`, 테스트 `ml/llm_coach/tests/test_rescore.py`

**Interfaces**
- `run_eval.py --cases eval_inputs.jsonl`로 새 입력 형식을 받는다.
- `rescore.py`가 결과를 낸다.
  - 운동별·kind별 통과율
  - other_exercise 비율
  - CRITERIA 7기준 합격 여부
  - 모델(F16·양자화 4종·기준선 Kanana 원본)별 표 `eval_summary.json`
- [ ] **Step 1: 실패하는 테스트:** 가짜 결과 파일에서 운동별 통과율과 형식별 표가 맞게 나온다.
- [ ] **Step 2~4: 실패 확인 → 구현 → 통과**
- [ ] **Step 5: 커밋** `feat(coach): 평가를 운동별·형식별로 넓힘`

---

### Task 9(컨트롤러): 실행, 측정, 보고서

1. **실행:** Task 5의 교사 생성 → Task 6 학습 → Task 7 내보내기와 손실 측정 → Task 8 평가(PC, llama-server)를 차례로 돌린다.
2. **왜곡 판정:** 평가 답 표본(형식마다 운동별 2개 이상)을 모델 이름을 숨긴 채 판정 서브에이전트가 본다.
3. **S23 속도(사용자에게 폰 연결 요청)**
   - 합격한 형식들을 앱 안 NPU로 재요.
   - 기존 LlmProbe 화면, 평가 입력 5개, 검사 통과까지 시간을 잰다.
4. **선택:** 합격 기준을 넘는 형식 중 가장 빠른 것을 고른다. 아무 형식도 못 넘으면 원인을 정리하고 사용자에게 묻는다.
5. **보고서:** `docs/reports/LLM 코치 학습과 양자화 결과.md`와 PDF, 읽기용이다.
   - 학습 전후 비교
   - 운동별 결과
   - 형식별 손실·품질·속도 표
   - 답 예시 20개
   - 고른 형식과 이유
   - 남은 한계

## 완료 기준

- 코치가 17개 운동 전부의 판정 결과로 사실·결론·근거를 만든다. 앱 요약도 그 형식이다.
- 학습한 모델이 CRITERIA 7기준(사실 왜곡 0 포함)을 평가 세트에서 넘는다. 넘지 못하면 그 사실과 원인을 보고서에 적는다.
- 고른 형식이 S23에서 10초 안이다.
- 손실 표와 결과 보고서 PDF가 나온다.
