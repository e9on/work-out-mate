### Task 2: anyError 라벨과 v2 분할

**Files:**
- Modify: `ml/wom_ml/sources/__init__.py`(HEAD_LABELS에 각 운동 마지막 칸 `anyError`, `make_labels`가 anyError를 OR로 채움, 새 함수 `binary_labels(exercise, bad: int)`는 종류 칸 -1·anyError만 값), 기존 소스(ec3d, zenodo, own)는 make_labels를 그대로 쓰므로 anyError가 자동으로 채워진다
- Modify: `ml/wom_ml/dataset.py`(새 `split_v2(reps, seed=0)`와 `SPLITS_V2 = ("train","val","test_ec3d","test_own","test_own2","test_mendeley","test_rehab")`. 사람 배정은 7.2절 표대로 하고, 배정 결과는 `ml/data/interim/split_v2.json`에 쓴다. `check_split_v2`는 test 소스 규칙과 사람 겹침을 검사한다. 1차 `split`은 그대로 둔다)
- Modify: `ml/wom_ml/train.py`의 `build_data`에 `version` 인자를 둔다(1이면 지금과 같고, 2면 새 소스와 split_v2)
- Test: `ml/tests/test_dataset_v2.py` + 깨지는 기존 시험 갱신

**Interfaces:**
- Produces:
  - `HEAD_LABELS["squat"] == ["kneeIn","shallow","feetWide","trunkLean","anyError"]`
  - `HEAD_LABELS["lunge"] == ["shallow","kneeOverToe","anyError"]`
  - `HEAD_LABELS["plank"] == ["archedBack","hunchBack","anyError"]`
  - `split_v2(reps, seed) -> dict[str, list[Rep]]`
  - `build_data(data_seed=0, version=2) -> {분할: (X, Y, meta)}`

- [ ] Step 1: 시험을 먼저 쓴다. 시험할 것:
  - make_labels("squat","kneeIn")["anyError"]==1, 칸이 모두 0이면 anyError 0
  - binary_labels("squat",1)는 종류 칸 -1이고 anyError 1
  - 종류 칸 중 하나라도 -1이고 나머지가 0이면 anyError -1(Review Focus 4)
  - split_v2가 사람 겹침 0이고 7.2절 소스·사람 수를 지키는지(Mendeley 17/4/4, REHAB 6/2/2, EC3D 1·2/3/4, Zenodo p03 val)
  - test 분할이 train/val에 섞이지 않는지
- [ ] Step 2: 실패를 확인한다.
- [ ] Step 3: 구현하고 기존 시험을 갱신한다. 칸 수가 바뀌어 깨지는 시험은 이유를 주석으로 적는다. 1차 rules_baseline의 RULE_COLUMNS는 그대로 둔다.
- [ ] Step 4: `cd ml; python -m wom_ml.dataset --summary --version 2`(또는 같은 기능)로 분할별·소스별 반복 수와 라벨 분포를 `ml/runs/v2/dataset_summary.json`에 쓴다.
- [ ] Step 5: 전체 시험을 실행하고 커밋한다.

