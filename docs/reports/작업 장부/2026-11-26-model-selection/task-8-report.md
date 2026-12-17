# Task 8 보고: REHAB24-6 Ex1~4, EC3D 플랭크 조각, AttentiveSkel

## 구현
- `ml/wom_ml/sources/rehab24_6.py`: 본체를 `_load(raw_dir, exercises)`로 빼고 `load_rehab_with_skipped`(Ex5·6, 기존)와
  `load_rehab_all`(Ex1~6)이 같이 쓴다. `ALL_EXERCISES` = 1 rehab_armAbduction, 2 rehab_armVW, 3 rehab_tablePushup,
  4 rehab_legAbduction, 5 lunge, 6 squat. Ex1~4 라벨은 `binary_labels`(종류 칸 없음, anyError만).
- `ml/wom_ml/sources/ec3d.py`: `load_ec3d(root, verify=True, plank_windows=False)`. True면 플랭크 시퀀스 전체에
  `windows(0, F, 30.0)`(2초 창·1초 간격), 창이 0개면 시퀀스 통째 1조각. 컨트롤러 결정대로 `hold_segment`는 쓰지 않는다.
  조각은 시퀀스 라벨을 상속하고 meta에 `seq_id`(`ec3d:이름:운동:클래스:반복`)·`win`(start,end 미포함)을 둔다.
  False(기본)일 땐 meta·seq가 v2와 같다(테스트). 플랭크 아닌 운동은 True에서도 그대로.
- `ml/wom_ml/sources/attentiveskel.py`(새): `load_attentiveskel(root) -> (reps, excluded)`. root는 per-frame 묶음 폴더.
  Squat→squat, Deadlift→deadlift, Benchpress→bench. pct<10→0, ≥50→1, 사이→-1(anyError만; 종류 칸은 전부 -1).
  subject `attn:<클립>`, source `attentiveskel`, meta clip·video·source_kind·pct_wrong·train_only=True·no_person=True.
  텐서 없음/모양 불일치/모르는 운동은 excluded에 사유와 함께.
- 테스트: `ml/tests/test_ms_rehab_ec3d_attn.py` 7개.

## TDD
- RED: 새 테스트 파일 작성 직후 `ImportError: cannot import name 'attentiveskel'`(수집 단계 실패, 나머지도 구현 없음).
- GREEN: 구현 후 `7 passed`. 실데이터로도 Ex5·6 결과가 `load_rehab`과 동일(seq·meta·라벨 배열 일치), EC3D 플랭크 외 항목 동일 확인.

## AttentiveSkel 텐서 구조와 관절 순서 근거
- 두 묶음 비교: `...error-dataset`의 `data/processed/tensors`(487개)와 `...dataset-per-frame`의 `Dataset_AttentiveSkel3D/.../tensors`
  (487개 + desktop.ini)는 **파일 이름·값이 전부 같다**(allclose 487/487). 같은 487클립이다. 라벨 퍼센트가 있는 per-frame 묶음의
  `Pemetaan_Detail_Label_Per_Frame_V2.csv`(487행, Squat 171·Benchpress 187·Deadlift 129, Primer 206·Sekunder 281)를 쓴다.
  다른 묶음의 `dataset_manifest.csv`는 클립 단위 0/1과 사유뿐이라 쓰지 않는다. CSV의 `Path_Tensor`는 저자 PC 경로라 클립 id로 경로를 만든다.
- 텐서: `(64, 33, 3)` float32, NaN 없음. dataset-metadata.json 설명에 "MediaPipe BlazePose 33 landmark, x·y·z, 엉덩이 중점(23·24) 원점,
  몸통 길이로 나눔, 64프레임으로 선형 보간, visibility 열은 버림"이라고 적혀 있다 -> 관절 순서는 MediaPipe 표준(0 코, 11/12 어깨, 23/24 엉덩이, 25/26 무릎, 27/28 발목).
- 상식 검사(중앙값, 스쿼트 171클립): 코 y=-1.18(머리 위), 어깨 y=-0.95, 엉덩이 y=0, 무릎 +0.55, 발목 +1.1(아래) -> y 아래가 +.
  엉덩이 중점은 모든 프레임에서 0, 몸통 길이 평균 0.999~1.0(설명과 일치). 스쿼트 11번(왼쪽 어깨) x=+0.19 > 12번 x=-0.22이 91% 클립(정면 촬영, 이미지 오른쪽=피험자 왼쪽, EC3D 변환과 같은 규약).
  데드리프트(옆모습)는 코 y=-0.85, 발목 +1.1. 벤치프레스는 누운 자세라 y가 거의 수평(코 -0.16, 발목 -0.8), 위아래 상식은 해당 없음.
- 2D 변환: x,y만 쓰고 z는 버렸다(MediaPipe z는 단안 상대 깊이라 흔들리고, 정규화로 카메라 방향을 몰라 EC3D식 yaw 투영도 근거가 없다).
  `skeleton.from_mediapipe33`으로 H36M 17점, conf=1. -> `(64,17,3)` float64. 원 fps와 클립 길이는 모른다.

## 실데이터 요약(`ml/runs/ms/data_report/`)
- `rehab_all_summary.json`: 반복 2114(반복×카메라). 정상/오류 — armAbduction 180/176, armVW 188/228, tablePushup 92/100, legAbduction 240/180,
  lunge 156/192, squat 260/122. 모캡 오류로 제외된 반복(행 기준): tablePushup 11, squat 4. 카메라 파일 부족으로 건너뜀 0. `load_rehab`(730개)와 Ex5·6 동일.
- `ec3d_plank_summary.json`: 플랭크 시퀀스 103(정상 33·archedBack 30·hunchBack 40), 길이 최소 24·중앙 54·최대 138프레임.
  조각 113(정상 42·archedBack 31·hunchBack 40), 시퀀스당 조각 1.27/1.03/1.00. 시퀀스 80개(<60프레임)는 통째 1조각. 전체 EC3D 362개(기본)→372개(plank_windows).
- `attentiveskel_summary.json`: 487개 전부 로드(제외 0). anyError 0/1/-1 — squat 23/51/97, deadlift 5/89/35, bench 10/145/32, 합계 38/285/164.
  출처별: Primer 7/148/51, Sekunder 31/137/113.

## 자기 검토
- 기존 `load_rehab` 반환·메타 불변(테스트 + 실데이터 동일). `EXERCISES`(v2)는 그대로 두고 `ALL_EXERCISES`를 추가.
- EC3D 기본 경로는 코드 분기만 추가, 순서·meta 동일.
- 순환 import 없음(`ec3d`→`segment`는 skeleton만 의존).

## 우려
1. **AttentiveSkel 라벨이 한쪽으로 쏠림**: 정상(0)이 38개뿐, 오류(1)가 285개, 애매(-1)가 164개. 규칙이 자동(BiomechanicalValidator) 라벨이라 노이즈가 크고(스쿼트 3기준 중 하나만 걸려도 프레임 오류), 학습 전용이어도 정상 쪽 학습 신호가 약하다. 임계값(10/50) 재결정은 비교 단계에서 필요.
2. **프레임별 엉덩이 중점 원점화**: 골반의 위아래 이동(스쿼트 깊이의 핵심 신호)이 사라지고 무릎·어깨의 상대 위치로만 남는다. `crop_scale`과 같이 쓸 때 pelvis_height 같은 신호는 이 소스에서 쓸 수 없다(분할 신호가 필요 없는 통째 에피소드라 현재는 문제 없음).
3. **플랭크 조각 길이 누출은 완전히 없애지 못함**: 정상 시퀀스가 더 길어 조각 수가 더 많다(1.27 vs 1.0). 시퀀스 단위로 분할하고(`seq_id`), 학습 시 시퀀스당 가중을 두는 것을 권한다.
4. 벤치프레스는 누운 자세라 H36M 2D 상식(머리 위)이 맞지 않는다. `bench`는 종류 칸이 없어 현재 학습 전용 보조로만 쓰인다.

## 테스트
- 새 테스트 7개 통과.
- 전체 `pytest -q`는 약 9분 돌아도 끝나지 않아(torch 테스트가 멈춤) 중단했다. 대신 `tests/test_ms_*.py`, `test_sources_v2.py`, `test_skeleton.py`, `test_dataset.py`, `test_dataset_v2.py`만 돌려 136 passed, 1 skipped.
