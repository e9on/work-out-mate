### Task 1: 새 소스 로더 (mendeley, rehab24_6, own2)와 Mendeley 포즈 추출

**Files:**
- Create: `ml/scripts/extract_mendeley_pose.py` (스크래치 가상환경 python으로 실행. rtmlib `Body`(mode='balanced' 또는 yolox_m+rtmpose-m Halpe26)로 영상 프레임마다 Halpe26 키포인트를 뽑아 `ml/data/interim/mendeley_pose/<영상이름>.json`에 쓴다. 이미 있으면 건너뛴다)
- Create: `ml/wom_ml/sources/mendeley.py`, `ml/wom_ml/sources/rehab24_6.py`, `ml/wom_ml/sources/own2.py`
- Modify: `ml/wom_ml/sources/__init__.py`(Rep.source Literal에 "mendeley","rehab","own2" 추가), `ml/wom_ml/paths.py`(경로 상수)
- Test: `ml/tests/test_sources_v2.py`

**Interfaces:**
- Produces:
  - `load_mendeley(pose_dir: Path, raw_dir: Path) -> list[Rep]`
    - 스쿼트만 다룬다. `subject`="m{ID}"(예 "m005"), `meta`={file, view: front|side|diagonal, quality: good|bad, rep}
    - seq는 (F,17,3) 2D이고 `skeleton.from_halpe26`으로 만든다.
    - 반복은 2D 무릎 각도(좌우 평균, `own._median5` 평활)에 `own.find_reps_by_knee`를 써서 나눈다.
  - `load_rehab(raw_dir: Path) -> list[Rep]`
    - `Segmentation.csv`에서 exercise_id 6은 squat, 5는 lunge만 다룬다.
    - 2d_joints.zip 안의 `*-c17-30fps.npy`, `*-c18-30fps.npy`만 쓰고, 카메라마다 Rep 하나씩 만든다. `meta`={video_id, cam, rep, orientation, mocap_erroneous}
    - 26점(joints_names.txt)을 H36M 17로 바꾼다: Hips→pelvis, Left/RightUpLeg→hip, Left/RightLeg→knee, Left/RightFoot→ankle, Spine1→spine, Neck→neck(thorax), Head→head, Left/RightArm→shoulder, Left/RightForeArm→elbow, Left/RightHand→wrist. H36M nose는 Head로 대신한다. 실제 순서는 skeleton.py의 H36M 정의를 따른다.
    - conf는 1이다(R14). `mocap_erroneous=1`인 반복은 뺀다.
  - `load_own2(private_dir: Path) -> list[Rep]`
    - depth3d 폴더의 lite JSON 세 개(161243 정상, 161325 하프, 161410 경계)를 읽는다. 반복은 `own._lite_load`와 같은 방식(3D 무릎 각도, find_reps_by_knee)으로 나누고, 기대 반복 수는 11이다.
    - 각 녹화의 마지막(11번째) 반복은 폰을 멈추러 가는 동작이라 뺀다.
    - 경계 파일은 통째로 뺀다.
    - 라벨: 정상은 모두 0, 하프는 shallow=1.
- 라벨은 Task 2에서 `anyError`를 더한다. 이 Task에서 mendeley·rehab Rep의 labels는 `{"anyError": 0|1}`로만 둔다. Task 2가 HEAD_LABELS 전체 칸으로 펼친다.

- [ ] Step 1: 시험을 먼저 쓴다(합성 fixture). 시험할 것:
  - rehab: 30fps 파일만 읽는지, 120fps는 무시하는지, 구간 프레임이 seq 길이와 맞는지, 관절 매핑 순서
  - mendeley: 합성 무릎 각도 3회짜리 포즈 JSON에서 반복 3개, 0회 영상은 제외 목록에 이유와 함께 들어가는지
  - own2: 하프 shallow=1, 경계 제외, 11번째 반복 제외(개인 파일이 없으면 skip)
- [ ] Step 2: 시험이 실패하는지 확인한다.
- [ ] Step 3: 구현한다.
- [ ] Step 4: 포즈 추출 스크립트를 실제 Mendeley 스쿼트 150개 영상에 돌린다(백그라운드, CPU). 영상별 프레임 수와 실패를 `ml/data/interim/mendeley_pose/_summary.json`에 남긴다.
- [ ] Step 5: `cd ml; python -m pytest -q`가 전부 통과하는지 확인한다.
- [ ] Step 6: 커밋한다.

