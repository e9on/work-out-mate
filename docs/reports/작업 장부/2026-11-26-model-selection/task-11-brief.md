### Task 11: 영상 클립 캐시

**Files:**
- 새로: `ml/scripts/build_clips.py`, `ml/wom_ml/clips.py`
- 테스트: `ml/tests/test_ms_clips.py`

**Interfaces:**
- 영상 있는 소스: mendeley, mydeadlift, mohamad, rehab(videos.zip, c17·c18), own, own2
- Produces:
  - `clip_path(rep_meta: dict) -> Path`: `ml/data/interim/clips/<source>/<id>.npy` (16,H,W,3) uint8
    - H=W=224로 저장하고, 모델이 필요하면 줄인다.
    - 상자는 Task 2의 `box`를 반복 구간 전체에서 합쳐 1.25배로 넓힌다. REHAB은 2D 관절 최소·최대 상자를 쓴다.
  - `load_clips(meta: list[dict]) -> np.ndarray | None`: 없는 클립은 None 표시
  - `has_video(meta) -> bool`
- 본인 녹화 클립도 같은 캐시에 두되 `.gitignore` 대상인지 확인한다(ml/data는 이미 무시됨).

- [ ] **Step 1:** 테스트 작성
  - `test_clip_shape_uint8`: 가짜 영상 30프레임
  - `test_box_union_scaled_125`
  - `test_missing_clip_reported`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 캐시를 생성한다(백그라운드). 실패 수를 기록한다.
- [ ] **Step 6:** 커밋

## 2부 — 후보 모델

모든 신경망 후보는 같은 인터페이스를 따른다.

```python
class Candidate(nn.Module):
    def __init__(self, heads: dict[str, int], **cfg): ...
    def forward(self, x: torch.Tensor, exercise: str) -> torch.Tensor  # (B, 칸 수) 로짓
```

- 관절 입력은 (B,64,17,3), 영상 입력은 (B,16,3,H,W)이다.
- 기존 `SmallGRU`, `MotionBertClassifier`가 이미 이 모양이다.

