# 공통 자세 판정 엔진(묶음 0) 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운동을 설정(ExerciseSpec)으로 정의하면 공통 엔진이 반복별 수치와 세트 판정을 내는 구조를 만든다. 스쿼트를 그 위로 옮기되 결과는 그대로 유지한다. 영상 라벨로 문턱값을 맞추는 도구도 만든다.

**Architecture:**
- core에 다섯 가지를 더한다.
  - `form/spec.ts`: 설정 타입과 등록표
  - `form/geometry.ts`: 가까운 쪽, 몸 길이, 기준 물체(바닥·철봉·벤치) 추정
  - `form/engine.ts`: 반복별 항목 수치와 세트 판정
  - `form/specs/squat.ts`: 스쿼트 설정
  - `scripts/calibrate.ts`: 눈금 맞춤
- 스쿼트는 기존 `squatRules.ts`를 그대로 두고, 설정의 `custom` 계산으로 감싼다. 그래서 옛 결과와 같음이 구조로 보장되고, 테스트로 확인한다.
- 앱 분석 큐와 내보내기는 "스쿼트면"을 "설정이 있으면"으로 바꾼다. 일반 결과(`items`, `judgement`)를 옛 필드 옆에 함께 저장한다.

**Tech Stack:** TypeScript, vitest(core·app), tsx(CLI), React 앱(화면은 이번에 바꾸지 않음)

**Spec:** `docs/specs/2026-12-04-exercise-expansion-design.md`(승인됨). 묶음 0 범위만 구현한다.

## Global Constraints

- 사용자에게 보이는 글과 앱 문구는 한국어, 다나까체로 쓴다. 코드 주석도 한국어로 쓴다.
- 개인 영상과 녹화(`D:/work-out-mate-data/private-recordings/`, `packages/core/test/fixtures/private`)는 git에 넣지 않는다. 이를 쓰는 테스트는 파일이 없으면 건너뛴다(`describe.skipIf`).
- conda 환경과 torch는 건드리지 않는다. 이 계획은 Python을 쓰지 않는다.
- **브랜치:** `origin/main`에서 새 브랜치 `feat/form-engine`를 만든다.
  - 설계 문서 커밋은 `feat/llm-coach`에서 cherry-pick해 가져온다.
  - 로컬 커밋은 허락됐다. 푸시와 PR은 사용자 승인이 필요하다.
- **화면 파일은 고치지 않는다.** `apps/app/src/screens/*`가 여기에 든다. 리디자인 세션(`C:\Coding\work-out-mate-redesign`)과 겹치지 않게 하기 위해서다.
- **스쿼트 판정 결과는 바뀌면 안 된다.** `computeSquatRepMetrics`, `judgeSquat`, `SetAnalysis.metrics/findings/notes/uncertain`, `SQUAT_RULES` 값이 여기에 든다.
- **판정 단계는 셋이다.**
  - `judge`: 근거 강·중
  - `guide`: 근거 약, 낮은 단계 안내
  - `info`: 오류가 아닌 정보. 예: 스쿼트 유형
- **문턱값 출처는 셋이다:** `paper`, `calibrated`, `provisional`
- **눈금 맞춤 합격 기준:** `judge` 단계는 틀린 반복을 0.8 이상 잡고, 바른 반복 오경보는 0.1 이하여야 한다. 못 미치면 보고서에 `guide`로 내리라고 권한다.
- **기준 물체를 추정할 수 없으면** 그 항목의 값은 `null`, 사유는 `'noReference'`이고 걸림으로 세지 않는다.
- **테스트 명령**
  - `npm test --workspace packages/core`
  - `npm test --workspace apps/app`
  - `npm run typecheck --workspace packages/core`
  - 저장소 루트에서 실행한다.
  - 워크스페이스 이름이 다르면 `packages/core`, `apps/app` 폴더에서 `npm test`를 실행한다.

## Review Focus

1. **사람이 잠깐 안 보이거나 점수가 낮은 프레임만 있는 반복:** 모든 항목이 `null`이고 사유가 있어야 한다. 걸림으로 세면 안 된다. 테스트는 Task 3에 둔다.
2. **카메라가 기울어 바닥이 수평이 아님:** 닿음 거리는 맞춘 바닥 선에 수직인 거리여야 하고 y 차이로 재면 안 된다. 테스트는 Task 2에 둔다.
3. **옛 분석 기록(`items`·`judgement` 없음):** 앱이 읽고 내보낼 때 오류 없이 넘어가야 한다. 테스트는 Task 5에 둔다.
4. **반복이 적은 세트(1~3회):** 피로 항목은 판정하지 않는다(`notEnoughReps`). 테스트는 Task 3에 둔다.
5. **라벨에 틀린 반복이 하나도 없거나 바른 반복이 하나도 없는 항목:** 눈금 맞춤이 문턱값을 지어내지 말고 "판정 불가"로 보고해야 한다. 테스트는 Task 6에 둔다.

---

### Task 1: 설정 타입과 등록표

**Files:**
- Create: `packages/core/src/form/spec.ts`
- Modify: `packages/core/src/form/halpe.ts`(전체 26점 번호 추가)
- Modify: `packages/core/src/index.ts`(export 추가)
- Test: `packages/core/test/formSpec.test.ts`

**Interfaces:**
- Produces(Task 2~6이 쓴다)
  - `HALPE`에 26점을 모두 넣는다. 0 NOSE, 5/6 SHOULDER, 7/8 ELBOW, 9/10 WRIST, 11/12 HIP, 13/14 KNEE, 15/16 ANKLE, 17 HEAD, 18 NECK, 19 HIP_MID, 20/21 BIG_TOE, 22/23 SMALL_TOE, 24/25 HEEL. 기존 키 이름은 유지하고 `L_`/`R_` 접두를 그대로 쓴다.
  - `type Joint = 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle' | 'bigToe' | 'heel'`: 쪽 없는 이름. 엔진이 가까운 쪽 번호로 바꾼다.
  - `type View = 'side' | 'front' | 'back' | 'head' | 'feet' | 'diag45'`
  - `type Equipment = 'bodyweight' | 'dumbbell' | 'barbell' | 'cable'`
  - `type Tier = 'judge' | 'guide' | 'info'`
  - `type ThresholdSource = 'paper' | 'calibrated' | 'provisional'`
  - `type RefKind = 'floorStanding' | 'floorProne' | 'bar' | 'bench'`
  - `type Segment = 'forearm' | 'upperArm' | 'shin' | 'thigh'`
  - `type Op = 'lt' | 'lte' | 'gt' | 'gte'`: 값이 이 조건이면 걸림
  - `CheckSpec`: 공통 필드 `{ id: string; label: string; tier: Tier; source: ThresholdSource }`에 아래 변형 중 하나가 붙는다.
    - `{ kind: 'angle'; joints: [Joint, Joint, Joint]; at: 'bottom' | 'top'; op: Op; threshold: number }`
    - `{ kind: 'contact'; point: Joint; ref: RefKind; scale: Segment; at: 'bottom' | 'top'; op: Op; threshold: number }`
    - `{ kind: 'tempo'; joints: [Joint, Joint, Joint]; phase: 'descent' | 'ascent'; startDropDeg: number; op: Op; thresholdMs: number; aggregate: 'perRep' | 'setMean' }`
    - `{ kind: 'fatigue'; minReps: number; op: Op; threshold: number }`: 값은 마지막 3회 평균 올림 시간 ÷ 처음 2회 평균
    - `{ kind: 'custom'; op: Op | null; threshold: number | null; aggregate: 'perRep' | 'setMean' | 'setMedian' }`: 값은 `computeCustom`이 낸다. `op === null`이면 `info` 전용이다.
  - `ExerciseSpec = { id: string; label: string; equipment: Equipment; unilateral: boolean; views: { view: View; checks: string[] }[]; defaultView: View; checks: CheckSpec[]; computeCustom?: (frames: KpFrame[], reps: RepTiming[]) => Record<string, (number | null)[]> }`
    - `computeCustom`의 배열 길이는 `reps.length`이고, 키는 `custom` 항목 id다.
  - `registerSpec(spec: ExerciseSpec): void`, `specFor(exercise: string): ExerciseSpec | null`, `listSpecs(): ExerciseSpec[]`
  - `validateSpec(spec: ExerciseSpec): string[]`: 문제 목록(한국어)을 돌려준다. 문제가 없으면 빈 배열이다.

- [ ] **Step 0: 브랜치 준비**

```bash
git switch feat/llm-coach
git add docs/specs/2026-12-04-exercise-expansion-design.md docs/superpowers/plans/2026-12-04-form-engine-wave0.md
git commit -m "docs(spec): 운동 확장 설계 승인 표시와 묶음 0 계획"
git fetch origin
git switch -c feat/form-engine origin/main
git cherry-pick <설계 초안 커밋 96a90fc> <방금 만든 커밋>
```

- [ ] **Step 1: 실패하는 테스트 작성(`formSpec.test.ts`)**
  - `validateSpec`:
    - id가 같은 항목이 둘이면 `'항목 id 중복: depth'`를 낸다.
    - `views[].checks`가 없는 id를 가리키면 문제로 낸다.
    - `defaultView`가 `views`에 없으면 문제로 낸다.
    - `tier !== 'info'`인 `custom`에 `op === null`이면 문제로 낸다.
  - `registerSpec` 뒤 `specFor('x')`가 그 설정을 돌려준다. 없는 id면 `null`을 돌려준다.
  - 같은 id를 두 번 등록하면 예외가 난다.
  - `HALPE.L_WRIST === 9`, `HALPE.R_HEEL === 25`, `HALPE.HIP_MID === 19`
- [ ] **Step 2: 테스트를 실행해 실패를 확인한다.**
- [ ] **Step 3: 구현**
  - `spec.ts`에 위 타입과 함수를 만든다.
  - 등록표는 모듈 안 `Map`으로 둔다.
  - 테스트용 `__resetSpecsForTest()`를 export한다. 이 함수는 index.ts에 넣지 않는다.
- [ ] **Step 4: 테스트와 typecheck를 통과시킨다.**
- [ ] **Step 5: 커밋** `feat(form): 운동 설정(ExerciseSpec) 타입과 등록표`

---

### Task 2: 기하 — 가까운 쪽, 몸 길이, 기준 물체

**Files:**
- Create: `packages/core/src/form/geometry.ts`
- Test: `packages/core/test/formGeometry.test.ts`
- Create(테스트 도우미): `packages/core/test/helpers/kpFrames.ts`
  - 쪽 없는 관절 이름과 좌표로 Halpe26 `KpFrame`을 만든다.
  - 지정하지 않은 점은 score 0이다.

**Interfaces:**
- Consumes: `HALPE`, `Joint`, `RefKind`, `Segment`(Task 1), `Kp2`, `KpFrame`(`halpe.ts`)
- Produces
  - `type Side = 0 | 1`: 0 왼쪽, 1 오른쪽
  - `type Line = { p: { x: number; y: number }; dir: { x: number; y: number } }`: 단위 방향 벡터
  - `MIN_SCORE = 0.3`, `FOOT_MIN_SCORE = 0.15`: `SQUAT_RULES`의 `minScore`, `footMinScore`와 같은 값
  - `jointIndex(j: Joint, side: Side): number`
  - `nearSide(frames: KpFrame[], joints: Joint[]): Side`: 세트 전체에서 그 관절들 점수 평균의 중앙값이 큰 쪽이다. 같으면 0이다. 기존 `nearLeg`와 같은 규칙이다.
  - `segmentLength(frames: KpFrame[], seg: Segment, side: Side): number | null`: 두 끝점 점수가 `MIN_SCORE` 이상인 프레임에서 길이의 중앙값. 그런 프레임이 5개 미만이면 `null`이다.
  - `estimateReference(frames: KpFrame[], ref: RefKind, side: Side): Line | null`
  - `signedDistance(pt: { x: number; y: number }, line: Line): number`: 선에 수직인 거리. 화면 위쪽(−y 쪽)이 +다.
- **기준 물체 추정 규칙**
  - `floorStanding`
    - 쓰는 점: 양쪽 `bigToe`·`heel`·`ankle` 중 점수가 `FOOT_MIN_SCORE` 이상인 점
    - 점이 10개 미만이면 `null`이다.
    - 이상치에 강한 직선 맞춤을 쓴다(RANSAC 또는 Theil–Sen, 빌더 선택). 발목은 바닥보다 위에 있으므로 `bigToe`·`heel`이 6개 이상이면 그것만 쓴다.
  - `floorProne`
    - 손목(가까운 쪽) 점들의 중앙값과 `bigToe`(가까운 쪽) 점들의 중앙값을 잇는 선이다.
    - 각 쪽 점이 5개 미만이면 `null`이다.
  - `bar`
    - 어깨보다 손목이 위인(y가 작은) 프레임에서 가까운 쪽 손목 y의 중앙값을 지나는 수평선이다.
    - 그런 프레임이 5개 미만이면 `null`이다.
  - `bench`
    - 몸통(어깨→엉덩이)이 수평에서 30° 이내인 프레임에서 어깨 중앙값과 엉덩이 중앙값을 잇는 선이다.
    - 그런 프레임이 5개 미만이면 `null`이다.

- [ ] **Step 1: 실패하는 테스트**
  - 수평 바닥(y=900)
    - 발 점 40개 중 20%를 위로 100px 옮긴 이상치를 넣는다.
    - `estimateReference(..., 'floorStanding', 0)`의 `signedDistance({x:500,y:880})`가 20±2여야 한다.
  - 5° 기운 바닥
    - 바닥 선 위로 수직 거리 50px인 점의 `signedDistance`가 50±2여야 한다.
    - 같은 점의 y 차이로 재면 50이 아니어야 한다. 이 확인도 테스트에 넣는다.
  - 발 점이 9개뿐이면 `null`이다.
  - `bar`: 손목이 어깨 위인 프레임 6개(손목 y=200)이면 선 y≈200이다. 손목이 어깨 아래인 프레임만 있으면 `null`이다.
  - `floorProne`: 손목 (300,800), 발끝 (1100,820)이면 두 점을 지나는 선이다.
  - `bench`: 몸통 수평 프레임 6개이면 어깨–엉덩이 선이다. 몸통이 수직인 프레임만 있으면 `null`이다.
  - `nearSide`: 오른쪽 점수가 높으면 1, 같으면 0이다.
  - `segmentLength('forearm')`: 팔꿈치–손목 거리 100인 프레임 5개이면 100이고, 4개이면 `null`이다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인(core 전체 + typecheck)**
- [ ] **Step 5: 커밋** `feat(form): 가까운 쪽·몸 길이·기준 물체(바닥·철봉·벤치) 추정`

---

### Task 3: 공통 판정 엔진

**Files:**
- Create: `packages/core/src/form/engine.ts`
- Test: `packages/core/test/formEngine.test.ts`

**Interfaces:**
- Consumes: Task 1 타입, Task 2 함수, `RepTiming`(`session/model.ts`)
- Produces
  - `type SkipReason = 'noPerson' | 'lowScore' | 'noReference' | 'noScale' | 'notEnoughReps'`
  - `type RepItem = { index: number; bottomT: number; values: Record<string, number | null>; skipped: Record<string, SkipReason | null> }`: `fatigue`는 세트 항목이라 여기에 없다.
  - `type CheckResult = { id: string; tier: Tier; value: number | null; hit: boolean; hitIndexes: number[]; judged: number; total: number; skipped: SkipReason | null }`
    - `perRep` 항목: `value`는 `null`이고, `judged`는 값이 있는 반복 수다.
    - `setMean`·`setMedian`·`fatigue` 항목: `value`가 세트 값이고 `hitIndexes`는 비어 있다.
    - `info` 항목: `hit`은 항상 `false`다.
  - `type SetJudgement = { exercise: string; view: View; checks: CheckResult[] }`
  - `computeRepItems(spec: ExerciseSpec, view: View, frames: KpFrame[], reps: RepTiming[]): RepItem[]`
  - `judgeSet(spec: ExerciseSpec, view: View, items: RepItem[], frames: KpFrame[], reps: RepTiming[]): SetJudgement`
- **계산 규칙**
  - 쓰는 항목은 `spec.views`에서 `view`의 `checks`에 든 것만이다.
  - **가까운 쪽:** 그 설정이 쓰는 모든 관절로 `nearSide`를 구한다.
  - **반복의 바닥·꼭대기 값:** `bottomT`(또는 꼭대기는 `startT`) ±150ms 안 프레임 값의 중앙값이다.
    - 창 안에 사람이 없으면 `noPerson`이다.
    - 관절 점수가 `MIN_SCORE` 미만이면 `lowScore`다.
  - `angle`: 세 점 2D 각도(도)
  - `contact`: `signedDistance(점, 기준선) / segmentLength(scale)`
    - 기준선이 `null`이면 `noReference`다.
    - 길이가 `null`이면 `noScale`이다.
  - `tempo descent`: `bottomT - (startT 이후 각도가 시작 값보다 startDropDeg 이상 처음 바뀐 프레임의 t)`
    - `ascent`는 `endT - bottomT`다.
  - `fatigue`
    - 반복이 `minReps` 미만이면 `skipped: 'notEnoughReps'`다.
    - 값은 (마지막 3회 `endT - bottomT` 평균) ÷ (처음 2회 평균)이다.
  - `custom`: `spec.computeCustom(frames, reps)[id][i]`. 값이 `null`이면 사유는 `lowScore`다.
  - `setMean`: 값이 있는 반복들의 평균에 `op`/`threshold`를 적용한다.
  - `setMedian`: 중앙값만 낸다(`info`).

- [ ] **Step 1: 실패하는 테스트**(테스트 안에서 테스트용 설정을 등록한다)
  - **angle:** 팔꿈치 각도가 바닥에서 160°인 반복 3개, 120°인 반복 2개가 있다. 항목은 `op: 'lt', threshold: 150`이다. 결과는 `hitIndexes`가 [3,4], `judged` 5, `total` 5다.
  - **contact:** `floorProne` 바닥에서 어깨 거리 / 아래팔 = 0.2, 0.2, 0.8이다. 항목은 `op:'gt', threshold:0.5`다. 결과는 `hitIndexes` [2]다.
  - **사람 없음:** 바닥 창에 `kps: null`만 있는 반복은 모든 항목 `skipped: 'noPerson'`이고, 그 반복은 `judged`와 `hitIndexes`에 들어가지 않는다(Review Focus 1).
  - **기준 물체 없음:** 발 점이 없어 `floorStanding`이 `null`이면 contact 항목이 `'noReference'`이고 `hit: false`다.
  - **tempo setMean:** 내림 시간이 800, 900, 700ms이고 `op:'lt', thresholdMs:1000`이면 `value` 800, `hit` true다.
  - **fatigue:** 3회 세트는 `skipped:'notEnoughReps'`, `hit:false`다(Review Focus 4). 6회 세트에서 올림 시간이 처음 2회 500ms, 마지막 3회 800ms이면 `value` 1.6이다.
  - **보기 방향:** `views`에 없는 항목은 결과에 나오지 않는다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인**
- [ ] **Step 5: 커밋** `feat(form): 공통 판정 엔진(반복별 항목·세트 판정)`

---

### Task 4: 스쿼트 설정과 회귀 확인

**Files:**
- Create: `packages/core/src/form/specs/squat.ts`
- Create: `packages/core/src/form/specs/index.ts`: `registerBuiltinSpecs()`. 앱이 시작할 때 한 번 부르고, 여러 번 불러도 안전해야 한다.
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/formSquatSpec.test.ts`

**Interfaces:**
- Consumes: Task 1·3, 기존 `computeSquatRepMetrics`, `judgeSquat`, `SQUAT_RULES`, `SQUAT_ENABLED`
- Produces
  - `SQUAT_SPEC: ExerciseSpec`
    - `id: 'squat'`, `label: '스쿼트'`, `equipment: 'barbell'`, `unilateral: false`
    - `views: [{ view: 'side', checks: 전부 }]`, `defaultView: 'side'`
    - 맨몸과 바벨은 같은 설정이다. 무게 유무로 구분한다.
  - **항목(모두 `custom`, 값은 `computeSquatRepMetrics` 결과에서 옮긴다)**

    | id | label | tier | 기준 | source | aggregate |
    |---|---|---|---|---|---|
    | `depth` | `'덜 앉음'` | judge | `depth3d > 83`(`op:'gt'`, `SQUAT_RULES.shallowKneeDeg3d`) | calibrated | perRep |
    | `heel` | `'뒤꿈치 들림'` | judge | `heelRise >= 0.25` | calibrated | perRep |
    | `descent` | `'빠른 내림'` | guide | 평균 `descentMs < 1000` | paper | setMean |
    | `trunkTibia` | `'스쿼트 유형'` | info | 중앙값만 | paper | setMedian |

    - `depth`: 2D로 skipped인 반복도 `depth3d`가 있으면 값을 낸다. 기존 `shallow` note와 같다.
    - `heel`: skipped 반복은 `null`이다.
  - `squatJudgementMatchesLegacy(j: SetJudgement, legacy: SquatJudgement): boolean`은 만들지 않는다. 대신 테스트가 직접 비교한다.

- [ ] **Step 1: 실패하는 테스트**
  - `validateSpec(SQUAT_SPEC)`이 빈 배열이다.
  - **회귀**
    - 합성 `SquatRepMetrics` 대신 합성 Halpe 프레임과 반복 시각을 쓴다. 6회 스쿼트 중 2회 얕음, 1회 뒤꿈치 들림, 1회 사람 없음이다.
    - `computeSquatRepMetrics` + `judgeSquat`(기본 `SQUAT_ENABLED`)과 엔진 결과를 비교한다.
    - 비교 대상
      - `depth.hitIndexes`의 길이 = `notes`의 `shallow.count`(없으면 0)
      - `depth.judged` = `shallow.total`
      - `heel.hitIndexes` = `findings.filter(heel).map(index)`
      - `descent.hit` = `fastDescent` note가 있는지
      - `trunkTibia.value` = `squatBias.medianDeg`
  - **개인 녹화 회귀:** `fixtures/private`에 Halpe 프레임이 든 내보내기 파일(`wom-train-*.jsonl`)이 있으면 세트별로 같은 비교를 한다. 없으면 건너뛴다.
  - `registerBuiltinSpecs()`를 두 번 불러도 예외가 나지 않고, `specFor('squat') === SQUAT_SPEC`이다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** `computeCustom`은 `computeSquatRepMetrics(frames, reps)`를 한 번 부르고 항목별 배열로 나눈다. `squatRules.ts`는 고치지 않는다.
- [ ] **Step 4: 통과 확인.** 기존 `squatRules.test.ts`도 그대로 통과해야 한다.
- [ ] **Step 5: 커밋** `feat(form): 스쿼트를 공통 엔진 설정으로 옮김(기존 결과 유지)`

---

### Task 5: 앱 분석 큐와 내보내기 일반화

**Files:**
- Modify: `apps/app/src/form/types.ts`
  - `SetAnalysis`에 `items?: RepItem[]`, `judgement?: SetJudgement`, `view?: View`를 추가한다. 옛 기록에는 없다.
- Modify: `apps/app/src/form/analysisQueue.ts`
  - 분석 조건을 `log.exercise !== 'squat'`에서 `!specFor(log.exercise)`로 바꾼다.
  - 스쿼트는 기존 필드를 그대로 채우고, 일반 결과도 함께 채운다.
  - 스쿼트가 아닌 운동의 `metrics`·`findings`·`notes`·`uncertain`은 빈 배열이다.
  - `view`는 `spec.defaultView`다.
- Modify: `apps/app/src/form/exportData.ts`
  - 설정이 있는 모든 운동을 내보낸다.
  - 행에 `exercise: string`, `view: View`, `items: RepItem | null`(그 반복), `checks: string[]`(그 반복이 걸린 항목 id)를 추가한다.
  - 스쿼트 행의 기존 필드(`metrics`, `findings`, `cameraAngle`)는 유지한다. 스쿼트가 아니면 `metrics: null`이다.
- Modify: 앱 시작 지점(`apps/app/src/main.tsx` 또는 분석 큐를 만드는 곳)에서 `registerBuiltinSpecs()`를 부른다.
- Test: `apps/app/test/analysisQueue.test.ts`, `apps/app/test/exportData.test.ts`에 추가한다.

**Interfaces:**
- Consumes: `specFor`, `computeRepItems`, `judgeSet`, `registerBuiltinSpecs`, `RepItem`, `SetJudgement`, `View`(core에서 export)
- Produces: `ExportRow`의 새 필드(Task 6이 읽는다): `exercise`, `view`, `items`, `checks`, `label`(기존 그대로)

- [ ] **Step 1: 실패하는 테스트**
  - **분석 큐**
    - 스쿼트 세트 분석 뒤 `a.judgement.exercise === 'squat'`이다.
    - `a.items.length === log.reps.length`이다.
    - 기존 `metrics`·`findings`·`notes`가 이 변경 전과 같다. 기존 테스트 기대값을 그대로 둔다.
  - **설정 없는 운동:** 설정이 없는 운동(예: `'pullup'`, 아직 없음) 세트는 지금처럼 분석하지 않는다.
  - **테스트용 설정 등록:** 테스트에서 `'pushup'` 설정을 등록하면 그 세트도 분석되고 `metrics`는 빈 배열이다.
  - **내보내기**
    - 옛 분석(`items` 없음)이 섞여 있어도 예외 없이 내보내고 `items: null`이다(Review Focus 3).
    - 스쿼트 행의 기존 필드 값은 변경 전과 같다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현.** `screens/*`는 고치지 않는다. 화면이 쓰는 기존 필드가 그대로라 동작이 같다.
- [ ] **Step 4: 통과 확인(app 전체 + core 전체)**
- [ ] **Step 5: 커밋** `feat(app): 분석 큐·내보내기를 운동 설정 기준으로 일반화`

---

### Task 6: 눈금 맞춤 CLI

**Files:**
- Create: `packages/core/src/form/calibrate.ts`(순수 함수)
- Create: `packages/core/scripts/calibrate.ts`(파일 입출력 CLI)
- Modify: `packages/core/package.json`(`"calibrate": "tsx scripts/calibrate.ts"`)
- Test: `packages/core/test/formCalibrate.test.ts`

**Interfaces:**
- Consumes: `ExportRow` 모양(Task 5). core는 app 타입을 import하지 않으므로 필요한 필드만 core에 `CalibRow`로 정의한다.
  - `CalibRow = { exercise: string; view: string; index: number; items: { values: Record<string, number | null> } | null; label: { normal: boolean; manual: string[]; verdicts: { kind: string; agree: boolean }[] } | null }`
- **정답 규칙(반복 r, 항목 c)**
  - 틀림: `label.manual`에 c가 있거나, `verdicts`에 `{kind:c, agree:true}`가 있다.
  - 바름: `label.normal === true`이거나, `verdicts`에 `{kind:c, agree:false}`가 있다.
  - 그 밖(라벨 없음, 다른 항목만 표시됨)은 c에 대해 정답 없음이다.
  - **기존 스쿼트 수동 라벨 이름 대응:** `'depth'→'depth'`, `'heel'→'heel'`. `trunkLean`·`lumbarFlexion`·`bounce`·`other`·`kneeIn`은 대응 항목이 없어 무시한다.
- Produces
  - `calibrateCheck(rows: CalibRow[], check: CheckSpec): CalibResult`
  - `CalibResult = { id: string; nError: number; nOk: number; current: Rates | null; best: { threshold: number; rates: Rates } | null; verdict: 'pass' | 'demote' | 'noData'; reason: string }`
  - `Rates = { detect: number; falseAlarm: number }`
- **찾는 방법**
  - 값이 있는 정답 반복의 값들을 후보 문턱값으로 삼는다.
  - 후보마다 `op`로 걸림을 계산한다. (1−detect) + falseAlarm이 가장 작은 후보를 고른다. 같으면 현재 문턱값에 가까운 쪽을 고른다.
- **판정**
  - `nError === 0` 또는 `nOk === 0`이면 `noData`다. `best: null`, `reason: '틀린 반복이 없습니다'`(또는 `'바른 반복이 없습니다'`). Review Focus 5에 해당한다.
  - best가 detect ≥ 0.8이고 falseAlarm ≤ 0.1이면 `pass`, 아니면 `demote`다.
- **CLI**
  - 사용법: `npm run calibrate --workspace packages/core -- <rows.jsonl> [--exercise squat]`
  - 설정의 `perRep` 항목마다 결과를 한국어 마크다운 표로 표준 출력에 낸다(항목, 틀림 n, 바름 n, 현재 문턱값 성능, 추천 문턱값, 판정).
  - `--json`이면 JSON으로 낸다.
  - 입력 파일은 개인 데이터이므로 CLI는 결과만 출력하고 파일을 복사하지 않는다.

- [ ] **Step 1: 실패하는 테스트**
  - `depth` 항목(`op:'gt'`)에 틀림 값 90·95·100, 바름 값 70·75·80을 넣으면 best threshold가 80 이상 90 미만이고 detect 1, falseAlarm 0, `pass`다.
  - 틀림 라벨이 없으면 `noData`, `reason '틀린 반복이 없습니다'`다.
  - 값이 겹치는 경우(틀림 80·85·90, 바름 82·84·86)는 `demote`다.
  - `verdicts {kind:'heel', agree:false}`만 있는 반복은 heel에서 바름이고 depth에서는 정답 없음이다.
  - CLI 스모크: 임시 폴더에 합성 jsonl 3줄을 쓰고 실행하면 종료 코드 0이고 출력에 `'depth'`가 있다.
- [ ] **Step 2: 실패 확인**
- [ ] **Step 3: 구현**
- [ ] **Step 4: 통과 확인(core 전체 + typecheck)**
- [ ] **Step 5: 커밋** `feat(form): 라벨로 문턱값을 맞추는 눈금 맞춤 CLI`

---

## 묶음 0 완료 기준

- core와 app 테스트가 모두 통과하고 typecheck가 통과한다.
- 스쿼트 분석의 기존 결과(`metrics`, `findings`, `notes`, `uncertain`)가 바뀌지 않는다. Task 4 회귀 테스트로 확인한다.
- 새 운동은 `specs/`에 설정을 추가하고 `registerBuiltinSpecs`에 넣으면 분석 큐와 내보내기에 자동으로 들어간다. 엔진 코드는 고치지 않는다.
- **묶음 1로 넘기는 것**
  - 라벨 화면의 오류 종류 목록을 설정에서 읽게 하기(화면 파일이라 리디자인 세션과 조율해야 함)
  - 운동별 촬영 목록
  - 5개 운동 설정과 세기
