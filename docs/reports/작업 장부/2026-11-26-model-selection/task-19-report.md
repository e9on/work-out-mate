# Task 19 보고: 후보 등록·설정·1·2단계 실행기

상태: DONE_WITH_CONCERNS (구현·테스트·스모크·커밋 완료, 본 실행 안 함). 커밋 `e16df76` (feat/model-selection).
가장 큰 우려: **1단계 예상 시간이 약 6일로 설계 7절(2~3일)을 크게 넘는다**(아래 "본 실행 예상 시간").

## 구현
### 새 파일
- `ml/wom_ml/candidates.py`
  - `CandidateDef(id, name, input, build, grid, kind, train)`, `CANDIDATES`(yaml에서 grid를 채움), `load_candidates(cfg)`.
  - kind: rules(0), feature(1·2), nn(3~8, 12), pretrained(9~11, 13~15).
  - `conf_freeze`: 9는 probe, 10은 full, 11·13~15는 설정의 freeze.
  - 설정 키 중 `TRAIN_KEYS`(lr, batch_size, amp, grad_accum, …)는 학습으로, 나머지는 모델 인자로 간다.
  - `validate_grids`: 9개 이상이면 ValueError.
- `ml/configs/model_selection.yaml`
  - 후보별 grid(1:6, 2:8, 3~5:6, 6~8:4, 9:3, 10:2, 11:4, 12:3, 13~15:3). 각 줄에 근거를 적었다.
  - seeds [0,1,2], runs_dir runs/ms, train(max_epochs 60, patience 10).
  - 무거운 후보는 epoch 상한을 따로 두었다(10·11·12는 25/6, 영상은 20/5).
  - 그 밖의 설정: attn_decision, stage2, smoke, keep_checkpoints false, balance_sources true, min_clip_coverage 0.95.
- `ml/scripts/run_selection.py` (`--stage {attn_decision,stage1,stage2,aux,final,report} [--candidates] [--dry-run] [--smoke] [--runs]`)
  - **run_one**
    - 학습 함수에는 `{"train","val"}`만 넘긴다. evals(test, loso_test 등)는 학습이 끝난 뒤 채점해 파일에만 쓴다.
    - done.json이 있으면 건너뛴다.
    - 상태가 ok가 아니면(가중치·데이터·클립 없음) skipped.json만 쓴다. 그래서 다음 실행 때 다시 시도한다.
    - keep_checkpoints가 false면 model.pt를 지운다.
    - 최대 VRAM과 시간을 기록한다.
  - **probe**(9, 11 probe, 13~15 probe)
    - 몸통 특징을 캐시해 두고 머리만 학습한다(`HeadOnly`).
    - 관절은 `feature_cache`, 영상은 키(arch + 몸통 지문 + 행 정체)로 `feat_cache/video_*.npy`에 둔다.
  - **영상**
    - `LazyClips`가 클립을 배치마다 읽는다. 반전 행은 좌우를 뒤집고, 모양은 (B,16,3,224,224) uint8이다.
    - 클립 폴더는 읽기만 한다.
    - 영상 소스 행 중 클립 비율이 `min_clip_coverage`보다 낮으면 영상 후보를 건너뛴다. 클립 생성이 덜 끝난 상태에서 일부 데이터로 조용히 학습하는 것을 막기 위해서다.
  - **stage1**
    - 후보 × 설정 × 시드를 돌리고 `stage1_rank.json`을 쓴다.
    - 순위는 val.json만 읽는다. 설정별 시드 평균을 내고, 가장 좋은 설정을 고른다(동점이면 앞 설정).
  - **stage2**
    - `pick_stage2`: 관절 4개(joint·feature·heatmap), 영상 2개, 그리고 둘 다 있을 때만 16번.
    - fold = 소스가 2개 이상인 운동(squat, lunge, pushup, curl)의 소스. 실데이터에서는 ec3d, zenodo, rehab, mendeley, fms, mohamad, physiovision의 7개다.
    - 출력: `loso_test.json`, 영상 소스 fold에서는 관절 후보의 `loso_test_video.json`(클립이 있는 같은 행), `probs_*.npz`.
    - 16번은 저장된 확률을 클립 id로 맞춘 뒤 평균한다. 임계값은 val 공통 행에서 같은 규칙(tune_thresholds)으로 정한다.
    - Mendeley 시점별 점수는 score의 by_view에서 나온다.
    - 요약은 `stage2_summary.json`이다. 규칙 결과도 fold별 재현율·정상 헛경보율로 넣었다.
  - **attn_decision**: 후보 2·4의 grid[0], 첫 시드로 AttentiveSkel 포함/제외를 학습한다. squat·deadlift val AUC 평균이 두 후보 모두에서 포함 쪽이 낮으면 제외한다. 결과는 `attn_decision.json`이다. 1·2단계는 이 파일이 없으면 멈춘다(스모크는 포함으로 본다).
  - **0번 규칙**
    - mendeley·rehab 스쿼트 행만 채점한다(`rule_rows`). 나머지는 "없음"이다.
    - mendeley 포즈 JSON은 로더와 같은 순서로 찾는다.
    - rehab은 `rules_v2.rehab_sets`를 쓰고, node 실행은 run_all의 rules_baseline을 재사용한다.
    - 좌표가 든 input.json은 지운다.
  - **VRAM**: 시작할 때 `run_all.set_vram_cap`(R17)을 건다. OOM이면 `fit_multi_oom`이 후보의 `oom_fallback_batch`로 다시 학습한다.
  - **스모크 메모리**: `--smoke` stage1에서 9·10·11의 모든 설정을 19개 머리로 만들고, 운동마다 한 스텝씩 돌려 최대 메모리를 잰다(`mem_probe_19heads.json`).
  - aux, final, report는 "다음 Task"를 출력하고 종료 코드 2로 끝난다.
- `ml/tests/test_ms_runner.py`: 테스트 17개.

### 고친 파일
- `select_train.fit_multi`: cfg에 `amp`(CUDA에서만 fp16 autocast + GradScaler)와 `grad_accum`(N 배치마다 step, 에폭 끝에 남은 기울기도 반영)을 추가했다. 기본값은 False/1이고, 이때 동작은 이전과 같다.
- `motionbert._joint_mlp(hidden=2048)`, `MotionBertClassifier/AGFormerClassifier(head_hidden=2048)`: 기본값이 그대로라 v2는 바뀌지 않는다.
- `features._predict_model`: 행이 0개면 LightGBM을 부르지 않고 빈 배열을 돌려준다. 이것은 **실제 버그**였다. train에만 있는 운동(bench = AttentiveSkel)은 val 행이 0개라서 실데이터 1단계의 후보 2가 멈췄을 것이다.

## 컨트롤러 결정 반영
1. LOSO 대조: `check_loso_clean`은 train·val·test에 뺀 소스 행이 있으면 ValueError를 낸다. loso_test에 다른 소스가 섞이거나 분할이 final인 사람이 있어도 ValueError다. `prepare_data`가 sources_out일 때마다 부른다.
2. 종류 칸 F1: `kind_f1_fixed`는 양성이 있는데 F1이 None이면 0, 양성이 없으면 None(집계에서 뺀다)으로 둔다. `kind_f1_mean`을 val.json과 채점 파일에 넣었다.
3. 규칙은 비교 기준선으로만 쓴다. 순위와 2단계 고르기에서 빠진다(테스트로 확인).
4. 운동별 번갈아 넣기는 Task 12 그대로다. 다만 **balance_sources: true**(v2처럼 운동 안 소스별 가중치 합을 같게)를 내가 정했다. 우려 2 참고.
5. 메모리: 아래 표. 8GB를 넘는 full 설정은 숨은층을 512로 줄였다(설정 파일에 근거를 적음).
6·7. attn_decision, stage1, stage2 본 실행은 하지 않았다.
8. grid는 후보마다 최대 8개이고 근거를 한 줄씩 달았다. 이 Task에서 커밋했다.
9. 터미널에는 val만 찍는다(테스트로 고정: 출력에 test·final·loso 단어가 없음).

## 테스트 / TDD
- **RED**: 테스트 11개를 먼저 썼다. `run_selection` 모듈이 없어 수집 오류가 났다.
- **GREEN**: 구현 뒤 11개 통과.
- **스모크·측정에서 찾은 버그 2건**
  - (a) features 예측에서 운동 행이 0개 → `test_lgbm_trains_exercise_missing_from_val`로 RED를 확인한 뒤 고쳐 GREEN.
  - (b) 실행기가 행 없는 운동을 예측 → 고친 뒤에 `test_feature_predict_skips_exercise_without_rows`를 추가했다(RED는 확인하지 않음).
- **나중에 더한 테스트**: 클립 부족 건너뛰기(`test_video_waits_for_clips`), LazyClips 모양·반전.
- **테스트 17개**
  - 브리프 6개: grid_max_8, rank_uses_val_only, stage2_picks_4_joint_2_video, loso_excludes_final, done_json_skips, terminal_prints_no_test_scores
  - 결정 1·2: loso_source_absent_from_train_val, kind_f1_none_with_positives_counts_zero
  - 그 밖: fit_multi의 grad_accum·AMP(CPU에서 끔), 규칙 행 범위, dry-run이 데이터를 읽지 않음, 0행 LightGBM, 빈 운동 예측, 클립 부족, LazyClips
- **커밋 전 실행**: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_*.py tests/test_models_v2.py tests/test_train_v2.py tests/test_run_all_v2.py -q` → **303 passed, 1 skipped**

## 스모크 결과 (실데이터, GPU, runs/ms_smoke/)
조건: squat·pushup만, 운동마다 train 256행·평가 128행, 설정 1개, 1 epoch, 시드 0.
- attn_decision 스모크: 끝까지 돌았다(두 후보 결과가 엇갈려 "포함").
- stage1: **0~15번 16개 모두 끝까지 돌았다(skip 없음).** 영상은 지금 있는 mendeley 클립만으로 돌았다.
  - 1 epoch(스모크 크기): 대부분 1~35초. 최대 VRAM: PoseC3D 5.97, MB full 5.01, MB probe 3.72GB.
- stage2 스모크(fold mendeley·rehab): 관절 4개, 영상 2개, 16번, 규칙 모두 돌았다.
  - rehab fold에서는 rehab 클립이 아직 없어 영상의 loso가 비었지만 멈추지 않았다.
  - 처음 실행에서 버그 (b)로 멈췄고, 고친 뒤 이어서 완주했다.
- 영상 full 경로(LazyClips + AMP + grad_accum)는 스모크(probe 설정)가 아니라 아래 시간 측정에서 확인했다.

### 19개 머리 최대 VRAM (상한 6.41GiB, 운동마다 한 스텝)
| 후보/설정 | 배치 | AMP | 머리 숨은층 | 최대 할당 |
|---|---|---|---|---|
| 9 probe | 64 | 아니오 | 2048 | 4.64GB |
| 10 full | 12 | 아니오 | 512 | 5.82~5.86GB |
| 11 probe | 64 | 아니오 | 2048 | 4.29GB |
| 11 full | 8 | 예 | 512 | 5.25GB |

조정 근거(상한 없이 잰 값):
- 10 full: 2048·배치16은 10.13GB, 512·배치16은 7.36GB, 1024·배치16은 8.27GB → 512·배치12(v2 R21과 같음)로 했다.
- 11 full: fp32·512·배치16은 12.63GB, 배치32는 OOM → AMP·배치8로 했다.
- Windows에서는 상한이 없으면 공유 메모리로 넘쳐 매우 느려진다. 그래서 실행기의 R17 상한이 꼭 필요하다.

### 실데이터 1 epoch 시간 (train·val의 1/10로 1 epoch → ×10)
| 후보 | epoch(초) | 비고 |
|---|---|---|
| 1 LR / 2 LGBM | 26 / 29 | 실행 1회 전체(epoch 개념 없음) |
| 3 GRU | 53 | |
| 4 TCN / 5 Transformer | 6 / 6 | |
| 6 ST-GCN / 7 CTR-GCN / 8 EffGCN | 46 / 90 / 25 | |
| 9 MB probe | 267 | 특징 추출(1회, 캐시) 포함. 머리 epoch은 싸다 |
| 10 MB full | 693 | |
| 11 AGF probe / full | 538 / 907 | probe는 추출 포함 |
| 12 PoseC3D | 878 | |
| 13 TSM probe / full | 791 / 733 | 영상 행 약 1.8만(mendeley 클립만) |
| 14 X3D probe / full | 157 / 385 | |
| 15 VideoMAE probe / full | 301 / 721 | |

## 본 실행 예상 시간 (어림, 조기 종료로 평균 epoch을 상한의 약 60%로 가정)
- 1·2: 약 20분
- 3: 약 9h
- 4·5: 각 약 1h
- 6: 약 5h, 7: 약 10h, 8: 약 3h
- 9: 약 1.5h
- 10: 약 17h
- 11: 약 24h
- 12: 약 33h
- 13: 약 15h, 14: 약 8h, 15: 약 15h
- **1단계 합계 약 140~150시간(약 6일)**: 설계 7절의 2~3일을 크게 넘는다.
- 영상은 rehab 클립이 더해지면 약 15% 늘어난다.
- 2단계: 6~7개 후보 × fold 7개(영상은 3개) × 시드 3개. 무거운 후보가 남으면 1단계와 비슷하거나 더 걸린다.
- 줄이는 방법(컨트롤러가 결정할 일): 무거운 후보(10, 11 full, 12, 13~15 full)의 grid를 줄이기, 1단계 무거운 후보만 시드 1개, max_epochs 낮추기. 단, 설정 파일은 커밋한 뒤 실행해야 한다.

## 컨트롤러가 돌릴 명령 (ml 폴더에서, 순서대로)
```
cd C:/Coding/work-out-mate/ml
set PYTHONIOENCODING=utf-8   (bash: export PYTHONIOENCODING=utf-8)
python scripts/run_selection.py --stage attn_decision
python scripts/run_selection.py --stage stage1 --candidates 0,1,2,3,4,5,6,7,8      # 가벼운 후보 먼저
python scripts/run_selection.py --stage stage1 --candidates 9,10,11,12
python scripts/run_selection.py --stage stage1 --candidates 13,14,15               # 클립 생성 완료 뒤(커버리지 95% 미만이면 건너뜀)
python scripts/run_selection.py --stage stage1    # 마지막에 한 번 더: 끝난 것은 건너뛰고 stage1_rank.json을 전체로 다시 씀
python scripts/run_selection.py --stage stage2
```
- `--dry-run`으로 계획만 볼 수 있다.
- 끊기면 같은 명령을 다시 실행하면 된다(done.json).
- stage1_rank.json은 실행할 때마다 지금까지의 val.json 전부로 다시 쓴다.

## 자기 검토 / 우려
1. **시간 초과(위).** 본 실행 전에 grid·시드·epoch를 조정할지 결정이 필요하다.
2. **balance_sources: true는 내가 정했다**(v2 선례: 스쿼트 train의 대부분이 Mendeley). 결정 4는 번갈아 넣기만 말해서, 소스 가중을 원하지 않으면 yaml에서 false로 바꾼 뒤 커밋할 것. AttentiveSkel도 스쿼트 소스 하나로 같은 가중을 받는다.
3. 영상 후보는 지금 mendeley 클립만 있다. 커버리지 검사가 막지만, 컨트롤러는 클립 생성 완료를 확인한 뒤 13~15를 돌릴 것.
4. Transformer 학습에서 "Memory Efficient attention 비결정" 경고가 난다. 같은 시드로 다시 돌려도 결과가 아주 조금 다를 수 있다.
5. 16번은 시드마다 같은 시드끼리 짝지어 평균한다. 행은 클립 id로 맞추고, 관절 val은 영상 클립이 있는 행으로 줄어든다.
6. 2단계 요약은 (운동, fold) 쌍 평균의 시드 평균이다. 부트스트랩 신뢰구간과 처리 시간 동률 규칙(6.6절)은 report 단계(다음 Task) 몫이다.
7. 시간 측정과 스모크가 `ml/data/interim/feat_cache`에 작은 캐시 파일 몇 개를 남겼다(키가 다르므로 본 실행과 충돌하지 않음). 측정 스크립트는 scratchpad에만 있고 커밋하지 않았다.
8. 9·11 probe는 특징 캐시 키가 입력 배열 해시다. AttentiveSkel 제외처럼 train 배열이 바뀌면 다시 계산한다(정상 동작).

---

# 수정 보고 (리뷰 Important 1~3 + Minor, 사용자 결정 "빠른 선별" 2026-11-27) — 커밋 `7a2fcc8`

## 바꾼 것
- **프로필**(`model_selection.yaml`의 `profile: screening|full`, 기본값 screening)
  - yaml 주석에 "빠른 선별(screening) — 사용자 결정 2026-11-27"로 적었다.
  - screening의 공통 규칙:
    - 모든 후보가 설정 1개(`pick`, 후보마다 근거 한 줄)와 시드 [0]을 쓴다.
    - epoch 상한은 학습 방식별로 같다: 처음부터 학습(3~8, 12)과 probe(9, 11)는 20/5, 사전학습·영상 full(10, 13~15)은 8/3.
    - 결과 폴더는 runs/ms이고, 2단계는 관절 3개 + 영상 1개다.
  - pick
    - 1번은 C 0.1(Task 13 그리드 가운데)이고, 나머지는 grid[0]이다.
    - 11번은 probe다(full은 10번이 이미 본다).
    - 13~15번은 full lr 1e-4(grid[1])다. Kinetics 고정 특징은 자세 세부를 담기 어려워 전체 학습이 설계 취지라고 봤다.
  - full: 원래 grid 전부, 시드 3개, 관절 4 + 영상 2, 결과 폴더 runs/ms_full.
  - 결과 폴더 이름 c<번호>는 원래 grid 번호다(`CandidateDef.grid_ids`). 그래서 두 프로필이 섞이지 않는다.
  - 리뷰 Important 3(튜닝 예산 불균등)과 4(PoseC3D만 상한이 낮음)는 이 공통 규칙으로 해소된다.
- **[Important 1] 실행 해시**
  - `run_hash`는 후보, 설정, 실효 학습 설정, AttentiveSkel 결정, balance_sources, 프로필, data_seed, 스모크 여부·행 제한으로 만든다. 이 값을 done.json과 val.json에 쓴다.
  - 이어서 돌릴 때 해시가 다르면 ValueError를 낸다.
  - 순위를 낼 때 다음을 검사한다. 하나라도 어긋나면 ValueError다.
    - val.json의 conf가 지금 설정 표와 같은지
    - val·done 해시가 서로 같은지
    - (cfg를 주면) 지금 설정으로 계산한 해시와 같은지
  - attn_decision은 포함/제외 실행마다 각자의 결정 값으로 해시를 만든다.
- **[Important 2] 완료 검사**
  - 순위에는 done.json(ok)이 있는 실행만 넣는다(val.json만 있는 학습 중 실행은 뺀다).
  - 후보마다 missing과 skipped_runs(이유 포함)를 기록한다. 순위 파일에는 `incomplete`와 `complete`가 들어간다.
  - stage2는 순위를 다시 계산·검증한 뒤 `stage1_complete_check`를 한다. 미완료가 있으면 멈추고, `--allow-incomplete`일 때만 진행하며 그때 `allow_incomplete_used`를 기록한다.
  - skipped(가중치·클립 없음)는 허용하되 `stage2_pick.json`에 명시한다.
- **[Important 3] 클립 커버리지**
  - 소스마다 95% 이상이어야 한다(행이 0개인 소스는 따지지 않는다).
  - 2단계 fold에서는 빠진 소스의 loso 행도 검사한다. 관절 후보의 같은 행 비교(loso_test_video)는 그 fold의 loso 커버리지가 충분할 때만 한다.
- **Minor**
  - 영상 순위 항목에 `comparable_with_joint: false`와 설명을 넣었다.
  - 성공하면 skipped_clips.json과 skipped.json을 지운다.
  - `--runs` 상대 경로를 절대 경로로 바꾼다. 스모크에서 node 규칙 번들 경로가 어긋나는 버그가 나와서 고쳤다.
- **`--dry-run`**: yaml의 `timing.epoch_s`(앞서 잰 실측값)로 1단계 후보별·합계 예상 시간과 2단계 후보별 비용, 가장 비싼/싼 경우를 출력한다. stage1_rank.json이 있으면 실제로 고른 후보 기준으로 낸다.

## 테스트
- 바꾸거나 더한 테스트(테스트 파일 전체 20개)
  - `test_grid_max_8`: screening 기본, 설정 1개, full은 최대 8개·시드 3개·폴더 분리
  - `test_screening_epoch_rule_same_for_same_kind`
  - `test_rank_counts_only_done_and_marks_incomplete`: done.json 없는 실행은 빠지고 미완료로 표시, 완료 검사 ValueError/허용, skipped에 이유
  - `test_rank_rejects_changed_config`: conf 변경·해시 불일치 → ValueError
  - `test_resume_rejects_changed_settings`: balance_sources·attn·epoch·프로필·설정이 바뀌면 ValueError, 같으면 건너뜀
  - `test_clip_coverage_is_per_source`: 전체 97.5%여도 rehab 0%면 멈춤
  - 영상 비교 불가 표시
- TDD 순서는 정직하게 적으면 구현을 먼저 하고 테스트를 뒤에 썼다(RED를 따로 확인하지 않음). 기존 테스트 2개가 바뀐 동작 때문에 실패했고, 이를 새 규칙에 맞게 고쳤다.
- 명령: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_*.py -q` → **236 passed, 1 skipped**

## 짧은 스모크 (새 폴더 runs/ms_smoke2, 후보 0·2·4·14)
- stage1: 규칙, LGBM, TCN, X3D **full**(c1, AMP + grad_accum, LazyClips) 모두 ok. 미완료 12개 후보가 표시됐다.
- stage2를 그냥 돌리면 "1단계가 끝나지 않음"으로 멈춘다(기대대로).
- `--allow-incomplete`로 돌리면 fold mendeley·rehab에서 관절 2개, 영상 1개, 16번, 규칙이 모두 ok였다.
- 같은 명령을 다시 돌리면 해시가 같아 건너뛴다.
- 참고: 옛 `runs/ms_smoke`에는 해시가 없어 새 실행기로 이어 돌릴 수 없다(본 실행 폴더 runs/ms는 비어 있음).

## 예상 시간 (`--dry-run`, screening, 실측 epoch 기반, 보통 = 상한의 70% / 최대 = 상한)
| 단계 | 보통 | 최대 | 비고 |
|---|---|---|---|
| attn_decision | 약 0.1h | | 후보 2·4, 설정 1개 |
| 1단계(15회) | **8.5h** | 12.1h | PoseC3D 3.4h(최대 4.9h)가 가장 크다. 10번·13번·15번 각 1.1h |
| 2단계(관절 3 + 영상 1) | 1.9h(가장 쌈) ~ **33.6h(가장 비쌈)** | 48h | **PoseC3D가 관절 상위 3에 들면 그것만 21.5h**(fold 7개 x 20 epoch). 10번 6.8h, 영상 3~3.1h |
- 1단계는 목표 약 10h 안이다. 다만 영상은 rehab 클립이 더해지면 약 15% 늘고, 최대 쪽으로 가면 12h다.
- 2단계 24h를 넘는 경우는 PoseC3D가 뽑혔을 때뿐이다. 그 경우 컨트롤러가 정할 수 있는 선택지:
  - 2단계에서 PoseC3D의 fold를 줄이기
  - PoseC3D만 epoch 상한을 낮추기
  - 순위 4위로 대체하기
  - 각각 yaml을 바꾸고 커밋해야 한다.

## 컨트롤러 실행 명령 (ml 폴더, `export PYTHONIOENCODING=utf-8`)
```
python scripts/run_selection.py --stage stage1 --dry-run      # 예상 시간 확인
python scripts/run_selection.py --stage attn_decision
python scripts/run_selection.py --stage stage1 --candidates 0,1,2,3,4,5,6,7,8,9,10,11,12
python scripts/run_selection.py --stage stage1 --candidates 13,14,15   # 클립 생성 완료 뒤(소스마다 95% 미만이면 건너뛰고 미완료로 남음)
python scripts/run_selection.py --stage stage1                 # 끝난 것은 건너뛰고 순위 전체를 다시 씀
python scripts/run_selection.py --stage stage1 --dry-run       # 순위 기준 2단계 예상 시간
python scripts/run_selection.py --stage stage2                 # 1단계 미완료면 멈춤
```

---

# 재검토 수정 (Important A·B + Minor) — 커밋 아래 답 참고

## 바꾼 것 (`ml/scripts/run_selection.py`)
- **[A] 클립 부족은 미완료(missing)로 센다.**
  - `_skip_reason`이 (이유, 영구 여부)를 돌려준다.
  - 영구 건너뜀(skipped)은 `skipped_no_weights`와 `skipped_no_dep`뿐이다. 클립 부족(`skipped_clips.json`)과 데이터 없음은 일시적이라 미완료로 세고 이유를 남긴다.
  - 그래서 클립이 덜 만들어진 영상 후보가 있으면 `--allow-incomplete` 없이는 stage2가 멈춘다.
- **[B] 실행 해시에 추가한 것**
  - `split_sha16()`: 고정 분할 파일 `configs/split_ms.json` 내용의 sha256(앞 16자). 파일이 없으면 "missing".
  - 클립 루트의 절대 경로. stage1·stage2에 `clip_root`를 주면 cfg의 `_clip_root`로 들어간다.
- **[Minor] 16번 합치기**
  - done.json에 구성 후보 두 개의 실행 해시(`member_hashes`)를 기록한다.
  - 다시 돌릴 때 지금 구성 후보 해시와 다르면 ValueError를 낸다.

## 테스트
- 새 테스트 2개
  - `test_clip_shortage_is_incomplete_not_skipped`: 클립 부족 후보 → 미완료(이유에 "클립 부족"), `stage1_complete_check`가 ValueError
  - `test_split_file_change_rejects_resume`: 분할 파일 내용을 바꾸거나 클립 루트를 바꾸면 이어서 돌리기를 거부
- RED: 직전 커밋 코드로 돌려 2개 모두 실패를 확인했다. GREEN: 고친 코드로 통과.
- 16번 해시 검사는 따로 테스트를 넣지 않았다(Minor).
- `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_runner.py -q` → **22 passed**
- 주의: 해시 항목이 늘어나 앞서 만든 스모크 폴더(runs/ms_smoke, runs/ms_smoke2)는 이어서 돌릴 수 없다. 본 실행 폴더 runs/ms는 비어 있어 영향이 없다.
