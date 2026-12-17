# Task 7 FMS 보고

## 구현
- `ml/wom_ml/sources/fms.py`: `load_fms(root) -> (list[Rep], list[dict])`, `to_h36m(frames)`, 상수 `KINECT`(32관절 순서), `MOVEMENTS`, `MAX_SCORE`.
- 에피소드(파일) 1개 = Rep 1개, 정면·측면이 각각 Rep(meta: view, movement, episode, score, scores, file). subject = sNN, source = "fms".
- 점수 = 3명 중앙값. 만점 미만이면 anyError 1(m02 만점 2, 나머지 3). 종류 칸은 -1(`binary_labels`). 0점은 제외 목록에 `"pain_score_0"`.
- 추가 제외 사유: 점수 없음, 알 수 없는 동작, "몸이 검출된 프레임 없음"(모든 프레임 bodies 비어 있음).
- 변환 H36M 대응: pelvis=PELVIS, 엉덩이·무릎·발목·어깨·팔꿈치·손목은 같은 이름(좌우는 사람 기준), spine=SPINE_CHEST, neck=NECK, nose=NOSE, head=HEAD.
- conf는 이진: confidence_level>=1이면 1, 0이면 무효(좌표 0, conf 0). 근거: 레벨 1(LOW)은 추정값이지만 좌표는 쓸 만하고, 3단계 연속값은 다른 소스와 conf 분포가 달라진다. REHAB(모캡 conf 1)과 같은 이진. 몸이 없는 프레임은 전 관절 conf 0. 비유한 값도 무효. NaN 없음.
- 좌표는 컬러 영상 화소(`joint_position_2d_color`, 1920x1080 기준).

## 관절 순서 상식 검사 (s01_m01 front, 가운데 프레임)
- 3D y는 아래가 +(Kinect 좌표): HEAD(26) y=-530 < NECK(3) -455 < PELVIS(0) 34 < KNEE 298 < ANKLE 531 < FOOT 621. 머리가 위, 발목이 아래 맞음.
- 2D 화소도 같음: HEAD y=495, PELVIS 659, ANKLE 802/804(y 아래로 증가).
- 좌우: SHOULDER_LEFT(5) x=275(2D 1027), SHOULDER_RIGHT(12) x=-29(2D 939). HIP_LEFT(18) 226 > HIP_RIGHT(22) 61, 팔 사슬(5~7, 12~14), 다리 사슬(18~21, 22~25)이 각자 한쪽에 붙어 있음. 마주 보는 카메라라 사람의 왼쪽이 화면 오른쪽에 보이는 것과 일치. 공식 순서와 모순 없음.
- 손끝·엄지(8~10, 15~17)는 confidence_level 0이 흔함(이번 17점 변환에는 안 씀).

## 테스트 / TDD
- RED: `ml/tests/test_ms_fms.py` 먼저 작성 → 수집 오류(모듈 없음).
- GREEN: 8개 통과(m02 정상, m01 오류, m01 3점 정상, 0점 제외, 정면·측면 두 Rep, 동작 대응, Kinect32→H36M NaN 없음, 몸 없는 에피소드 제외).
- 전체 `cd ml && python -m pytest -q`: test_models/test_motionbert의 torch 순전파 테스트가 이 PC에서 멈춘다(다른 세션의 Mendeley 포즈 추출이 CPU를 쓰는 중, 같은 테스트가 단독으로는 6.7초에 통과하다가 전체 실행에서 멈춤). FMS와 무관(torch 미사용). 멈춘 파일을 뺀 부분 실행도 test_motionbert에서 멈춰 전체 통과 확인 못 함. 앞부분 약 27%는 통과, test_ms_fms 8개 통과.

## 실데이터 요약 (`ml/runs/ms/data_report/fms_summary.json`)
- Rep 3618(front 1811, side 1807), 피험자 45명, 제외 6(front 1, side 5, 전부 몸 검출 프레임 없음, 0점 제외는 0건).
- 동작별 정상/오류/제외(정면+측면 합산 Rep 수): m01 49/220/1, m02 156/114/0, m03 52/218/0, m04 54/216/0, m05 50/220/0, m06 56/214/0, m07 14/76/0, m08 24/66/0, m09 102/168/0, m10 100/165/5, m11 40/234/0, m12 22/228/0, m13 6/228/0, m14 0/260/0, m15 0/266/0.
- NaN Rep 0. 유효 관절 비율 평균 0.969, 빈 프레임 비율 평균 0.031. 프레임 수 최소/중앙/최대 34/131/545.

## 우려
- 정상 라벨이 극단적으로 적다: m14·m15는 정상 0, m13은 6. 이 동작들(fms_rotary)은 정상 클래스가 사실상 없어 분할·평가에서 AUC 정의 불가 가능.
- 대부분 동작이 오류 우세(정상 약 10~20%). 임계 만점 기준이 엄격하다.
- 로딩이 느리다(약 3GB JSON, 약 3~4분). 캐시 단계에서 한 번만 돌려야 한다.
- spine=SPINE_CHEST, head=HEAD는 H36M 정의와 약간 다르다(위치 선택).
- 2D는 컬러 영상 기준이라 같은 소스 안에서 정면·측면은 같은 사람이므로 분할은 사람 단위여야 한다.
