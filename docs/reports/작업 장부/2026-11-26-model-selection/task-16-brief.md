### Task 16: 후보 9~11 사전학습 관절 몸통

**Files:**
- 새로: `ml/wom_ml/models/pretrained_skel.py`
- 테스트: `ml/tests/test_ms_pretrained.py`

**Interfaces:**
- 9·10번은 기존 `MotionBertClassifier(freeze="probe"/"full", head="joint_mlp")`를 그대로 쓴다. 특징 캐시도 그대로 쓴다.
- `AGFormerClassifier(heads, weights: Path, freeze: Literal["probe","full"])`
  - MotionAGFormer 몸통에 시간 평균과 관절 유지 MLP 머리를 붙인다(v2 joint_mlp와 같은 모양).
  - 가중치·라이선스가 안 되면 PoseFormerV2로 바꾸고, 어느 쪽을 썼는지 기록한다.
  - 11번은 probe → full 두 단계 중 val이 나은 쪽 하나만 후보로 올린다. 튜닝 예산 8개 안에서 센다.
- **허락 필요:** 코드와 가중치 받기

- [ ] **Step 1:** 테스트 작성 — `test_agformer_loads_weights_or_skips`(가중치 없으면 `skipped_no_weights`), `test_forward_shapes`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

