# 판단 22 수정 — choose_recommendation 묶음별 순위

## 배경
설계 `docs/specs/2026-11-26-model-selection-design.md` 262행: "관절 후보 확률을 클립이 있는 공통 val 행으로 잘라 '공통 val' 점수와 그 신뢰구간을 내고, **묶음을 넘는 비교·동률 판정은 이 값으로** 한다."

지금 `ml/scripts/run_selection.py`의 `choose_recommendation`(1915행 부근)은 관절·영상이 섞이고 공통 val이 있으면(mode "common_val") **모든 후보**를 공통 val로 한꺼번에 정렬한다. 그래서 관절 후보끼리의 순위·동률까지 공통 val(클립 있는 행만)로 정해진다. 설계상 묶음 **안의** 순위·동률은 그 묶음 자신의 full val(`val_mean`, `val_ci`)로 정해야 한다.

## 고칠 것
mode "common_val" 분기만 바꾼다(single_family, per_family 분기는 그대로).
1. 묶음(joint, video)마다 `_tie_pick(grp, latency, "val_mean", "val_ci")`로 묶음 대표를 고른다(묶음 안 1위와 동률 → 처리 시간).
2. 묶음 대표들만 모아 `_tie_pick(대표들, latency, "common_val_mean", "common_val_ci")`로 최종 추천을 고른다(묶음을 넘는 비교·동률 판정은 공통 val).
3. 반환값: 기존 키 유지(`mode: "common_val"`, `recommended`, `recommended_ids`, `top_by_val`, `tie_group`, `latency_missing`, `note`) + `by_family`(묶음별 대표 id), `top_by_family`(묶음별 val 1위 id), `family_tie_groups`(묶음별 동률 목록). `tie_group`은 묶음을 넘는 공통 val 비교의 동률 목록, `latency_missing`은 두 단계의 누락을 합친 것(중복 없이). `top_by_val`은 묶음 대표 중 공통 val 1위. `note`에 두 단계를 모두 적는다.
4. 공통 val 조건 검사: 지금은 `all(e.get("common_val_mean") is not None for e in es)`로 모든 후보를 요구한다. 바뀐 규칙에서는 **묶음 대표**에 공통 val이 있으면 충분하다. 대표 중 하나라도 없으면 per_family 분기로 간다.
5. docstring과 `base["rule"]` 문구를 새 규칙에 맞게 고친다.

## 테스트 (ml/tests/test_ms_final.py)
- 기존 610·621행 부근 테스트가 새 규칙에서도 의미가 맞는지 확인하고, 기대값이 바뀌면 고친다(이유를 보고서에 적기).
- 새 테스트 `test_choose_recommendation_family_rank_uses_own_val`: 관절 후보 A(val 0.80, ci [0.78,0.82], common 0.70 ci [0.68,0.72]), B(val 0.75, ci [0.73,0.77], common 0.74 ci [0.72,0.76]), 영상 V(val 0.79, common 0.71 ci [0.69,0.73]). 처리 시간 모두 있음. 기대: 관절 대표는 A(자기 val 1위, B와 구간 안 겹침). 최종은 A와 V를 공통 val로 비교 → V(0.71) vs A(0.70) 구간 겹침 → 처리 시간 짧은 쪽. B는 공통 val이 가장 높아도 추천되지 않는다.
- 새 테스트: 관절 대표에 common_val_mean이 없으면 per_family로 간다. 대표가 아닌 관절 후보의 common이 없어도 common_val 모드가 유지된다.

## 실행
- `cd ml; OMP_NUM_THREADS=4 python -m pytest tests/test_ms_final.py -q` (지금 GPU에서 학습이 돌고 있으니 GPU 쓰는 테스트는 돌리지 말고, 이 파일만).
- 지금 백그라운드에서 `run_selection.py`가 실행 중이다. 파일 수정은 괜찮지만 `runs/` 폴더는 건드리지 말 것.
- 커밋 메시지 예: `fix(ml): 추천 — 묶음 안 순위는 자기 full val, 묶음을 넘는 비교만 공통 val(판단 22)` 끝에 빈 줄 후 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
