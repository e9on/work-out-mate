### Task 8: REHAB24-6 Ex1~4, EC3D 플랭크 조각, AttentiveSkel

**Files:**
- 수정: `ml/wom_ml/sources/rehab24_6.py`, `ml/wom_ml/sources/ec3d.py`
- 새로: `ml/wom_ml/sources/attentiveskel.py`
- 테스트: `ml/tests/test_ms_rehab_ec3d_attn.py`

**Interfaces:**
- `load_rehab_all(raw_dir) -> tuple[list[Rep], list[dict]]`
  - 대응: Ex1→rehab_armAbduction, Ex2→rehab_armVW, Ex3→rehab_tablePushup, Ex4→rehab_legAbduction, Ex5→lunge, Ex6→squat
  - 기존 `load_rehab`(Ex5·6)의 결과는 바꾸지 않는다.
- `load_ec3d(..., plank_windows: bool = False)`
  - True면 플랭크 시퀀스를 `hold_segment` → `windows(2s, 1s)`로 잘라 조각마다 Rep을 만든다. 라벨은 시퀀스 라벨이다.
  - meta: `seq_id`, `win`
  - 기본값 False라 v2는 그대로다.
- `load_attentiveskel(root) -> tuple[list[Rep], list[dict]]`
  - 운동: Squat→squat, Deadlift→deadlift, Benchpress→`bench`(Task 1에 추가, 종류 칸 없음)
  - 라벨: `Persentase_Salah_Pct` < 10이면 0, ≥ 50이면 1, 그 사이는 -1 *(설계 4.2 "비교 후 결정"을 위한 내 판단. 계획에 기록)*
  - meta `train_only=True`
  - 텐서 형식은 실제 `.npy`를 열어 확인한다. 3D면 v2 EC3D처럼 2D로 투영한다.

- [ ] **Step 1:** 테스트 작성
  - `test_rehab_ex1_4_keys`
  - `test_rehab_v2_unchanged`: Ex5·6 반복 수가 기존과 같은지
  - `test_plank_windows_inherit_label`
  - `test_attn_pct_rule`: 5→0, 70→1, 30→-1
  - `test_attn_train_only_flag`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 커밋

