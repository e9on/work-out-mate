# Task 3 보고: 반복 자르기와 버티기 조각

## 구현 (`ml/wom_ml/segment.py`)
- `signal_of`: 8개 신호(pelvis_height, shoulder_height, hip_angle, elbow_angle, wrist_height, trunk_angle, ankle_spread, ankle_height). 무효 프레임 NaN, 모르는 이름은 ValueError. 방향 규약(쉼=작음, 깊음/높음/굽힘=큼)을 모듈 docstring에 표로 적음.
- `hysteresis_reps`: v2 Mendeley와 같은 원리(NaN 보간, 5프레임 중앙값, 5·95퍼센타일 정규화, 0.35/0.65). (start, end 포함, extreme=구간 내 정규화 최대 프레임).
- `windows`: 2초 창, 1초 이동, 모자란 창 버림.
- `hold_segment`: (start, end 미포함) 또는 None. 2D·3D 모두 받음(마지막 채널이 conf).
- v2 파일(mendeley.py)은 건드리지 않음.

## 테스트
- `ml/tests/test_ms_segment.py` 9개 통과. 전체 `python -m pytest -q` 통과(커밋 전 1회).
- TDD RED: segment 모듈이 없어 수집 단계 ImportError. GREEN: 구현 후 8/9, hold 가장자리 번짐 수정 후 9/9.
- 테스트: 사인 10주기=10회, 평탄/전부 NaN=빈 목록, min_range, NaN 10% 혼입, windows, hold 앞뒤 1초 제거(±0.2초), 접힌 몸=None, 신호 전부(형상·NaN·방향/정규화).

## hold_segment 확인 (EC3D 플랭크 103개, 3D, fps=30)
- fps: EC3D 논문(arXiv 2208.03257 HTML)에 "frame rate of 30 fps"로 적혀 있음. 시퀀스는 약 45~89프레임(1.5~3초)로 짧다.
- 시작값 160°는 부적합: 정상 플랭크 3D 어깨-엉덩이-발목 각도가 최대 중앙 161°, 최소 147°라 71/103개가 None. 등 굽음(hunchBack)은 최대각 중앙 146°(최대 157°)라 전부 탈락 -> 오류 자체가 각도를 바꾸므로 라벨 누출 위험. 허리 꺾임은 최대 178~180°.
- 조정: 각도 하한 160° -> 90°(자세 오류와 무관하게 몸이 접힌 경우만 거름. 등 굽음 최소각 101°).
- 속도: 하위 30%만 쓰면 이미 가만한 2초 조각도 일부만 남음. EC3D 0.5초 평균 속도 중앙 0.11, 90분위 0.25 몸길이/초 -> 바닥 0.15 몸길이/초 추가(`max(p30, 0.15)`).
- 결과: None 0개. 남는 비율(평균) 정상 0.96, 허리 꺾임 0.65(최소 0.28), 등 굽음 0.79.
- 중앙 이동 평균이 움직임 가장자리를 0.25초 번지게 해 끝을 w/2프레임 되돌림(곧은 프레임 안에서만).

## 바뀐 파일
- 새로: `ml/wom_ml/segment.py`, `ml/tests/test_ms_segment.py`

## 우려
- 허리 꺾임 클래스는 평균 65%만 남고 일부는 28%: 움직임이 커서 잘림. 라벨별 길이가 달라져 모델이 길이로 구분할 수 있음(2초 창이 안 나오는 짧은 조각도 생김). 소스 로더에서 hold 구간이 2초 미만일 때 처리(원 조각 사용 등) 결정 필요.
- EC3D 조각 자체가 2~3초라 `windows`(2초)는 사실상 1~2개.
- 2D 영상에서 각도는 시점에 따라 다르므로 90° 하한이 2D에서도 안전한지는 실영상 확인 전. 신호별 방향은 합성 테스트로만 확인(실데이터는 로더 작업에서).
- trunk_angle(복근)은 수평 기준 각이라 카메라가 정면이면 의미가 약함.
