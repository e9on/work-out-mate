### Task 18: 후보 13~15 영상 모델

**Files:**
- 새로: `ml/wom_ml/models/video.py`
- 테스트: `ml/tests/test_ms_video.py`

**Interfaces:**
- `VideoClassifier(heads, arch: Literal["movinet_a0","tsm_mbv2","x3d_s","videomae_s"], pretrained: Path | None, freeze: Literal["probe","full"])`
- 입력 (B,16,3,H,W)이고, 모델별 기본 크기로 줄인다(MoViNet 172, X3D 160, VideoMAE 224).
- 13번은 MoViNet-A0와 TSM 중 **가중치·라이선스가 되는 쪽 하나**를 쓴다. 둘 다 되면 MoViNet이다.
- **허락 필요:** `pytorchvideo` 또는 `transformers` 설치, 가중치(Kinetics 사전학습) 받기. 각 가중치의 라이선스를 기록한다.
- VideoMAE-S는 8GB에서 배치 4로 시작하고, 기울기 누적으로 실효 배치 16을 맞춘다.

- [ ] **Step 1:** 테스트 작성 — `test_forward_shapes_each_arch`(가중치 없이 무작위로), `test_skip_when_no_weights`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

## 3부 — 실행과 보고

