# Task 20 보고: 보조 평가와 참고 평가

상태: DONE_WITH_CONCERNS (코드·테스트·소량 실데이터 확인·커밋 완료, 대량 추출과 aux 본 실행은 하지 않음). 커밋 `da6925c` (feat/model-selection).

## 구현
### 새 파일
- `ml/wom_ml/robustness.py`
  - `perturb(x, kind, rng)`: flip(좌우 반전, 두 번 하면 원본), crop5, bright20(영상만, 관절이면 ValueError), skip1. 관절 (...,T,17,3)과 영상 (...,16,3,H,W) uint8을 모양으로 가르고 샘플 하나/배치 모두 받는다.
    - crop5(관절): [-1,1] 정규화 좌표에서 95% 창을 무작위 위치(±5%)에 두고 창 밖 관절은 conf 0. 정규화(crop_scale)가 단순 확대를 지우므로 "잘려서 안 보이는 관절"로 정의했다.
    - crop5(영상): 95% 창을 무작위로 잘라 224로 다시 키움(bilinear).
    - bright20: 샘플마다 x1.2 또는 x0.8 무작위.
    - skip1: 프레임 하나를 빼고 뒤를 당긴 뒤 마지막 프레임을 되풀이해 길이 유지.
  - `flip_rate(model, X, kinds, n=2000, seed=0)`, `flip_rate_detail`(운동별 changed/n): `model.predict_any(운동, 배치)`가 anyError 판정(bool). 운동 합쳐 최대 n행을 시드 고정 비복원 추출, 배치 64씩(영상 메모리). 모델에 머리 없는 운동은 뺀다.
  - `DecisionModel`: 채점 closure와 val 임계값을 위 모양으로 감싼다(`anyError` 임계값 이상이면 오류).
  - `failure_rate(extract_summary, segment_excluded)`: 영상 단위 추출 실패율, 사람 못 찾은 프레임 비율, 반복 0/신호 없음으로 제외된 수, 쓸 수 있는 영상 수, 전체 실패율, 이유별 개수.
  - `onnx_latency(model, example, threads=1, n=50)`: torch.onnx.export(opset 17, 비-dynamo) -> onnxruntime CPU 1스레드 n회(워밍업 3회) -> ms_p50, ms_p90, size_mb(.onnx 파일). 내보내기 실패는 `backend: export_failed`로 돌려주고 호출자(`_latency`)가 `torch_latency`(torch CPU 1스레드, 크기=파라미터 바이트)로 대신 잰다.
  - `reference_scores`: 참고 평가 AUC·재현율·정상 헛경보율.
- `ml/wom_ml/aux_data.py`: 운동 대응표, MM-Fit 구간 파싱, 계획 만들기, 포즈 JSON -> 반복 -> (64,17,3), 영상 클립(별도 폴더 clips_aux), 사진 -> 64프레임 관절, 참고 사진 목록.
- `ml/scripts/ort_bench.py`: onnxruntime만 쓰는 독립 측정 스크립트.

### 고친 파일
- `ml/scripts/extract_pose.py`(추가만, 기존 동작 그대로): `--segments plan.json`(영상 구간 f0·f1 추출, 출력 이름 지정), `--images 목록.json --images-root ... --out-dir ...`(사진 관절 -> `ref_pose.json`, 이어서 가능). GPU 감싸기(extract_gpu.py)는 build_models만 바꾸므로 그대로 쓴다.
- `ml/scripts/run_selection.py`
  - `--stage aux`, `--aux-prepare`, `--aux-pose-dir`, `run_aux`, `aux_prepare`.
  - `train_candidate` 결과에 `export_model`·`freeze`(·`feature_res`)를 더했다(기존 동작 불변).
- `ml/requirements.txt`: `onnx==1.23.2`(전역 파이썬에 설치함).

## aux 단계 동작 (`run_aux`)
1. `runs/ms/stage2/stage2_pick.json`을 읽는다(없으면 ValueError). 1단계 순위를 다시 계산·검증(`rank_stage1`)해 후보의 최고 설정을 쓴다.
2. **체크포인트 결정(근거 기록):** `keep_checkpoints: false`라 1단계 실행은 model.pt를 지운다. 이미 도는 1단계와 호환되려고 설정을 바꾸지 않았고, aux는 **후보의 1단계 최고 설정·첫 시드로 train+val만 써서 다시 학습**한다(순위와 같은 데이터·설정·epoch 규칙). 후보당 1회(관절 3개 + 영상 1개, 1단계 한 실행 분량).
3. 입력: `pose_aux/plan.json` 기준 추출 결과에서 반복을 자른다(신호는 exercises.py, 최소 움직임 폭은 mendeley.MIN_RANGE_BY_SIGNAL, plank는 hold_segment). 영상 후보는 같은 반복의 클립을 `data/interim/clips_aux`에 만든다(학습 클립 폴더는 읽지도 쓰지도 않음).
4. 흔들림: 관절 후보는 flip·crop5·skip1, 영상 후보는 + bright20.
5. 처리 시간: 반복 1회(배치 1), 가능한 한 실제 반복 하나를 입력으로.
6. 참고 평가(관절 후보만): 사진 -> RTMPose -> 한 장을 64프레임 반복 -> squat 머리 anyError 점수. 데이터셋별 + 전체, `reference.json`(순위 제외).
7. 16번: 처리 시간·크기를 두 후보 합으로 `aux_summary.json`에 적는다.
- 출력 폴더 `runs/ms/aux_eval/`: `<후보>/aux_result.json`, `aux_summary.json`, `reference.json`, `failure.json`, `exercise_map.json`.
- **Windows 예약 이름:** `aux`, `aux.json`은 폴더·파일로 못 만든다(만들다 실패해서 발견). 그래서 `aux_eval`, `aux_result.json`이다(테스트로 고정).
- 해시(학습 해시 + n + 계획 + 반복 수)가 같으면 후보를 건너뛴다.

## 운동 대응표 (대응 없는 운동은 흔들림 평가에서 뺌, 억지로 넣지 않음)
`runs/ms/aux_eval/exercise_map.json`과 `aux_data.HASYIM_MAP`/`MMFIT_MAP`에도 있다.

| hasyim 폴더 | 우리 머리 | 비고 |
|---|---|---|
| squat | squat | |
| push-up | pushup | |
| deadlift | deadlift | |
| barbell biceps curl, hammer curl | curl | 팔꿈치 굽힘 동작 같음 |
| shoulder press | shoulderPress | |
| t bar row | row | |
| tricep Pushdown | triceps | |
| plank | plank | 버티기: hold_segment 한 구간 |
| romanian deadlift | 없음 | 변형이라 제외(바꾸려면 deadlift로 한 줄) |
| tricep dips | 없음 | 몸 전체가 내려가는 다른 운동 |
| bench/incline/decline bench press | 없음 | bench는 AttentiveSkel 학습 전용 머리 |
| chest fly machine, hip thrust, lat pulldown, lateral raise, leg extension, leg raises, pull Up, russian twist | 없음 | |

| MM-Fit 운동 | 우리 머리 |
|---|---|
| squats | squat |
| lunges | lunge |
| pushups | pushup |
| bicep_curls | curl |
| dumbbell_shoulder_press | shoulderPress |
| dumbbell_rows | row |
| tricep_extensions | triceps |
| situps | abs |
| lateral_raise, jumping_jacks | 없음 |

계획 규모(`--aux-prepare` 결과): 460항목 = MM-Fit 167세트(영상 x 운동마다 첫 세트 1개) + hasyim 293영상. MM-Fit 영상은 40분짜리라 전체가 아니라 운동 구간(f0~f1)만 추출한다.

## 소량 실데이터 확인 (CPU, 영상 1~2개와 사진 몇 장)
- MM-Fit w00 첫 스쿼트 세트(프레임 4040~4500, stride 2) 추출 5초, 231프레임, 사람 못 찾음 0. 반복 자르기 결과 **정확히 10회**(레이블의 반복 수와 같음) -> 라벨 프레임 번호가 영상과 맞는 것을 확인했다.
- hasyim plank 영상 1개: 552프레임 15초(CPU), hold 구간 1개.
- 클립 11개 생성(16,224,224,3 uint8), AuxClips가 (B,16,3,224,224)로 읽음.
- 사진: kodaliyash·ramesh 각 2장 RTMPose 추출 -> (64,17,3) 변환 성공. ramesh는 스쿼트 옆모습(Good/Bad Back/Bad Heel)임을 직접 확인.
- **실행기 끝까지 확인(스모크, CPU 위주, 후보 2·4):** aux가 처음부터 끝까지 돌았다(흔들림, ONNX 처리 시간, 참고 평가, 요약 파일). 점수는 스모크 크기라 의미 없음. TCN ONNX p50 0.75ms/2.6MB, LightGBM 파이썬 predict 1.6ms.

## 테스트 / TDD
- 테스트 15개(`ml/tests/test_ms_robustness.py`): 브리프 3종(`test_flip_perturb_involution`, `test_skip1_keeps_length`, `test_latency_keys`) + crop5·밝기 규칙, flip_rate 계산, failure_rate, ONNX 내보내기 실패 처리, 대응표, MM-Fit 구간·선택, 사진 변환, 참고 점수, 반복 자르기, aux의 stage2_pick 요구, 예약 이름 방지, DecisionModel.
- RED/GREEN: **정직하게** 테스트를 먼저 쓰고 구현했다. 구현 전에 따로 실행해 RED를 보지는 않았다(구현 모듈이 없어 수집 오류였을 상태). 첫 GREEN 시도에서 `size_mb`를 소수 3자리로 반올림해 작은 모델이 0이 되는 실패 1건을 잡아 반올림을 뺐다.
- `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_robustness.py tests/test_ms_runner.py -q` -> 37 passed. `tests/test_ms_*.py` 전체 253 passed, 1 skipped.

## 자기 검토 / 우려
1. **onnxruntime이 전역 파이썬에 없다**(브리프는 "이미 있음"이라 했으나 venv_gpu에만 있음). 허락된 건 onnx뿐이라 설치하지 않았다. 대신 `WOM_ORT_PYTHON`(onnxruntime이 든 파이썬)이 있으면 그 파이썬으로 `ort_bench.py`를 부른다. 없으면 `torch_latency`로 대신 재고 backend를 `torch_cpu`로 표시한다(ONNX 크기가 아님). 가장 간단한 해결은 전역에 `pip install onnxruntime`(CPU) 허락. 컨트롤러가 정할 일. 아래 명령은 WOM_ORT_PYTHON을 쓴다.
2. 사용한 ONNX 내보내기가 일부 후보(MotionBERT·PoseC3D 열 지도·영상 모델)에서 실패할 수 있다. 실패하면 torch CPU 시간으로 대신하고 `onnx_error`를 남기도록 했다(이 경로는 실제 후보로는 아직 못 돌려 봄. 스모크 후보 2·4만 확인).
3. 영상 후보 흔들림은 1단계 후보 중 영상 probe면 건너뛴다(screening 선택은 모두 full이라 해당 없음).
4. 흔들림 정의(crop5 관절의 "창 밖 관절 제거", skip1의 "당기고 마지막 되풀이", bright20의 +/-)는 내가 정했다. 다르게 하려면 `perturb` 한 곳이다.
5. aux는 후보를 다시 학습한다(영상 후보 1.1h 정도, 관절은 수 분~1h). 시드 1개라 흔들림 수치에 학습 시드 변동이 섞인다.
6. 참고 사진은 데이터셋별 클래스당 300장(시드 0)으로 줄였다(원본 3.8k~15k장). `--aux-prepare`가 목록을 쓰며 per_class는 `aux_prepare(per_class=)`로 바꾼다. 사진 한 장 반복은 움직임 없는 입력이라 관절 모델의 정적 자세 판단만 본다는 한계가 있다.
7. hasyim 영상에는 사람·품질 라벨이 없어 모두 별개 영상으로 센다(정답 없음이므로 판정 바뀜 비율만 본다).
8. 1단계 본 실행 중이라 GPU 작업·본 폴더(runs/ms, data/interim/pose·clips)는 쓰지 않았다. 스모크는 임시 폴더(runs 대신 임시 경로)에서 돌렸다. 사진·영상 소량 추출 결과도 임시 폴더에만 있다.

## 컨트롤러가 1단계 뒤에 돌릴 명령 (ml 폴더, bash 기준)
선행: 1단계와 2단계(`--stage stage2`)가 끝나 `runs/ms/stage2/stage2_pick.json`이 있어야 한다.
```
cd C:/Coding/work-out-mate/ml
export PYTHONIOENCODING=utf-8
S=C:/Users/e9on9/AppData/Local/Temp/claude/5e4f40d61af6281d/fc020977-6e94-4ba1-bcaf-ff562ab9c55d/scratchpad
P=data/interim/pose_aux

# 1) 계획·사진 목록 만들기(GPU 없음, 빠름)
python scripts/run_selection.py --stage aux --aux-prepare

# 2) 영상 구간 관절 추출(GPU, 이어서 가능, stride 2)
$S/venv_gpu/Scripts/python.exe $S/extract_gpu.py --segments $P/plan.json --out-dir $P/segments --stride 2

# 3) 참고 사진 관절 추출(GPU, 3개 데이터셋 각 ~900장)
for n in kodaliyash jeremydeane ramesh; do
  $S/venv_gpu/Scripts/python.exe $S/extract_gpu.py --images $P/ref/$n/ref_list.json --images-root data/raw/kaggle --out-dir $P/ref/$n
done

# 4) 보조 평가(onnxruntime이 든 파이썬을 WOM_ORT_PYTHON으로)
export WOM_ORT_PYTHON=$S/venv_gpu/Scripts/python.exe
python scripts/run_selection.py --stage aux
```
- 2)·3)은 1단계가 GPU를 쓰는 동안은 CPU 버전(`$S/venv_gpu/Scripts/python.exe scripts/extract_pose.py ...` 같은 인자)으로도 된다(MM-Fit 구간 231프레임 5초 수준: 전체 대략 수 시간 안팎으로 추정, 정확히 재지는 않음).
- `--candidates 4,5` 식으로 후보를 골라 돌릴 수 있고, 끊기면 같은 명령으로 이어간다(추출은 이미 있는 JSON·사진 건너뜀, aux는 후보별 해시).
- 결과: `runs/ms/aux_eval/aux_summary.json`, `reference.json`, `failure.json`, `exercise_map.json`.

---

# 리뷰 수정 (Important 1 + Minor 3)

- **[Important] torch 스레드 복원:** `robustness.torch_threads`(with 안에서만 1스레드, 나올 때 예외가 나도 원래 수로 복원)를 추가해 `torch_latency`가 쓴다. `run_selection._latency`의 `torch.set_num_threads(1)`은 뺐다(ONNX 측정은 ort가 1스레드). 테스트 `test_torch_latency_restores_threads`.
- **[Minor] 참고 평가 해시:** `aux_hash`에 `ref/*/ref_*.json`(목록·관절) 내용 해시(`_ref_hash`)를 넣었다. 테스트 `test_ref_hash_changes_with_files`.
- **[Minor] 실패율 분모:** `load_unlabeled`가 요약 JSON을 지금 plan의 name 집합으로 거른다(이전 계획 항목 제외). 테스트 `test_unlabeled_summary_filtered_to_plan`.
- **[Minor] 시간 초과:** `_default_bench`가 `TimeoutExpired`를 `RuntimeError`로 바꿔, `_latency`가 torch 대체 경로로 간다. 테스트 `test_ort_timeout_becomes_runtime_error`.
- **확인:** 전역 파이썬의 onnxruntime으로 `WOM_ORT_PYTHON` 없이 실제 ONNX 측정이 된다(`test_real_latency_without_env`, 환경변수 해제 후 통과). 이전 보고의 우려 1은 해소됐다.
- 테스트: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_robustness.py tests/test_ms_runner.py -q` → 42 passed. (RED는 따로 확인하지 않고 수정과 함께 썼다.)
