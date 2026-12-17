# 최종 리뷰 지적 수정 보고 (final-findings.md 1~14)

브랜치 `feat/model-selection`. 1·2단계 실행 해시(`run_hash`, `train_cfg`, `split_sha16`)는 건드리지 않았다(지금 도는 1단계 결과와 호환).
GPU·실데이터·`ml/runs/ms`는 쓰지 않았고 모든 테스트는 CPU 가짜 데이터·tmp 경로다.

## 커밋
| 커밋 | 항목 |
|---|---|
| 4cd6e07 fix(ml): 고정 분할 파일에 같은 사람이 두 번 있으면 거부 | 5 |
| c11d2ef docs(ml): ST-GCN BSD-2·MotionAGFormer Apache-2.0 라이선스 전문 커밋 | 4 |
| 45ea1a5 chore: 저장소 루트 runs/·reports/를 gitignore | 13 |
| d7c5b4b fix(ml): 최종 관문 설계 6.7 보충 반영 | 1·2·3·7·8·9 |
| 8be6ba1 fix(ml): 보고서 — 중간 보고서 표시 등 | 1(문구)·2(표시)·6·10·11·12·14 |

## 항목별

### 1. 영상 후보 test_own2 채점 (Important)
- `run_selection.py:83` `FINAL_OWN_VIDEO_SOURCES = ("own2",)`(최종 관문 전용).
- `run_selection.py:272` `clip_rows(..., sources=VIDEO_TRAIN_SOURCES)`, `video_split`도 같은 인자. 기본값은 그대로라 1·2단계·커버리지 검사 동작은 같다.
- `run_selection.py:2041` `final_splits_for`: 영상 후보 test_own2 = `video_split(test_own2, clip_root, FINAL_OWN_VIDEO_SOURCES)`, test_own만 None. 스모크(본인 녹화 None)는 그대로 None.
- `run_selection.py:2055` `final_none_status`: 스모크 본인 녹화 → skipped, 영상 후보 test_own → no_video("본인 녹화 1은 원본 영상이 없어").
- `run_selection.py:2094` `_score_split`: 영상 분할이 0행이면 `no_clips`(조용히 0행 채점하지 않음).
- `run_final` 요약 caveats 문구, `report_ms.py:661` 한계 5번, 9.3절 표 아래 문구, 11절 제안 문구를 정리(모순 제거).
- 테스트: `test_ms_final.py::test_video_candidate_scores_own2_clip_rows`, `test_ms_report.py::test_video_own2_text_consistent`.

### 2. 관절·영상 후보 최종 비교를 공통 val 행으로 (Important)
- `run_selection.py:1534` `_val_per_ex(p, val, keep)`: probs_val.npz의 행 키(`save_probs`의 `_row_keys`)로 공통 행만 남김. `val_ci`가 `keep`을 받는다.
- `run_selection.py:1593` `common_val`: 고르기 완료 후보에 관절·영상이 섞이면 운동마다 모든 후보 행 키(빈 키 제외)의 교집합 = 공통 val 행. 후보마다 `common_val_mean`(시드 평균)·`common_val_ci`(부트스트랩)·`common_val_n`. 후보 사이 행 수가 다르면 warning. 공통 행이 없으면 `available: False`.
- `run_selection.py:1798` full_train이 `full_rank.json`에 `common_val`을 기록.
- `run_selection.py:1892/1915` `_tie_pick`·`choose_recommendation(entries, latency, common)`: 한 묶음이면 기존대로(full val), 섞이면 공통 val 값으로 1위·동률·처리 시간 판정(`mode: common_val`), 공통 행이 없으면 묶음마다 따로(`mode: per_family`, `recommended=None`, `recommended_by_family`·`recommended_ids`에 관절 1위·영상 1위 둘 다).
- 보고서: 9.2절 표에 "공통 val / 공통 val 95% 구간" 칸, 묶음별 추천 문구, 9.3절 ★를 `recommended_ids` 전부에, 요약 줄도 여러 개 처리.
- 테스트: `test_common_val_rows_decide_cross_family`(전체 val로는 관절이 1위지만 공통 행에서는 영상이 1위 → 영상 추천), `test_common_val_missing_recommends_each_family`, `test_common_val_not_needed_for_one_family`, `test_ms_report.py::test_common_val_and_per_family_recommendation_shown`.

### 3. 동률 처리 시간을 full refit 모델로 (Important)
- `run_selection.py:1846` `refit_latency`: refit 모델(probe는 HeadOnly로 state 로드 후 몸통+머리 전체, 특징 모델은 fit.pkl)을 더미 입력(무작위, 관절 (1,64,17,3) conf=1 / 영상 (1,16,3,224,224) uint8)으로 `_latency`(ONNX CPU 1스레드, 실패 시 torch 대체, 특징 모델은 파이썬 predict)로 잰다. final·본인 데이터 안 씀.
- `run_selection.py:1872` `measure_refit_latency`: `full/latency/<후보>.json`에 첫 시드 refit의 `refit_hash`와 함께 저장, 같으면 건너뜀. `run_selection.py:1832` full_train 끝에서 호출(`latency_n` 설정, 기본 50).
- `run_selection.py:1988` `final_latency(runs, cands, ids, seed)`: 그 파일만 쓴다(aux 값으로 대신하지 않음). 파일 없음·refit_hash 불일치면 None과 이유 → 동률 규칙 미적용 사실이 추천에 기록된다.
- 테스트: `test_latency_measured_on_refit_model`(aux에 가짜 값을 둬도 안 씀, 해시 불일치 → None, 이어하기 건너뜀).

### 4. ST-GCN BSD-2 전문 (Important)
- `ml/licenses/st-gcn-LICENSE.txt`(third_party/st-gcn/LICENSE 그대로, cmp 일치), `ml/wom_ml/models/gcn.py:13-14` 고지가 그 경로를 가리킴.
- MotionAGFormer: pretrained_skel.py는 업스트림 코드를 복사하지 않고 gitignore된 third_party에서 경로로 불러 쓰는 감싸개다. 업스트림에 NOTICE 파일은 없음(확인). 같은 방식으로 `ml/licenses/MotionAGFormer-LICENSE.txt`(Apache-2.0 전문, cmp 일치)를 커밋하고 `pretrained_skel.py` 머리말에 출처·NOTICE 없음·경로를 적었다.
- 테스트: `test_ms_gcn.py::test_stgcn_license_text_committed`.

### 5. split_fixed 중복 기재 (Minor)
- `ml/wom_ml/data_ms.py:227-229` 같은 (source, subject)가 두 번(다른 분할이든 같은 분할이든) 있으면 ValueError.
- 실제 `ml/configs/split_ms.json`은 747명, 중복 0명 확인(파일 내용 불변 → split_sha 불변).
- 테스트: `test_ms_data.py::test_fixed_file_duplicate_person_raises`.

### 6. 시드 1개일 때 "± 0.000" (Minor)
- `report_ms.py:48` `_pm(m, s, n=)`: n<2(또는 s None)면 "± -". 1단계 표·full 순위 표(`n_seeds`)·final 표(`n_seeds`)에 적용. 3절에 "표준편차는 시드 2개 이상일 때만" 한 줄.
- 테스트: `test_single_seed_std_shown_as_dash`.

### 7. 영상 후보와 규칙 비교 행 일치 (Minor)
- `run_rules_eval(..., rows_out=None, force=False)`(`run_selection.py:665`): rows_out을 주면 반복별 (키, 라벨, 규칙 출력)을 메모리로만 돌려준다(파일 안 씀). 기본값은 기존 동작 그대로.
- `run_final_rules`: final 공개 행(force=True)과 본인 녹화 반복별 출력을 `res["_rows"]`로 돌려주고, `run_final`이 꺼내 쓰며 요약 파일에는 쓰지 않는다.
- `run_selection.py:2194` `_rule_key`(mendeley (file,rep), rehab (set,rep), own/own2 (file,index)), `:2207` `rules_same_rows`, `:1971` `compare_rule_rows`: 후보가 채점된 행과 키가 같은 규칙 반복만 다시 집계해 비교(`rule_rows: same_rows`). 반복별 출력이 없으면 영상 후보는 비교하지 않음, 관절 후보는 전체 값(`all_rule_reps` 표시).
- 보고서 규칙 비교 표에 "규칙 집계 행" 칸.
- 테스트: `test_rules_reaggregated_on_candidate_rows`(전체 값과 비교하면 "낫다", 같은 행이면 "아님"), `test_rule_key_own2_uses_file_index`.

### 8. full_pick 미완료 표시 확인 (Minor)
- `run_selection.py:1836` `full_pick_flags`(allow_incomplete_used, stage1_complete=false).
- full_train(`:1757`): 경고 출력 + `full_rank.json`에 `full_pick_warning`. final(`:2247`): 표시가 있으면 LOCK 쓰기 전에 ValueError.
- 테스트: `test_incomplete_full_pick_warns_in_train_and_blocks_final`(LOCK 없음 확인).

### 9. report --smoke가 커밋 대상 덮어씀 (Minor)
- `run_selection.py:2556` `report_defaults(runs, smoke)`: 스모크면 `<runs>/report/model-selection-results.md`·PDF. `main`이 `--smoke`를 넘긴다. 도움말 문구 갱신.
- 테스트: `test_report_smoke_default_output_under_runs`(docs/model-selection-results.md mtime 불변).

### 10. VIDEO_FOLDS 제거
- `report_ms.py`에서 제거(쓰는 곳 없음 grep 확인).

### 11. 1단계 집계가 stage1_rank.json 검증을 거치지 않음
- `report_ms.py:131` `collect_stage1`: stage1_rank.json이 있으면 그 후보의 고른 설정·val 평균·표준편차·시드 수·종류 칸 F1·best epoch를 우선 사용(`validated=True`), 운동별 값·실행 epoch·시간만 실행 파일에서. 파일에 없는 후보는 직접 집계 + 표에 "(검증 전)". `:174` `stage1_rank_state`, 3절에 값 출처 문장(파일 없음·일부 미완료·전부 끝남).
- 테스트: `test_stage1_rank_json_preferred`, `test_stage1_without_rank_file_marked_unvalidated`.

### 12. balance_sources·시드 변동 한 줄
- 3절 `balance_sources: true`(val.json 기록, 없으면 설정 파일에서 읽음, `report_ms.py:337`), 8절 "흔들림에 시드 하나의 변동이 섞여 있다"(`:463`). 8절 처리 시간이 참고값이고 동률은 refit 값이라는 문구도 추가.
- 테스트: `test_balance_sources_and_seed_variation_lines`.

### 13. 루트 runs/·reports/
- `.gitignore`에 `/runs/`, `/reports/` 추가. 파일은 지우지 않았다(git status에서 `runs/`·`reports/`가 사라짐 확인).

### 14. 중간 보고서 표시
- `report_ms.py:729` `_status_banner`: 제목 바로 아래 "> **중간 보고서** — 생성 시각 …, 끝난 단계: …, 남은·진행 중 단계: …"(최종 관문 done이면 "최종 보고서").
- 테스트: `test_interim_banner`.

## 실행한 명령과 출력
```
cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_*.py -q -p no:warnings
312 passed, 1 skipped in 167.01s (0:02:47)

cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_dataset.py tests/test_dataset_v2.py tests/test_models_v2.py tests/test_report_v2.py -q -p no:warnings
80 passed in 24.08s
```
(-p no:warnings는 경고 출력만 줄인 것, 결과에는 영향 없음.)
중복 확인: `configs/split_ms.json` 747명, dups [].
라이선스 복사: `cmp` 두 파일 모두 일치.

## 고치지 못한 것 / 남은 일
- 커밋된 `docs/model-selection-results.md` 자체는 다시 만들지 않았다. `build_report`가 `ml/runs/ms/final`(LOCK·recommendation.json)을 열어 볼 수 있어, "final은 읽지 마라" 지시에 따라 실데이터로 report를 돌리지 않았다. 코드상 다음 생성부터 머리에 중간 보고서 표시가 자동으로 들어간다. 컨트롤러가 허용할 때 `python scripts/run_selection.py --stage report`로 다시 만들면 된다.
- 저장소 루트 `runs/ms_smoke2/`는 지시대로 지우지 않고 gitignore만 했다(컨트롤러가 확인 후 처리).
- 영상 후보의 본인 녹화 2 채점은 own2 클립이 `ml/data/interim/clips/own2/`에 만들어져 있어야 한다. 없으면 `no_clips`로 기록된다(클립 생성 여부는 확인하지 않음 — 데이터 폴더를 건드리지 않았다).
- 규칙 같은 행 비교에서 관절 후보도 반복별 규칙 출력이 있으면 같은 행 값을 쓰므로, test_own의 규칙 반복 집합이 모델보다 많던 caveat도 같이 줄어든다. 단 후보 meta의 키(file·index)와 규칙 키가 하나도 안 맞으면 관절 후보는 전체 값으로 대신한다(`all_rule_reps`로 표시됨).
