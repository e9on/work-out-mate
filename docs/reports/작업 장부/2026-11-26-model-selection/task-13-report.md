# Task 13 보고: 후보 1·2 각도 특징 (LR, LightGBM)

상태: 완료. 브랜치 feat/model-selection (커밋 해시는 답변 참고).

## 구현
- 새 파일 `ml/wom_ml/features.py`, 테스트 `ml/tests/test_ms_features.py`(17개), `ml/requirements.txt`에 `lightgbm==4.7.0` 추가(전역 Python 3.11에 설치함).
- 오염 검사·임계값·운동 평균 AUC는 select_train 함수(`assert_not_eval_ms`, `_guard`, `_rule_name`, `_rows`, `_scorable`, `mean_over_exercises`)와 `train.tune_thresholds`를 그대로 재사용했다. 새로 짠 것 없음.
- 확률 형식: `predict_probs`가 `{운동: (그 운동 행 수, 칸)}`을 내고, `select_train.score`가 그대로 받는다(테스트로 확인).

## 특징 (D = 76)
시계열 12개 x 통계 6개 + 좌우 차이 4개.
- 각도(도) 9개: l_knee, r_knee(엉덩이-무릎-발목), l_hip, r_hip(어깨-엉덩이-무릎), trunk(골반->목 벡터와 위쪽 수직선 사이각), l_elbow, r_elbow(어깨-팔꿈치-손목), l_shoulder, r_shoulder(팔꿈치-어깨-엉덩이)
- 비율 3개: ankle_hip_ratio, knee_ankle_ratio, wrist_shoulder_ratio (2D 거리 비)
- 통계 접미사: min, max, range, tmin, tmax, maxvel
- 좌우 차이 평균: lrdiff_knee, lrdiff_hip, lrdiff_elbow, lrdiff_shoulder (왼쪽 - 오른쪽, 둘 다 유효한 프레임)
- 무효: 필요 관절이 모두 conf>0인 프레임만 쓰고, 전부 무효면 NaN. maxvel은 인접 두 프레임이 모두 유효한 쌍만(없으면 NaN). 길이 0 벡터·분모 0은 무효.
- 좌우 반전: l_*<->r_* 맞바뀜, lrdiff 부호 반전, trunk·비율 불변(테스트로 확인).

## 학습
- 운동·칸마다 따로, class_weight balanced, 소스 균형 sample_weight는 곱해짐.
- LR: train 중앙값 채움(전부 NaN이면 0) -> 표준화 -> LogisticRegression. LightGBM: NaN 그대로, subsample/colsample 0.8(시드가 의미 있게), random_state=seed.
- 설정 선택: 운동마다 val(채점 가능 행) anyError AUC 최대, 동점이면 그리드 앞쪽. val로 못 고르면 그리드 가운데.
- 양성/음성 없는 칸: 학습 안 하고 train 양성 비율 상수 확률, `constant_columns`에 기록.
- 임계값: tune_thresholds(소스 균형 Youden/F1), val 점수는 운동 평균 AUC(동일 가중).
- val 없는 재학습(refit): `cfg["chosen"]={운동: 설정}` 필수, val과 동시 금지, allow_test_people은 chosen 경로에서만.
- lightgbm 없으면 `{"status":"skipped_no_dep","kind":"lgbm","dependency":"lightgbm"}` 반환(monkeypatch 테스트).

## 기본 그리드 (함수 인자 `cfg["lr_grid"]`, `cfg["lgbm_grid"]`)
- LR: C in (0.01, 0.1, 1.0)
- LightGBM: num_leaves {7,15} x learning_rate {0.05,0.1} x n_estimators {100,300} = 8개. 근거: 특징 76개·표본 수천 행이라 얕은 트리와 학습률/트리 수 조합으로 과적합 정도를 val로 가린다.

## TDD
- RED: `from wom_ml import features` ImportError(수집 오류).
- GREEN: 17개 통과(처음 3개 실패는 내 가짜 데이터가 소스마다 한 클래스뿐이라 Youden이 안 쓰이던 것과 상수 칸 기대값 오류 — 테스트 수정).
- 브리프 3개: test_feature_dim_fixed, test_flip_swaps_lr_features, test_all_invalid_gives_nan.
- 결정마다: 기하 값(무릎 180도 등)·프레임 제외, 인접 유효쌍 속도, 극값 시점 정규화, LR/LGBM 끝까지 + score 호환, 상수 칸, NaN 처리, 설정 선택 기록, refit 규칙, 오염 검사(own·근거 없음·val test 사람), sample_weight 길이, skipped_no_dep, save/load, 잘못된 kind.
- `cd ml && python -m pytest tests/test_ms_*.py -q` -> 158 passed, 1 skipped.

## 공개 함수 시그니처
```python
FEATURE_NAMES: list[str]; LR_GRID; LGBM_GRID
feature_dim() -> int                       # 76
angle_features(X, chunk=1024) -> (N, 76) float32
fit_feature_model(kind: "lr"|"lgbm", data, cfg, seed, sample_weight=None) -> dict
#  키: status, kind, seed, exercises, chosen, val_auc_by_config, val_score, val_by_exercise, val_excluded,
#      thresholds, threshold_rule, constant_columns, n_train, guard, feature_dim, seconds, sample_weight, model
predict_probs(res, split, exercises=None) -> {운동: (n_ex, 칸)}
save(res, out_dir)   # fit.pkl + info.json
load(out_dir) -> dict
```

## 자기 검토 · 우려
1. "극값 시점 값"을 최솟값·최댓값이 나온 시점(0~1 정규화, tmin·tmax)으로 해석했다. 다른 뜻(극값 시점의 다른 시계열 값)이면 바꿔야 한다.
2. 시계열 안 정규화: 좌표는 crop_scale 정규화 상태라 비율·각도는 영향 없지만 maxvel은 프레임 간격·정규화 척도에 의존한다(소스 간 fps 차이 가능).
3. 정면 영상은 엉덩이 간격이 작아 ankle_hip_ratio가 불안정할 수 있다(분모 EPS 1e-6만 보호).
4. save는 pickle(내가 저장한 파일만 load). LightGBM 모델은 버전이 바뀌면 호환 안 될 수 있다.
5. 실제 데이터로 장시간 학습은 하지 않았다. 특징 계산 시간·LightGBM 운동별 8설정x칸 수 학습 시간은 실측 못 함(칸마다 학습하므로 운동 수x칸 수x설정 수만큼 모델).
6. 고정 분할 파일이 아직 없어 실제 실행 때는 data_ms 출력(meta split) 경로나 --freeze가 필요하다(Task 12와 같음).

---

## 리뷰 수정 (Important 1 + Minor 1)

### 바꾼 것
- **[Important] 극값 순간 값 특징 추가.** `angle_features(X, exercise, chunk=1024)`로 시그니처가 바뀌었다(exercise 필수, 모르는 운동은 ValueError).
  - 극값 순간 = `EXERCISES[exercise].signal`을 `segment.signal_of`로 낸 신호가 가장 큰 유효 프레임(`nanargmax`). segment.py 규약상 큰 쪽이 가장 깊은/굽힌 쪽이고 `hysteresis_reps`의 extreme과 같은 방향이다. 클립이 반복 1개 조각이라 히스테리시스로 다시 자르지 않고 신호를 재사용했다.
  - 신호가 None인 운동(plank, fms_shoulderMobility, fms_rotary, bench)은 "시계열 12개 중 하나라도 유한한 프레임" 목록의 가운데(len//2번째) 프레임. docstring에 명시.
  - 12개 시계열 각각의 그 프레임 값을 `{시계열}_atext`로 추가. 그 프레임에서 시계열이 무효면 NaN(대체 없음). 신호 전체가 NaN이면 12개 모두 NaN.
  - 기존 tmin·tmax(시점)는 그대로 둔다. **D = 88** (72 + 4 + 12), 운동과 무관하게 고정.
  - `fit_feature_model`/`predict_probs`는 운동마다 그 운동 키를 넘긴다(`_features_for(split, rows, ex)`).
- **[Minor] flip 테스트**: 무릎·엉덩이·팔꿈치·어깨 네 쌍 모두 비대칭을 주고, lrdiff 네 개가 모두 0이 아님을 확인한 뒤 부호 반전을 검증한다.

### 추가·수정한 테스트
- `test_extreme_moment_value_squat_signal_and_invalid`: 프레임 40에 골반을 내려 표시, atext 12개가 "프레임 40만 64번 반복한 클립"의 값과 같음, 최댓값과 다름, 극값 프레임에서 무릎 무효면 NaN(min은 유한).
- `test_extreme_moment_none_signal_uses_middle_valid_frame`: plank, 전부 유효면 프레임 32, 앞 10프레임 무효면 프레임 37.
- `test_feature_dim_independent_of_exercise`: 운동 5종에서 D=88, 모르는 운동 ValueError.
- `test_fit_passes_each_exercise_to_features`: plank 학습·예측 모두 plank 키로 호출.
- 기존 테스트는 `angle_features(X, "squat")`로 맞춤.

### 명령 · 출력
```
cd ml && python -m pytest tests/test_ms_features.py tests/test_ms_select_train.py -q
46 passed
cd ml && python -m pytest tests/test_ms_*.py -q
162 passed, 1 skipped
```
### 우려
- 신호 스케일(다리 길이 등)이 클립 중앙값이라 신호 전체가 NaN이면(해당 관절 없음) atext 12개가 모두 NaN이다.
- 클립에 반복이 둘 이상이면 가장 깊은 하나만 쓴다.
