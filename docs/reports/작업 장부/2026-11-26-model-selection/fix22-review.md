# 판단 22 수정 검토 (커밋 3e771b1)

## 스펙 판정: ✅ 충족

| 요구 | 판정 | 근거 |
|---|---|---|
| common_val 분기만 변경, single_family·per_family 그대로 | ✅ | diff가 1938~1953행만 바꿈 |
| 1. 묶음마다 `_tie_pick(grp, latency, "val_mean", "val_ci")`로 대표 | ✅ | 1939~1944행 |
| 2. 대표만 모아 공통 val로 `_tie_pick` | ✅ | 1945~1947행 |
| 3. 반환 키 유지 + `by_family`·`top_by_family`·`family_tie_groups`, `tie_group`=대표 간 동률, `latency_missing` 합침(중복 없음), `top_by_val`=대표 중 공통 val 1위, `note`에 두 단계 | ✅ | 1948~1953행 |
| 4. 공통 val 조건은 대표만 검사, 하나라도 없으면 per_family | ✅ | 1946행 (`rep_es`) |
| 5. docstring·`base["rule"]` 갱신 | ✅ | 1918~1920, 1932행 |
| 새 테스트 2종(브리프 값, 대표/비대표 공통 val 누락) | ✅ | test_ms_final.py 627~672행 |

설계 262행("묶음을 넘는 비교·동률 판정은 공통 val")과 맞는다. 묶음 안 순위·동률은 자기 full val.

## 테스트가 새 규칙을 고정하는가
- `test_choose_recommendation_family_rank_uses_own_val`: 옛 규칙이면 세 후보를 공통 val로 정렬 → B(0.74, [0.72,0.76])가 1위, A(hi 0.72)·V가 겹쳐 동률 → 처리 시간 1.0인 B 추천. 새 규칙이면 V. 즉 옛 구현에서는 실패하고 새 구현에서만 통과하므로 규칙을 실제로 고정한다. ✅
- `rep_missing_common_goes_per_family` / `nonrep_missing_common_keeps_common_mode`: 조건 검사 대상이 대표뿐임을 양쪽에서 고정. ✅
- 기존 610·621행 테스트는 묶음당 후보가 1개(610) 또는 공통 val 없음(621)이라 결과가 같다는 보고서 설명이 맞다.
- 직접 실행: `pytest tests/test_ms_final.py -k "choose_recommendation or common_val"` 7 passed.

## 반환 키를 읽는 코드와의 정합
- final 단계(run_selection.py 2295~2350): `recommended`, `recommended_ids`만 사용 → 영향 없음.
- report_ms.py 703~706(`recommended_ids` 우선): 영향 없음.
- report_ms.py 556~566: common_val 모드는 else 분기로 `recommended`, `top_by_val`, `tie_group`, `mode`, `note`, `latency_missing`을 출력. 키는 모두 있어 깨지지 않는다. 다만 아래 Important 참고.

## 경계 조건
- 묶음에 후보 1개: `_tie_pick`이 그 후보를 대표로, `family_tie_groups[fam] == [id]`. 정상.
- mixed이면 joint·video 둘 다 있으므로 대표는 항상 2개 → 공통 val 비교가 항상 일어난다. 정상.
- 대표의 처리 시간 없음: 묶음 단계에서 동률이 없더라도 `_tie_pick`은 1위 자신의 누락을 `latency_missing`에 넣고(기존 동작), 공통 val 단계에서 다시 나오면 중복 제거된다. 동작은 맞음.
- 대표의 `common_val_ci`가 None: 동률 없음으로 처리되어 공통 val 1위 추천. 기존 규칙과 같은 처리.
- family가 "rules"인 항목: 두 단계 모두 무시(기존과 같음, ranking에 rules가 없으면 무관).

## 지적

### Critical
- 없음.

### Important
- report_ms.py 556~562: common_val 모드에서 새 키 `by_family`·`family_tie_groups`·`top_by_family`를 보고서에 전혀 표시하지 않는다. 관절 대표가 무엇이고 묶음 안에서 누구와 동률이었는지가 사용자 보고서에서 보이지 않으며, "1위 {top_by_val}" 표기는 이제 "대표 중 공통 val 1위"인데 전체 val 1위로 읽힌다. 526~527행 설명문도 "묶음 안 순위는 자기 full val" 규칙을 적지 않는다. 보고서 표시·설명 보완과 common_val 모드 보고서 테스트(test_ms_report.py에는 per_family 예만 있음)가 필요하다.

### Minor
- `test_choose_recommendation_latency_missing_merged_without_dups`는 이름과 달리 두 단계에 같은 id가 겹치는 경우를 만들지 않아 중복 제거를 실제로 검사하지 않는다(예: 관절 1개뿐인 대표의 처리 시간 없음 + 공통 val 동률이면 검사 가능).
- 첫 새 테스트의 `r["tie_group"] == [3, 1] or sorted(...) == [1, 3]`는 앞 조건이 뒤 조건에 포함돼 중복이다.
- common_val 분기 앞의 묶음별 루프와 per_family 분기 루프가 같은 계산을 두 번 한다(`reps`를 per_family에서 재사용 가능). per_family의 note "관절 1위·영상 1위"도 실제로는 동률 규칙이 적용된 대표이다(기존 문구).
- `_tie_pick`은 동률이 없어도 1위의 처리 시간 누락을 `latency_missing`에 넣어, 보고서가 "처리 시간이 없는 동률 후보"로 표시한다(기존 동작, 이번 변경으로 묶음 대표에도 적용).

## 품질 판정: 수정 필요 (Important 1건 — 보고서 표시만, 추천 로직 자체는 승인 수준)

## 재검토 1 (3e771b1..4712465)

### 지적별 해결 여부
- Important(보고서에 묶음 키 미표시, "1위" 표기 모호, 설명문 누락): **해결.** `report_ms.py`가 common_val 모드에서 "묶음 대표 중 공통 val 1위"로 표기하고, `by_family`·`top_by_family`·`family_tie_groups`를 하위 줄로 출력한다. 9.2 설명문에 "묶음 안 순위·동률은 자기 full val, 묶음을 넘는 비교·동률만 공통 val"이 들어갔다. `test_common_val_mode_recommendation_shows_family_keys`가 다섯 문구를 모두 고정한다.
- Minor(latency 중복 테스트가 중복 상황을 만들지 않음): **해결.** 처리 시간 `{2: 1.0, 3: 2.0}`이면 관절 동률 [1,2]에서 1이 누락되고(대표 A=1), 공통 val 동률 [3,1]에서도 1이 다시 누락된다. 중복을 제거하지 않으면 `[1, 1]`이 되므로 이제 실제로 중복 제거를 검사한다.
- Minor(tie_group 단언 중복): **해결.** `sorted(...) == [1, 3]` 하나로 정리.

### 새 문제
- 없음. mode 키가 없는 기존 recommendation(single_family·옛 파일)은 `cvm=False`라 예전 "1위" 문구가 그대로 나온다. per_family 분기는 손대지 않았다. 직접 실행: `test_ms_report.py`·`test_ms_final.py`의 관련 테스트 9개 통과.
- 사소한 점(조치 불필요): 새 테스트 주석 "대표(A 또는 B)"에서 대표는 실제로 A뿐이다. `fmt = lambda ...` 대입은 E731 스타일 경고 대상일 수 있다.

### 남은 지적(이번 수정 범위 밖, 1차 Minor 그대로)
- 묶음별 계산이 per_family 분기와 중복된다. per_family note의 "관절 1위·영상 1위" 문구도 그대로다.
- `_tie_pick`은 동률이 없어도 1위 자신의 처리 시간 누락을 "동률 후보"로 표시한다(기존 동작).

### 판정: 승인
