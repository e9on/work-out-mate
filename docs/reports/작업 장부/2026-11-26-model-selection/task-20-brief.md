### Task 20: 보조 평가와 참고 평가

**Files:**
- 새로: `ml/wom_ml/robustness.py`
- 수정: `ml/scripts/run_selection.py` (stage aux)
- 테스트: `ml/tests/test_ms_robustness.py`

**Interfaces:**
- `perturb(x, kind: Literal["flip","crop5","bright20","skip1"], rng) -> x`: 밝기는 영상만이다.
- `flip_rate(model, X, kinds, n=2000, seed=0) -> dict[kind, float]`: anyError 판정이 바뀌는 비율이다. 입력 데이터는 MM-Fit 영상 21개와 hasyim 22종 영상에서 Task 2·3으로 자른 반복이다. 추출은 이 Task에서 한다. 운동 키가 없는 영상은 가장 가까운 운동 머리를 쓰고, 대응표를 기록한다.
- `failure_rate(extract_summary, segment_excluded) -> dict`
- `onnx_latency(model, example, threads=1, n=50) -> dict(ms_p50, ms_p90, size_mb)`. **허락 필요:** `onnx` 설치(onnxruntime은 이미 있음)
- 참고 평가(순위 제외): kodaliyash·jeremydeane·ramesh. 사진은 한 장을 64프레임으로 반복해 관절 모델만 채점하고, `reference.json`에 쓴다.

- [ ] **Step 1:** 테스트 작성 — `test_flip_perturb_involution`, `test_skip1_keeps_length`, `test_latency_keys`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** `--stage aux`를 실행한다(2단계 후보만).
- [ ] **Step 6:** 커밋

