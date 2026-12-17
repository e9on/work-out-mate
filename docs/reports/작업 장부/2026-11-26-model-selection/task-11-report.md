# Task 11 보고: 영상 클립 캐시

## 구현
- `ml/wom_ml/clips.py`: `clip_path`, `rep_id`, `has_video`, `load_clips`(+`missing_clips`), 계획(`plan_job`)·그리기(`render_video`)·`build_clips`.
- `ml/scripts/build_clips.py`: 명령줄(`--sources`, `--clips-root`, `--limit-videos`). 데이터 폴더 밖, 경로는 `wom_ml.paths`/인자.
- 클립 `ml/data/interim/clips/<source>/<id>.npy` = (16,224,224,3) uint8 **RGB**. id는 소스별로
  mendeley `<운동>__<파일stem>__r###`, mydeadlift `<폴더>__<stem>__r###`, mohamad `<품질>__<stem>__r###`,
  rehab `<운동>__<video_id>__<cam>__r###`, own/own2 `<json stem>__r###` (영문·숫자·._-만; id 겹치면 ValueError).
- 이어서 돌기: 이미 있는 `.npy`는 건너뜀(임시 파일에 쓰고 교체). 영상·포즈 JSON이 없는 반복은 `missing`(이유 포함), 읽기 실패는 `failed`로 기록하고 계속. 같은 영상의 반복은 영상을 한 번만 훑는다. rehab은 zip에서 영상 하나씩 클립 폴더 아래 임시 폴더에 풀고 지운다.
- 기록: `<clips-root>/_summary.json`(소스별 수·missing·failed·상자 방식·끝 채움), `<source>/_index.json`(클립별 box_method, 상자, 영상 프레임 구간).
- 프레임: 반복 구간을 `np.linspace(...,16)` 반올림. JSON 소스는 JSON 프레임 i = 영상 프레임 i*stride. rehab은 start·end가 30fps 프레임(=영상 프레임). 영상이 구간보다 짧으면 마지막 프레임으로 채우고 `padded`로 셈.
- 상자: 구간의 상자를 합집합 → 중심 기준 1.25배 → **정사각형(긴 변)** → 이미지 안으로 밀기 → 벗어나면 0 채움 → 224 INTER_AREA.

## 소스별 상자 방식
| 소스 | 방식 |
|---|---|
| mendeley | 1) 포즈 JSON의 `box`(새 `interim/pose/mendeley_mv7`가 있으면 그것) → `json_box`. 2) box 없는 옛 JSON(`mendeley_pose`)만 있으면 2D 관절 최소·최대 → `joint_minmax`. (지금은 mv7 폴더가 아직 없어 스쿼트는 전부 joint_minmax) |
| mydeadlift, mohamad | 포즈 JSON `box` 합집합(`json_box`). box가 전부 null이거나 키 없으면 관절 최소·최대, 관절도 없으면 프레임 전체(`full_frame`) |
| rehab | 2D 관절(30fps, 영상 해상도 화소 좌표 확인됨: c17 1920×1080, c18 1080×1920) 최소·최대 |
| own2 | 관절 최소·최대(lite 480×640). 구간은 `own._lite_load`로 다시 구함(meta에 start·end 없음; JSON 프레임 = 영상 프레임 1:1, 1364 = 1364 확인) |
| own | 영상 mp4가 저장소에 없어 전부 missing(`has_video` False). 영상이 생기면 lite 녹화(diag45 등)만 own2와 같은 방식으로 처리. rtm-litebox(영상 20회)는 미구현 |

Mendeley 옛 JSON → 새 JSON 대응: 로더 `_find_pose` 순서(mv7 먼저)로 JSON 목록을 모으고, 로더가 쓴 첫 JSON의 start·end를 영상 프레임으로 바꾼 뒤 box 키가 있는 첫 JSON의 프레임으로 다시 바꿔 상자를 모음.

## 테스트
`ml/tests/test_ms_clips.py` 13개(가짜 영상 30프레임, cv2로 tmp 생성): `test_clip_shape_uint8`, `test_box_union_scaled_125`, `test_missing_clip_reported` 외 stride 대응, 옛 JSON→관절 상자/새 JSON→box, full_frame 대체, rehab zip, 영상 짧음 채움, id 중복, 자르기·균등 프레임·관절 상자 단위.
- RED: `from wom_ml import clips` ImportError(수집 오류).
- GREEN: 13 passed. 전체 `tests/test_ms_*.py` 결과는 아래 "전체 시험".

## 짧은 실데이터 확인(소스별 영상 1개, 결과 삭제함)
cv2 5.1.0을 전역 파이썬 3.11에 설치함(`pip install opencv-python`). `--limit-videos 1`을 scratch 폴더에 실행(7초): mendeley 15개(joint_minmax), mydeadlift 1(json_box), mohamad 1(json_box), rehab 5(joint_minmax), own2 10(joint_minmax), own 12 missing(영상 없음). failed 0, padded 0. 몽타주로 사람이 가운데 들어오고 프레임 순서가 맞는 것을 눈으로 확인. 시험 출력은 지움(`ml/data` 아래에는 아무것도 쓰지 않음).

## 전체 실행 명령(컨트롤러가 실행, 수 시간)
```
cd C:\Coding\work-out-mate\ml
python scripts\build_clips.py
```
끊기면 같은 명령. Mendeley 6종 관절 추출이 끝난 뒤 다시 돌리면 그때부터 json_box가 늘고 missing이 줄어든다. 단, **이미 joint_minmax로 만든 클립은 건너뛰므로**(상자 방식 갱신 안 됨) 추출 완료 후에 돌리는 편이 낫다(또는 mendeley 클립 폴더를 지우고 재실행). 일부만: `--sources mendeley rehab`.

## 자기 검토 / 우려
1. 정사각형 맞춤은 브리프에 없는 내 결정(사람 비율 보존). 세로로 긴 영상(Mendeley 810×1440)은 상자가 이미지보다 넓어져 좌우에 검은 띠가 생긴다. 찌그러뜨려 채우는 쪽이 낫다면 `crop_resize(square=False)`로 한 줄 바꾸면 되나 이미 만든 클립은 다시 만들어야 한다.
2. `load_clips`는 하나라도 없으면 None(스택 배열을 못 만들어서). 어느 것이 없는지는 `missing_clips(meta)`가 위치 목록으로 준다. 요소별 None이 필요하면 알려 달라.
3. own 영상(angle-test 쪽)은 저장소에 mp4가 없다. own2만 클립이 생긴다.
4. mohamad는 `no_person`(관절이 안 잡히는 영상)이라 json_box가 null이면 프레임 전체를 쓴다(소스 meta로 구분 가능).
5. 이미 있는 클립은 내용을 검사하지 않고 건너뛴다(교체 쓰기라 깨진 파일은 안 생김).
6. 용량: 클립 하나 약 2.4MB. 반복 약 4400개 전체면 약 10GB(D 드라이브).
7. `load_clips`로 대량(수천) 한 번에 올리면 메모리가 크다. 학습 쪽에서 배치 단위로 `np.load`를 쓰는 편이 안전(Task 후속 판단).

## 수정 보고 (리뷰 반영)
- [Important] Mendeley 스쿼트의 구간 기준 JSON을 로더 `_squat_all`과 같게 맞춤: 옛 이름 `<stem>.json`(pose_dirs 순서) 우선, 없을 때만 새 이름. 뒤의 JSON은 box 전용(영상 프레임으로 환산해 대응). 스쿼트 외 6종은 `_find_pose` 순서(새 이름 우선) 유지. `clips.py`의 `_mendeley_job`.
- 테스트: `test_squat_segment_follows_old_json_stride_box_from_new`(옛 stride 1·새 stride 2 → 프레임 4..24, 상자는 새 JSON), `test_squat_only_new_json_uses_new_json_stride`, 틀린 주석 정리한 `test_legacy_json_uses_new_json_box_else_joint_minmax`.
- [Minor] `plan_job`이 예외를 `Failed`로 돌려주고 `build_clips`가 failed("계획 실패 ...")로 기록하며 계속 감. 테스트 `test_plan_exception_recorded_as_failed_and_build_continues`(깨진 JSON).
- 명령: `cd ml && python -m pytest tests/test_ms_clips.py -q` → `16 passed in 0.38s`. ml/data에는 쓰지 않음.
