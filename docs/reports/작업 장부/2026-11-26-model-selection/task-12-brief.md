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

