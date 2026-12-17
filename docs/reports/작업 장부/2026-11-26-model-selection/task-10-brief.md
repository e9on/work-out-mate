### Task 10: 데이터 묶기와 요약

**Files:**
- 새로: `ml/wom_ml/data_ms.py`
- 테스트: `ml/tests/test_ms_data.py`

**Interfaces:**
- Consumes: Task 4~9 로더와 `split_ms`, 기존 `dataset.build_arrays`
- Produces:
  - `load_all_ms() -> tuple[list[Rep], list[dict]]`: 모든 소스와 제외 목록. 출처 불명 소스(kodaliyash, jeremydeane)와 ramesh 사진은 여기 넣지 않는다(Task 20의 참고 평가가 따로 읽는다).
  - `build_data_ms(data_seed: int = 0, sources_out: set[str] = frozenset(), refit: bool = False) -> dict[str, tuple[X, Y, meta]]`
    - `sources_out`에 든 소스는 train·val에서 빼고 `loso_test`라는 분할로 돌려준다. 이때 그 소스의 final은 넣지 않는다.
    - `refit=True`면 train에 val과 test를 합친다(최종 관문용).
  - meta에 `scorable: bool`을 둔다. synthetic, train_only, 출처 불명은 False다.
  - CLI `python -m wom_ml.data_ms --summary`: `runs/ms/dataset_summary.json`에 분할·운동·소스별 개수와 라벨 분포를 쓴다. 개인 녹화의 좌표는 출력하지 않는다.
- `build_arrays`는 운동 목록을 `HEAD_LABELS` 전체로 돌린다(Task 1에서 이미 넓혔다).

- [ ] **Step 1:** 테스트 작성
  - `test_loso_moves_source_out_without_final`
  - `test_refit_merges_val_test`
  - `test_scorable_flags`
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 실제 요약을 실행하고, `split_ms.json`과 `dataset_summary.json`을 확인한다.
  - **분할 JSON을 커밋한다.** 1단계 실행 전에 고정하는 것이다(설계 6.1).
  - 운동별 final 정상·오류 수와 `unmet`을 사용자 보고용으로 메모한다.
- [ ] **Step 6:** 커밋 `feat(ml): 전체 데이터 묶기·분할 고정(split_ms.json)`

