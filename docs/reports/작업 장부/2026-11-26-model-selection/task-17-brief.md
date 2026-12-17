### Task 17: 후보 12 PoseC3D

**Files:**
- 새로: `ml/wom_ml/models/posec3d.py`
- 테스트: `ml/tests/test_ms_posec3d.py`

**Interfaces:**
- `joint_heatmaps(X: np.ndarray, size: int = 56, sigma: float = 0.6) -> np.ndarray`: (N,64,17,3) → (N,17,32,56,56). 32프레임 균등이고, conf를 곱한다.
- `PoseC3D(heads, **cfg)`: pyskl의 SlowOnly-R50 경량 설정(pathway 하나)을 쓴다.
- **허락 필요:** pyskl 코드 복사(Apache-2.0 확인)

- [ ] **Step 1:** 테스트 작성 — `test_heatmap_peak_at_joint`, `test_zero_conf_zero_map`, `test_forward_shapes`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

