### Task 6: PhysioVision 컬

**Files:**
- 새로: `ml/wom_ml/sources/physiovision.py`
- 테스트: `ml/tests/test_ms_physiovision.py`

**Interfaces:**
- Produces: `load_physiovision(csv: Path) -> tuple[list[Rep], list[dict]]`
  - 라벨: `class_label` Perfect→0, Drag/Half/Heave/Swing → 해당 칸
  - 관절: MediaPipe 33점(x,y,z) → H36M 17점 2D. conf는 1이다.
  - subject는 `vid:<video_id>`, meta `no_person=True`
  - **실제/합성 구분:** CSV나 데이터 설명에서 구분 열이나 규칙을 찾는다.
    - 찾으면 합성은 meta `synthetic=True`로 두고, 학습에만 쓰고 채점에서는 뺀다.
    - 못 찾으면 소스 전체에 `synthetic=None`을 두고 채점에서 뺀다(설계 4.1).
    - 어느 쪽인지 데이터 보고서에 쓴다.
  - 비디오 하나가 반복 여러 개면 `elbow_angle` 히스테리시스로 자른다.

- [ ] **Step 1:** 테스트 작성
  - `test_label_columns`
  - `test_mediapipe_to_h36m_shape` (F,17,3)
  - `test_unknown_synthetic_excluded_from_scoring`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

