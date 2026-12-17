# Task 21 보고: 제대로 학습 후보 고르기 → 제대로 학습 → 최종 관문 (설계 6.7 우선)

상태: DONE_WITH_CONCERNS. 구현·테스트·CPU 스모크·커밋은 끝났다. 본 실행은 하지 않았다(2단계가 끝난 뒤 컨트롤러가 돌린다).
커밋: `c2d0a71` (feat/model-selection).
가장 큰 우려는 두 가지다.
- 2단계 상위 3개를 고를 때 관절과 영상의 loso 평균을 한 줄로 섞어 정렬한다(우려 1).
- PoseC3D나 MotionBERT full이 뽑히면 full_train이 며칠 걸린다(예상 시간 참고).

## 구현 (`ml/scripts/run_selection.py`, `ml/wom_ml/candidates.py`, `ml/configs/model_selection.yaml`)

### 1. `--stage full_pick` (설계 6.7 (2))
- `run_full_pick`가 순서대로 한다.
  1. `rank_stage1`로 1단계 순위를 다시 계산한다. val.json과 done.json만 읽고, 지금 screening 설정과 해시를 검사한다.
  2. `stage2_pick.json`을 읽는다.
  3. `stage2_missing`으로 완료를 검사한다.
     - 관절 후보는 모든 fold, 영상 후보는 영상 소스 fold에서 시드마다 done.json(ok)이 있어야 한다.
     - 끝난 실행의 해시가 지금 설정과 다르면 ValueError를 낸다.
  4. `summarize_stage2`로 2단계 파일에서 loso 평균을 다시 계산한다.
  5. `select_full`(순수 함수)로 후보를 고른다.
- 2단계가 미완료면 "2단계가 끝나지 않음" ValueError로 멈춘다. `--allow-incomplete`일 때만 진행하고 `allow_incomplete_used`를 기록한다.
- `select_full` 규칙(값은 yaml `full_pick: {top: 3, gap: 0.05, max_underestimated: 2}`에 등록하고 커밋했다)
  - 2단계 상위 3개: 2단계 후보(관절과 영상, 16번 합치기 제외)를 loso 평균 내림차순으로 정렬한다. 동점이면 번호가 작은 쪽이다.
  - (a) 고른 설정의 best_epoch ≥ 1단계 실효 `max_epochs − patience`(어느 시드든). 특징 모델(1·2)은 epoch 개념이 없어 (a)가 거짓이다.
  - (b) 1단계 val ≥ (상위 3개 가운데 1단계 val이 가장 낮은 값 − 0.05)
  - (c) 상위 3개에 들지 않은 후보 중 (a)와 (b)를 둘 다 만족하는 것을 1단계 val 높은 순으로 최대 2개 고른다. 관절과 영상을 구분하지 않는다.
- 결과는 `runs/ms/full_pick.json`이다.
  - `stage2_top`과 `underestimated`: 각 후보의 `reason`
  - `considered`: 후보 전부의 a·b 판정, cap, best_epochs, 뽑히지 않은 이유(`why_not`)
  - `threshold_b`, `picked`
- 터미널에는 뽑힌 후보 이름과 이유만 찍는다(점수는 찍지 않음).
- 1단계 best_epoch: done.json에 이미 기록되고 있었다(본 실행 폴더에서 03~06 확인, probe는 머리 epoch). 그래서 기록 경로는 따로 추가하지 않았다. `rank_stage1` 설정 항목에 `best_epochs`(시드별)만 더했다.
- 2단계 실행기는 `stage2_pick.json`에 `folds`를 함께 쓰도록 바꿨다. 완료 검사가 이 값을 쓴다.

### 2. yaml `profile: full` (설계 6.7 (3))
- `select`: 후보마다 grid 번호 4개를 고르고 근거를 한 줄씩 달았다. screening이 고른 번호는 꼭 포함한다.
- grid가 4개보다 적은 후보는 끝에 설정을 더했다. 앞 번호는 그대로라서 screening의 설정·폴더 번호·해시가 바뀌지 않는다(테스트로 고정).

| 후보 | 더한 설정 |
|---|---|
| 9 | lr 1e-4 |
| 10 | lr 3e-5, 1e-3(숨은층 512 그대로) |
| 12 | lr 3e-4 + wd 3e-4 |
| 13~15 | full lr 3e-5 |

- seeds [0,1,2]. epoch 공통 규칙은 scratch·probe 60/10, full 25/6이다.
- 8GB 맞춤(10번 512·배치 12, 11번 full AMP·배치 8, 영상 AMP·grad_accum)은 screening과 같다. 테스트에서 같은 설정의 batch·amp·grad_accum·eval_batch가 같은지 검사한다.
- `candidates.apply_profile`/`load_candidates`에 `select`를 추가했다. 모든 후보가 같은 개수여야 하고, 빠진 후보·중복·범위 밖이면 ValueError를 낸다.
- full의 runs_dir는 `runs/ms/full`이다. full_train과 final은 screening 결과 폴더(runs/ms) 아래 `full/`·`final/`에 쓴다.

### 3. `--stage full_train`
- profile full을 강제한다(`load_config(profile="full")`). full_pick.json의 후보만 돌린다.
- 고르기: 1단계와 같은 `run_one`을 쓴다(train으로 학습, val로 조기 종료·임계값, test는 파일에만, `keep_probs=True`).
  - 위치: `runs/ms/full/select/<후보>/c<번호>/seed<k>/`
- `full_rank.json`
  - `rank_stage1`(val만, 해시 검사)로 만든다.
  - 후보마다 `val_ci`(val 주 지표의 사람 단위 부트스트랩 95% 구간)를 붙인다. 구간은 시드마다 `probs_val.npz`로 구한 뒤 평균한다.
- refit(다시 학습): `prepare_refit_data` = `build_data_ms(refit=True)`. train+val+test이고 키는 train만이다. final·본인 녹화가 섞이면 ValueError를 낸다.
  - 고르기가 끝난(complete) 후보만, 시드마다 `refit_one`을 돌린다.
  - epoch: 같은 시드 고르기 실행의 `best_epoch`
  - 임계값: 같은 시드 고르기 실행의 val.json `thresholds`
  - 운동: 임계값이 있는 운동만(refit 데이터에만 있는 운동은 머리를 만들지 않는다)
  - 신경망은 `fit_multi(epochs=정수, allow_test_people=True, val 없음)`를 쓰고, probe는 특징 위에서 머리만 학습한다. 특징 모델은 `fit_feature_model(chosen=..., allow_test_people=True)`를 쓴다.
  - 저장: `runs/ms/full/refit/<후보>/seed<k>/{model.pt 또는 fit.pkl, refit.json, done.json}`
  - 이어하기: refit 해시 = 고르기 실행 해시 + epoch + 임계값 + 시드. 같으면 건너뛰고, 다르면 ValueError를 낸다.
- `--dry-run`은 예상 시간을 출력한다(아래).

### 4. `--stage final`
1. 시작 검사
   - `runs/ms/final/LOCK`이 있으면 ValueError(사람이 지워야 함).
   - full_rank.json이 없으면 멈춘다.
   - 후보마다 full이 complete이고 시드 전부 refit done이어야 한다. 아니면 멈춘다(`--allow-incomplete` 예외). 이 검사에서 멈추면 LOCK을 만들지 않는다.
2. 추천을 채점 전에 정한다
   - `choose_recommendation(full_rank 항목, PC 처리 시간)`을 쓴다.
     - full val 1위와 부트스트랩 구간이 겹치면 동률로 본다.
     - 동률 중 처리 시간(ms_p50)이 가장 짧은 것을 고른다.
     - 동률 후보 중 처리 시간이 없는 것이 있으면 적용하지 못했다고 적고 val 1위를 고른다.
   - 처리 시간은 `runs/ms/aux_eval/<후보>/aux_result.json`에서 읽고, 없으면 "aux 결과 없음"으로 기록한다.
   - 결과를 `recommendation.json`에 쓴다(`decided_before_final_scoring: true`). 이 함수는 final 점수를 받지 않는다.
3. 그다음 LOCK을 쓴다(status started). 이후 채점 중에 실패해도 LOCK은 남는다(한 번만).
4. 채점
   - `final_eval_data` = `build_data_ms(include_final=True)` 중 final·test_own·test_own2만 쓴다. 각 분할의 meta split이 그 이름인지 검사한다.
   - 후보 × 시드마다 refit 모델을 불러(`load_refit_predict`) 채점한다.
     - 분할: `final`, `final_rule_rows`(final 중 규칙과 같은 mendeley·rehab 스쿼트 행), `test_own`, `test_own2`
     - 시드 평균을 낸다: 운동 평균 AUC, 운동별, 소스별, Mendeley 시점별, 종류 칸 F1
     - 영상 모델은 클립 있는 행만 채점하고, own 칸은 `no_video`("영상 없음")로 둔다.
5. 규칙
   - `run_final_rules`: final은 기존 `run_rules_eval`을 쓰고, own·own2는 `rules_v2.own_inputs/own2_inputs`로 node 1회를 돌린다. 좌표 입력과 출력은 지운다.
6. 규칙 비교(스쿼트): `compare_with_rules`는 재현율이 더 높고 정상 헛경보율이 규칙 이하이면 "낫다"로 본다. final_rule_rows, test_own, test_own2 각각 판정한다.
7. 출력
   - `final_summary.json`
   - `<후보>/seed<k>/<분할>.json`
   - `00_rules/`
   - LOCK(status done)
8. S23: `runs/ms/final/s23_latency.json`이 없으면 `{"status": "미측정"}`이다. 측정 코드는 없다(자리만).

## 테스트 / TDD
- 새 파일 `ml/tests/test_ms_final.py`, 테스트 15개
  - 프로필: `test_full_profile_four_configs_three_seeds_common_epochs`, `test_screening_unchanged_by_full_profile`
  - full_pick 기준: `test_full_pick_rule_top3_plus_underestimated`
    - 상위 3, 16번 제외, (a)만·(b)만·특징 모델, 최대 2개, 영상 포함, threshold
  - full_pick 오염: `test_full_pick_reads_no_test_or_final`
    - `_read`를 엿봐서 test.json이나 final 경로를 읽지 않는지 본다.
    - test 점수를 바꿔도 결과가 같은지 본다.
  - `test_full_pick_stops_when_stage2_incomplete`
  - 브리프 3종을 6.7에 맞게 고친 것
    - `test_refit_uses_full_epochs_and_thresholds`: epoch = full best_epoch, 임계값 = full val, val 없음, test 사람 허용, 이어하기와 해시 거부
    - `test_tie_break_by_latency`: full val 구간 겹침 → 처리 시간, 처리 시간 없음 기록, 구간 없음
    - `test_final_lock_prevents_rerun`: 채점 중 실패해도 LOCK이 남고 재실행을 거부한다
  - final이 선택에 안 쓰임: `test_final_scores_not_used_for_selection`
    - final 라벨을 뒤집어도 추천이 같다.
    - st.score가 불리는 시점에 recommendation.json이 이미 있다.
  - 그 밖
    - `test_refit_rejects_final_people`
    - `test_compare_with_rules`
    - `test_full_train_then_final_once`: 가짜 데이터로 GRU와 LR을 끝까지 돌리고, 재실행이 LOCK으로 거부되는지 본다.
    - `test_final_requires_full_train_done`: 시작 전 검사에서 멈추면 LOCK이 없다.
    - `test_video_candidate_has_no_own_video`
    - `test_smoke_cuts_grid_ids_with_grid`
- RED: 14개를 먼저 썼다. 모두 실패했다(`load_config(profile=)` 없음, 함수 없음).
- GREEN: 구현 뒤 14개가 통과했다.
- 스모크에서 찾은 버그 1건
  - 증상: `apply_smoke`가 grid만 자르고 `grid_ids`는 남겨서, full 프로필 스모크에서 IndexError가 났다.
  - 처리: `test_smoke_cuts_grid_ids_with_grid`로 RED를 확인하고 고친 뒤 GREEN을 확인했다.
- 커밋 전 실행: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_*.py -q` → **273 passed, 1 skipped**

## CPU 스모크 (실데이터, `runs/ms_smoke3`, 후보 0·1·4)
- 차례로 돌렸다: stage1 --smoke → stage2 --smoke --allow-incomplete → full_pick --smoke → full_train --smoke → final --smoke. 모두 끝까지 돌았다.
- final에서 실제로 확인한 것
  - final, final_rule_rows, test_own, test_own2 채점
  - Mendeley 시점별 점수
  - 규칙(final 78회, own 44회, own2 20회)과 비교
  - LOCK과 재실행 거부(메시지 확인)
- 주의: 처음 세 단계(stage1·stage2·full_train 스모크)는 `CUDA_VISIBLE_DEVICES=""`가 Windows에서 GPU를 숨기지 못해 GPU에서 돌았다. 행 수 제한, 1 epoch, 몇 초짜리라 본 실행 부담은 무시할 만하다. final 스모크는 `-1`로 CPU에서 돌렸다.
- `runs/ms_smoke3`(D 드라이브)에 LOCK이 남아 있다. 필요 없으면 지워도 된다.

## 파일
- 수정: `ml/scripts/run_selection.py`, `ml/wom_ml/candidates.py`, `ml/configs/model_selection.yaml`
- 새 파일: `ml/tests/test_ms_final.py`

## full 프로필 예상 시간 (`--stage full_train --dry-run`, 2026-11-27)
- 어림 방법
  - 1~9번은 1단계 실측 epoch 시간(done.json의 seconds ÷ epochs_run)을 썼다.
  - 10~15번은 1단계가 아직 돌고 있어 Task 19 yaml timing을 썼다.
  - probe는 머리 epoch 10초 + 특징 추출 1회로 셈했다.
  - 보통 = 상한의 70%. 다시 학습 = 시드 3 × (보통 epoch − patience) × 행 비율 100/70.

| 후보 | 고르기(보통/최대) | 다시 학습 |
|---|---|---|
| 1·2 특징 | ~0h | ~0h |
| 3 GRU / 4 TCN / 5 Transformer | 0.3 / 0.3 / 0.5h (최대 0.5~0.8h) | 0.1h |
| 6 ST-GCN | 5.8h (8.3h) | 1.6h |
| 7 CTR-GCN | 12.3h (17.6h) | 3.4h |
| 8 EffGCN | 2.1h (3.0h) | 0.6h |
| 9 MB probe | 1.5h (2.1h) | 0.4h |
| 10 MB full | 40.4h (57.8h) | 9.5h |
| 11 AGFormer(probe 2 + full 2) | 27.3h (38.9h) | 6.4h |
| **12 PoseC3D** | **122.9h (175.6h)** | **33.4h** |
| 13 TSM | 32.6h (46.5h) | 7.6h |
| 14 X3D | 17.2h (24.6h) | 4.0h |
| 15 VideoMAE | 32.0h (45.6h) | 7.5h |

- 후보 5개 조합별
  - 가벼운 관절만: 수 시간~하루
  - 가벼운 관절 3 + 10·13: 약 4~5일
  - **PoseC3D가 들어가면 그것만 약 6.5일(최대 8.7일)**
- final 단계는 채점만 해서 1시간 안쪽으로 본다(probe·영상 특징 추출 포함).
- PoseC3D가 뽑힐 때 컨트롤러가 정할 수 있는 선택지(각각 yaml을 고쳐 커밋해야 한다)
  - PoseC3D만 설정 수나 상한을 줄인다. 단, 6.7의 "같은 개수·공통 규칙"과 충돌한다.
  - full 시드를 1개로 줄인다.
  - 후보에서 뺀다.

## 자기 검토
- 오염
  - full_pick은 1단계 val·done과 2단계 loso만 읽는다(테스트로 고정).
  - full_train은 train·val로만 고르고, refit은 train+val+test만 쓴다(final 사람이 있으면 ValueError, fit_multi 오염 검사도 함께 막는다).
  - final은 추천을 파일로 고정한 뒤에만 채점하고, LOCK으로 한 번만 채점한다.
- 해시와 이어하기
  - 고르기는 1단계와 같은 `run_hash`를 쓴다(profile full이 들어가 screening과 섞이지 않는다).
  - refit은 고르기 해시·epoch·임계값으로 해시를 만든다.
  - full_pick과 2단계 완료 검사도 해시를 확인한다.
- screening 본 실행 영향
  - yaml에서 grid 끝에만 설정을 더했다. 그래서 screening의 설정 번호·conf·학습값·해시가 같다(테스트로 확인).
  - 1단계 이어 돌리기와 2단계에 영향이 없다.
  - `stage1_rank.json`에는 `best_epochs` 필드가 더 붙는다.

## 우려
1. **2단계 상위 3개의 정렬 키**
   - 지금은 각 후보의 `loso.mean`으로 관절과 영상을 한 줄에 섞어 정렬한다.
   - 영상 후보의 loso는 클립이 있는 행이고 영상 fold 3개뿐이다. 관절은 fold 7개, 전체 행이다. 그래서 값을 직접 비교할 수 없다.
   - 대안: 관절은 관절끼리, 영상은 영상의 `loso_video_subset`과 비교하기 등. 대안을 쓰면 규칙을 다시 등록해야 하니, 2단계 결과가 나오기 전에 컨트롤러가 확정해 주면 좋겠다.
2. 16번(합치기)은 제대로 학습 후보에서 뺐다. 따로 학습하는 모델이 아니라서다. final에서도 빠진다.
3. 추천의 비교 범위: full val 비교도 영상 후보와 관절 후보가 서로 다른 행이다. 추천 파일에 `video_note`로 표시만 했다.
4. 처리 시간: aux 결과는 screening 설정 모델의 측정값이다. full에서 고른 설정(예: hidden 256)과 크기가 다를 수 있다. aux 결과가 없으면 동률 규칙을 적용하지 못하고 val 1위로 간다.
5. 다시 학습 방식
   - epoch는 같은 시드의 best_epoch를 그대로 쓴다. 데이터가 약 1.43배인데 epoch 수를 늘리거나 줄이지 않는다(설계대로).
   - 임계값은 고르기 모델의 val 값을 refit 모델에 그대로 쓴다(설계 6.5대로). 보정이 조금 어긋날 수 있다.
6. LOCK은 채점 시작 전에 쓴다. 그래서 코드 오류로 중간에 멈춰도 사람이 지워야 다시 돌릴 수 있다. 스모크로 실데이터 경로를 미리 확인했다.
7. 2단계 코드 변경
   - 2단계는 `stage2_pick.json`에 folds를 쓰도록 바뀌었다.
   - 이 커밋 전 코드로 2단계를 이미 시작했다면, 같은 명령으로 2단계를 한 번 더 돌려야 folds가 기록된다(끝난 실행은 건너뛴다).
8. (a)는 "어느 시드든"으로 판정한다. screening은 시드가 1개라 모호하지 않다.
9. 규칙의 본인 녹화 반복 집합(rules_v2 입력)은 모델이 채점한 반복보다 조금 많을 수 있다(v2와 같은 한계).
10. 테스트 작성 중에 확인용으로 본 실행 폴더의 1단계 done.json 몇 개(03~06의 val_score·best_epoch)를 읽었다. 선택 규칙은 그 전에 설계 6.7과 브리프로 고정돼 있었고, 값은 바꾸지 않았다.

## 컨트롤러 실행 명령 (ml 폴더, `export PYTHONIOENCODING=utf-8`)
```
# 2단계가 끝난 뒤
python scripts/run_selection.py --stage full_pick                 # 2단계 미완료면 멈춤(필요하면 --allow-incomplete)
python scripts/run_selection.py --stage full_train --dry-run      # full_pick 후보 기준 예상 시간
python scripts/run_selection.py --stage full_train                # 끊기면 같은 명령(done.json으로 이어서)
python scripts/run_selection.py --stage aux                       # (선택) 처리 시간이 동률 규칙에 쓰인다 — final 전에
python scripts/run_selection.py --stage final                     # 한 번만. runs/ms/final/LOCK이 생긴다
# S23 처리 시간: 폰 연결 뒤 runs/ms/final/s23_latency.json을 따로 채운다(이 Task 범위 밖)
```

---

# 수정 보고: 우려 1 결정 반영(설계 6.7 보충 5cd226c) — 커밋 아래 답 참고

## 바꾼 것 (`ml/scripts/run_selection.py`)
- **2단계 요약에 공통 행 fold 평균을 기록한다** (`summarize_stage2(..., families)`, `_common_rows`)
  - 후보마다 `common_rows = {by_fold: {fold: {mean, by_seed}}, folds, mean, source}`를 쓴다.
  - 값은 fold별 주 지표(운동 평균 anyError AUC, `mean_any_auc`)의 시드 평균이다.
  - 읽는 파일: 관절은 `loso_test_video.json`(클립 있는 같은 행), 영상과 16번은 `loso_test.json`(이미 클립 행)이다.
  - 요약은 파일에서 다시 계산한다. 그래서 이미 끝난 2단계도 `--stage stage2`를 다시 돌리면 끝난 실행은 건너뛰고 요약만 새로 쓴다.
  - full_pick도 실행할 때마다 파일에서 직접 다시 계산하므로, 요약 파일이 옛 형식이어도 상관없다.
- **full_pick의 2단계 상위 3개** (`stage2_top_order`, 16번 제외)
  - 공통 행 fold = 2단계 fold 중 영상 소스(VIDEO_TRAIN_SOURCES)다.
  - 모든 2단계 후보가 그 fold 전부에 공통 행 값을 가지면 → `common_rows`: 공통 행 fold 평균으로 관절과 영상을 함께 정렬한다.
  - 하나라도 없으면 → `fallback_joint2_video1`: 관절 상위 2개 + 영상 상위 1개를 고른다. 각 묶음 안에서는 자기 loso 평균으로 정렬한다.
  - 2단계에 영상 후보가 없으면 → `joint_only`: 관절끼리 자기 loso 평균으로 정렬한다. 공통 행 비교가 필요 없는 경우라서, 설계에 없는 이 분기를 내가 더했다.
- `full_pick.json`에 기록하는 것
  - `stage2_rule`, `stage2_rule_note`: 쓰인 규칙과 그 설명
  - `stage2_values`: 후보별 근거 값(family, loso_mean, common_rows_mean, fold별 값)
  - `common_rows_folds`, `common_rows_missing`
  - 각 상위 후보의 `reason`과 `common_rows_mean`

## 테스트
- RED: 아래 4개를 먼저 썼다(기존 1개 수정 + 새 3개). 4개 모두 실패하는 것을 확인했다.
  - `test_full_pick_rule_top3_plus_underestimated`: 공통 행 값을 넣고 규칙이 common_rows인지 확인
  - `test_stage2_top_common_rows_mixes_joint_and_video`: 자기 loso는 낮지만 공통 행이 높은 영상 후보가 1위로 들어감
  - `test_stage2_top_fallback_when_common_rows_missing`: 한 후보의 rehab fold가 빠지면 대체 규칙(관절 2 + 영상 1)
  - `test_summarize_stage2_records_common_row_fold_means`: 관절은 loso_test_video, 영상은 loso_test에서 읽고, 영상 없는 fold는 빠짐
- GREEN: 구현 뒤 통과.
- 실행: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_final.py tests/test_ms_runner.py -q` → **40 passed**
- 스모크 폴더(runs/ms_smoke3, 영상 후보 없음)에서 full_pick을 다시 돌렸다. 결과는 `joint_only`이고 후보는 [1, 4]다. GPU를 숨기고(`CUDA_VISIBLE_DEVICES=-1`) 파일만 읽었다.

## 남은 주의
- 관절 후보의 `loso_test_video.json`은 그 fold의 loso 행 클립 커버리지가 95% 이상일 때만 생긴다.
- 그래서 클립이 덜 만들어진 fold가 있으면 공통 행 값이 비고, 대체 규칙으로 간다. 어느 규칙이 쓰였는지는 `full_pick.json`에 남는다.

---

# 수정 보고: Task 21 리뷰(Critical 1, Important 2, Minor 4) — 한 번뿐인 최종 관문 보호

## 바꾼 것 (`ml/scripts/run_selection.py`, `ml/configs/model_selection.yaml` 주석)
- **[Critical] `full_train --candidates`는 학습 범위만 정한다**
  - 고르기 학습과 다시 학습은 `--candidates` 후보만 한다.
  - 순위와 `picked`는 언제나 full_pick.json 전체 후보로 계산한다. 이번에 돌리지 않은 후보는 `incomplete`로 남는다.
  - full_rank.json에 `trained_this_run`, `attn_include`, `clip_root`를 함께 기록한다.
  - final은 full_rank의 picked를 믿지 않고 **full_pick.json의 picked**와 대조한다.
    - 끝나지 않은 후보가 하나라도 있으면 LOCK을 만들기 전에 멈춘다.
    - full_rank에 full_pick에 없는 후보가 있어도 멈춘다.
- **[Important 1] final에서 `--allow-incomplete`를 거부한다.** 메시지는 "최종 관문은 모든 후보가 끝난 뒤 한 번만 채점한다"이다. 미완료 후보가 있어도 같은 문구로 멈춘다.
- **[Important 2] `final --smoke`는 실데이터 final과 본인 녹화를 요청하지 않는다**
  - `final_eval_data`: 스모크면 `build_data_ms(include_final=False)`를 쓰고, "final" 자리에 test 분할을 넣고, 본인 녹화는 None으로 둔다.
  - 규칙: 본인 녹화 분할이 None이면 본인 녹화 입력(rules_v2.own_inputs)을 읽지 않는다.
  - 결과 표시
    - 후보의 own 칸: `status: skipped`("스모크: 본인 녹화는 채점하지 않음")
    - final_summary.json: `smoke: true`, note "smoke: final 아님"
    - recommendation.json에도 `smoke`, LOCK note에도 "final 아님"을 적는다.
- **[Minor] (b) 경계를 설계 문구에 맞췄다**
  - 설계 "0.05 이상 낮지 않다" = 차이 < 0.05(엄격). 정확히 0.05 낮으면 제외한다. 부동소수 오차를 감안해 `차이 < gap − 1e-9`로 판정한다.
  - yaml 주석도 설계 문구로 바꿨다.
- **[Minor] final의 다시 학습 결과 대조**
  - 각 refit.json의 `conf`와 `select_run_hash`를 지금 full_rank의 설정과 설정 해시(full_rank의 attn_include 사용)와 대조한다.
  - full_rank 설정이 지금 설정 표에 없거나, AttentiveSkel 결정이 full_train 때와 다르면 LOCK 전에 멈춘다.
- **[Minor] final은 기본 결과 폴더(runs/ms)에서만 돈다.** `--runs`가 다르면 데이터를 읽기 전에 main에서 거부한다(스모크 제외).
- **[Minor] full_train에서 영상 후보의 val 클립 데이터가 없을 때**
  - 이전: TypeError로 멈췄다.
  - 지금: 클립을 다시 확인해 만들고, 부족하면 그 후보를 미완료(`complete: false`, 이유 기록)로 둔다. 다시 학습도, final도 하지 않는다.

## 테스트 (`ml/tests/test_ms_final.py`, 6개 추가)
- RED: 6개를 먼저 썼다. 모두 실패했다.
- 추가한 테스트
  - `test_full_train_candidates_subset_keeps_full_picked`: picked가 전체 후보로 남고, 미완료면 final이 멈춘다. 옛 형식 full_rank(picked 일부)여도 멈추고 LOCK이 없다.
  - `test_final_rejects_allow_incomplete`
  - `test_final_rejects_refit_hash_or_conf_mismatch`: 해시, 설정, AttentiveSkel 결정이 다를 때
  - `test_smoke_final_does_not_request_final_split`: build_data_ms에 include_final=False로 요청한다. 끝까지 돌려 "final 아님"과 own skipped를 확인한다.
  - `test_final_rejects_non_default_runs`
  - `test_full_pick_b_boundary_exact_gap_excluded`: 차이가 정확히 0.05면 제외, 0.0499면 포함
- 테스트를 넣지 않은 것: 영상 vdata 경계(Minor)
- GREEN: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_final.py tests/test_ms_runner.py -q` → **46 passed**
- 실데이터 실행은 하지 않았다(final·스모크 모두). 가짜 데이터, CPU, tmp 경로만 썼다. `runs/ms_smoke3/final`은 읽지 않았다.
