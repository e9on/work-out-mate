### Task 21: 최종 관문

**Files:**
- 수정: `ml/scripts/run_selection.py` (stage final)
- 테스트: `ml/tests/test_ms_final.py`

**Interfaces:**
- 2단계 점수(소스 빼기 평균)로 상위 3개를 고른다. **부트스트랩 신뢰구간이 겹치면 처리 시간이 짧은 쪽**을 고른다(설계 6.6).
- 3개를 `build_data_ms(refit=True)`로 다시 학습한다. 설정과 epoch 수는 1단계 선택값이고, 임계값은 1단계 val 값이다.
- 채점은 **한 번만** 한다. `final`(운동별·소스별·Mendeley 시점별)과 `test_own`·`test_own2`, 그리고 규칙(스쿼트)이다.
- `runs/ms/final/LOCK` 파일이 있으면 다시 채점하지 않고 멈춘다. 다시 하려면 사람이 직접 지워야 한다.
- 규칙과의 비교(스쿼트): 재현율이 더 높고, 정상 헛경보율이 규칙 이하인지를 두 묶음 각각에서 판정한다.
- S23 처리 시간은 최종 2~3개만 잰다. **사용자에게 폰 연결을 요청**하고, 연결이 안 되면 PC 값만 쓰고 그렇게 적는다.

- [ ] **Step 1:** 테스트 작성 — `test_tie_break_by_latency`, `test_final_lock_prevents_rerun`, `test_refit_uses_stage1_epochs_and_thresholds`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 최종 관문 실행
- [ ] **Step 6:** 커밋

