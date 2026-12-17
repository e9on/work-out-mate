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

