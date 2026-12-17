### Task 3: 반복 자르기와 버티기 조각

**Files:**
- 새로: `ml/wom_ml/segment.py`
- 테스트: `ml/tests/test_ms_segment.py`

**Interfaces:**
- Produces:
  - `signal_of(name: str, seq: np.ndarray) -> np.ndarray`: (F,17,3) → (F,), 무효 프레임은 NaN
  - `hysteresis_reps(sig: np.ndarray, lo: float = 0.35, hi: float = 0.65, min_range: float | None = None) -> list[tuple[int, int, int]]`: (start, end, extreme)
    - 5·95퍼센타일로 0~1 정규화한 뒤 히스테리시스를 적용한다. v2 Mendeley와 같은 방식이다.
  - `hold_segment(seq: np.ndarray, fps: float) -> tuple[int, int] | None`: 버티는 구간
  - `windows(start: int, end: int, fps: float, win_s: float = 2.0, hop_s: float = 1.0) -> list[tuple[int, int]]`

- [ ] **Step 1: 테스트 작성**

```python
def test_sine_gives_n_reps():      # 0.5Hz 사인 10주기, 30fps
    assert len(hysteresis_reps(sig)) == 10
def test_segment_flat_signal_returns_empty():
    assert hysteresis_reps(np.ones(300)) == []
def test_nan_frames_tolerated():   # 10% NaN 섞어도 개수 같음
def test_windows_2s_hop1s():
    assert windows(0, 150, 30.0) == [(0,60),(30,90),(60,120),(90,150)]
def test_hold_segment_trims_setup():  # 앞 1초 움직임 + 5초 정지 + 뒤 1초 움직임 → 정지 구간 ±0.2초
```

- [ ] **Step 2:** 실패 확인
- [ ] **Step 3: 구현**
  - `signal_of`의 이름은 Task 1 표의 signal 값이다.
  - `hold_segment`: 어깨·엉덩이·발목이 이루는 각이 160° 이상이고, 0.5초 이동 평균 속도가 하위 30%인 가장 긴 연속 구간을 찾는다. 이 값은 시작점이고, 만드는 사람이 실제 EC3D로 확인한다.
- [ ] **Step 4:** 테스트 통과
- [ ] **Step 5:** 커밋 `feat(ml): 반복 자르기·버티기 조각(segment.py)`

