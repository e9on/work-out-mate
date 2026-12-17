# 최종 리뷰 지적 — 한 번에 고칠 목록

설계 근거: docs/specs/2026-11-26-model-selection-design.md 6.7(보충 커밋 8450a8e 포함).

## Important
1. 영상 후보를 test_own2로 채점하지 않음 — run_selection.py:1826-1834(`final_splits_for`가 영상 후보 test_own2를 None), :271-274(`clip_rows`가 own·own2 제외), report_ms.py:584-586. → 최종 관문 전용으로 own2 행을 허용하는 clip_rows 변형, 영상 후보 test_own2에 video_split 적용, test_own만 "영상 없음". 보고서 한계 5번 문구 정리(모순 제거).
2. 최종 추천이 관절·영상 후보를 다른 행의 val로 바로 비교 — run_selection.py:812, :1694-1711(full_rank), :1740-1769(choose_recommendation). → 설계 6.7 보충대로: full select의 probs_val.npz 행 키로 관절 후보 확률을 클립 공통 val 행으로 잘라 "공통 val" 점수와 부트스트랩 CI를 내고, 묶음을 넘는 비교·동률 판정은 이 값으로. 공통 행 없으면 관절 1위·영상 1위 각각 추천·둘 다 기록.
3. 동률 규칙 처리 시간이 full 모델로 측정되지 않음 — :1786-1797(final_latency), :1241-1255, :2010. → full_train refit 뒤 고른 설정 모델로 더미 입력 CPU 1스레드 ONNX 시간을 `_latency`(torch 대체 포함)로 재서 저장, final_latency는 그 값 사용. final 데이터 사용 금지.
4. ST-GCN BSD-2 전문 미커밋 — ml/wom_ml/models/gcn.py:10-13, .gitignore:17. → BSD-2 전문(저작권 표시·조건·면책)을 `ml/licenses/st-gcn-LICENSE.txt`로 커밋하고 gcn.py 고지에서 그 경로를 가리키게. (third_party/st-gcn/LICENSE 내용을 그대로 옮김.) MotionAGFormer(Apache-2.0)를 감싸는 pretrained_skel.py도 같은 방식으로 LICENSE/NOTICE 필요 여부 확인해 동일 처리.

## 머지 전 고칠 Minor
5. `split_fixed`가 고정 파일의 같은 (source,subject) 중복 기재를 조용히 덮음(data_ms.py) → ValueError + 테스트.
6. 시드 1개일 때 "± 0.000" 표시(report_ms.py:47-48, :288)와 val_std 표본 수 → n_seeds<2면 "-".
7. 영상 후보와 규칙 비교 행 불일치(run_selection.py:1830-1833, :1926, :2044-2046) → 규칙 점수를 그 후보가 채점된 같은 행으로 다시 집계해 "규칙보다 낫다" 판정.
8. full_train과 final이 full_pick.json의 `allow_incomplete_used`·`stage1_complete`를 확인하지 않음(:1517-1520, :1669, :1974-1989) → final은 그 표시가 있으면 LOCK 전에 거부, full_train은 경고 기록.
9. `--stage report --smoke`가 커밋 대상 docs/model-selection-results.md를 덮어씀(:2278-2287, :2329-2330) → 스모크면 기본 출력을 스모크 runs 폴더 아래로.
10. report_ms.py:17 `VIDEO_FOLDS` 미사용·설명 틀림 → 제거.
11. 보고서 1단계 집계가 stage1_rank.json 검증을 거치지 않음(report_ms.collect_stage1, :93-147) → stage1_rank.json 우선 사용.
12. 보고서에 `balance_sources: true`와 "흔들림에 시드 하나의 변동이 섞임" 한 줄씩 추가.
13. 저장소 루트 `runs/ms_smoke2/` 잔여물과 루트 `reports/`가 gitignore 밖 → `.gitignore`에 `/runs/`, `/reports/` 추가(파일 삭제는 하지 말고 무시만; runs/ms_smoke2는 컨트롤러가 확인 후 처리).
14. 커밋된 docs/model-selection-results.md는 중간 상태 → 파일 머리에 "중간 보고서(생성 시각, 끝난 단계)" 표시가 자동으로 들어가게.
