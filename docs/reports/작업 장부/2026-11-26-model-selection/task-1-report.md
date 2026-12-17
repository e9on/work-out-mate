# Task 1 보고: 운동 정의 한곳에 모으기

## 구현
- `ml/wom_ml/exercises.py` 신설: `ExerciseDef(key, kinds, hold, signal)`, `EXERCISES`(19개, bench 포함), `HEAD_LABELS`(종류 칸 + 마지막 anyError), `V2_EXERCISES`, `ANY`.
- `ml/wom_ml/sources/__init__.py`: 칸 정의를 exercises에서 가져옴. `Rep.source`·`Rep.exercise`는 `str`. 도우미(empty_labels, fill_any_error, make_labels, binary_labels)는 전체 운동 칸(`ALL_HEAD_LABELS`)을 쓴다.
- 중요한 결정: `sources.HEAD_LABELS`는 v2 세 운동(squat/lunge/plank)만 담는다. dataset.build_arrays·train·run_all 등이 HEAD_LABELS 전체를 돌며 머리를 만들고, 기존 테스트(test_dataset)가 키 순서 3개를 확인하므로, 전체를 넣으면 v2 재현 경로가 깨진다. 새 운동 칸은 `wom_ml.exercises.HEAD_LABELS`와 `sources.ALL_HEAD_LABELS`로 접근한다.

## 테스트
- 새 `ml/tests/test_ms_exercises.py` 5개 통과. 전체 `python -m pytest -q`: 264 passed.

## TDD 증거
- RED: 구현 순서상 exercises.py를 먼저 작성한 뒤 테스트를 돌렸기 때문에 "모듈 없음" 실패는 직접 보지 못했다(정직하게 기록). 대신 sources 수정 전 실행에서 `test_binary_only_exercise`가 `KeyError: 'pushup'`로 실패(1 failed, 4 passed).
- GREEN: sources 수정 후 5 passed, 전체 264 passed.

## 바뀐 파일
ml/wom_ml/exercises.py(새), ml/wom_ml/sources/__init__.py, ml/tests/test_ms_exercises.py(새)

## 우려
- 브리프의 "sources가 HEAD_LABELS를 exercises에서 가져온다"를 v2 부분집합으로 해석함. 이후 작업이 새 운동으로 build_arrays 등을 돌릴 때는 `ALL_HEAD_LABELS`/`exercises.HEAD_LABELS`를 쓰도록 바꿔야 한다.
