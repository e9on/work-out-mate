# Task 1 보고: 새 소스 로더와 Mendeley 포즈 추출

상태: DONE_WITH_CONCERNS. 커밋 92160c4 (push 안 함).

## 바꾼 것
- 새 파일: `ml/wom_ml/sources/{mendeley,rehab24_6,own2}.py`, `ml/scripts/extract_mendeley_pose.py`, `ml/tests/test_sources_v2.py`
- 수정: `sources/__init__.py`(Rep.source에 mendeley·rehab·own2), `paths.py`(PRIVATE_DEPTH3D, MENDELEY_RAW, MENDELEY_POSE, REHAB_RAW)
- 인터페이스: `load_mendeley(pose_dir, raw_dir)`, `load_mendeley_with_excluded(...)`(Rep과 제외 목록 `{file, reason}` 반환), `load_rehab(raw_dir)`, `load_own2(private_dir)`

## 시험
- TDD: 시험 먼저 작성 → import 실패 확인 → 구현 → 7개 통과. 합성 fixture(mendeley 3회·0회·포즈 없음, rehab 30/120fps·매핑·모캡 오류·런지, own2는 개인 파일).
- `cd ml; python -m pytest -q` → 140 passed. `-W error::RuntimeWarning`로도 통과(nanmean 경고 제거함).

## 포즈 추출 (Step 4)
- 영상 2개로 시험: 프레임당 검출기(YOLOX-m) 0.093초, 포즈(RTMPose-m) 0.013초. 스트라이드 1로 영상당 약 80초(150개면 약 3.3시간).
- 검출기가 병목이라 직전 프레임 키포인트로 만든 상자(15% 여유)를 재사용하고 30프레임마다(또는 믿을 점 8개 미만이면) 다시 검출하게 했다. 한 영상에서 전수 검출 결과와 비교: 키포인트 차이 중앙값 6px(영상 높이 1440), 반복 수 18 = 18로 동일.
- stride는 1(전 프레임)로 돌렸다. stride 2는 시험에서 빠른 반복이 합쳐지는 것(18→16개)을 확인해 쓰지 않았다.
- 전체 150개 실행: 18분 52초(영상 합 1131초), 150개 모두 ok, 실패 0, 사람 못 찾은 프레임 총 3. `ml/data/interim/mendeley_pose/_summary.json`.
- 영상 15fps, 810x1440, 약 470프레임. 모델은 로컬 캐시 파일만 사용(다운로드 없음). 영상은 `-I` 격리 모드로 실행.
- 터미널이 3분 뒤 자동으로 백그라운드 전환됐지만 한 번만 돌렸다(건너뛰기 기능으로 중복 실행 없음).

## 소스별 결과
### mendeley (스쿼트 150개 영상)
- Rep 1705개, 피험자 25명. 라벨 anyError 0: 911, 1: 794.
- 시점·품질별(영상 수 / 반복 수): diagonal good 24/309, diagonal bad 24/298 (반복이 나온 영상 수), front good 24/287, front bad 15/161, side good 24/315, side bad 25/335.
- 영상당 반복 수는 1~23(중앙 13~14 부근). 반복 길이(프레임) 5%/50%/95% = 11/19/27, 최대 234.
### 제외된 영상 14개 (모두 "반복 0회", 영상 단위)
- front bad 10개, front good 1개, diagonal 2개, side good 1개. 정면 영상은 2D 무릎 각도 최솟값이 132~156°로 130° 기준을 못 넘음.
- 전체 목록(파일, 평활 후 무릎 각도 최솟값): 004_bad_front 143, 006_bad_front 142, 006_good_front 132, 007_good_diagonal 166, 008_bad_diagonal 134, 008_bad_front 156, 009_bad_front 153, 013_bad_front 133, 014_bad_front 140, 017_bad_front 137, 018_bad_front 155, 019_bad_front 135, 021_good_side 44, 024_bad_front 156.
- 021_good_side는 최솟값이 44°인데 0회: 영상 시작부터 굽혀 있거나 서 있는 구간(152° 이상)이 없어 무장이 안 된 것으로 보임(원인 미확인).
### rehab (Squat+Lunge, 카메라 c17·c18마다 Rep 하나)
- 728개 Rep(카메라별 364). 스쿼트 382(anyError 0: 260, 1: 122), 런지 346(0: 156, 1: 190). 피험자 9명(r{person_id}).
- Segmentation의 스쿼트·런지 369행 중 mocap_erroneous=1은 스쿼트 4행(뺌). 구간 프레임이 npy 길이를 넘는 것은 없음. conf는 모두 1, NaN 관절 없음. 길이 15~170프레임.
- c18 orientation은 직교 카메라 규칙으로 바꿈(front↔profile, half-profile 그대로). 데이터 값은 'profile'이다('side' 아님).
### own2
- 161243(정상) 10개 라벨 0, 161325(하프) 10개 shallow=1, 161410 제외. 각각 11회를 찾고 11번째만 뺌. 길이 36~77프레임. 영상 해상도 480x640이라 기존 LITE_WH와 일치.

## 판단과 우려
1. 2D 무릎 각도 규칙(145/152/130°)은 3D용으로 정해진 값이다. 정면 시점에서는 무릎 굽힘이 투영에서 줄어 front bad 25개 중 10개가 0회가 됐고 front 전체의 반복 수도 적다(front bad 161개 vs side bad 335개). 그래서 front bad가 시점 간 불균형을 만든다. 2D에 맞춘 임계값이나 다른 반복 분할(예: 엉덩이 높이)을 쓸지는 Task 2 이후에 결정이 필요하다.
2. 반복 수가 영상마다 1~23으로 퍼져 있어 일부 영상은 분할이 틀렸을 가능성이 있다(반복 수 1~3인 영상 6개). 이번엔 영상별 정답 반복 수를 모르므로 검증하지 않았다. 반복 수 2개 이하인 영상을 육안 확인하는 것을 권한다.
3. Mendeley 라벨은 영상 단위(bad 영상의 모든 반복 = 1)라 bad 영상 속 정상 반복이 라벨 잡음이 된다. 설계상 알려진 한계다.
4. 사람 상자 추적은 한 명만 찍힌 영상 전제다. 뒤에 다른 사람이 있는 영상은 확인하지 않았다(사람 못 찾음은 총 3프레임이라 검출 자체는 안정적).
5. 추출 JSON·영상·개인 파일은 모두 git 밖(ml/data/ 무시, private 폴더 무시). 커밋에는 코드와 시험만 있다.

---

## 수정 1회차 (리뷰 반영)

바꾼 것
- mendeley 반복 분할을 무릎 각도에서 골반(엉덩이 중점) 높이 히스테리시스로 교체: 골반 y/다리 길이 → 5·95퍼센타일 범위의 0.35·0.65. 범위가 0.15 다리 길이 미만이면 제외. 깊이 조건 없음. 포즈 JSON은 그대로(재추출 없음).
- 4초(영상 fps/stride로 프레임 수 환산, 15fps면 60프레임) 넘는 반복은 제외하고 영상별·전체 개수를 기록. 영상별 반복 수가 10 미만 또는 20 초과면 needs_check. 이 정보와 시점×품질 표는 `_summary.json`(영상별 `reps`, 최상위 `_reps_table`, `_reps_info`)에 기록(`write_summary`). 무릎각 방식 관련 설명(굽힌 채 시작 등)은 코드·docstring에서 정리.
- rehab: 끝 프레임이 길이와 같으면 마지막 프레임으로 자르고, 그래도 건너뛴 (반복, 카메라)는 `load_rehab_with_skipped`가 목록으로 돌려줌. head는 Head_end(5), nose는 Head(4).
- own2 docstring을 '평가 전용(test_own2)'으로 수정.
- 시험 추가: 얕은 반복(무릎각 170° 고정)도 골반 방식이면 3개 잡힘, 4초 초과 제외·개수 기록, 요약 파일, rehab 경계 프레임, extract 스크립트의 pick_person·box_from_keypoints.

시점×품질별 반복 수(Rep, 영상 150개 중 148개 사용)

| 시점 | good | bad |
|---|---|---|
| front | 334 | 314 |
| side | 324 | 311 |
| diagonal | 306 | 313 |

- 총 Rep 1902(anyError 0: 964, 1: 938), 피험자 25명. 이전 무릎각 방식은 1705(front bad 161). 이제 시점·품질 간 균형이 맞는다.
- 영상당 반복 수 중앙 13, 최소 2, 최대 22. needs_check 28개 영상(`_summary.json`의 `_reps_info.needs_check`). 4초 초과로 빠진 반복 13개.
- 제외 영상 2개(모두 "반복 0회, 찾은 1개 모두 4.0초 초과"): subject_012_squat_bad_side, subject_021_squat_good_side. 골반 높이로 한 번의 긴 구간만 잡힌 것(원인 미확인, 눈으로 확인 권장).
- rehab: Rep 730개(이전 728 + PM_117a Ex5 반복 9의 두 카메라), 건너뛴 행 0.

시험 출력
```
$ python -W error::RuntimeWarning -m pytest -q      (cd ml)
146 passed in 20.43s
$ python -m pytest -q ml/tests/test_sources_v2.py
13 passed
```
