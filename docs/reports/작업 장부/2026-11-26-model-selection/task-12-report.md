# Task 12 보고: 공통 학습·평가 (`select_train.py`)

상태: 완료. 커밋 `edfe435` (브랜치 feat/model-selection).

## 구현
- **새 파일** `ml/wom_ml/select_train.py`, **테스트** `ml/tests/test_ms_select_train.py`(18개).
- **고친 파일** `ml/wom_ml/train.py`: `tune_thresholds`에 `guard=None` 키워드만 추가했다. None이면 예전처럼 `assert_not_test`(v2)를 쓴다. 왜 필요했나: v2 검사는 `split_v2.json`의 Mendeley·REHAB test 사람을 막는데, 모델 선정 분할에서는 그 사람들이 train·val에 있을 수 있다. 그래서 v2 검사를 그대로 쓰면 오탐이 난다. v2 동작은 바뀌지 않았고 v2 테스트도 통과한다.

### fit_multi
- **배치 넣는 순서:** 에폭마다 운동별로 행을 섞는다(torch Generator, 시드 고정). 그다음 라운드마다 아직 배치가 남은 운동들의 순서를 `np.random.default_rng(seed)`로 섞고, 운동마다 배치를 하나씩 넣는다. 데이터가 많은 운동은 남은 라운드에서 혼자 계속 돈다. 그래서 모든 운동이 매 에폭 자기 행을 정확히 한 번씩 쓴다. 작은 운동을 늘려 뽑지는 않는다.
- **손실:** `train._masked_bce`를 쓴다. `pos_weight="auto"`면 운동마다 train에서 따로 구한다. `sample_weight`는 train 행 길이인지 확인한다. `balance_source_weights_multi`는 운동별로 v2 `balance_source_weights`를 구해 더하는 도우미다.
- **val 점수:** 운동마다 채점 가능한 행(`scorable` 키가 없으면 True로 본다)으로 anyError AUC를 구하고, 운동 평균을 낸다(운동마다 같은 가중치, `mean_over_exercises`). 평균에서 뺀 운동은 `val_excluded`에 `{운동: "one_class"|"no_rows"}`로 남는다. 시작할 때 val 라벨을 미리 보고, 평균에 넣을 운동이 하나도 없으면 ValueError를 낸다.
- **조기 종료:** min_delta·patience는 v2와 같다. 가장 좋은 상태를 깊은 복사로 저장해 두고, 끝날 때 다시 불러온다.
- **임계값:** 고른 가중치로 val 확률을 다시 낸다. 운동마다 채점 가능한 행으로 `tr.tune_thresholds(..., guard=assert_not_eval_ms)`를 부른다. anyError는 소스 균형 Youden, 종류 칸은 F1이다. 실제로 쓴 규칙은 `threshold_rule`에 남는다. 그 운동의 val 행이 없으면 0.5로 둔다.
- **val 없이 학습:** `cfg["epochs"]`(정수)를 주면 val 없이 그 epoch 수만큼 학습한다. 최종 관문 재학습용이고, `thresholds`는 None이다(1단계 값을 쓴다). val도 epochs도 없으면 ValueError.
- **오염 검사(`assert_not_eval_ms`):** own·own2, EC3D 피험자 4, meta split이 final·test*인 행은 언제나 막는다. 고정 분할 파일(기본 `paths.SPLIT_MS_JSON`)이 있으면 그 파일의 final·test_own·test_own2 사람도 막고, test 사람은 `allow_test_people=False`일 때 막는다(refit에서는 True로 둔다). 파일이 없으면 소스 규칙만 적용하고, 결과의 `guard`에 `"source_rules_only"`로 남긴다.
- **OOM(`fit_multi_oom`):** OOM이 나면 모델을 새로 만들어 `fallback_batch`로 처음부터 다시 학습한다(v2 run_all과 같은 방식). VRAM 상한(R17)은 실행 스크립트 몫이다(`scripts/run_all.set_vram_cap` 재사용 예정).

### score
- **입력:** 모델(배치마다 장치로 옮겨 예측) 또는 `{운동: 확률}`을 받는다. 확률은 분할 전체 (N, 칸) 모양이나 그 운동 행 (n_ex, 칸) 모양 둘 다 된다. 그 운동 행 모양이면 분할 순서대로이고 채점 불가 행도 들어 있어야 한다. 행 수가 둘 다 아니면 ValueError.
- **채점 불가 행:** 빼고 채점하며, 뺀 개수를 `n_unscorable_dropped`에 남긴다.
- **운동별로 내는 값:**
  - `n`, `n_pos`, `n_neg`, `any_auc`, `recall`, `normal_false_alarm_rate`(그 집합의 정상 중 오류로 판정한 비율), `any_error`(metrics.any_error 전체)
  - `kind_f1`, `per_error`(종류 칸만)
  - `by_source`: 소스마다 `person_split` 표시가 붙고, mohamad·physiovision은 False
  - `by_view`: "소스/view 또는 orientation", `by_yaw`: "소스/yaw"
- **플랭크 시퀀스(seq_id가 있는 행):**
  - 행을 (seq_id, yaw, flip)으로 묶고 `win` 시작 순서로 정렬한다.
  - 시퀀스 판정은 다수결이다. 표가 같으면 조각 확률 평균이 임계값 이상인지로 정한다.
  - 시퀀스 AUC는 조각 확률 평균으로 낸다.
  - 바뀜 수는 `flips_total`, `flips_mean`, `sequences_with_flip`으로 낸다.
  - 한 시퀀스 안 라벨이 서로 다르면 ValueError.
- **전체:** `mean_any_auc`(운동 평균), `mean_over`, `excluded_from_mean`.

### 부트스트랩
- **`bootstrap_ci`:** 사람(그룹 키)을 복원 추출하고, 뽑힌 사람의 행을 뽑힌 횟수만큼 모두 넣는다. AUC를 못 내는 표본은 버리고, 백분위 2.5·97.5%를 낸다. AUC는 순위 기반 `_auc_fast`(동점은 반씩, metrics.auc와 같은 값)를 쓴다.
- **`bootstrap_mean_auc_ci`:** 주 지표(운동 평균 AUC)용이다. 사람을 운동을 가로질러 한 번에 뽑는다(Mendeley는 같은 사람이 여러 운동을 찍었기 때문).

## 테스트 · TDD
- **RED:** 모듈이 없는 상태에서 수집 오류를 확인했다.
- **GREEN:** 18개 통과.
- **변이 검사:** 테스트가 실제로 잡는지 보려고 일부러 틀린 코드를 넣어 봤다.
  - ① 채점 불가 행 필터를 끄면 → `test_unscorable_rows_ignored`, `test_fit_multi_selects_by_equal_weight_mean`이 실패한다.
  - ② val 평균을 행 가중으로 바꾸면 → `test_fit_multi_selects_by_equal_weight_mean`이 실패한다.
- **회귀:** `pytest tests/test_ms_*.py tests/test_train_v2.py tests/test_metrics.py` → 175 passed, 1 skipped.
- **테스트 목록:**
  - 브리프 5개: 운동 평균 같은 가중치, 채점 불가 제외, 플랭크 다수결([1,1,0]→1, 바뀜 1), 정상 헛경보율, 부트스트랩 구간이 점추정을 포함
  - 결정마다 추가한 것: 빠른 AUC = metrics.auc, 사람 단위 재표본(사람별 행 복제에도 같은 구간), 운동 평균 부트스트랩, 모델 경로 = 확률 경로(시점·소스·사람 분리 표시·종류 F1 포함), 확률 정렬 검사, 미니배치 번갈아 넣기와 시드 섞기, 운동 평균 기준 epoch 선택(행 가중이면 다른 epoch를 고름) + 한 클래스 운동 제외 기록 + 채점 불가 val 행 제외, Youden 임계값이 tune_thresholds와 같은지, val/epochs 필수, sample_weight 길이, 오염 검사(final·test·allow_test·own·EC3D 4), OOM 재시도

## 공개 함수 시그니처 (다음 Task가 그대로 쓴다)
```python
DEFAULT_CFG_MS: dict  # device, batch_size=64, eval_batch_size=256, lr, weight_decay, max_epochs=100, patience=15,
                      # min_delta, pos_weight="auto", param_groups, exercises=None, epochs=None,
                      # split_json=None, allow_test_people=False
fit_multi(model, data: dict, cfg: dict, seed: int, out_dir, sample_weight=None) -> dict
#   반환 키: exercises, epochs_run, best_epoch, stopped_by, val_score, val_by_exercise, val_excluded,
#           thresholds({운동: {칸: 값}} | None), threshold_rule, history, n_train, batch_size, seconds, guard, sample_weight
fit_multi_oom(make_model, data, cfg, seed, out_dir, sample_weight=None, fallback_batch=None) -> (model, info)  # info["oom_retries"]
score(model_or_probs, split, thresholds: dict, cfg: dict | None = None) -> dict
bootstrap_ci(y, p, groups, n=1000, seed=0, alpha=0.05) -> tuple[float | None, float | None]
bootstrap_mean_auc_ci(per_exercise: {운동: (y, p, groups)}, n=1000, seed=0, alpha=0.05) -> tuple
person_groups(meta) -> list[tuple[str, str]]
assert_not_eval_ms(meta, name, split_json=None, allow_test=False) -> str  # "people" | "source_rules_only"
predict_rows(model, X, rows, ex, device, batch_size=256) -> np.ndarray
mean_over_exercises(vals: dict) -> (mean | None, used, dropped)
sequence_votes(pred, prob, th) -> (vote, flips)
balance_source_weights_multi(split, exercises) -> np.ndarray
# train.py: tune_thresholds(y, prob, names, meta, any_rule="youden", guard=None)
```

## 자기 검토 · 우려
1. **`configs/split_ms.json`이 아직 없다.** 그래서 지금은 오염 검사가 소스 규칙(own·own2·EC3D 4)만 적용한다. 실제 학습 전에 `data_ms --summary --freeze`로 고정 파일을 만들어야 final·test 사람까지 막힌다. 결과의 `guard` 값으로 확인할 수 있다.
2. **플랭크 시퀀스를 (seq_id, yaw, flip)으로 묶었다.** EC3D 5방향은 각각 다른 시퀀스로 센다. 방향을 합쳐 한 시퀀스로 보려면 바꿔야 한다. 표가 같을 때 평균 확률로 정하는 규칙도 내가 정했다.
3. **번갈아 넣기는 늘려 뽑기를 하지 않는다.** 작은 운동은 앞 라운드에서 다 쓰고 끝나서, 에폭 후반은 큰 운동만 돈다. 운동별 손실 기여는 데이터 양에 비례한다. 같게 하려면 cfg 옵션을 따로 추가해야 한다.
4. **임계값 운동:** val에 행은 있지만 한 클래스뿐인 운동은 tune_thresholds 규칙대로 그 칸을 0.5로 둔다(`fixed_0.5_one_class`로 기록).
5. **장치 이동:** 학습 데이터는 배치마다 GPU로 옮긴다(v2는 전체를 GPU에 올렸다). 메모리는 아끼지만 조금 느릴 수 있다. 실제 장시간 학습은 돌리지 않았다.
6. **부트스트랩 속도:** 표본마다 rankdata로 AUC를 계산한다. 행이 수만 개면 n=1000에 수십 초쯤 걸릴 수 있다.

---

## 리뷰 수정 (Important 2건 + Minor 3건)

### 바꾼 것
- **[Important 1] 오염 검사를 fail-closed로**(`assert_not_eval_ms(meta, name, split_json=None, allow_test=False, allow_unfrozen=False)`):
  - 사람 단위 근거가 셋 중 하나 꼭 있어야 하고, 아무것도 없으면 ValueError다.
    - `"people"`: 고정 분할 파일, 또는 분할 정보를 dict로 직접 받은 경우(`split_json`에 경로, 분할 JSON dict, assign dict 중 무엇이든 넘길 수 있다).
    - `"meta_split"`: 파일이 없어도 **모든 행**에 `meta["split"]`이 있으면 그것으로 검사한다.
    - `"unfrozen_source_rules_only"`: `cfg["allow_unfrozen_split"]=True`일 때만 허용하는 소스 규칙만의 검사(테스트·스모크 전용).
  - 어떤 방식으로 검사했는지는 결과의 `guard`에 남는다.
  - **data_ms 변경:** `build_data_ms`가 meta에 `split`(그 사람의 원래 분할 이름)을 넣는다. refit이나 loso로 다른 키에 옮겨져도 원래 이름이 남는다. `split`은 `RESERVED_META`에 추가해서 로더의 Rep.meta가 이 값을 덮어쓰지 못하게 했다. 이 키 덕분에 고정 파일이 없어도 build_data_ms 출력은 사람 단위로 검사된다. 사람 단위 검사가 실제로 동작하는 경로가 생긴 것이다.
  - 판단 근거: 지시는 "파일이 없으면 ValueError"였다. 다만 meta split은 build_data_ms가 실제로 쓴 분할이라 근거로 충분하다고 봤다. 그래서 meta split이 있을 때는 허용했다. 일부 행에만 split이 있으면 ValueError다.
- **[Important 2]** `allow_test_people=True`면 `cfg["epochs"]`가 정수여야 하고 val이 없어야 한다. 어기면 ValueError. val 검사와 임계값 검사(`_guard`)는 언제나 `allow_test=False`로 돈다.
- **[Minor a]** `cfg["epochs"]`와 val을 함께 주면 ValueError를 낸다(말없이 무시하지 않음).
- **[Minor b]** `score`에서 채점 가능한 행이 0개인 운동은 `excluded_from_mean`에 `"no_rows"`로 남긴다. `"one_class"`와는 구분된다. 모델 경로와 확률 경로 모두 같다.
- **[Minor c]** 플랭크 결과에 `sequence_seq_id`를 추가했다. seq_id 단위로, 방향·반전의 모든 조각을 합쳐 다수결한다. 동수면 평균 확률로 정한다. 시간순이 하나로 정해지지 않으므로 바뀜 수는 None이다. 기존 `sequence`(seq_id/yaw/flip 단위)에도 `unit` 키를 추가했다.

### 테스트(추가 9개)
- select_train(7개):
  - `test_guard_fail_closed_without_split_info`: 근거 없음은 오류, unfrozen 옵션, meta_split, 일부 행만 split이면 오류, dict 직접 전달
  - `test_fit_multi_fail_closed_and_records_guard`
  - `test_allow_test_people_requires_fixed_epochs_no_val`
  - `test_val_always_blocks_test_people`
  - `test_epochs_with_val_rejected`
  - `test_score_records_no_rows_exercise`
  - `test_plank_seq_id_level_merges_views`
- data_ms(2개):
  - `test_meta_split_records_origin_split`: refit·loso 원래 이름, 예약 키
  - `test_build_data_ms_output_passes_select_train_guard`
- 기존 select_train 테스트는 가짜 meta에 split이 없어서 `_cfg`에 `allow_unfrozen_split=True`를 넣었다.

### 명령 · 출력
```
cd ml && python -m pytest tests/test_ms_select_train.py tests/test_ms_data.py tests/test_train_v2.py -q
79 passed, 10 warnings in 34.49s
cd ml && python -m pytest tests/test_ms_*.py tests/test_train_v2.py tests/test_metrics.py -q
184 passed, 1 skipped, 10 warnings in 44.43s
```
경고는 기존 test_ms_data의 "고정 분할 파일 없음" UserWarning이다.

### 시그니처 변경
- `assert_not_eval_ms(meta, name, split_json=None, allow_test=False, allow_unfrozen=False) -> "people" | "meta_split" | "unfrozen_source_rules_only"`
- `DEFAULT_CFG_MS`에 `allow_unfrozen_split=False`를 추가했다. `split_json`은 경로나 dict를 받는다.
- `score` 결과: `excluded_from_mean` 값이 `"one_class" | "no_rows"`이고, 플랭크에 `sequence_seq_id`가 생겼다.
