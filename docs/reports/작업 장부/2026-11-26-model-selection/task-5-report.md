# Task 5 보고: MyDeadlift, mohamad 푸시업

## 구현
- `ml/wom_ml/sources/mydeadlift.py`: `load_mydeadlift(pose_dir, raw_dir)`, `summarize`. 폴더 `Gerakan Benar`는 정상, `Lutut Lebih Jari Kaki`는 kneeForward, `Punggung Bungkuk`는 roundBack(`make_labels`). `*.mp4`만 보므로 `.bad_hash`는 무시된다. subject는 `_Sxx_`를 `dl_Sxx`로 쓴다. 포즈 JSON이 없으면 제외 목록에 사유를 남긴다.
- `ml/wom_ml/sources/mohamad.py`: `load_mohamad`, `summarize`. `Correct sequence`는 0, `Wrong sequence`는 1(`binary_labels("pushup", bad)`). subject는 `vid:<파일이름.mp4>`이고 meta에 `no_person=True`가 있다.
- `ml/wom_ml/sources/mendeley.py`: 공용 함수 `cut_reps(seq, signal_name, sign=1)`만 추가했다. 기존 `load_mendeley*`와 `load_mendeley_all`은 한 줄도 바꾸지 않았다. 새 로더 둘이 이 함수로 자른다(신호 → `hysteresis_reps`, `MIN_RANGE_BY_SIGNAL` 사용, `_seq_from_doc` 재사용).
- 포즈 JSON 이름은 `<폴더>__<영상 stem>.json`이다.
- 반복 길이 상한(MAX_REP_SEC)은 쓰지 않는다. 영상이 대부분 반복 1회짜리 짧은 클립이라 의미가 없다.

## 실데이터에서 확인한 것
- MyDeadlift 파일 이름은 `GB|LLK|PB_Sxx_Rnn.mp4`로 `_Sxx_` 패턴이 맞다. subject는 7명(S01~S07)이고 세 폴더에서 같은 번호를 같은 사람으로 본다. `Rnn`은 한 사람 안의 영상 번호이고, 영상 하나가 반복 1회다.
- 클립이 굽힌 자세에서 시작해 서고(가운데) 다시 굽힌다. `hip_angle`(굽힐수록 큼)을 그대로 쓰면 189개 영상이 전부 반복 0회가 된다. 그래서 부호를 뒤집어(`sign=-1`) 자르면 189개 모두 정확히 1회가 나온다.
- 자른 구간은 클립의 약 42~76%(중앙 약 61%)다. 바닥 자세 앞뒤 일부는 잘린다.
- mohamad 영상은 대부분 반복 1회이고, 2회짜리가 2개 있다(1회 98개, 2회 2개). 파일 이름은 100개 모두 겹치지 않는다.

## 실데이터 요약 (`ml/runs/ms/data_report/mydeadlift_summary.json`, `mohamad_summary.json`)
| 소스 | 클래스 | 영상 | 반복 | 제외 |
|---|---|---|---|---|
| MyDeadlift | 정상(Gerakan Benar) | 81 | 81 | 0 |
| MyDeadlift | kneeForward | 54 | 54 | 0 |
| MyDeadlift | roundBack | 54 | 54 | 0 |
| mohamad | Correct(0) | 50 | 50 | 0 |
| mohamad | Wrong(1) | 50 | 52 | 0 |

- MyDeadlift subject는 7명이다. mohamad subject는 100개이고, 영상마다 하나라 실제 사람 수가 아니다.
- 반복 길이 프레임 수는 39~112(중앙 66)다.

## TDD
- RED: 테스트를 먼저 썼고, `ImportError: cannot import name 'mydeadlift'`로 수집 단계에서 실패했다.
- GREEN: `tests/test_ms_new_sources.py` 7개가 통과했다. 테스트는 `test_deadlift_labels_map`, `test_deadlift_subject_parsed`, `test_deadlift_ignores_bad_hash_and_missing_pose`, `test_deadlift_still_video_excluded`, `test_mohamad_no_person_flag`, `test_mohamad_multiple_reps_per_video`, `test_mohamad_summary`다.
- 전체 `python -m pytest -q`: 296 passed, 1 skipped(새 테스트 7개 포함, 커밋 전 확인).

## 자기 검토 / 우려
- 데드리프트 자르기에서 바닥 쪽 구간이 잘린다. 무릎이 앞으로 나가거나 등이 굽는 오류는 바닥 근처 자세에서 드러날 수 있다. 영상 전체를 반복 1회로 쓰는 것이 나을 수 있어 Task 선정 때 비교하면 좋다(`meta["start"/"end"]`로 원 프레임 위치는 남아 있다).
- mohamad는 사람 정보가 없어 사람 단위 분할이 영상 단위가 된다. 같은 사람이 여러 영상에 있으면 분할 누수가 생길 수 있다(`no_person`으로 구분 가능).
- mohamad Wrong 영상 두 개가 반복 2회라 반복 수(52)가 영상 수(50)보다 많다.
- `MIN_RANGE_BY_SIGNAL`(hip_angle 20도, shoulder_height 0.10)은 실데이터에서 제외 0건이라 조정이 필요 없었다.

## 수정 (컨트롤러 결정: MyDeadlift는 영상 전체를 반복 1회로)
- `mydeadlift.py`: 히스테리시스로 자르지 않고 `hip_angle` 신호가 유효한 첫~마지막 프레임을 반복 1회로 쓴다(`start`/`end` = 유효 구간 끝점). meta에 `segmented=False`, 참고용 `n_hyst_reps`(부호를 뒤집은 히스테리시스 반복 수)를 남긴다. 유효 프레임이 2개 미만이면 제외한다. 요약 JSON에 `n_hyst_reps_hist`를 추가했다. mohamad는 그대로다.
- 테스트: 자르기 제외 테스트를 `test_deadlift_whole_clip_is_one_rep`(앞 5·뒤 3프레임 미검출 → 5~116, 112프레임)와 `test_deadlift_no_valid_joints_excluded`로 바꿨다.
- 명령: `python -m pytest -q tests/test_ms_new_sources.py tests/test_ms_mendeley.py` → 18 passed.
- 실데이터 요약 다시 생성: 반복 189(정상 81, kneeForward 54, roundBack 54), 제외 0, `n_hyst_reps_hist = {"1": 189}`(반복이 2회 이상 섞인 클립 없음), subject 7명. 반복 길이 63~184프레임(중앙 109)으로 늘었다.
