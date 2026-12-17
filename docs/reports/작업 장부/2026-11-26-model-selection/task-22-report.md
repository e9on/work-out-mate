# Task 22 보고: 모델 선정 보고서

상태: DONE_WITH_CONCERNS. 커밋 `57beaf8` (feat/model-selection).

## 구현
- `ml/wom_ml/report_ms.py`: `build_report(runs_dir) -> str`. 11개 절(요약, 데이터, 1단계 순위, 운동별, 2단계 소스 빼기, Mendeley 시점별, 영상 부분집합, 보조 평가, 최종 관문(9.1 후보 고르기, 9.2 full val와 추천, 9.3 final), 한계, 다음 단계).
  - 단계가 끝난 만큼만 채우고, 나머지는 "아직 실행 전"으로 표시한다. 폴더가 비어도 만들어진다.
  - 읽는 것: 1단계 val.json·done.json(test.json은 읽지 않음), 2단계 loso_test(.json)·loso_test_video.json, aux_eval, full_pick.json, full/full_rank.json, final/recommendation.json, final/final_summary.json(LOCK이 done일 때만).
  - 표시: 빠른 선별(하한)과 이유(사용자 결정 2026-11-27), 영상 후보 "※ 직접 비교할 수 없다", 6.7 과소평가 기준 (a)(b)(c)와 0.05 근거 약함, full_pick.json의 실제 이유·뽑히지 않은 이유, 추천은 full val로 채점 전에 정함·final은 확인용·한 번만, 한계 14개(플랭크·데드리프트 소표본, 무너진 시점 미평가, 본인 녹화 재사용, 영상 후보 본인 녹화 미채점, AttentiveSkel 결정(attn_decision.json에서 읽음), VideoMAE 비상업, CTR 모듈 변형, EfficientGCN 근사, 0.05, 종류 칸 F1 0 집계, 스모크가 규칙을 실제 final로 한 번 채점했으나 열람 없이 삭제한 사건, `unmet`).
  - 본인 녹화는 개수·AUC·재현율·헛경보율 집계만 낸다. 파일 이름·좌표·경로는 어디에서도 꺼내지 않는다.
- `ml/scripts/md2pdf.py`: 참고 구현을 저장소로 옮김(`md_to_pdf`, `md_to_html`, CLI). Chrome 헤드리스, 별도 user-data-dir, 영문 임시 경로에 출력 후 이동.
- `ml/scripts/run_selection.py`: `--stage report`가 종료 코드 0으로 md(`docs/model-selection-results.md`)와 PDF(`reports/모델 선정 비교 결과.pdf`)를 만든다. 옵션 `--out-md`, `--out-pdf`, `--no-pdf`. `LATER_STAGES` 제거.

## 테스트 / TDD
- `ml/tests/test_ms_report.py` 13개: `test_report_has_all_sections`, `test_no_private_paths`(own 파일명·좌표 숫자열·절대 경로·영상 확장자·긴 소수 없음), `test_unrun_sections_marked_not_yet`, `test_empty_runs_still_builds`, `test_screening_label_and_video_subset_mark`, `test_pick_criteria_and_reasons_shown`(6.7), `test_final_once_and_recommendation_by_val`, `test_limits_list_complete`, `test_final_not_read_until_lock_done`, `test_final_absent_not_touched`(final·test.json 경로를 열지 않음), `test_rank_ties_and_ordering`, `test_md2pdf_converts_table_and_korean`, `test_report_stage_writes_md`.
- RED: 구현 파일을 잠시 치우고 돌려 ImportError로 실패 확인(주의: 구현 초안을 테스트보다 먼저 썼다. 순서는 TDD 위반이며 RED는 사후 확인이다). 구현 후 GREEN 중 문구·테스트 결함 3건을 고쳤다.
- 커밋 전: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_report.py tests/test_ms_runner.py -q` → 35 passed. `tests/test_ms_final.py`도 24 passed.

## 중간 보고서 생성 결과 (실제 runs/ms, 읽기만)
- final 폴더 없음을 먼저 확인했고 읽지 않았다.
- 1단계는 후보 9개 결과(10번 1개 진행 중), 관절 1위는 09 motionbert_probe val 0.699. 2·5~9절 일부는 "아직 실행 전".
- 산출: `docs/model-selection-results.md`(커밋됨), `reports/모델 선정 비교 결과.pdf` 약 400KB(커밋 안 함). PDF는 텍스트 추출로 한글 포함 확인했고 시각 확인(이미지 렌더)은 못 했다(pdftoppm 없음).

## 우려
1. 구현 초안을 테스트보다 먼저 썼다(위 TDD 항목).
2. 2단계·보조·final 절은 실제 결과 파일이 없어 가짜 폴더로만 시험했다. 실제 파일 모양이 코드 읽기와 어긋날 수 있다(특히 `aux_eval/aux_summary.json`, 2단계 `loso_test.json`의 `by_view`). 2단계가 돌면 보고서를 한 번 다시 만들어 확인해야 한다.
3. 보고서의 영상 후보 같은 행 표는 영상 소스 fold(mendeley, rehab)만 본다. 다른 영상 소스 fold가 있으면 열이 늘어나지만 영상 후보 값은 그 fold에만 있다.
4. final 요약은 LOCK이 done일 때만 읽는다. smoke로 만든 final도 "smoke: final 아님" 문구로 표시한다.
5. 한계 12번(사건)은 컨트롤러가 준 설명 그대로 적었다. 필요하면 일시·경로 같은 세부를 더 적을 수 있다.
6. PDF를 사용자에게 보내는 일(브리프 Step 5)은 하지 않았다. 컨트롤러가 최종 보고서로 한다.

## 파일
- 새로: `ml/wom_ml/report_ms.py`, `ml/scripts/md2pdf.py`, `ml/tests/test_ms_report.py`, `docs/model-selection-results.md`
- 수정: `ml/scripts/run_selection.py`
