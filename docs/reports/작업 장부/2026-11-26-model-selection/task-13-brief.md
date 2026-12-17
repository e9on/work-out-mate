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

