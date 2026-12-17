### Task 5: MyDeadlift, mohamad 푸시업

**Files:**
- 새로: `ml/wom_ml/sources/mydeadlift.py`, `ml/wom_ml/sources/mohamad.py`
- 테스트: `ml/tests/test_ms_new_sources.py`

**Interfaces:**
- Produces:
  - `load_mydeadlift(pose_dir, raw_dir) -> tuple[list[Rep], list[dict]]`
    - 폴더 대응: `Gerakan Benar`→정상, `Lutut Lebih Jari Kaki`→kneeForward, `Punggung Bungkuk`→roundBack
    - subject는 파일명 `_Sxx_`
  - `load_mohamad(pose_dir, raw_dir) -> tuple[list[Rep], list[dict]]`
    - `Correct sequence`→0, `Wrong sequence`→1
    - subject는 `vid:<파일 이름>`, meta `no_person=True`

- [ ] **Step 1:** 테스트 작성
  - `test_deadlift_labels_map`: 무릎 → `make_labels("deadlift","kneeForward")`
  - `test_deadlift_subject_parsed`
  - `test_mohamad_no_person_flag`
- [ ] **Step 2~4:** 실패 → 구현 → 통과. `.bad_hash` 파일은 무시한다.
- [ ] **Step 5:** 요약 기록을 `runs/ms/data_report/`에 쓴다.
- [ ] **Step 6:** 커밋

