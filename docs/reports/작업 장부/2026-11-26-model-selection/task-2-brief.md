### Task 2: 영상 → 관절 추출 일반화

**Files:**
- 새로: `ml/scripts/extract_pose.py`
- 테스트: `ml/tests/test_ms_extract.py` (출력 형식만 확인. 모델 실행은 표시를 붙여 건너뛸 수 있게)

**Interfaces:**
- Produces: `<out-dir>/<원본 상대경로를 __로 이은 이름>.json`. 형식은 기존 Mendeley 형식과 같다: `{file, fps, stride, w, h, n_src_frames, frames:[{t, k|null, s|null, box|null}]}`
  - **`box` 추가:** `[x0, y0, x1, y1]`은 그 프레임에 쓴 사람 상자다(클립 자르기용).
- `_summary.json`에 영상별 처리 시간과 실패를 모은다.

- [ ] **Step 1: 테스트 작성** — `test_output_name_unique_across_folders`
  - `squat/good/front/a.mp4`와 `curl/good/front/a.mp4`가 서로 다른 JSON 이름이 되는지 본다.
  - `test_existing_json_skipped`: 이미 JSON이 있으면 건너뛰는지 본다.
- [ ] **Step 2:** 실패 확인
- [ ] **Step 3:** `extract_mendeley_pose.py`의 검출·추적 로직을 그대로 옮긴다.
  - `--video-root`와 `--glob`(기본 `**/*.mp4`, `.mov` 포함), `--stride`(기본 1)를 받는다.
  - 기존 Mendeley 스쿼트 JSON은 다시 만들지 않는다. 기존 경로(`interim/mendeley_pose`)를 그대로 읽을 수 있어야 한다.
- [ ] **Step 4:** 테스트 통과
- [ ] **Step 5: 추출 실행(백그라운드, 수 시간)**
  - 대상: `mendeley_mv7` 나머지 6종, `mydeadlift`, `kaggle/mohamadashrafsalama__pushup`
  - 출력: `ml/data/interim/pose/<source>/`
  - `.bad_hash` 파일은 건너뛴다.
  - `_summary.json`의 실패 수를 보고서용으로 기록한다.
- [ ] **Step 6:** 커밋 `feat(ml): 영상 관절 추출 일반화(사람 상자 저장)`

