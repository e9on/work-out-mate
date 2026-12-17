### Task 14: 후보 3~5 시간 흐름 신경망

**Files:**
- 새로: `ml/wom_ml/models/seq.py`
- 테스트: `ml/tests/test_ms_seq.py`

**Interfaces:**
- `TCN(heads, channels=128, levels=4, kernel=5, dropout=0.2)`: 팽창 합성곱 잔차 블록, 시간 평균 풀링
- `TinyTransformer(heads, dim=128, depth=4, heads_attn=4, dropout=0.1)`: 프레임 토큰(17×3 펼침 → 선형), 학습형 위치, CLS 토큰
- GRU는 기존 `SmallGRU`를 그대로 쓴다.

- [ ] **Step 1:** 테스트 작성 — `test_forward_shapes`. 운동 2개, 칸 수가 다른 머리에서 출력 모양이 맞는지 본다.
- [ ] **Step 2:** 테스트 작성 — `test_overfit_tiny_batch`. 16샘플을 200스텝 안에 손실 < 0.05로 외우는지 본다.
- [ ] **Step 3~4:** 구현 → 통과
- [ ] **Step 5:** 커밋

