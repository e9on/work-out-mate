### Task 4: Mendeley 7종

**Files:**
- 수정: `ml/wom_ml/sources/mendeley.py`
- 테스트: `ml/tests/test_ms_mendeley.py`

**Interfaces:**
- Consumes: Task 1 `EXERCISES`, Task 3 `hysteresis_reps`·`signal_of`, Task 2 JSON
- Produces: `load_mendeley_all(pose_dirs: list[Path], raw_dir: Path) -> tuple[list[Rep], list[dict]]` (반복, 제외 목록)
  - 폴더 대응: `abs`→abs, `back`→row, `bicep_curl`→curl, `push_up`→pushup, `shoulder`→shoulderPress, `squat`→squat, `tricep`→triceps
  - subject = `subject_XXX`의 XXX(운동 공통)
  - meta: `view`, `file`, `start/end`
  - 라벨: `binary_labels`(영상 단위)
- 기존 `load_mendeley`(스쿼트, 골반 신호)는 바꾸지 않는다. 스쿼트는 기존 함수 결과를 그대로 넣는다.

- [ ] **Step 1: 테스트 작성**
  - `test_folder_map_covers_all_seven`
  - `test_squat_matches_v2_loader`: 같은 영상의 반복 수가 기존 `load_mendeley`와 같은지
  - `test_needs_check_flag`: 반복 수가 영상당 3 미만 또는 30 초과면 needs_check
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 실제 데이터 요약을 실행한다. 운동·시점·good/bad별 반복 수와 제외 수를 `runs/ms/data_report/mendeley.json`에 쓴다.
- [ ] **Step 6:** 커밋

