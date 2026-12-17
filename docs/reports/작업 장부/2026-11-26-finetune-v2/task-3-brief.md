### Task 3: 관절 유지 머리, 특징 캐시, AUC 기준 선택

**Files:**
- Modify: `ml/wom_ml/models/motionbert.py`
  - `MotionBertClassifier(..., head: Literal["mean_linear","joint_mlp"]="mean_linear")`
  - joint_mlp는 시간만 평균한 (B,17,512)를 펴서 Linear(17*512→2048)→BatchNorm1d→ReLU→Dropout(0.5)→Linear(2048→칸 수)로 보낸다. 업스트림 ActionHeadClassification과 같은 모양이다.
  - `features_joint(x) -> (B,17,512)`
- Modify: `ml/wom_ml/train.py`
  - `fit`에 `select: "loss"|"auc"`를 둔다(기본 loss, 1차와 같음).
  - auc는 val에서 양성·음성이 모두 있는 칸의 AUC 평균이 가장 높은 epoch를 고른다. 동점이면 앞 epoch를 고른다.
  - 학습 뒤 칸마다 val F1이 가장 높은 임계값을 정해 결과에 `thresholds`로 남긴다. 양성이 없는 칸은 0.5를 쓴다.
  - `predict`와 평가는 그 임계값을 쓴다.
- Create: `ml/wom_ml/feature_cache.py`
  - `cached_features(model, X, key) -> np.ndarray (N,17,512)`: 고정 몸통 출력을 `ml/data/interim/feat_cache/<key>.npy`에 저장하고 재사용한다. key는 가중치 해시 + 배열 해시.
  - probe 학습은 캐시된 특징 위에서 머리만 학습한다.
- Test: `ml/tests/test_models_v2.py`, `ml/tests/test_train_v2.py`

**Interfaces:**
- Consumes: HEAD_LABELS(Task 2), build_data(version=2)
- Produces: `train_model(..., cfg)`의 cfg 키 `select`, `head`, `use_feature_cache`. 결과 dict에 `thresholds: {칸: float}`

- [ ] Step 1: 시험을 먼저 쓴다. 시험할 것:
  - joint_mlp 출력 모양, probe 모드에서 학습 가능한 파라미터는 머리뿐인지
  - 캐시를 쓴 probe의 로짓이 캐시를 쓰지 않은 계산과 1e-5 안에서 같은지(Review Focus 5)
  - auc 선택이 '아무것도 지적 안 함' epoch를 고르지 않는지(합성: 손실은 낮지만 AUC 0.5인 epoch vs AUC 높은 epoch)
  - 임계값이 val에서만 정해지는지(test를 넘기면 예외)
- [ ] Step 2: 실패를 확인한다.
- [ ] Step 3: 구현한다.
- [ ] Step 4: 전체 시험(실가중치 시험 포함)을 실행하고 커밋한다.

