# 커뮤니티 플랫폼(Kaggle·Hugging Face·Roboflow Universe·Papers with Code)의 운동 자세 오류 데이터셋

조사일: 2026-11-25. 조사 방법: Kaggle 공개 API(`/api/v1/datasets/list?search=`, `/api/v1/datasets/metadata/{owner}/{slug}`, `/api/v1/datasets/list/{owner}/{slug}`)로 검색 결과·설명문·라이선스 필드·파일 목록을 직접 확인. Hugging Face는 `huggingface.co/api/datasets?search=`와 각 저장소의 README·파일 목록을 직접 확인. Roboflow Universe는 페이지가 자동 요청을 403으로 막아 검색 결과 요약만 확보(아래 Gaps 참고).
이미 아는 데이터셋(EC3D, Zenodo 18859797, Fitness-AQA, MyoMechanix/FLEX, QEVD, InfiniteRep)은 제외.

## Kaggle에서 스쿼트(및 기타 운동) 자세 라벨이 있는 데이터셋은?

### Takeaway
Kaggle에서 실제로 "정자세 vs 오류" 라벨이 붙은 것은 몇 개 있지만, **사람이(전문가가) 실제 오류 동작에 라벨을 단 큰 데이터셋은 찾지 못했다.** 가장 쓸 만한 AttentiveSkel-3D(MIT, 반복 단위, 스쿼트·데드리프트·벤치)조차 라벨은 각도 임계값 자동 판정이고, 영상 절반 이상이 CC BY-NC-SA 영상에서 가져온 것이라 상업용으로는 MIT 표기를 그대로 믿기 어렵다. 오류 종류가 세분된 Squat Exercise Pose Dataset은 오류 샘플이 **합성(각도 변형)**이다.

### Cited Findings

**1. AttentiveSkel-3D Weight Training Error Dataset** — https://www.kaggle.com/datasets/bangaji/attentiveskel-3d-weight-training-error-dataset
- 라이선스 필드: **MIT** (상업 가능으로 표기됨, 단 아래 출처 문제 있음) — [Kaggle 메타데이터](https://www.kaggle.com/datasets/bangaji/attentiveskel-3d-weight-training-error-dataset)
- 운동: Squat, Deadlift, Bench Press. 반복 1회 단위로 자른 영상 507개(정면·측면) — 같은 페이지
- 구성: 1차 데이터 207개(iPhone 14 Pro 직접 촬영; 벤치 100, 스쿼트 73, 데드리프트 34) + 2차 데이터 300개(Kaggle "Workout/Exercises Video"에서 가져옴; 종목별 100개) — 같은 페이지
- 형식: 원본 mp4 + MediaPipe BlazePose 33관절 3D 텐서 `.npy` 487개, 모양 `(64, 33, 3)`(64프레임으로 리샘플, 엉덩이 중심 정규화) + `dataset_manifest.csv` — 같은 페이지
- 라벨: **반복 단위 이진(0=정자세, 1=오류) + 판정 근거 문구.** 사람이 단 라벨이 아니라 "Biomechanical Validator"가 자동 판정: 스쿼트는 깊이 부족(고관절 굴곡각 > 137.0°)·무릎 안쪽 모임(무릎-발 폭 비 < 0.85), 데드리프트는 허리 굽음(척추 기울기 > 60.0°), 벤치는 팔꿈치 가동범위 부족(최소 팔꿈치 각 > 85.0°) — 같은 페이지
- 만든 사람: ITENAS Bandung(인도네시아) 학부 졸업논문(2026), Maulana Seno Aji Yudhantara — 같은 페이지
- 받는 법: Kaggle 로그인 후 다운로드(용량 약 2.19GB, API 표기 totalBytes 2193487963) — [Kaggle 검색 API 결과](https://www.kaggle.com/api/v1/datasets/list?search=squat+correct)
- **2차 데이터 원본** "Workout/Exercises Video"(hasyimabdillah)의 라이선스는 **CC BY-NC-SA 4.0**이고, 설명에 "Mostly sourced from YouTube"라고 적혀 있음 — [hasyimabdillah/workoutfitness-video](https://www.kaggle.com/datasets/hasyimabdillah/workoutfitness-video)

**2. AttentiveSkel3D-WeightTraining Dataset Per-Frame** — https://www.kaggle.com/datasets/bangaji/attentiveskel3d-weighttraining-dataset-per-frame
- 같은 저자의 프레임 단위 버전. 라이선스 필드 **MIT** — [Kaggle](https://www.kaggle.com/datasets/bangaji/attentiveskel3d-weighttraining-dataset-per-frame)
- 처리 완료 클립 487개(스쿼트 171=1차 72+2차 99, 벤치 187, 데드리프트 129), 클립당 64프레임 → 라벨된 프레임 31,168개. 라벨은 문헌 기반 생체역학 기준에 따른 **프레임 단위 자동 라벨** — 같은 페이지
- 용량 약 3.9GB, 로그인 후 다운로드 — [Kaggle 검색 API 결과](https://www.kaggle.com/api/v1/datasets/list?search=gym+posture)

**3. Squat Exercise Pose Dataset** — https://www.kaggle.com/datasets/thashmiladewmini/squat-exercise-pose-dataset
- 라벨(프레임 단위, 6종): 0=정자세, 1=얕은 스쿼트, 2=상체 앞쏠림, 3=무릎 안쪽 모임, 4=뒤꿈치 들림, 5=좌우 비대칭 — [Kaggle](https://www.kaggle.com/datasets/thashmiladewmini/squat-exercise-pose-dataset)
- **정자세는 YouTube 영상에서 MediaPipe Pose로 추출, 오류 자세는 관절 각도·위치를 인위로 바꿔 합성** — 같은 페이지
- 형식: CSV(관절 각도·척추 각·몸통 기울기·좌우 편차·대칭 점수·엉덩이 깊이·영상 파일명·프레임 번호·라벨). 원본 영상·원 좌표는 없음 — 같은 페이지
- 라이선스 **불일치**: Kaggle 라이선스 필드는 **CC BY-SA 4.0**, 설명문은 "License: CC BY 4.0" — 같은 페이지. 둘 다 상업 이용은 허용하는 라이선스지만, 정자세 원본이 YouTube 영상이라 원저작물 권리는 **불분명(unclear)**
- 용량 약 2.4MB, 로그인 후 다운로드

**4. Motion Attitude Error Detection Dataset** — https://www.kaggle.com/datasets/ziya07/motion-attitude-error-detection-dataset
- 라이선스 필드 **CC0** — [Kaggle](https://www.kaggle.com/datasets/ziya07/motion-attitude-error-detection-dataset)
- IMU(관성 센서) 특징을 고정 길이 창으로 펼친 CSV, 행=동작 시퀀스, 라벨 0=정자세/1=자세 오류. **어떤 운동인지, 몇 명인지, 어떻게 수집·라벨했는지 설명 없음** — 같은 페이지
- 같은 업로더(ziya07)가 "AI-Driven Physical Education Training Dataset", "College Sports Real-Time Skill Feedback Dataset", "Biomechanical Analysis for Injury Prevention" 등 비슷한 형식의 데이터셋을 다수 올림 — [Kaggle 검색 API 결과](https://www.kaggle.com/api/v1/datasets/list?search=lunge)

**5. VHM_data huấn luyện AI phân loại động tác** — https://www.kaggle.com/datasets/minhhong552/vhm-data-hun-luyn-ai-phn-loi-ng-tc
- 운동: Squat 98, 책상 짚은 경사 푸시업 96, Lunge 88 → 총 282개. 텐서 `(282, 52, 64)` = 26관절×2D 좌표×64프레임. 피험자 분리 split(train 160/val 60/test 62). **정확성 라벨 별도(1=정자세, 0=오류)**, 클립(반복) 단위 — [Kaggle](https://www.kaggle.com/datasets/minhhong552/vhm-data-hun-luyn-ai-phn-loi-ng-tc)
- 파일에 `SOURCE_AND_LICENSE.md`, `source_audit.csv`, `source_evidence/ExerciseLLM_annotations.csv`, `Segmentation.csv` 등이 있어 다른 공개 데이터셋에서 가공한 것으로 보임 — [Kaggle 파일 목록 API](https://www.kaggle.com/api/v1/datasets/list/minhhong552/vhm-data-hun-luyn-ai-phn-loi-ng-tc)
- 라이선스 필드: **unknown → 명시 없음(unclear)**

**6. 프레임 이미지 폴더형(라벨=폴더 이름)**
- **real time gym posture detection** — 라이선스 필드 CC0, 설명 없음. 파일 경로가 `gym dataset/train/Bad Back/...jpg` 형태(이미지 분류) — [Kaggle](https://www.kaggle.com/datasets/rameshkenchappanavar/real-time-gym-posture-detection), [파일 목록 API](https://www.kaggle.com/api/v1/datasets/list/rameshkenchappanavar/real-time-gym-posture-detection). 약 824MB. 다른 클래스 이름·운동 종류·촬영 출처는 확인 못 함
- **RU AI Team 3 Squat Frames** — `Team 3 Squat Frames/CORRECT/Squat_Clip_10frame...jpg` 형태(영상을 0.1초 간격 프레임으로 자른 것), 약 2.97GB, 라이선스 **명시 없음(unclear)**, 설명 없음 — [Kaggle](https://www.kaggle.com/datasets/jeremydeane/ru-ai-team-3-squat-frames), [파일 목록 API](https://www.kaggle.com/api/v1/datasets/list/jeremydeane/ru-ai-team-3-squat-frames)
- **posture correction** — `train_test_val/.../test/bad/IMG_8135_frame_000057.jpg` 형태(good/bad 이진 추정), 약 8.7GB, 라이선스 **명시 없음(unclear)**, 설명 없음, 어떤 운동인지 불명 — [Kaggle](https://www.kaggle.com/datasets/kodaliyashchowdary/posture-correction)
- **deadlift and squat dataset** — `auto_labels/deadlift_correcto/labels/*.txt`(YOLO 형식 자동 라벨로 보임), 약 358MB, 라이선스 **명시 없음(unclear)** — [Kaggle](https://www.kaggle.com/datasets/yersonrozo/deadlift-and-squat-dataset)

**7. 자세 "오류"가 아닌 것(검색에 걸렸지만 해당 없음)**
- Deadlift-Proper Lean Positions: 데드리프트 좌/중립/우 기울기 좌표(xlsx), 라이선스 unknown — [Kaggle](https://www.kaggle.com/datasets/venkatagandreti/deadlift-proper-lean-positions)
- machinelearning-project-Pose-fitness-data-analisy: 6종 운동 분류(Squat, Dip, Push-up, Biceps Curl, Plank, Boat Pose), MediaPipe 22관절, CC BY-SA 4.0, 자세 정오 라벨 없음 — [Kaggle](https://www.kaggle.com/datasets/michelerispo/machinelearning-project-pose-fitness-data-analisy)
- Multi-Class Exercise Poses for Human Skeleton: 2,701행, 휴식/이두/어깨/삼두 7클래스, 라이선스 "Other" — [Kaggle](https://www.kaggle.com/datasets/dp5995/gym-exercise-mediapipe-33-landmarks)
- VHM Fitness Motion: Synthetic RGB & Pose: 절차 생성 아바타 1,200시퀀스(스쿼트·경사 푸시업·런지), CC BY 4.0, 운동 분류용이며 오류 라벨 언급 없음 — [Kaggle](https://www.kaggle.com/datasets/minhhong552/vhm-fitness-motion-60k-synthetic-rgb-and-pose)
- squat-dataset(mkhizerali): 파일 1개 `squat_3.mp4`뿐 — [파일 목록 API](https://www.kaggle.com/api/v1/datasets/list/mkhizerali/squatdataset); form correction(puskas78): 파일 1개 `How to squat .mp4` — [파일 목록 API](https://www.kaggle.com/api/v1/datasets/list/puskas78/form-correction); Pose AI Gym(tinlquang): Pexels 영상 2개 — [파일 목록 API](https://www.kaggle.com/api/v1/datasets/list/tinlquang/pose-ai-gym)
- Physical Exercise Recognition(CC BY-NC-SA 4.0), Real-Time Exercise Recognition(CC BY-NC-SA 4.0), LSTM Push Up Videos(CC BY-NC-SA 4.0), Gym Workout IMU(MIT), RecGym(MIT)은 운동 종류 인식용으로 검색됨 — [Kaggle 검색 API 결과](https://www.kaggle.com/api/v1/datasets/list?search=squat)

### Inferences
- Kaggle 다운로드는 모두 **로그인(무료 계정) 필요, 승인 대기는 없음**. 메타데이터는 로그인 없이 API로 읽힘.
- AttentiveSkel-3D 라벨은 "규칙(각도 임계값)으로 자동 판정"이라, 이 프로젝트가 이미 가진 규칙 기준선과 같은 방식이다. 학습하면 결국 그 규칙을 따라 배우게 되므로, 사람 판단을 배우는 데이터로는 가치가 낮다. 다만 1차 데이터(직접 촬영 207개, 스쿼트 73개) 원본 mp4는 실제 사람 영상이라 직접 다시 라벨링하는 재료로는 쓸 만하다.
- AttentiveSkel-3D의 MIT 표기는 2차 데이터(원본 CC BY-NC-SA 4.0 + YouTube 출처)까지 덮을 수 없다고 보는 것이 안전하다. 상업용으로 쓰려면 파일명이 `primer_*`인 1차 데이터만 골라 써야 하고, 그것도 저자에게 확인하는 편이 좋다(추론).
- Squat Exercise Pose Dataset은 오류 샘플이 합성이므로, 실제 오류 동작의 시간적 패턴을 배우는 데는 맞지 않는다(추론).

### Gaps
- Kaggle 파일 다운로드는 인증이 필요해, manifest CSV의 실제 정/오 비율·VHM_data의 `SOURCE_AND_LICENSE.md` 내용·real time gym posture detection의 전체 클래스 목록을 확인하지 못했다.
- AttentiveSkel-3D 1차 데이터의 피험자 수는 설명에 나오지 않는다(파일명 예시 `subjek01`만 있음).
- 검색 키워드("bicep curl form", "pushup correct" 등)로 푸시업·플랭크·런지 오류 라벨 데이터셋은 Kaggle에서 찾지 못했다.

## Hugging Face에 운동 자세/품질 라벨 데이터셋은?

### Takeaway
Hugging Face에서는 검색어 squat·workout·fitness·posture·deadlift·push-up·plank·lunge·exercise로 찾아봤지만, **바로 받을 수 있고 규모 있는 운동 자세 오류 데이터셋은 없었다.** 오류 라벨이 있는 것은 아주 작은 이미지 묶음(OPPO2026, 종목당 약 18장) 하나뿐이었다. EgoExo-Fitness는 동작 품질 관련 데이터지만 접근 승인(gated) 대상이다.

### Cited Findings
- **YvonnePotter/OPPO2026_squat-lunge-deadlift-analysis** — https://huggingface.co/datasets/YvonnePotter/OPPO2026_squat-lunge-deadlift-analysis
  - 라이선스 메타데이터 **apache-2.0**(상업 가능 표기). README는 라이선스 한 줄뿐이고 설명 없음 — [README](https://huggingface.co/datasets/YvonnePotter/OPPO2026_squat-lunge-deadlift-analysis/raw/main/README.md)
  - 실제 내용은 **정지 이미지**: squat 18장, lunge 18장, lateral raise 18장 정도 + `train.json`/`val.json`. 파일명에 시점·체형·오류가 들어 있음. 스쿼트 오류: knee_valgus, forward_lean, round_back, shallow, heel_lift, butt_wink, weight_back. 런지 오류: pelvis_tilt, round_back, low_height, heel_off, knee_over_toes, shallow, knee_valgus, back_foot_out, lower_back_arch. 시점 front/side/back, 체형 standard/overweight/senior/skinny. 이름과 달리 deadlift 폴더는 없음 — [HF API 파일 목록](https://huggingface.co/api/datasets/YvonnePotter/OPPO2026_squat-lunge-deadlift-analysis)
  - 로그인 없이 바로 다운로드(gated=False)
- **Lymann/EgoExo-Fitness** — https://huggingface.co/datasets/Lymann/EgoExo-Fitness — 라이선스 메타데이터 openrail, **gated=auto(로그인 후 접근 동의 필요)**, README는 비로그인으로 읽을 수 없었음. 파일은 프레임 묶음과 CLIP 영상 특징 — [HF API](https://huggingface.co/api/datasets/Lymann/EgoExo-Fitness)
- **Chennzi/rowing_posture_problem** — 조정(로잉) 자세 문제, 폴더명 `processed_datasets_lite/early_fallback/*.csv` 등, apache-2.0, **gated=manual(작성자 수동 승인)** — [HF API](https://huggingface.co/api/datasets/Chennzi/rowing_posture_problem)
- **shanover/exercise-mediapipe-4exercise** — `data.csv` 30,612행, 관절 코사인 각도 13개 + 라벨. 라벨은 운동 종류 4개(dumbbell_reverse_lunge 9,454 / barbell_dead_row 8,786 / dumbbell_overhead_shoulder_press 6,287 / dumbbell_biceps_curls 6,085)이고 **자세 정오 라벨은 없음**. 라이선스 메타데이터 없음 → 명시 없음(unclear) — [HF](https://huggingface.co/datasets/shanover/exercise-mediapipe-4exercise)
- **anonymousatom/pushupbench** — 반복 횟수 세기 벤치마크, 클립 446개(test 227), CC BY 4.0. 자세 오류 라벨은 없음 — [README](https://huggingface.co/datasets/anonymousatom/pushupbench)
- **Mayank022/bench-press-deadlift-exercises** — 벤치/데드리프트 2클래스 분류 영상 93개, license: other("Set the final license before publishing" 문구가 남아 있음), 오류 라벨 없음 — [README](https://huggingface.co/datasets/Mayank022/bench-press-deadlift-exercises)
- "exercise-form" 검색은 결과 0건 — [HF API](https://huggingface.co/api/datasets?search=exercise-form)

### Inferences
- OPPO2026은 오류 종류 이름표가 이 프로젝트의 피드백 항목(무릎 모임, 상체 쏠림, 깊이, 뒤꿈치)과 잘 맞지만, 종목당 약 18장의 정지 이미지라 학습용이 아니라 **확인용 예시** 수준이다. 이미지 출처(촬영인지 생성 이미지인지)가 적혀 있지 않아 품질·권리를 판단할 수 없다.

### Gaps
- EgoExo-Fitness는 gated라 README의 라이선스 전문·라벨 종류를 확인하지 못했다(로그인 후 동의 필요).
- OPPO2026 `train.json`의 주석 구조(키포인트인지 문장인지)는 열어보지 않았다.

## Roboflow Universe에서 스쿼트/운동 자세 오류를 라벨한 프로젝트는?

### Takeaway
검색으로는 "correct squat / incorrect squat" 클래스를 가진 프로젝트가 최소 하나 보이지만, **Roboflow 페이지가 자동 요청을 403으로 막아 라이선스·이미지 수·클래스를 직접 확인하지 못했다.** 확인된 사실로 기록할 수 있는 것은 없다.

### Cited Findings
- "squat keypoint detection"(lftnnisa): 검색 요약상 클래스가 correct squat / incorrect squat / standing 3개, 설명은 없음 — [Roboflow](https://universe.roboflow.com/lftnnisa/squat-keypoint-detection) (요약만 확인, 페이지 직접 확인 실패)
- 이름상 관련 있어 보이지만 클래스 확인이 안 된 프로젝트: SquatsForm — [Roboflow](https://universe.roboflow.com/m-vg0ar/squatsform); SquatDataset — [Roboflow](https://universe.roboflow.com/gymappsquatdataset/squatdataset-2rcgr/dataset/); squat-pose-estimation — [Roboflow](https://universe.roboflow.com/project-board-nshz4/squat-pose-estimation); exercise pose - GB — [Roboflow](https://universe.roboflow.com/sama-csbme/exercise-pose-gb); Posture Analysis — [Roboflow](https://universe.roboflow.com/athrva-kulkarni-oqcwz/posture-analysis)
- 검색된 운동 관련 프로젝트 다수는 **운동 종류 인식**(Plank, Push up, Romanian deadlift 등 클래스)이었다 — 예: [exercise-7efha](https://universe.roboflow.com/jaew4/exercise-7efha), [GYM](https://universe.roboflow.com/waelai/gym-n5rkv)

### Inferences
- Roboflow 프로젝트는 대개 **프레임(이미지) 단위 분류/검출**이고 다운로드에 무료 로그인이 필요하다(일반적 지식, 이번에 페이지로 확인하지 못함). 반복 단위 시간 정보가 없어 이 프로젝트의 반복 단위 판정 학습에는 맞지 않을 가능성이 크다.

### Gaps
- Roboflow 각 프로젝트의 라이선스·이미지 수·클래스 목록은 브라우저로 사람이 직접 열어 확인해야 한다(자동 요청이 403으로 거부됨; 우회는 하지 않음).

## Papers with Code 데이터셋 페이지, 그리고 라벨 신뢰도와 실제 규모

### Takeaway
Papers with Code 검색에서는 이미 아는 Fitness-AQA·FLEX 말고 **Waseda-Squat, EJUST-SQUAT-21** 같은 논문용 스쿼트 오류 데이터셋 이름만 나왔고, 이들의 공개 다운로드 페이지·라이선스는 이번에 확인하지 못했다. 커뮤니티 플랫폼 전체로 보면, 라벨 신뢰도가 높은(전문가가 실제 오류 동작에 라벨) 동시에 상업 이용이 명확히 허용되는 데이터셋은 **찾지 못했다.**

### Cited Findings
- Fitness-AQA는 Papers with Code에 등록돼 있음(이미 알려진 데이터셋, 제외) — [Papers with Code](https://paperswithcode.com/dataset/fitness-aqa)
- Waseda-Squat(Ogata 외, 2019): 스쿼트를 7범주(좋음 1, 나쁨 6)로 평가, 피험자 1명이 오류마다 일부러 따라 하는 방식이라는 한계가 있다고 다른 논문에서 언급 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019) (검색 요약 기반, 원문 확인 안 함)
- EJUST-SQUAT-21: 지시 없이 자연스럽게 한 스쿼트라 오류가 자연스럽고, 다중 클래스·다중 라벨 — 같은 출처 (검색 요약 기반)
- 신뢰도·규모 정리(위 절의 출처 참고):
  - AttentiveSkel-3D: 학부 졸업논문, 규칙 자동 라벨, 스쿼트 처리 클립 171개(그중 직접 촬영 72개)
  - Squat Exercise Pose Dataset: 개인 업로드, 오류는 합성, 원 영상 수 미기재
  - Motion Attitude Error Detection: 수집·라벨 방법 설명 없음
  - VHM_data: 282클립, 다른 데이터셋을 가공한 것으로 보이나 원본·라이선스 미확인
  - OPPO2026: 종목당 약 18장, 출처 설명 없음

### Inferences
- "지금 바로, 상업용으로, 신뢰할 만한" 세 조건을 모두 만족하는 커뮤니티 데이터셋은 이번 조사 범위에서는 없었다. 가장 현실적인 쓰임은 (1) AttentiveSkel-3D 1차 원본 영상을 직접 재라벨, (2) OPPO2026을 오류 예시 확인용으로 보는 정도다.

### Gaps
- Waseda-Squat·EJUST-SQUAT-21의 다운로드 위치·라이선스·규모는 확인하지 못했다(이번 할당 범위 밖의 논문 원문 확인이 필요).
- Papers with Code 사이트가 지금도 데이터셋 검색을 제공하는지는 직접 확인하지 않았다.
