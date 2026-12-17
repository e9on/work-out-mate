# Task 9 보고: 분할(final 먼저)

- 상태: DONE_WITH_CONCERNS (우려는 아래, 막는 문제는 없음)
- 커밋: `5be76e4` feat(ml): 모델 선정 분할 split_ms(final 먼저, 사람 단위, 조건 탐색)

## 구현
- 새 파일 `ml/wom_ml/split_ms.py`
  - `SPLITS_MS = ("train", "val", "test", "final", "test_own", "test_own2")`
  - `split_ms(reps, seed=0, save_to=paths.DATA_INTERIM / "split_ms.json")`: 기본 경로는 시그니처에만 있고, 이번 Task에서는 실제로 쓰지 않았다(테스트는 tmp 경로나 None)
  - `check_split_ms(sp)`: 위반하면 ValueError
  - 보조: `is_scorable(r)`(train_only가 아니고, synthetic 키가 있으면 그 값이 False), `is_train_only(r)`
- v2 함수(`split_v2` 등)는 건드리지 않았다.

## 배정 알고리즘
1. 사람 = (source, subject). 모든 배정은 사람 단위이고, 반복은 그 사람의 분할을 따라간다.
2. own → test_own, own2 → test_own2.
3. train_only 반복이 하나라도 있는 사람은 통째로 train으로 고정한다(attentiveskel 전체).
4. EC3D는 고정: 4 → final, 3 → val, 1·2 → train. 모르는 피험자면 ValueError. 조건 탐색은 하지 않지만, 피험자 4의 조건 충족 여부는 `unmet`에 기록한다.
5. 그 밖의 소스는 소스마다 따로 처리한다(zenodo, mendeley, rehab, fms, mydeadlift, mohamad, physiovision, 그리고 앞으로 생길 소스).
   - final 후보 = 채점 가능한 반복이 있는 사람. n_final = max(1, round(0.15 × 후보 수)), 반올림은 0.5 올림. mydeadlift만 1명.
   - 조건(채점 가능한 반복만 센다): 운동마다 그 소스에 anyError 0과 1이 둘 다 있으면 final에도 둘 다 있어야 한다(`ex/normal`, `ex/error`). 종류 칸은 그 소스에 양성이 있을 때만 final에 양성 1개 이상(`ex/kind`)을 요구한다.
   - 시도: 시드 seed, seed+1, …, seed+199. 매 시도에서 `default_rng(s)`로 후보를 섞어 앞 n_final명을 final로 두고, 같은 rng로 나머지(채점 불가 사람 포함)를 섞는다. 빠진 조건이 0이면 바로 멈춘다. 끝내 0이 안 되면 빠진 조건이 가장 적은 첫 배정을 쓰고, 그 조건 이름을 `unmet[src]`에 적는다(예외는 내지 않는다).
   - 남은 사람: val = max(1, round(0.15n)), test = max(1, round(0.15n)), 나머지 train. n<3이면 test를 두지 않는다. n=2면 val 1·train 1, n=1이면 train만. mydeadlift는 val 1·test 1(남은 6명 → 4명 train).
   - 채점 가능한 사람이 없는 소스는 final을 두지 않고 `unmet`에 "final 없음"을 적는다.
6. physiovision 묶음(subject)은 한 분할로 간다. 원본(synthetic=False)이 없는 묶음은 final 후보가 아니다. 원본이 final이면 증강도 final에 있다. 실제 채점에서 증강을 거르는 일은 Task 10의 몫이다.
7. 마지막에 `check_split_ms`를 돈다. 확인하는 것은 키, own과 own2의 위치, train_only가 train에만 있는지, EC3D 고정 배정, 사람이 두 분할에 걸치지 않는지, 같은 반복 객체가 중복되지 않는지다.
- JSON 키: `seed`, `seeds_used`(소스별 고른 시도 시드), `attempts`(소스별 시도 횟수), `assign`(소스 → 분할 → subject), `counts`(소스 → 분할 → people·reps), `unmet`(소스 → 빠진 조건). 키 순서가 고정이라 같은 입력이면 같은 JSON이 나온다.

## 테스트 (`ml/tests/test_ms_split.py`, 12개)
- 브리프 7개: person_in_one_split_across_exercises, mendeley_same_subject_across_exercises_same_split(20명 → 3/3/3/11), final_has_pos_and_neg_per_exercise(양성이 없는 feetWide는 조건에서 빠지는지 포함), final_constraints_report_unmet(오류가 있는 사람이 1명뿐 → unmet 기록, 시도 200번, 예외 없음), ec3d_fixed_assignment, train_only_never_evaluated, split_deterministic
- 경계 5개: own과 own2의 위치, mydeadlift 1/1/1/4, physiovision 묶음이 한 분할에 있는지·채점 불가 묶음이 final에서 빠지는지·final에 증강이 함께 가는지, 3명 소스(final 1, val 1, train 1, test 없음), check_split_ms가 오염 3종(final 사람이 train에, own이 val에, train_only가 final에)을 거부하는지
- TDD: RED는 `ModuleNotFoundError: wom_ml.split_ms`(수집 오류). GREEN은 12 passed.
- 회귀: `python -m pytest tests/test_ms_*.py tests/test_dataset*.py -q`에서 123 passed, 1 skipped.
- 가짜 전체 데이터로 돌리면 zenodo 3번, physiovision 4번 만에 조건을 다 채웠다. 탐색이 실제로 작동한다는 뜻이다. unmet은 없었다.

## 자기 검토
- 오염 방지: final과 own은 train·val·test와 사람 단위로 겹치지 않는다. 이는 check_split_ms가 강제한다. train_only는 final에 들어갈 수 없다.
- 소스 간 독립: 소스마다 시드를 따로 탐색하므로, 한 소스가 실패해도 다른 소스의 배정은 바뀌지 않는다.
- 결정성: rng는 시도 시드로만 만든다. subject는 정렬한 뒤 섞는다. 입력 반복의 순서가 달라도 배정은 같다.

## 우려
1. "시드"는 소스별로 고른다(`seeds_used`가 소스별). 전역 시드 하나로 모든 소스를 함께 맞추는 방식이 아니다. 전역 방식은 소스 9개의 조건이 동시에 맞아야 해서 200번 안에 실패할 가능성이 크다고 보았다. 브리프의 "사용한 시드"를 이렇게 해석했다.
2. 남은 사람이 2명이면 val 1·train 1, 1명이면 train만 둔다. "val 최소 1명"과 "train이 비면 안 됨"이 부딪히는 경우를 내가 판단해 정했다.
3. 조건의 "1명분 이상"은 final에 양성 반복이 1개 이상 있는지로 판정한다(사람 1명 이상과 같다).
4. 채점 가능한 사람이 없는 소스는 final을 두지 않는다("최소 1명" 예외). 실데이터에서 해당하는 경우는 physiovision이 전부 None일 때뿐이다.
5. FIXED_COUNTS의 mydeadlift 1/1/1은 남은 사람이 3명 이상일 때만 적용한다. 7명이 아니라도 예외는 내지 않는다(v2처럼 인원 검사로 막지는 않음). 실데이터 인원은 Task 10에서 확인할 필요가 있다.

## 파일
- `C:/Coding/work-out-mate/ml/wom_ml/split_ms.py` (새로)
- `C:/Coding/work-out-mate/ml/tests/test_ms_split.py` (새로)
