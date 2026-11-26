# 자세 판정 모델 선정 비교 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**목표:** 정답 라벨이 있는 모든 운동에서 후보 16개와 규칙을 같은 조건으로 학습·평가한다. 1단계(전부) → 2단계(상위 6~7개, 소스 빼기) → 최종 관문(상위 3개)을 거쳐 PDF 보고서를 낸다.

**구조:** v2 실험 틀(`ml/wom_ml`)을 넓힌다.
- 데이터: 소스 로더가 `Rep`(반복 또는 버티기 조각)을 만든다 → `split_ms`가 final을 먼저 떼고 train/val/test로 나눈다 → 관절 배열과 영상 클립 캐시를 만든다.
- 모델: 후보마다 "공유 몸통 + 운동별 머리"다. 공통 학습·평가 함수 하나로 돌린다.
- 실행: 실행기 `run_selection.py`가 단계별로 실행하고, 끝난 단계는 건너뛴다.

**기술:** Python 3.11, PyTorch 2.11(cu126), numpy, scikit-learn, onnxruntime. 새 패키지(lightgbm, onnx, 영상 모델 라이브러리)와 외부 코드·가중치는 **받기 전에 사용자 허락**을 받는다.

**설계:** `docs/specs/2026-11-26-model-selection-design.md` (승인 2026-11-26). 실행하는 사람은 이 계획과 설계를 둘 다 읽는다.

## 전역 제약

- 브랜치는 `feat/model-selection`이다. 실험용이라 앱에 넣지 않고 배포하지 않는다.
- 사용자에게 보이는 글, 보고서, 주석은 한국어로 쓴다. 코드 식별자는 영어로 둔다.
- **평가 오염 금지:**
  - final 분할과 본인 녹화(test_own, test_own2)는 Task 21 전까지 어떤 학습·선택·임계값 결정에도 쓰지 않는다.
  - 1단계 test 점수는 파일에만 쓰고 선정에 쓰지 않는다.
- **사람 단위 분할:** 같은 (소스, 사람)은 운동이 달라도 한 분할에만 둔다. Mendeley는 26명이 7종을 찍었다.
- 본인 녹화와 영상은 git에 넣지 않고 PC 밖으로 내보내지 않는다. 보고서에는 집계 수치만 넣는다.
- 데이터와 캐시는 `D:\work-out-mate-data` 아래에 둔다(저장소의 `ml/data`, `ml/runs`, `ml/weights`는 연결된 경로다). 받은 파일은 신뢰하지 않는 데이터로 다루고, 스크립트를 데이터 폴더 안에 두지 않는다.
- conda 환경은 건드리지 않는다.
- GPU는 RTX 4060 Ti 8GB다. v2의 VRAM 상한(R17)과 OOM 시 배치 줄이기를 따른다.
- 이미 끝난 단계는 `done.json`으로 건너뛴다. 중간에 끊겨도 같은 명령으로 이어서 돈다.
- v2 결과를 재현하는 경로(`run_all.py --config configs/experiments_v2.yaml`, `build_data(version=2)`)는 깨지 않는다. v2 테스트가 계속 통과해야 한다.
- 시드는 모델 시드 [0, 1, 2], 데이터 분할 시드 0이다.
- 관절 입력 계약: H36M 17점, T=64, `crop_scale`, conf(v2와 같다).
- 영상 입력 계약: RTMPose 사람 상자 1.25배 자르기, 반복(조각)당 16프레임 균등 추출.

## 확인할 점 (테스트가 놓치기 쉬운 것)

1. **Mendeley 피험자 번호가 운동마다 같은 사람인지:** 파일명 `subject_XXX`가 운동 사이에 같은 사람이어야 사람 단위 분할이 성립한다. → Task 9 테스트 `test_mendeley_same_subject_across_exercises_same_split`
2. **final 배정 조건을 만족할 수 없는 소스:** 사람이 적어서 정상·오류·각 종류를 final에 다 넣을 수 없으면, 조용히 넘어가지 말고 시드를 바꿔 가며 찾는다. 끝내 못 찾으면 어떤 조건이 빠졌는지 기록하고 계속한다. → `test_final_constraints_report_unmet`
3. **반복 자르기 실패 영상:** 반복이 0개로 잘린 영상은 이유와 함께 제외 목록에 남는다. 전체 소스 로드가 예외로 멈추지 않아야 한다. → Task 3 `test_segment_flat_signal_returns_empty`, 각 로더의 excluded 반환
4. **FMS m02와 0점:** m02 2점은 정상이고, 0점 에피소드는 빠진다. → Task 7 `test_fms_m02_two_is_normal`, `test_fms_zero_excluded`
5. **소스 빼기에서 final이 새는 것:** 2단계 채점 집합에 final 사람이 들어가면 안 된다. → Task 19 `test_loso_excludes_final`

---

## 파일 구조

| 파일 | 할 일 |
|---|---|
| `ml/wom_ml/exercises.py` (새로) | 운동 키, 오류 칸, 버티기 여부, 반복 자르기 신호 이름을 한곳에 정의 |
| `ml/wom_ml/sources/__init__.py` (수정) | `HEAD_LABELS`를 `exercises.py`에서 가져오게 하고, `Rep.source`·`exercise`의 타입을 str로 넓힘 |
| `ml/wom_ml/segment.py` (새로) | 신호 히스테리시스 반복 자르기, 운동별 신호 함수, 버티기 구간 찾기와 2초 조각 자르기 |
| `ml/scripts/extract_pose.py` (새로) | `extract_mendeley_pose.py`를 일반화한 영상 → RTMPose JSON 추출(사람 상자도 저장) |
| `ml/wom_ml/sources/mendeley.py` (수정) | 7종 전부 |
| `ml/wom_ml/sources/mydeadlift.py`, `mohamad.py`, `physiovision.py`, `fms.py`, `attentiveskel.py` (새로) | 새 소스 로더 |
| `ml/wom_ml/sources/rehab24_6.py` (수정) | Ex1~4 추가 |
| `ml/wom_ml/sources/ec3d.py` (수정) | 플랭크를 2초 조각으로 |
| `ml/wom_ml/split_ms.py` (새로) | final 먼저 떼기 → train/val/test 분할, 검사, JSON 저장 |
| `ml/wom_ml/data_ms.py` (새로) | 전체 로드 → 분할 → 관절 배열. 요약 CLI |
| `ml/scripts/build_clips.py` (새로) | 영상 클립 캐시(D 드라이브) |
| `ml/wom_ml/clips.py` (새로) | 클립 캐시 읽기, 영상 모델용 배열 |
| `ml/wom_ml/features.py` (새로) | 각도 특징(후보 1·2) |
| `ml/wom_ml/models/seq.py` (새로) | TCN, 작은 Transformer(후보 4·5). GRU는 `small.py` 재사용 |
| `ml/wom_ml/models/gcn.py` (새로) | ST-GCN, CTR-GCN, EfficientGCN 감싸기(후보 6~8) |
| `ml/wom_ml/models/pretrained_skel.py` (새로) | MotionAGFormer(또는 PoseFormerV2) 몸통 감싸기(후보 11) |
| `ml/wom_ml/models/posec3d.py` (새로) | 관절 열 지도 + 3D CNN(후보 12) |
| `ml/wom_ml/models/video.py` (새로) | MoViNet/TSM, X3D-S, VideoMAE-S(후보 13~15) |
| `ml/wom_ml/candidates.py` (새로) | 후보 번호 → 만드는 함수, 입력 종류(joint/video/feature), 설정 후보 |
| `ml/wom_ml/select_train.py` (새로) | 공통 학습·평가: 여러 운동 머리, 가림 손실, val AUC 선택, 소스 균형 Youden |
| `ml/configs/model_selection.yaml` (새로) | 후보별 설정 후보(최대 8개), 단계 설정 |
| `ml/scripts/run_selection.py` (새로) | 1단계, 2단계, 보조 평가, 최종 관문 실행 |
| `ml/wom_ml/robustness.py` (새로) | 흔들림, 실패율, ONNX 처리 시간 |
| `ml/wom_ml/report_ms.py` (새로) | 결과 → 보고서 md (→ PDF) |
| `ml/tests/test_ms_*.py` (새로) | 각 작업의 테스트 |

---

## 1부 — 데이터

### Task 1: 운동 정의 한곳에 모으기

**Files:**
- 새로: `ml/wom_ml/exercises.py`
- 수정: `ml/wom_ml/sources/__init__.py`
- 테스트: `ml/tests/test_ms_exercises.py`

**Interfaces:**
- Produces:
  - `EXERCISES: dict[str, ExerciseDef]`
  - `ExerciseDef(key: str, kinds: list[str], hold: bool, signal: str | None)`
  - `HEAD_LABELS: dict[str, list[str]]`: 종류 칸 + 마지막 `"anyError"`

운동 키와 종류 칸(설계 4.1·4.7절). **v2의 세 운동은 칸 순서를 그대로 둔다.**

| 키 | 종류 칸 | hold | signal |
|---|---|---|---|
| squat | kneeIn, shallow, feetWide, trunkLean | F | pelvis_height |
| lunge | shallow, kneeOverToe | F | pelvis_height |
| plank | archedBack, hunchBack | **T** | None |
| pushup | (없음) | F | shoulder_height |
| deadlift | kneeForward, roundBack | F | hip_angle |
| curl | drag, half, heave, swing | F | elbow_angle |
| shoulderPress | — | F | wrist_height |
| row | — | F | elbow_angle |
| triceps | — | F | elbow_angle |
| abs | — | F | trunk_angle |
| rehab_armAbduction, rehab_armVW | — | F | wrist_height |
| rehab_tablePushup | — | F | shoulder_height |
| rehab_legAbduction | — | F | ankle_spread |
| fms_hurdleStep, fms_aslr | — | F | ankle_height |
| fms_shoulderMobility | — | F | None(에피소드 통째) |
| fms_rotary | — | F | None(에피소드 통째) |
| bench | — | F | None(AttentiveSkel 학습 전용, Task 8) |

- [ ] **Step 1: 실패하는 테스트 작성**

```python
def test_v2_heads_unchanged():
    assert HEAD_LABELS["squat"] == ["kneeIn", "shallow", "feetWide", "trunkLean", "anyError"]
    assert HEAD_LABELS["lunge"] == ["shallow", "kneeOverToe", "anyError"]
    assert HEAD_LABELS["plank"] == ["archedBack", "hunchBack", "anyError"]

def test_every_head_ends_with_any():
    assert all(v[-1] == "anyError" for v in HEAD_LABELS.values())

def test_binary_only_exercise():
    assert HEAD_LABELS["pushup"] == ["anyError"]
    assert binary_labels("pushup", 1) == {"anyError": 1}

def test_plank_is_hold():
    assert EXERCISES["plank"].hold and not EXERCISES["squat"].hold
```

- [ ] **Step 2:** `pytest tests/test_ms_exercises.py -v` → 실패(모듈 없음)
- [ ] **Step 3:** `exercises.py`를 구현한다. `sources/__init__.py`는 `HEAD_LABELS`를 거기서 가져오고, `Rep.source`·`Rep.exercise` 타입은 `str`로 바꾼다.
- [ ] **Step 4:** `pytest -q` → 새 테스트와 기존 v2 테스트 모두 통과
- [ ] **Step 5:** 커밋 `feat(ml): 운동 정의 한곳에(exercises.py), 새 운동 머리 칸`

### Task 2: 영상 → 관절 추출 일반화

**Files:**
- 새로: `ml/scripts/extract_pose.py`
- 테스트: `ml/tests/test_ms_extract.py` (출력 형식만 확인. 모델 실행은 표시를 붙여 건너뛸 수 있게)

**Interfaces:**
- Produces: `<out-dir>/<원본 상대경로를 __로 이은 이름>.json`. 형식은 기존 Mendeley 형식과 같다: `{file, fps, stride, w, h, n_src_frames, frames:[{t, k|null, s|null, box|null}]}`
  - **`box` 추가:** `[x0, y0, x1, y1]`은 그 프레임에 쓴 사람 상자다(클립 자르기용).
- `_summary.json`에 영상별 처리 시간과 실패를 모은다.

- [ ] **Step 1: 테스트 작성** — `test_output_name_unique_across_folders`
  - `squat/good/front/a.mp4`와 `curl/good/front/a.mp4`가 서로 다른 JSON 이름이 되는지 본다.
  - `test_existing_json_skipped`: 이미 JSON이 있으면 건너뛰는지 본다.
- [ ] **Step 2:** 실패 확인
- [ ] **Step 3:** `extract_mendeley_pose.py`의 검출·추적 로직을 그대로 옮긴다.
  - `--video-root`와 `--glob`(기본 `**/*.mp4`, `.mov` 포함), `--stride`(기본 1)를 받는다.
  - 기존 Mendeley 스쿼트 JSON은 다시 만들지 않는다. 기존 경로(`interim/mendeley_pose`)를 그대로 읽을 수 있어야 한다.
- [ ] **Step 4:** 테스트 통과
- [ ] **Step 5: 추출 실행(백그라운드, 수 시간)**
  - 대상: `mendeley_mv7` 나머지 6종, `mydeadlift`, `kaggle/mohamadashrafsalama__pushup`
  - 출력: `ml/data/interim/pose/<source>/`
  - `.bad_hash` 파일은 건너뛴다.
  - `_summary.json`의 실패 수를 보고서용으로 기록한다.
- [ ] **Step 6:** 커밋 `feat(ml): 영상 관절 추출 일반화(사람 상자 저장)`

### Task 3: 반복 자르기와 버티기 조각

**Files:**
- 새로: `ml/wom_ml/segment.py`
- 테스트: `ml/tests/test_ms_segment.py`

**Interfaces:**
- Produces:
  - `signal_of(name: str, seq: np.ndarray) -> np.ndarray`: (F,17,3) → (F,), 무효 프레임은 NaN
  - `hysteresis_reps(sig: np.ndarray, lo: float = 0.35, hi: float = 0.65, min_range: float | None = None) -> list[tuple[int, int, int]]`: (start, end, extreme)
    - 5·95퍼센타일로 0~1 정규화한 뒤 히스테리시스를 적용한다. v2 Mendeley와 같은 방식이다.
  - `hold_segment(seq: np.ndarray, fps: float) -> tuple[int, int] | None`: 버티는 구간
  - `windows(start: int, end: int, fps: float, win_s: float = 2.0, hop_s: float = 1.0) -> list[tuple[int, int]]`

- [ ] **Step 1: 테스트 작성**

```python
def test_sine_gives_n_reps():      # 0.5Hz 사인 10주기, 30fps
    assert len(hysteresis_reps(sig)) == 10
def test_segment_flat_signal_returns_empty():
    assert hysteresis_reps(np.ones(300)) == []
def test_nan_frames_tolerated():   # 10% NaN 섞어도 개수 같음
def test_windows_2s_hop1s():
    assert windows(0, 150, 30.0) == [(0,60),(30,90),(60,120),(90,150)]
def test_hold_segment_trims_setup():  # 앞 1초 움직임 + 5초 정지 + 뒤 1초 움직임 → 정지 구간 ±0.2초
```

- [ ] **Step 2:** 실패 확인
- [ ] **Step 3: 구현**
  - `signal_of`의 이름은 Task 1 표의 signal 값이다.
  - `hold_segment`: 어깨·엉덩이·발목이 이루는 각이 160° 이상이고, 0.5초 이동 평균 속도가 하위 30%인 가장 긴 연속 구간을 찾는다. 이 값은 시작점이고, 만드는 사람이 실제 EC3D로 확인한다.
- [ ] **Step 4:** 테스트 통과
- [ ] **Step 5:** 커밋 `feat(ml): 반복 자르기·버티기 조각(segment.py)`

### Task 4: Mendeley 7종

**Files:**
- 수정: `ml/wom_ml/sources/mendeley.py`
- 테스트: `ml/tests/test_ms_mendeley.py`

**Interfaces:**
- Consumes: Task 1 `EXERCISES`, Task 3 `hysteresis_reps`·`signal_of`, Task 2 JSON
- Produces: `load_mendeley_all(pose_dirs: list[Path], raw_dir: Path) -> tuple[list[Rep], list[dict]]` (반복, 제외 목록)
  - 폴더 대응: `abs`→abs, `back`→row, `bicep_curl`→curl, `push_up`→pushup, `shoulder`→shoulderPress, `squat`→squat, `tricep`→triceps
  - subject = `subject_XXX`의 XXX(운동 공통)
  - meta: `view`, `file`, `start/end`
  - 라벨: `binary_labels`(영상 단위)
- 기존 `load_mendeley`(스쿼트, 골반 신호)는 바꾸지 않는다. 스쿼트는 기존 함수 결과를 그대로 넣는다.

- [ ] **Step 1: 테스트 작성**
  - `test_folder_map_covers_all_seven`
  - `test_squat_matches_v2_loader`: 같은 영상의 반복 수가 기존 `load_mendeley`와 같은지
  - `test_needs_check_flag`: 반복 수가 영상당 3 미만 또는 30 초과면 needs_check
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 실제 데이터 요약을 실행한다. 운동·시점·good/bad별 반복 수와 제외 수를 `runs/ms/data_report/mendeley.json`에 쓴다.
- [ ] **Step 6:** 커밋

### Task 5: MyDeadlift, mohamad 푸시업

**Files:**
- 새로: `ml/wom_ml/sources/mydeadlift.py`, `ml/wom_ml/sources/mohamad.py`
- 테스트: `ml/tests/test_ms_new_sources.py`

**Interfaces:**
- Produces:
  - `load_mydeadlift(pose_dir, raw_dir) -> tuple[list[Rep], list[dict]]`
    - 폴더 대응: `Gerakan Benar`→정상, `Lutut Lebih Jari Kaki`→kneeForward, `Punggung Bungkuk`→roundBack
    - subject는 파일명 `_Sxx_`
  - `load_mohamad(pose_dir, raw_dir) -> tuple[list[Rep], list[dict]]`
    - `Correct sequence`→0, `Wrong sequence`→1
    - subject는 `vid:<파일 이름>`, meta `no_person=True`

- [ ] **Step 1:** 테스트 작성
  - `test_deadlift_labels_map`: 무릎 → `make_labels("deadlift","kneeForward")`
  - `test_deadlift_subject_parsed`
  - `test_mohamad_no_person_flag`
- [ ] **Step 2~4:** 실패 → 구현 → 통과. `.bad_hash` 파일은 무시한다.
- [ ] **Step 5:** 요약 기록을 `runs/ms/data_report/`에 쓴다.
- [ ] **Step 6:** 커밋

### Task 6: PhysioVision 컬

**Files:**
- 새로: `ml/wom_ml/sources/physiovision.py`
- 테스트: `ml/tests/test_ms_physiovision.py`

**Interfaces:**
- Produces: `load_physiovision(csv: Path) -> tuple[list[Rep], list[dict]]`
  - 라벨: `class_label` Perfect→0, Drag/Half/Heave/Swing → 해당 칸
  - 관절: MediaPipe 33점(x,y,z) → H36M 17점 2D. conf는 1이다.
  - subject는 `vid:<video_id>`, meta `no_person=True`
  - **실제/합성 구분:** CSV나 데이터 설명에서 구분 열이나 규칙을 찾는다.
    - 찾으면 합성은 meta `synthetic=True`로 두고, 학습에만 쓰고 채점에서는 뺀다.
    - 못 찾으면 소스 전체에 `synthetic=None`을 두고 채점에서 뺀다(설계 4.1).
    - 어느 쪽인지 데이터 보고서에 쓴다.
  - 비디오 하나가 반복 여러 개면 `elbow_angle` 히스테리시스로 자른다.

- [ ] **Step 1:** 테스트 작성
  - `test_label_columns`
  - `test_mediapipe_to_h36m_shape` (F,17,3)
  - `test_unknown_synthetic_excluded_from_scoring`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 7: FMS

**Files:**
- 새로: `ml/wom_ml/sources/fms.py`
- 테스트: `ml/tests/test_ms_fms.py`

**Interfaces:**
- Produces: `load_fms(root: Path) -> tuple[list[Rep], list[dict]]`
  - 파일 `Skeleton data/{Front,Side}/{front|side}_sNN_mMM_<ts>_eK.json`. 점수는 `Experts_score.json[sNN][mMM][eK]`의 3개 값 중앙값이다.
  - 동작 대응:

    | 번호 | 운동 키 |
    |---|---|
    | m01·m02 | squat |
    | m03·m04 | fms_hurdleStep |
    | m05·m06 | lunge |
    | m07·m08 | fms_shoulderMobility |
    | m09·m10 | fms_aslr |
    | m11 | pushup |
    | m12~m15 | fms_rotary |

  - 정상 = 만점: m02는 2점, 나머지는 3점. 만점 미만이면 anyError = 1이다. 종류 칸(스쿼트·런지)은 -1이다.
  - **0점은 제외**하고, 이유 `"pain_score_0"`을 남긴다.
  - 관절: `bodies[0].joint_position_2d_color`(Azure Kinect 32점) → H36M 17점. 몸이 없는 프레임은 conf 0이다.
  - 정면·측면은 같은 에피소드의 두 Rep이다. meta에 `view`, `movement`(m번호), `episode`를 둔다.
  - subject는 `sNN`이다.
  - 에피소드 하나 = Rep 하나다. 자르지 않는다.

- [ ] **Step 1: 테스트 작성** (작은 가짜 JSON으로)

```python
def test_fms_m02_two_is_normal():      # m02 [2,2,1] → 중앙값 2 → anyError 0
def test_fms_m01_two_is_error():       # m01 [2,2,2] → anyError 1
def test_fms_zero_excluded():          # [0,0,1] → 중앙값 0 → 제외 목록
def test_front_side_two_reps_same_subject():
def test_kinect32_to_h36m_no_nan():
```

- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 실제 데이터 요약을 쓴다. 동작별 정상·오류·제외 수를 기록한다.
- [ ] **Step 6:** 커밋

### Task 8: REHAB24-6 Ex1~4, EC3D 플랭크 조각, AttentiveSkel

**Files:**
- 수정: `ml/wom_ml/sources/rehab24_6.py`, `ml/wom_ml/sources/ec3d.py`
- 새로: `ml/wom_ml/sources/attentiveskel.py`
- 테스트: `ml/tests/test_ms_rehab_ec3d_attn.py`

**Interfaces:**
- `load_rehab_all(raw_dir) -> tuple[list[Rep], list[dict]]`
  - 대응: Ex1→rehab_armAbduction, Ex2→rehab_armVW, Ex3→rehab_tablePushup, Ex4→rehab_legAbduction, Ex5→lunge, Ex6→squat
  - 기존 `load_rehab`(Ex5·6)의 결과는 바꾸지 않는다.
- `load_ec3d(..., plank_windows: bool = False)`
  - True면 플랭크 시퀀스를 `hold_segment` → `windows(2s, 1s)`로 잘라 조각마다 Rep을 만든다. 라벨은 시퀀스 라벨이다.
  - meta: `seq_id`, `win`
  - 기본값 False라 v2는 그대로다.
- `load_attentiveskel(root) -> tuple[list[Rep], list[dict]]`
  - 운동: Squat→squat, Deadlift→deadlift, Benchpress→`bench`(Task 1에 추가, 종류 칸 없음)
  - 라벨: `Persentase_Salah_Pct` < 10이면 0, ≥ 50이면 1, 그 사이는 -1 *(설계 4.2 "비교 후 결정"을 위한 내 판단. 계획에 기록)*
  - meta `train_only=True`
  - 텐서 형식은 실제 `.npy`를 열어 확인한다. 3D면 v2 EC3D처럼 2D로 투영한다.

- [ ] **Step 1:** 테스트 작성
  - `test_rehab_ex1_4_keys`
  - `test_rehab_v2_unchanged`: Ex5·6 반복 수가 기존과 같은지
  - `test_plank_windows_inherit_label`
  - `test_attn_pct_rule`: 5→0, 70→1, 30→-1
  - `test_attn_train_only_flag`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 9: 분할(final 먼저)

**Files:**
- 새로: `ml/wom_ml/split_ms.py`
- 테스트: `ml/tests/test_ms_split.py`

**Interfaces:**
- Produces:
  - `SPLITS_MS = ("train", "val", "test", "final", "test_own", "test_own2")`
  - `split_ms(reps: list[Rep], seed: int = 0, save_to: Path | None = paths.DATA_INTERIM / "split_ms.json") -> dict[str, list[Rep]]`
  - `check_split_ms(sp) -> None`: 위반하면 ValueError
  - `train_only` Rep은 항상 train이다(어떤 평가에도 넣지 않음).
- 규칙(설계 6.1):
  1. 소스별로 사람(또는 `vid:` 단위) 약 15%를 final에 둔다. 최소 1명이다.
     - 조건: 운동마다 정상과 오류가 있어야 하고, 종류 칸이 있는 소스는 칸마다 양성이 1명분 이상 있어야 한다.
     - 시드를 0부터 올려 가며 최대 200번 시도한다. 조건을 다 만족하는 배정이 없으면, 가장 많이 만족한 배정을 쓰고 빠진 조건을 JSON `unmet`에 기록한다.
  2. EC3D는 고정이다: 피험자 4 → final, 3 → val, 1·2 → train.
  3. MyDeadlift는 final 1, val 1, test 1, train 4명이다.
  4. 나머지 사람은 70/15/15로 나눈다. val·test는 최소 1명이고, 사람이 3명 미만이면 test를 두지 않는다.
  5. own → test_own, own2 → test_own2.
- JSON에 사람 배정, 소스별 개수, `unmet`, 사용한 시드를 쓴다.

- [ ] **Step 1: 테스트 작성**

```python
def test_person_in_one_split_across_exercises():
def test_mendeley_same_subject_across_exercises_same_split():
def test_final_has_pos_and_neg_per_exercise():   # 가짜 데이터에서 조건 충족
def test_final_constraints_report_unmet():       # 오류 있는 사람이 1명뿐인 가짜 소스 → unmet 기록, 예외 없음
def test_ec3d_fixed_assignment():
def test_train_only_never_evaluated():
def test_split_deterministic():                  # 같은 시드 → 같은 JSON
```

- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 10: 데이터 묶기와 요약

**Files:**
- 새로: `ml/wom_ml/data_ms.py`
- 테스트: `ml/tests/test_ms_data.py`

**Interfaces:**
- Consumes: Task 4~9 로더와 `split_ms`, 기존 `dataset.build_arrays`
- Produces:
  - `load_all_ms() -> tuple[list[Rep], list[dict]]`: 모든 소스와 제외 목록. 출처 불명 소스(kodaliyash, jeremydeane)와 ramesh 사진은 여기 넣지 않는다(Task 20의 참고 평가가 따로 읽는다).
  - `build_data_ms(data_seed: int = 0, sources_out: set[str] = frozenset(), refit: bool = False) -> dict[str, tuple[X, Y, meta]]`
    - `sources_out`에 든 소스는 train·val에서 빼고 `loso_test`라는 분할로 돌려준다. 이때 그 소스의 final은 넣지 않는다.
    - `refit=True`면 train에 val과 test를 합친다(최종 관문용).
  - meta에 `scorable: bool`을 둔다. synthetic, train_only, 출처 불명은 False다.
  - CLI `python -m wom_ml.data_ms --summary`: `runs/ms/dataset_summary.json`에 분할·운동·소스별 개수와 라벨 분포를 쓴다. 개인 녹화의 좌표는 출력하지 않는다.
- `build_arrays`는 운동 목록을 `HEAD_LABELS` 전체로 돌린다(Task 1에서 이미 넓혔다).

- [ ] **Step 1:** 테스트 작성
  - `test_loso_moves_source_out_without_final`
  - `test_refit_merges_val_test`
  - `test_scorable_flags`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 실제 요약을 실행하고, `split_ms.json`과 `dataset_summary.json`을 확인한다.
  - **분할 JSON을 커밋한다.** 1단계 실행 전에 고정하는 것이다(설계 6.1).
  - 운동별 final 정상·오류 수와 `unmet`을 사용자 보고용으로 메모한다.
- [ ] **Step 6:** 커밋 `feat(ml): 전체 데이터 묶기·분할 고정(split_ms.json)`

### Task 11: 영상 클립 캐시

**Files:**
- 새로: `ml/scripts/build_clips.py`, `ml/wom_ml/clips.py`
- 테스트: `ml/tests/test_ms_clips.py`

**Interfaces:**
- 영상 있는 소스: mendeley, mydeadlift, mohamad, rehab(videos.zip, c17·c18), own, own2
- Produces:
  - `clip_path(rep_meta: dict) -> Path`: `ml/data/interim/clips/<source>/<id>.npy` (16,H,W,3) uint8
    - H=W=224로 저장하고, 모델이 필요하면 줄인다.
    - 상자는 Task 2의 `box`를 반복 구간 전체에서 합쳐 1.25배로 넓힌다. REHAB은 2D 관절 최소·최대 상자를 쓴다.
  - `load_clips(meta: list[dict]) -> np.ndarray | None`: 없는 클립은 None 표시
  - `has_video(meta) -> bool`
- 본인 녹화 클립도 같은 캐시에 두되 `.gitignore` 대상인지 확인한다(ml/data는 이미 무시됨).

- [ ] **Step 1:** 테스트 작성
  - `test_clip_shape_uint8`: 가짜 영상 30프레임
  - `test_box_union_scaled_125`
  - `test_missing_clip_reported`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 캐시를 생성한다(백그라운드). 실패 수를 기록한다.
- [ ] **Step 6:** 커밋

## 2부 — 후보 모델

모든 신경망 후보는 같은 인터페이스를 따른다.

```python
class Candidate(nn.Module):
    def __init__(self, heads: dict[str, int], **cfg): ...
    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor  # (B, 칸 수) 로짓
```

- 관절 입력은 (B,64,17,3), 영상 입력은 (B,16,3,H,W)이다.
- 기존 `SmallGRU`, `MotionBertClassifier`가 이미 이 모양이다.

### Task 12: 공통 학습·평가 (`select_train.py`)

**Files:**
- 새로: `ml/wom_ml/select_train.py`
- 테스트: `ml/tests/test_ms_select_train.py`

**Interfaces:**
- Consumes: 기존 `train.fit`·`tune_thresholds`·`balanced_youden`·`metrics.*`. 고칠 필요가 있으면 v2 동작은 유지한다.
- Produces:
  - `fit_multi(model, data, cfg, seed, out_dir, sample_weight=None) -> dict`
    - 운동마다 미니배치를 번갈아 넣고, 가림 BCE를 쓴다.
    - 조기 종료와 체크포인트 선택은 **val 운동별 anyError AUC의 운동 평균**으로 한다.
    - 결과: `best_epoch`, `val_score`, `thresholds`(운동별, 소스 균형 Youden)
  - `score(model_or_probs, split, thresholds) -> dict`: 운동별·소스별·시점별
    - anyError AUC, 재현율, 정상 헛경보율, 종류 F1
    - `scorable=False` 행은 뺀다.
    - 플랭크는 조각 점수와 시퀀스 다수결 점수, 시퀀스 안 판정 바뀜 수를 낸다.
  - `bootstrap_ci(y, p, groups, n=1000, seed=0) -> tuple[float, float]`: 사람 단위로 다시 뽑는다.

- [ ] **Step 1: 테스트 작성**

```python
def test_mean_auc_equal_weight_per_exercise():
def test_unscorable_rows_ignored():
def test_plank_sequence_majority():         # 조각 [1,1,0] → 시퀀스 1, 바뀜 1회
def test_normal_false_alarm_rate():         # 정상만 모아 오류 판정 비율
def test_bootstrap_ci_contains_point():
```

- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 13: 후보 1·2 각도 특징 (LR, LightGBM)

**Files:**
- 새로: `ml/wom_ml/features.py`
- 테스트: `ml/tests/test_ms_features.py`

**Interfaces:**
- `angle_features(X: np.ndarray) -> np.ndarray`: (N,64,17,3) → (N, D)
  - 관절 각도 시계열: 양 무릎, 양 엉덩이, 몸통-수직, 양 팔꿈치, 양 어깨(팔-몸통)
  - 거리 비율: 발목 간격/엉덩이 간격, 무릎 간격/발목 간격, 손목 간격/어깨 간격
  - 각 시계열마다 최솟값, 최댓값, 범위, 극값 시점 값, 최대 절대 속도, 좌우 차이 평균
  - conf 0 프레임은 빼고 계산하고, 전부 무효면 NaN이다. LightGBM은 NaN을 그대로 받고, LR은 train 중앙값으로 채운다.
- `fit_feature_model(kind: Literal["lr","lgbm"], data, cfg, seed) -> dict`: 운동별·칸별로 따로 학습하고 `class_weight` balanced. 결과 형식은 Task 12의 `score`가 받는 확률 배열과 같다.
- **설치 허락 필요:** `lightgbm`. 허락이 없으면 후보 2는 `skipped_no_dep`로 기록한다.

- [ ] **Step 1:** 테스트 작성
  - `test_feature_dim_fixed`
  - `test_flip_swaps_lr_features`: 좌우 반전 시 좌우 차이의 부호만 바뀌는지
  - `test_all_invalid_gives_nan`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 14: 후보 3~5 시간 흐름 신경망

**Files:**
- 새로: `ml/wom_ml/models/seq.py`
- 테스트: `ml/tests/test_ms_seq.py`

**Interfaces:**
- `TCN(heads, channels=128, levels=4, kernel=5, dropout=0.2)`: 팽창 합성곱 잔차 블록, 시간 평균 풀링
- `TinyTransformer(heads, dim=128, depth=4, heads_attn=4, dropout=0.1)`: 프레임 토큰(17×3 펼침 → 선형), 학습형 위치, CLS 토큰
- GRU는 기존 `SmallGRU`를 그대로 쓴다.

- [ ] **Step 1:** 테스트 작성 — `test_forward_shapes`. 운동 2개, 칸 수가 다른 머리에서 출력 모양이 맞는지 본다.
- [ ] **Step 2:** 테스트 작성 — `test_overfit_tiny_batch`. 16샘플을 200스텝 안에 손실 < 0.05로 외우는지 본다.
- [ ] **Step 3~4:** 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 15: 후보 6~8 GCN

**Files:**
- 새로: `ml/wom_ml/models/gcn.py`, `ml/third_party/<repo>/`(원 코드와 LICENSE)
- 테스트: `ml/tests/test_ms_gcn.py`

**Interfaces:**
- `STGCN(heads, **cfg)`, `CTRGCN(heads, **cfg)`, `EfficientGCN(heads, variant="B0", **cfg)`
- 입력 (B,64,17,3)을 원 코드 형식 (B,C=3,T,V=17,M=1)으로 바꾼다.
- 그래프는 H36M 17점 연결(`skeleton.py`의 순서)로 새로 정의한다.

- [ ] **Step 0: 허락 받기** — 원 저장소(ST-GCN: open-mmlab/mmskeleton 또는 pyskl, CTR-GCN: Uason-Chen/CTR-GCN, EfficientGCN: yfsong0709/EfficientGCNv1)의 LICENSE를 확인하고, 코드 복사 허락을 받는다. 사전학습 가중치는 쓰지 않는다(그래프가 달라서다).
- [ ] **Step 1:** 테스트 작성 — `test_forward_shapes`, `test_h36m_graph_17_nodes_connected`, `test_overfit_tiny_batch`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 16: 후보 9~11 사전학습 관절 몸통

**Files:**
- 새로: `ml/wom_ml/models/pretrained_skel.py`
- 테스트: `ml/tests/test_ms_pretrained.py`

**Interfaces:**
- 9·10번은 기존 `MotionBertClassifier(freeze="probe"/"full", head="joint_mlp")`를 그대로 쓴다. 특징 캐시도 그대로 쓴다.
- `AGFormerClassifier(heads, weights: Path, freeze: Literal["probe","full"])`
  - MotionAGFormer 몸통에 시간 평균과 관절 유지 MLP 머리를 붙인다(v2 joint_mlp와 같은 모양).
  - 가중치·라이선스가 안 되면 PoseFormerV2로 바꾸고, 어느 쪽을 썼는지 기록한다.
  - 11번은 probe → full 두 단계 중 val이 나은 쪽 하나만 후보로 올린다. 튜닝 예산 8개 안에서 센다.
- **허락 필요:** 코드와 가중치 받기

- [ ] **Step 1:** 테스트 작성 — `test_agformer_loads_weights_or_skips`(가중치 없으면 `skipped_no_weights`), `test_forward_shapes`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 17: 후보 12 PoseC3D

**Files:**
- 새로: `ml/wom_ml/models/posec3d.py`
- 테스트: `ml/tests/test_ms_posec3d.py`

**Interfaces:**
- `joint_heatmaps(X: np.ndarray, size: int = 56, sigma: float = 0.6) -> np.ndarray`: (N,64,17,3) → (N,17,32,56,56). 32프레임 균등이고, conf를 곱한다.
- `PoseC3D(heads, **cfg)`: pyskl의 SlowOnly-R50 경량 설정(pathway 하나)을 쓴다.
- **허락 필요:** pyskl 코드 복사(Apache-2.0 확인)

- [ ] **Step 1:** 테스트 작성 — `test_heatmap_peak_at_joint`, `test_zero_conf_zero_map`, `test_forward_shapes`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

### Task 18: 후보 13~15 영상 모델

**Files:**
- 새로: `ml/wom_ml/models/video.py`
- 테스트: `ml/tests/test_ms_video.py`

**Interfaces:**
- `VideoClassifier(heads, arch: Literal["movinet_a0","tsm_mbv2","x3d_s","videomae_s"], pretrained: Path | None, freeze: Literal["probe","full"])`
- 입력 (B,16,3,H,W)이고, 모델별 기본 크기로 줄인다(MoViNet 172, X3D 160, VideoMAE 224).
- 13번은 MoViNet-A0와 TSM 중 **가중치·라이선스가 되는 쪽 하나**를 쓴다. 둘 다 되면 MoViNet이다.
- **허락 필요:** `pytorchvideo` 또는 `transformers` 설치, 가중치(Kinetics 사전학습) 받기. 각 가중치의 라이선스를 기록한다.
- VideoMAE-S는 8GB에서 배치 4로 시작하고, 기울기 누적으로 실효 배치 16을 맞춘다.

- [ ] **Step 1:** 테스트 작성 — `test_forward_shapes_each_arch`(가중치 없이 무작위로), `test_skip_when_no_weights`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

## 3부 — 실행과 보고

### Task 19: 후보 등록, 설정, 1·2단계 실행기

**Files:**
- 새로: `ml/wom_ml/candidates.py`, `ml/configs/model_selection.yaml`, `ml/scripts/run_selection.py`
- 테스트: `ml/tests/test_ms_runner.py`

**Interfaces:**
- `CANDIDATES: dict[int, CandidateDef(id, name, input: Literal["joint","feature","video","heatmap"], build: Callable, grid: list[dict])]`. 0번은 규칙이다(`rules_v2` 재사용, 스쿼트만).
- `model_selection.yaml`:
  - 후보별 `grid`(**최대 8개**, 설계 6.2), `seeds: [0,1,2]`, `max_epochs`, `patience`
  - `runs_dir: runs/ms`
  - 실행 전에 커밋한다.
- `run_selection.py --stage {stage1,stage2,aux,final,report} [--candidates 1,2,...] [--dry-run] [--smoke]`
  - **stage1:** 후보마다 grid × 시드 3개. 선택은 val 점수(Task 12)로 한다.
    - 결과: `runs/ms/stage1/<후보>/<설정>/seed<k>/{val.json, test.json, done.json}`
    - `stage1_rank.json`: val 평균으로 순위를 매긴다.
  - **stage2:** `stage1_rank.json`에서 관절 상위 4개(입력 joint·feature·heatmap)와 영상 상위 2개를 고른다. 16번(합치기)은 관절 1위와 영상 1위가 모두 있으면 추가한다(확률 평균).
    - 소스가 2개 이상인 운동(squat, lunge, pushup, curl)의 소스마다 `build_data_ms(sources_out={s})`로 학습하고, `loso_test`로 채점한다.
    - Mendeley는 시점별로 따로 채점한다.
    - 영상 있는 소스 부분집합에서는 관절 모델과 영상 모델을 같은 행으로 비교한다.
  - 터미널에는 val 점수만 찍는다. test·loso·final 점수는 파일에만 쓴다.
  - VRAM 상한과 OOM 시 배치 줄이기는 `run_all.py`의 함수를 재사용한다.
  - `--smoke`: 후보마다 설정 1개, 1 epoch, 운동 2개로 끝까지 도는지만 본다.

- [ ] **Step 1: 테스트 작성**

```python
def test_grid_max_8():
def test_rank_uses_val_only():           # test 점수를 바꿔도 순위 불변
def test_stage2_picks_4_joint_2_video():
def test_loso_excludes_final():          # loso_test에 final 사람 없음
def test_done_json_skips():
def test_terminal_prints_no_test_scores():   # capsys로 test/final 키워드 없음
```

- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** `--smoke`로 전체가 끝까지 도는지 확인한다.
- [ ] **Step 6:** 커밋 `feat(ml): 후보 등록·설정·1·2단계 실행기`
- [ ] **Step 7: AttentiveSkel 포함 여부 결정(설계 4.2)**
  - 후보 2와 4를 첫 설정·시드 0으로, AttentiveSkel 포함 데이터와 제외 데이터에서 각각 학습한다.
  - val 점수(스쿼트·데드리프트)가 두 후보 모두에서 포함 쪽이 낮으면 제외하고, 아니면 포함한다.
  - 결정과 수치를 `runs/ms/attn_decision.json`에 쓰고, 이후 모든 후보에 같은 결정을 적용한다.
- [ ] **Step 8: 1단계 본 실행(백그라운드, 며칠)**
  - 가벼운 후보(1~8)부터 돌린다.
  - 첫 후보가 끝나면 실제 걸린 시간으로 전체 예상 시간을 다시 계산해 사용자에게 알린다. 설계 7절의 2~3일을 크게 넘으면 먼저 알린다.
- [ ] **Step 9: 2단계 실행(백그라운드)**

### Task 20: 보조 평가와 참고 평가

**Files:**
- 새로: `ml/wom_ml/robustness.py`
- 수정: `ml/scripts/run_selection.py` (stage aux)
- 테스트: `ml/tests/test_ms_robustness.py`

**Interfaces:**
- `perturb(x, kind: Literal["flip","crop5","bright20","skip1"], rng) -> x`: 밝기는 영상만이다.
- `flip_rate(model, X, kinds, n=2000, seed=0) -> dict[kind, float]`: anyError 판정이 바뀌는 비율이다. 입력 데이터는 MM-Fit 영상 21개와 hasyim 22종 영상에서 Task 2·3으로 자른 반복이다. 추출은 이 Task에서 한다. 운동 키가 없는 영상은 가장 가까운 운동 머리를 쓰고, 대응표를 기록한다.
- `failure_rate(extract_summary, segment_excluded) -> dict`
- `onnx_latency(model, example, threads=1, n=50) -> dict(ms_p50, ms_p90, size_mb)`. **허락 필요:** `onnx` 설치(onnxruntime은 이미 있음)
- 참고 평가(순위 제외): kodaliyash·jeremydeane·ramesh. 사진은 한 장을 64프레임으로 반복해 관절 모델만 채점하고, `reference.json`에 쓴다.

- [ ] **Step 1:** 테스트 작성 — `test_flip_perturb_involution`, `test_skip1_keeps_length`, `test_latency_keys`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** `--stage aux`를 실행한다(2단계 후보만).
- [ ] **Step 6:** 커밋

### Task 21: 최종 관문

**Files:**
- 수정: `ml/scripts/run_selection.py` (stage final)
- 테스트: `ml/tests/test_ms_final.py`

**Interfaces:**
- 2단계 점수(소스 빼기 평균)로 상위 3개를 고른다. **부트스트랩 신뢰구간이 겹치면 처리 시간이 짧은 쪽**을 고른다(설계 6.6).
- 3개를 `build_data_ms(refit=True)`로 다시 학습한다. 설정과 epoch 수는 1단계 선택값이고, 임계값은 1단계 val 값이다.
- 채점은 **한 번만** 한다. `final`(운동별·소스별·Mendeley 시점별)과 `test_own`·`test_own2`, 그리고 규칙(스쿼트)이다.
- `runs/ms/final/LOCK` 파일이 있으면 다시 채점하지 않고 멈춘다. 다시 하려면 사람이 직접 지워야 한다.
- 규칙과의 비교(스쿼트): 재현율이 더 높고, 정상 헛경보율이 규칙 이하인지를 두 묶음 각각에서 판정한다.
- S23 처리 시간은 최종 2~3개만 잰다. **사용자에게 폰 연결을 요청**하고, 연결이 안 되면 PC 값만 쓰고 그렇게 적는다.

- [ ] **Step 1:** 테스트 작성 — `test_tie_break_by_latency`, `test_final_lock_prevents_rerun`, `test_refit_uses_stage1_epochs_and_thresholds`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 최종 관문 실행
- [ ] **Step 6:** 커밋

### Task 22: 보고서

**Files:**
- 새로: `ml/wom_ml/report_ms.py`
- 결과물: `docs/model-selection-results.md`, `reports/모델 선정 비교 결과.pdf`
- 테스트: `ml/tests/test_ms_report.py`

**Interfaces:**
- `build_report(runs_dir: Path) -> str`(md). 담을 내용:
  1. 요약
  2. 데이터 개수와 제외 이유
  3. 1단계 순위표(val)
  4. 운동별 표
  5. 2단계 소스 빼기 표
  6. Mendeley 시점별 표
  7. 영상 부분집합 비교
  8. 보조 평가
  9. 최종 관문(final, 본인 녹화, 규칙 비교)
  10. 한계: 플랭크·데드리프트 1명분, 무너진 시점 미평가, 본인 녹화 재사용, AttentiveSkel 영향, `unmet`
  11. 다음 단계 제안
- 수치는 집계만 넣는다. 본인 녹화의 좌표·프레임·파일 경로는 넣지 않는다.
- PDF는 md → HTML(맑은 고딕) → Chrome 헤드리스로 만든다(기존 방식).

- [ ] **Step 1:** 테스트 작성 — `test_report_has_all_sections`, `test_no_private_paths`(own 파일명과 좌표 숫자열이 없는지)
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 보고서 생성 → PDF → 사용자에게 보내고 요약을 전한다.
- [ ] **Step 6:** 커밋(`docs/model-selection-results.md`만. `reports/`는 커밋하지 않는다)

---

## 실행 순서와 허락이 필요한 지점

| 순서 | 작업 | 사용자 허락 |
|---|---|---|
| 1 | Task 1~11 데이터 | Task 2 추출은 기존 rtmlib 모델 파일만 쓰므로 추가 다운로드 없음 |
| 2 | Task 12~14 | Task 13 `lightgbm` 설치 |
| 3 | Task 15~18 | 외부 코드(GCN 3종, MotionAGFormer, pyskl), 가중치(MotionAGFormer, 영상 3종), 패키지(`pytorchvideo`/`transformers`) |
| 4 | Task 19 1·2단계 | 실행 시간 보고 |
| 5 | Task 20 | `onnx` 설치 |
| 6 | Task 21 | S23 연결 |
| 7 | Task 22 | — |

허락을 받지 못한 후보는 `skipped_*`로 기록하고, 나머지 후보로 계속 진행한다. 보고서에 빠진 후보와 이유를 적는다.
