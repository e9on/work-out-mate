# Task 4 보고: Mendeley 7종

## 구현
- `ml/wom_ml/sources/mendeley.py` 아래쪽에 추가(기존 함수는 바꾸지 않음, import 3줄과 docstring 한 단락만 추가).
  - `FOLDER_MAP`: abs→abs, back→row, bicep_curl→curl, push_up→pushup, shoulder→shoulderPress, squat→squat, tricep→triceps.
  - `load_mendeley_all(pose_dirs, raw_dir) -> (reps, excluded)`, `load_mendeley_all_report(...) -> (reps, excluded, info)`, `summarize_all`, `needs_check(n)`(3 미만 또는 30 초과), `MIN_RANGE_BY_SIGNAL`.
  - 스쿼트: 기존 `load_mendeley_report`를 `pose_dirs` 순서대로 돌려 영상마다 먼저 처리된 결과를 쓴다(골반 신호, 기존 결과와 동일).
  - 나머지 6종: `EXERCISES[운동].signal` 신호 + `hysteresis_reps(min_range=신호별)`. 포즈 JSON 찾기는 pose_dirs 앞에서부터 `<폴더>__<품질>__<시점>__<stem>.json`, 없으면 `<stem>.json`.
  - subject = `m` + XXX(운동 공통). 라벨 `binary_labels(ex, bad)`(영상 단위). meta: file, view, quality, rep, start, end, extreme(스쿼트는 bottom), needs_check.
  - 제외 항목: `{file, exercise, reason}`(포즈 JSON 없음, 신호 못 구함, 반복 0회/움직임 없음).
- `ml/scripts/mendeley_report.py`: 요약 생성(재실행 가능).
- 파일명 예외: `bicep_curl/good/side/subject_003_bicep_good_side.mp4`처럼 파일명이 폴더명과 다른 영상이 있다. 경로(폴더)로 운동을 정해서 문제없다.

## 테스트
- `ml/tests/test_ms_mendeley.py` 9개: 폴더 대응, needs_check 경계, 컬 반복 수·라벨·meta, JSON 없음·평탄 신호 제외, 반복 적음 표시, pose_dirs 우선순위와 옛 이름 대체, 반환 형태, 신호별 min_range 존재, 스쿼트가 기존 로더와 같음(기존 데이터, 3명 정면).
- TDD RED: 구현 전 9개 전부 실패(AttributeError). GREEN: 구현 후 9 passed. (가짜 JSON은 사인 신호가 휴식 자세에서 시작하도록 고쳤다. 최대치에서 시작하면 첫 반복이 무장 전이라 빠진다.)
- 전체 `cd ml && python -m pytest -q`: 288 passed, 1 skipped (266초).

## 요약 재실행 명령
```
cd ml && python scripts/mendeley_report.py
# 기본 pose-dir: data/interim/pose/mendeley_mv7(먼저), data/interim/mendeley_pose. 출력: runs/ms/data_report/mendeley.json
# 명시: --pose-dir <새폴더> --pose-dir <기존폴더> --raw-dir <raw> --out <json>
```
이번 실행(추출 진행 중 스냅샷): 스쿼트 반복 1902개, 148영상(제외 2: subject_012 squat bad side / subject_021 squat good side, 4초 초과 1개만 찾음 등 v2와 같은 결과). abs는 추출된 일부만 반영. 나머지 5종은 "추출 대기"(포즈 JSON 없음으로 제외 목록에 있음). 추출이 끝나면 위 명령을 다시 돌려야 한다.

## 운동별 신호와 min_range 선택 근거(새 6종은 잠정)
| 운동 | 신호 | min_range | 근거 |
|---|---|---|---|
| squat | pelvis_height | 0.15 | v2 그대로(기존 로더 사용) |
| pushup | shoulder_height | 0.10(몸통 길이 비) | 푸시업 가동 범위가 얕아도 몸통 길이의 1할은 움직임. 잠정 |
| curl, row, triceps | elbow_angle | 30도 | 팔꿈치 굽힘은 정상 동작에서 수십~100도 이상 변함. 30도 미만은 흔들림으로 봄. 잠정 |
| shoulderPress | wrist_height | 0.30(몸통 길이 비) | 머리 위로 미는 동작은 몸통 길이의 절반 이상. 잠정 |
| abs | trunk_angle | 15도 | 실제 abs 12영상 확인: 5~95퍼센타일 폭이 대부분 25~75도, 하나(subject_005)는 8.5도(작은 크런치 또는 거의 안 움직임)라 제외됨. 15도 유지 |

## 자기 검토
- 스쿼트는 기존 결과와 meta(start/end/rep)까지 동일하다(테스트).
- 시점 폴더 3개(front/side/diagonal)는 폴더명을 그대로 view에 쓴다.
- `ml/data` 쓰기는 `runs/ms/data_report/mendeley.json`만. interim/pose는 읽기만 했다.

## 우려
- 새 6종의 min_range는 실데이터 요약을 본 뒤 조정해야 한다(abs만 일부 확인). 특히 shoulderPress(wrist_height)와 pushup(어깨 높이)은 시점별 편차가 클 수 있다.
- abs의 trunk_angle은 최대가 ~89도로 몰린다(위쪽 정점). 시점이 diagonal만 추출된 상태라 front/side에서도 같은지 확인이 필요하다.
- needs_check 기준(3~30)은 영상 하나가 약 460프레임(15fps, 30초)인 데이터에서 넓은 편이다. 스쿼트는 10~20이 정상 범위였으니 요약에서 분포를 보고 판단.
- 한 영상 안 반복이 전부 같은 라벨이라는 가정(영상 단위 라벨)은 그대로다.

## 수정 보고(리뷰 Important: 스쿼트 새 이름 JSON이 조용히 제외됨)
- 바꾼 것(`ml/wom_ml/sources/mendeley.py`, 기존 load_mendeley/load_mendeley_report는 그대로):
  - `_squat_all`: 어느 pose_dir에도 옛 이름(`<stem>.json`)이 없고 새 이름(`squat__품질__시점__<stem>.json`, `_find_pose`)만 있는 영상은 `_squat_from_new_pose`로 처리한다. 기존 골반 히스테리시스 함수(`pelvis_height`, `find_reps_by_pelvis`)와 같은 규칙(MIN_RANGE, MAX_REP_SEC)이다. 둘 다 없으면 "포즈 JSON 없음"으로 제외. 옛 이름이 있으면 그쪽이 우선(v2 일관성).
  - docstring(모듈 머리말, `_squat_all`, `load_mendeley_all_report`)을 실제 동작(스쿼트와 나머지 6종의 JSON 이름 탐색 차이)에 맞게 고쳤다.
- 테스트 추가: `test_squat_new_name_only_is_not_dropped`(새 이름만 있는 스쿼트 8반복 처리, 둘 다 없는 영상만 제외, 옛 이름이 있으면 우선). 수정 전 코드에서는 실패(RED), 수정 후 통과.
- 실행: `cd ml && python -m pytest tests/test_ms_mendeley.py -q` -> 10 passed. `tests/test_sources_v2.py`와 함께도 통과.
