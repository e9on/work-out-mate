# Task 6 보고: PhysioVision 컬

## 구현
- `ml/wom_ml/sources/physiovision.py`: `load_physiovision(csv) -> (list[Rep], list[dict])`, `is_scorable(rep)`, `parse_id`, `summarize`.
- 관절 변환은 기존 `skeleton.from_mediapipe33`을 재사용했다(새로 짜지 않음). 원본에 visibility 열이 없어 conf는 모두 1이다.
- 라벨은 `make_labels("curl", ...)`. 반복 자르기는 `mendeley.cut_reps(seq, "elbow_angle")`를 재사용했다.
- 테스트: `ml/tests/test_ms_physiovision.py` 8개(test_label_columns, test_mediapipe_to_h36m_shape, test_unknown_synthetic_excluded_from_scoring 포함).

## TDD
- RED: 구현 전 `ImportError: cannot import name 'physiovision'`로 수집 실패.
- GREEN: 8 passed. 전체 `cd ml && python -m pytest -q`: 305 passed, 1 skipped. 실데이터에서 히스테리시스가 437/539개 영상을 버리는 것을 발견해 규칙을 고치고(아래) 테스트를 새 규칙에 맞게 바꿨다.

## 실/합성 근거와 결정
- `dataset-metadata.json`: 부제 "mixed with real and synthetic data", 키워드 synthetic, 설명에 증강(시간 왜곡, 좌표 지터, 진폭 배율) 적용.
- video_id 패턴: `vid_NNNN_orig` 49개, `vid_NNNN_aug_K` 490개(원본 1개당 aug_0~9). 원본 번호가 클래스별로 묶임(Drag 1~8, Half 9~16, Heave 17~24, Perfect 25~41, Swing 42~49).
- 결정: `_orig` -> synthetic=False, `_aug_K` -> True. 이 패턴 밖 id는 None(채점 제외). `is_scorable`은 synthetic is False만 True. 합성은 학습 전용.
- 좌표: 0~1 정규화가 아니라 MediaPipe 월드 좌표(미터, 엉덩이 중점 원점, y 아래)로 판단(코 y=-0.54, 손목 y=+0.19, 범위 x -0.43~0.40, y -0.77~0.89). 그래서 종횡비 보정 없이 (x,y)를 그대로 쓴다.

## 브리프에서 벗어난 점(승인 필요)
1. subject: 브리프는 `vid:<video_id>`지만 `vid:<NNNN>`(원본+증강 10개 묶음)으로 했다. 영상 id 그대로면 원본이 val, 그 증강본이 train에 들어가 누수가 생긴다. 패턴 밖 id는 `vid:<video_id>`. 되돌리려면 `parse_id` 한 곳만 바꾸면 된다.
2. 반복 자르기: 클립은 약 72프레임(16~86)이라 올라가기만 하거나(반복이 안 닫힘) Half처럼 폭이 30도 미만이라, 히스테리시스만 쓰면 539개 중 437개가 "반복 0회"로 버려진다(Half 원본 폭 최소 15.5도). 그래서 히스테리시스가 2회 이상이면 자르고, 0~1회면 영상 전체를 반복 1회로 쓴다(MyDeadlift와 같은 방식, meta segmented=False, n_hyst_reps 기록). 신호를 못 구할 때만 제외한다.

## 실데이터 요약(클래스별; 채점 가능 = 실제 `_orig` 영상 기준)
| 클래스 | 영상 | 반복 | 채점 가능 영상 | 채점 가능 반복 | 제외 |
|---|---|---|---|---|---|
| Perfect | 187 | 196 | 17 | 18 | 0 |
| Drag | 88 | 89 | 8 | 8 | 0 |
| Half | 88 | 88 | 8 | 8 | 0 |
| Heave | 88 | 89 | 8 | 8 | 0 |
| Swing | 88 | 88 | 8 | 8 | 0 |
- 합계 539영상 -> 550 반복(실제 50, 합성 500), 제외 0, subject(묶음) 49개. 전체 자르기 결과: 히스테리시스 0회 437, 1회 91, 2회 11영상(2회인 11영상만 22개로 잘림).
- 반복 길이 8~86프레임, 중앙값 70. 요약 JSON: `ml/runs/ms/data_report/physiovision_summary.json`.

## 우려
- 채점 가능한 실제 데이터가 클래스당 8개(Perfect 18)로 아주 적다. 채점 신뢰도가 낮고, 이 소스 점수는 참고용이다.
- 사람 정보가 없다(no_person=True). 49개 원본이 서로 다른 사람인지 모른다.
- 월드 좌표를 (x,y)로 투영했는데 촬영 시점(정면/측면)을 모른다. 3D z는 쓰지 않았다. 팔꿈치 각도 2D가 시점에 따라 왜곡될 수 있다.
- 합성이 실제 원본의 증강이라 학습 분포가 49개 동작의 변형에 치우친다. 라이선스 CC-BY-SA-4.0(상업 출시 시 배포용 학습 데이터 사용은 SA 조건 검토 필요).
