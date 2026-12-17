### Task 15: 후보 6~8 GCN

**Files:**
- 새로: `ml/wom_ml/models/gcn.py`, `ml/third_party/<repo>/`(원 코드와 LICENSE)
- 테스트: `ml/tests/test_ms_gcn.py`

**Interfaces:**
- `STGCN(heads, **cfg)`, `CTRGCN(heads, **cfg)`, `EfficientGCN(heads, variant="B0", **cfg)`
- 입력 (B,64,17,3)을 원 코드 형식 (B,C=3,T,V=17,M=1)으로 바꾼다.
- 그래프는 H36M 17점 연결(`skeleton.py`의 순서)로 새로 정의한다.

- [ ] **Step 0: 허락 받기** — 원 저장소(ST-GCN: open-mmlab/mmskeleton 또는 pyskl, CTR-GCN: Uason-Chen/CTR-GCN, EfficientGCN: yfsong0709/EfficientGCNv1)의 LICENSE를 확인하고, 코드 복사 허락을 받는다. 사전학습 가중치는 쓰지 않는다(그래프가 달라서다).
- [ ] **Step 1:** 테스트 작성 — `test_forward_shapes`, `test_h36m_graph_17_nodes_connected`, `test_overfit_tiny_batch`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

