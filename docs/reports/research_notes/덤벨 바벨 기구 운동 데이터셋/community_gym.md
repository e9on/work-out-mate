# 커뮤니티 플랫폼(Kaggle / Hugging Face / GitHub / Roboflow)의 덤벨·바벨·기구·맨몸 운동 데이터셋

조사일 2026-11-26. Kaggle 정보는 공개 API(`https://www.kaggle.com/api/v1/datasets/view/{owner}/{slug}`, `.../datasets/list?search=...`)로 확인했고, 라이선스는 페이지 메타데이터의 licenseName 그대로 적었다. 라이선스 칸이 "Unknown"이거나 비어 있으면 "명시 없음(unclear)"으로 표기한다. 이미 알려진 AttentiveSkel-3D, Squat Exercise Pose Dataset, VHM_data, OPPO2026, EgoExo-Fitness, Mendeley kgbb3yn47p, Zenodo 17558630은 짧게만 언급한다.

## 1. Kaggle에서 스쿼트 외 운동으로 넓혀 줄 즉시 다운로드 가능한 데이터셋은?

### Takeaway
다운로드 가능한 후보는 많지만 폼 오류 라벨이 있는 것은 거의 없다. 대부분은 운동 종류 분류용이다. 22종 운동 영상/이미지(Workout/Exercises Video 계열)가 범위는 가장 넓지만 원본이 YouTube 위주이고 원본 라이선스가 CC BY-NC-SA 4.0이라 상업 배포용으로는 부적합하다. 폼 라벨은 푸시업(정/오), 바이셉 컬(5종 폼), 데드리프트(3종, Mendeley)에서만 확인됐다.

### Cited Findings

#### A. 운동 종류 분류용 영상·이미지 (폼 라벨 없음)
- **Workout/Exercises Video** (`hasyimabdillah/workoutfitness-video`) — mp4 영상, 폴더명=운동명. 약 4.6~4.9GB, 다운로드 14,461회. 라이선스 CC BY-NC-SA 4.0. 출처는 "대부분 YouTube, 일부는 제작자와 지인이 촬영"이라고 페이지에 적혀 있다. 클래스 목록은 영상 페이지에는 없다. 버전 5(2023-03-10). — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/hasyimabdillah/workoutfitness-video), [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=workout+exercise&sortBy=votes&pageSize=20)
- **Workout/Exercise Images** (`hasyimabdillah/workoutexercises-images`) — 영상에서 뽑은 프레임 약 13,900장, 22클래스, 857MB, CC BY-NC-SA 4.0. 22클래스: barbell biceps curl, lat pulldown, pull up, leg extension, plank, lateral raises, deadlift, chest fly machine, push up, tricep dips, hip thrust, decline bench press, squat, shoulder press, t bar row, tricep pushdown, russian twist, romanian deadlift, bench press, hammer curl, leg raises, incline bench press. — [DebuggerCafe 튜토리얼](https://debuggercafe.com/workout-recognition-using-cnn/), [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=workout+exercise&sortBy=votes&pageSize=20)
- 22클래스 영상 쪽도 Hugging Face 미러가 같은 22클래스 라벨을 가진다. — [HF 34data/workout-vids 뷰어](https://huggingface.co/datasets/34data/workout-vids/viewer/default/train)
- **Gym Workout/Exercises Video** (`philosopher0808/gym-workoutexercises-video`) — 위 데이터의 파생. raw 652개(Abdillah) + YouTube 크롤 334개, 정제본 817+754개, 노이즈 테스트 61개. 약 10.4GB. 라이선스 Apache 2.0이라고 표기되어 있지만, 포함된 Abdillah 부분의 원본 라이선스는 CC BY-NC-SA 4.0이고 크롤 부분은 YouTube다. 즉 표기 라이선스를 신뢰하기 어렵다(추론은 아래 Inferences). 클래스 목록은 페이지에 없다. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/philosopher0808/gym-workoutexercises-video)
- **Gym Exercise DataSet** (`amanyadav2030a/processed-train-test-exercise-68k`) — 22클래스(Barbell Biceps Curl, Bench Press, Chest Fly Machine, Deadlift, Decline Bench Press, Hammer Curl, Hip Thrust, Incline Bench Press, Lat Pulldown, Lateral Raise, Leg Extension, Leg Raises, Plank, Pull Up, Push-up, Romanian Deadlift, Russian Twist, Shoulder Press, Squat, T-Bar Row, Tricep Pushdown, Tricep Dips). 검증된 클립 1,571개에서 약 5fps로 뽑은 JPEG 프레임 약 68,000장, 영상 ID 보존(누수 방지 분할 가능), 18.97GB, 라이선스 CC0: Public Domain 표기. 원본 데이터셋은 페이지에 명시되지 않았다(같은 22클래스라 위 Abdillah 계열 파생으로 보이나 단정 불가). 2026-09-17 갱신, 다운로드 699. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/amanyadav2030a/processed-train-test-exercise-68k)
- **Real-Time Exercise Recognition Dataset** (`riccardoriccio/real-time-exercise-recognition-dataset`) — squat, push-up, barbell bicep curl, shoulder press 4종. 출처 3개: Kaggle Workout/Exercises Video(클래스당 약 25개), InfiniteRep 합성 아바타 영상(클래스당 100개), Pexels/Pixabay/Shutterstock 영상. 7.13GB, CC BY-NC-SA 4.0. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/riccardoriccio/real-time-exercise-recognition-dataset)
- **Workout Exercise** (`jiunn1998/workout-exercise`) — 약 2.9GB, 라이선스 Unknown, 다운로드 699. 페이지 세부 내용은 확인하지 못했다. — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=bicep+curl&sortBy=relevance&pageSize=20)

#### B. 2D/3D 키포인트·랜드마크 CSV (운동 종류 라벨)
- **Physical Exercise Recognition Dataset** (`muhannadtuameh/exercise-recognition`) — push-up, pull-up, sit-up, jumping jack, squat 5종, 종당 시작/끝 자세 2클래스(총 10). Countix(YouTube 링크 모음)에서 약 500개 영상을 받아 프레임을 수동 추출 후 MediaPipe 33 랜드마크. 1.1MB, CC BY-NC-SA 4.0, 다운로드 3,674. 폼 라벨 아님. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/muhannadtuameh/exercise-recognition)
- **Physical Exercise Recognition | Time Series Dataset** (`muhannadtuameh/exercise-recognition-time-series`) — 같은 5종, 프레임 순서를 유지한 시계열(랜드마크 33개 + 각도/거리). 약 147MB, CC BY-NC-SA 4.0, 출처 Countix(YouTube). — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/muhannadtuameh/exercise-recognition-time-series)
- **Multi-Class Exercise Poses for Human Skeleton** (`dp5995/gym-exercise-mediapipe-33-landmarks`) — 2,701행 x 133열(33 랜드마크의 x,y,z,visibility). 7클래스: Rest, Left/Right Bicep, Left/Right Shoulder, Left/Right Tricep. 라이선스 "Other (specified in description)"인데 설명에 라이선스 조항이 없다 → 명시 없음(unclear). 촬영 출처도 미기재. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/dp5995/gym-exercise-mediapipe-33-landmarks)
- **Exercise Detection dataset** (`mrigaankjaswal/exercise-detection-dataset`) — push-up, jumping jack, pull-up, squat, russian twist 5종, 제작자가 올바른 자세로 직접 촬영한 영상에서 MediaPipe 관절 각도 추출. CC0: Public Domain, 약 4MB. 정/오 비교 용도를 언급하지만 정/오 라벨이 들어 있다고는 명시하지 않았다. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/mrigaankjaswal/exercise-detection-dataset)
- **gym data yolo pose** (`emvega/gym-data-yolo-pose`) — COCO 포맷 프레임 + YOLO pose 키포인트 txt. 7종(데드리프트 변형 3, 스쿼트 변형 3, 어깨 운동 1), 라벨 up/down(데드리프트는 "ibw"라는 미정의 라벨). 약 528MB, MIT 표기, 출처 URL 없음. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/emvega/gym-data-yolo-pose)
- **Gym_Exercise_Landmark_Mediapipe** (`nguyenxuancuongk18dn/gym-exercise-landmark-mediapipe`) — 약 675MB, Apache 2.0 표기. 설명·클래스·파일 형식 모두 비어 있어 내용 미확인. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/nguyenxuancuongk18dn/gym-exercise-landmark-mediapipe)
- **Core Exercise CSV Dataset - Physiotherapy5k** (`hhhohhh/core-exercise-csv-dataset-physiotherapy5k`) — 5k 샘플, 107 피처(3D 33 관절 + 각도 8), 7개 코어 운동 클래스(이름 미기재). "YouTube에서 수집한 이미지 920장을 증강", Apache 2.0 표기. YouTube 출처라 위험. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/hhhohhh/core-exercise-csv-dataset-physiotherapy5k)
- **Exercise skeletons** (`yinonhadad/exercise-skeletons`) — 128x128 MediaPipe 스켈레톤 이미지 30만 장 이상, 클래스 목록 없음, 약 546MB, CC BY-NC-SA 4.0. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/yinonhadad/exercise-skeletons)
- **Exercise Images With Pose Estimation** (`asher213/exercise-images-with-pose-estimation`) — base64 이미지 + 포즈, CC0, 약 31MB. 내용 상세는 미확인. — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=exercise+mediapipe&sortBy=relevance&pageSize=20)

#### C. 폼(정/오) 라벨이 있는 것
- **LSTM Exercise Classification: Push Up Videos** (`mohamadashrafsalama/pushup`) — 고정 시점 푸시업 영상, Correct/Incorrect 폴더 구분, MediaPipe 키포인트 .npy 포함. 약 24MB(메타 18.8MB), CC BY-NC-SA 4.0, 다운로드 2,069. 촬영 출처는 페이지에 없음. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/mohamadashrafsalama/pushup)
- **PhysioVision: Bicep Curl Analysis Dataset** (`wideindeed/physiovision-bicep-curl-analysis-dataset`) — 바이셉 컬 5클래스(Perfect, Drag, Half, Heave, Swing). 프레임당 1행 long-format CSV, 33 랜드마크 x,y,z. 실제+합성(시간 왜곡, 지터, 진폭 스케일 증강) 혼합. 약 77MB, CC BY-SA 4.0, 2026-05-28, 다운로드 12. 실데이터 촬영 출처는 페이지에 없음. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/wideindeed/physiovision-bicep-curl-analysis-dataset)
- **PhysioLens — Side Leg Raise Form Dataset** (`mmujtabax/physiolens-side-leg-raise-form-dataset`) — 웹캠+MediaPipe, 물리치료용 레그레이즈 폼 결함 분류, CC BY 4.0, 약 27MB. 헬스장 운동 아님. — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=fitness+pose+landmarks+csv&sortBy=relevance&pageSize=20)
- **Stance-Positions For Deadlift** (`venkatagandreti/stance-positions-for-deadlift`) — 데드리프트 발 위치 좌표(wide/neutral/narrow), .xlsx, 라이선스 Unknown, 수집 방법·표본 수 미기재. 폼 오류 데이터라기보다 스탠스 분류. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/venkatagandreti/stance-positions-for-deadlift)
- 기지(旣知): AttentiveSkel-3D는 스쿼트·데드리프트·벤치프레스를 다루며 MIT 표기. 자체 촬영 영상 207개 + Abdillah(Kaggle) 영상 300개를 혼합했고 라벨은 관절 각도 임계값으로 자동 부여한 이진(0 정상/1 오류)이다. 즉 라벨이 수동 판정이 아니고, 300개는 CC BY-NC-SA 계열 출처다. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/bangaji/attentiveskel-3d-weight-training-error-dataset)
- 기지(旣知): Squat Exercise Pose Dataset(`thashmiladewmini/squat-exercise-pose-dataset`, CC BY-SA 4.0), VHM Fitness Motion 합성(`minhhong552/vhm-fitness-motion-60k-synthetic-rgb-and-pose`, CC BY 4.0). — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=exercise+pose+keypoints&sortBy=relevance&pageSize=20)

#### D. IMU·반복 횟수
- **Gym Workout IMU Dataset** (`shakthisairam123/gym-workout-imu-dataset`) — Apple Watch SE(왼 손목) 100Hz IMU, 39종 기구/덤벨 운동(랫풀다운, 케이블/티바 로우, 덤벨·머신 바이셉 컬, 레그 익스텐션/컬, 스미스 스쿼트, 힙쓰러스트, 인클라인 덤벨/머신 벤치, 덤벨/머신 숄더프레스, 사이드 레터럴 레이즈, 트라이셉 푸시다운/익스텐션, 푸시업, 풀업 등). 파일 1개=1세트(164세트), 파일명에 무게·세트·반복 수 포함 → 운동 종류 + 반복 수 라벨. 폼 라벨 없음. MIT 표기, 약 195MB, 다운로드 3,004. 참가자 수 미기재. — [Kaggle API view](https://www.kaggle.com/api/v1/datasets/view/shakthisairam123/gym-workout-imu-dataset)
- **IMU Bicep Curl Recording** (`louispanie/imu-bicep-curl-recording`) — 스마트폰 IMU, 부하 추정용, MIT, 약 10MB. — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=bicep+curl&sortBy=relevance&pageSize=20)

#### E. 제외/해당 없음 (표 형태 정보만 있는 것)
- `valakhorasani/gym-members-exercise-dataset`(Apache 2.0), `exercisedb/fitness-exercises-dataset`(MIT), `joep89/weightlifting`, OpenPowerlifting 계열 등은 운동 메타데이터·기록 표이며 동작 데이터가 아니다. — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=workout+exercise&sortBy=votes&pageSize=20)
- `sergeiargutin/exercise-animations` — 운동 애니메이션 30개(WebP/GIF/MP4/JSON), CC BY-NC 4.0. 실제 사람 데이터 아님. — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=bicep+curl&sortBy=relevance&pageSize=20)
- `ayoobaboosalih/powerlifting-squat-dataset` — 스쿼트 전용이라 범위 밖, 라이선스 "Data files © Original Authors". — [Kaggle API list](https://www.kaggle.com/api/v1/datasets/list?search=exercise+mediapipe&sortBy=relevance&pageSize=20)

### Inferences
- 벤치프레스, 데드리프트, 숄더프레스, 로우, 풀업, 랫풀다운 등의 "종류" 라벨은 22클래스 Abdillah 계열(영상/이미지/프레임)로 커버되지만, 정/오 폼 라벨은 없다. 폼 라벨 쪽은 푸시업, 바이셉 컬, 데드리프트(Mendeley)만 채워진다.
- `philosopher0808`(Apache 2.0)과 `amanyadav2030a`(CC0)의 표기 라이선스는 상위 원본(CC BY-NC-SA 4.0 + YouTube)보다 느슨하다. 재라이선스 권한이 있는지 확인되지 않으므로 상업용 학습·배포에는 쓰지 않는 것이 안전하다.
- 상업 사용 가능성이 높은 것은 MIT/CC0/CC BY/Apache로 표기된 자체 촬영 계열(`mrigaankjaswal`, `emvega`, `shakthisairam123` IMU, `wideindeed` CC BY-SA는 share-alike 주의)이지만 모두 규모가 작거나 출처가 불명확하다. CC BY-SA/CC BY-NC-SA 계열은 share-alike 조건이 모델/데이터 배포에 영향을 줄 수 있다.
- 사용자의 상업화 의도(메모리)에 따르면 학습 데이터 중 배포용은 상업 가능 라이선스만 써야 하므로, NC 표기 데이터는 내부 프로토타입·실험용에 한정하는 것이 맞다.

### Gaps
- Kaggle 22클래스 영상 데이터셋의 클래스별 영상 수와 실제 폼 라벨 유무는 페이지에서 확인되지 않았다(파일 목록이 API에서 비어 있음).
- `jiunn1998/workout-exercise`, `asher213`, `nguyenxuancuongk18dn`, `mmujtabax`의 내용 상세 및 `emvega`의 "ibw" 의미는 미확인.
- `wideindeed`, `emvega`, `mohamadashrafsalama` 데이터의 촬영 출처(자체 촬영/YouTube)는 페이지에 없다.
- Kaggle 페이지 본문(웹 화면)의 라이선스 부연 설명은 API 메타데이터로만 확인했고 브라우저로 직접 열어 보지는 않았다.

## 2. Hugging Face Datasets에는 어떤 운동 영상/포즈 데이터셋이 있나?

### Takeaway
HF에는 쓸 만한 운동 영상/포즈 데이터가 적다. 22클래스 영상 미러(`34data/workout-vids`)와 QEVD 벤치마크(Voxel51)가 눈에 띄지만 전자는 라이선스 미기재, 후자는 Qualcomm 자체 라이선스다. 폼 오류 라벨이 달린 헬스장 운동 데이터는 찾지 못했다.

### Cited Findings
- **34data/workout-vids** — 영상 zip(약 4.9GB) + 메타 parquet(652행: video, label, filename, relative_path), 22클래스 라벨(barbell biceps curl, leg extension, plank, pull up, squat 등). 라이선스 태그와 설명 없음 → 명시 없음(unclear). gated 아님, 다운로드 267, 2025-11-05 생성. Kaggle Abdillah 영상 652개와 개수가 일치하므로 그 미러일 가능성이 높다(추론). — [HF API](https://huggingface.co/api/datasets/34data/workout-vids), [HF 뷰어](https://huggingface.co/datasets/34data/workout-vids/viewer/default/train)
- **shanover/exercise-mediapipe-4exercise** — `data.csv` 하나(약 8.4MB), format:csv, 10K~100K 행. 라이선스 필드·설명 없음 → 명시 없음(unclear). 어떤 4종인지 설명이 없다. gated 아님, 다운로드 21. — [HF API](https://huggingface.co/api/datasets/shanover/exercise-mediapipe-4exercise), [HF tree](https://huggingface.co/api/datasets/shanover/exercise-mediapipe-4exercise/tree/main)
- **Voxel51/Qualcomm-Exercise-Video-Dataset-Benchmark** — QEVD 벤치마크 분할, 74개 세션(약 195분, 724MB), 시간 단위 피드백 이벤트 2,511개(전환 498, 피드백 2,013: 폼 교정·격려·반복 횟수). 운동은 하이니, 점핑잭, 스쿼트, 푸시업, 마운틴 클라이머, 런지, 플랭크 등 맨몸 위주(기구/덤벨 아님). 라이선스 "Qualcomm Data Research License". gated 여부는 페이지에 표시 없음. 공식 QEVD는 148종 운동과 변형(페이스 변화, 흔한 실수, 변형 자세)을 포함한다고 소개된다. — [HF Voxel51 페이지](https://huggingface.co/datasets/Voxel51/Qualcomm-Exercise-Video-Dataset-Benchmark), [Qualcomm QEVD](https://www.qualcomm.com/developer/software/qevd-dataset)
- 이름에 gym/exercise가 들어가지만 영상·포즈가 아닌 것: `onurSakar/GYM-Exercise`(텍스트 1,660행, 라이선스 없음), `mustafa-syed12/megaGymDataset`(운동 메타), `DORTROX/Exercises-Data`(운동 이름 목록). — [HF API onurSakar](https://huggingface.co/api/datasets/onurSakar/GYM-Exercise), [HF 검색 요약](https://huggingface.co/api/datasets?search=gym&limit=40)
- 포즈 일반 데이터(운동 한정 아님): `andaba/RT-Pose` cc-by-nc-sa-4.0, `kiyoonkim/ucf-101-posec3d`, `kiyoonkim/hmdb-51-posec3d`(라이선스 태그 없음). — [HF 검색 요약](https://huggingface.co/api/datasets?search=pose&limit=40)
- 기타 레퍼런스: `jmhb/VidDiffBench`는 운동 포함 동작 비교 벤치마크이나 운동 상세·라이선스는 이번에 확인하지 못했다. — [HF VidDiffBench](https://huggingface.co/datasets/jmhb/VidDiffBench)

### Inferences
- 22클래스 영상은 Kaggle과 HF에 동일 데이터가 이중으로 있으므로 HF 쪽을 라이선스 "없음"이라고 해서 자유 이용 가능하다고 해석하면 안 된다. Kaggle 원본은 CC BY-NC-SA 4.0이다.

### Gaps
- HF `search=fitness`, `search=squat`, `search=keypoint` 등은 조회하지 않았다(검색 호출 제한). 누락 가능성이 있다.
- QEVD 라이선스 PDF의 상업 이용 조항은 열어 보지 못했다.

## 3. GitHub·Mendeley 등에서 헬스장 운동 키포인트/영상을 배포하는 레포는?

### Takeaway
실제 데이터를 배포하는 GitHub 레포는 대부분 비상업 라이선스이거나 접근 신청이 필요하다. 자체 촬영 + 영상 공개 + 폼 라벨 + 상업 가능(CC BY 4.0)을 모두 만족하는 것은 Mendeley의 MyDeadlift 하나가 눈에 띈다.

### Cited Findings
- **MyDeadlift Dataset: Labeled Deadlift Videos and Biomechanical Angle Data** — 데드리프트 영상 191개(7명 남성 참가자), 라벨 3클래스: Correct Movement 83, Rounded Back 54, Knees Beyond Toes 54. MP4 1920x1080 30fps, 옆면 고정 iPhone 13으로 직접 촬영(참가자 동의 취득), 프레임 단위 각도 표 21,813행(무릎/엉덩이/등-수직 각도). Train 131(5명) / Test 60(2명). 라이선스 CC BY 4.0, Mendeley Data 공개(DOI 10.17632/w5prmmxyt9.1), 2026-07-21 게시. 세부 파일 목록은 페이지에서 비어 있었으나 Download All 가능. 로그인 필요 여부는 확인하지 못했다. — [Mendeley w5prmmxyt9](https://data.mendeley.com/datasets/w5prmmxyt9/1)
- **Fitness-AQA (ParitoshParmar/Fitness-AQA)** — BackSquat, OverheadPress, BarbellRow 세부 동작 품질 평가 데이터셋. README: "This dataset shall only be used for non-commercial purposes." 데이터는 Google Form으로 신청해야 받을 수 있다(즉시 다운로드 아님). 출처·규모는 README에 없다. — [GitHub Fitness-AQA](https://github.com/ParitoshParmar/Fitness-AQA)
- **FLEX (HaoYin116/FLEX)** — 웨이트 트레이닝 다시점 영상, 3D 포즈, sEMG, 전문가 오류 어노테이션. 논문 표기 CC BY-NC-SA 4.0. 레포 자체 라이선스는 이번에 확인하지 못했다. 사용자 메모리상 신청 후 승인 대기 중이다. — [arXiv FLEX](https://arxiv.org/html/2506.03198v4)
- **ALEX-GYM-1** — 스쿼트, 런지, 외발 루마니안 데드리프트. 670개 영상(스쿼트 295 / 런지 106 / 데드리프트 269, 45명), 전면+측면 30fps, 트레이너가 이진 기준 18개로 라벨링, MediaPipe 3D 33 랜드마크. 논문은 "공개"라고 하나 URL·라이선스는 본문에 없다. — [SciTePress 논문](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- **NgoQuocBao1010/Exercise-Correction** — 레포 MIT. 바이셉 컬, 플랭크, 스쿼트, 런지. 영상은 저자와 가족·지인이 직접 촬영했으나 "프라이버시 때문에 대부분 삭제"했다고 README에 적혀 있고, 플랭크는 Kaggle yoga 포즈 데이터의 plank 폴더 266장 중 30장을 정자세로 수작업 선택했다. CSV 데이터가 레포에 들어 있는지는 확인하지 못했다. — [GitHub Exercise-Correction](https://github.com/NgoQuocBao1010/Exercise-Correction)
- **FormCheck (ctsc/FormCheck)** — 스쿼트/데드리프트/벤치프레스를 MediaPipe 33 랜드마크로 분석하는 도구. 데이터셋이 아님. — [GitHub FormCheck](https://github.com/ctsc/FormCheck)
- **PL-Vision (Stanford CS231n 2024)** — 파워리프팅 3종(스쿼트/벤치/데드) 키포인트 라벨. 공개 레포·라이선스는 확인되지 않음. — [CS231n 논문](https://cs231n.stanford.edu/2024/papers/automating-powerlifting-judging-through-keypoint-detection.pdf)
- **EgoExo-Fitness** — 기지. 키포인트, 품질 점수, 오류 코멘트 포함, 연구용(비상업). — [awesome-HAR 요약](https://leooo-huang.github.io/awesome-human-activity-recognition/datasets/multimodal/egoexo-fitness/)
- 기지: Mendeley kgbb3yn47p(7종 운동 good/bad 폼, 멀티뷰 영상). — [Mendeley kgbb3yn47p](https://data.mendeley.com/datasets/kgbb3yn47p/2)

### Inferences
- MyDeadlift는 CC BY 4.0 + 자체 촬영이라 상업화 관점에서 가장 깨끗하지만, 데드리프트 1종, 7명, 남성만이라 일반화에는 한계가 있다.
- YouTube 출처 위험이 있는 것: Abdillah 계열(22클래스), Countix 기반 muhannadtuameh 두 개, hhhohhh(YouTube 이미지 920장), Philosopher0808 크롤분.

### Gaps
- GitHub 레포는 몇 개만 확인했다. "gym exercise keypoints csv" 형태로 자체 데이터를 올린 소규모 레포는 많을 수 있으나 라이선스 확인 비용 대비 이득이 낮아 전수 조사하지 않았다.
- ALEX-GYM-1의 실제 다운로드 위치와 라이선스는 미확인.
- Mendeley MyDeadlift의 접근(로그인 필요 여부)은 미확인.

## 4. Roboflow Universe 요약 (자동 접근 차단 때문에 검색 요약만, 전부 미검증)

### Takeaway
Roboflow에는 운동 이미지 객체 탐지/분류 프로젝트가 많지만 라이선스·규모를 검증하지 못했다. 정/오 폼 라벨은 일부 소규모 프로젝트에만 있고 신뢰도가 낮다.

### Cited Findings
- **GYM Computer Vision Project (waelai/gym-n5rkv)** — 22클래스로 bench-press, deadlift, lat-pulldown, squat, push-up, pull-up 등을 포함한다는 검색 요약. 조회·다운로드 0, 설명 없음. 미검증. — [Roboflow waelai/gym-n5rkv](https://universe.roboflow.com/waelai/gym-n5rkv)
- **Gym Pose (personal-agpg1/gym-pose)** — 클래스 correct, incorrect, dumbbell, rest, 규모 매우 작음(다운로드 5). 미검증. — [Roboflow gym-pose](https://universe.roboflow.com/personal-agpg1/gym-pose)
- **Gym Exercise Correction (learning-ai-kyix0/gym-exercise-correction)** — 폼 교정 프로젝트로 보이나 상세 미확인. — [Roboflow](https://universe.roboflow.com/learning-ai-kyix0/gym-exercise-correction)
- **Workout/Exercises (technological-institute-of-the-philippines)** — 4클래스(Romanian Deadlift 포함), 검색 요약상 CC BY 4.0. 미검증. — [Roboflow](https://universe.roboflow.com/technological-institute-of-the-philippines-i41no/workout-exercises)
- **Exercise (image-d2zzb/exercise-xj6eg)** — 5클래스(lat pulldown, dumbbell row, incline dumbbell press 등), 이미지 약 9.7k라는 모호한 요약. 미검증. — [Roboflow](https://universe.roboflow.com/image-d2zzb/exercise-xj6eg)
- **Deadlift data (21nk38/deadlift-data)**, **Human Resistance Training Dataset (iap)**, **gym-exercise-detection (roheans-workspace)**, **Bicep curl (gym-exercise-correction/bicep-curl)** — 존재만 확인. — [Roboflow deadlift-data](https://universe.roboflow.com/21nk38/deadlift-data), [Roboflow human-resistance-training-dataset](https://universe.roboflow.com/iap/human-resistance-training-dataset), [Roboflow gym-exercise-detection](https://universe.roboflow.com/roheans-workspace/gym-exercise-detection), [Roboflow bicep-curl](https://universe.roboflow.com/gym-exercise-correction/bicep-curl)

### Inferences
- Roboflow 데이터는 개별 사용자 업로드이고 출처(YouTube 등)가 불명이라 폼 라벨 학습 데이터로는 우선순위가 낮다.

### Gaps
- Roboflow 페이지는 봇 차단 정책에 따라 접근하지 않았다. 라이선스, 이미지 수, 정확한 클래스, 출처 전부 미검증.

## 5. 요약 표 (운동 범위 대비)

| 데이터셋 | 운동 | 라벨 유형 | 형식 | 규모 | 라이선스(원문) | 출처 | 접근 |
|---|---|---|---|---|---|---|---|
| hasyimabdillah/workoutfitness-video | 22종(벤치, 데드, 숄더프레스, 로우, 컬, 사이드레이즈, 트라이셉, 힙쓰러스트, 랫풀다운, 풀업, 푸시업, 플랭크 등) | 운동 종류 | mp4 | 약 4.6GB | CC BY-NC-SA 4.0 | 대부분 YouTube | Kaggle 로그인 |
| hasyimabdillah/workoutexercises-images | 위와 같은 22종 | 운동 종류 | 이미지 | 약 13,900장 | CC BY-NC-SA 4.0 | 위와 동일 | Kaggle 로그인 |
| amanyadav2030a/...-68k | 22종 | 운동 종류 | JPEG 프레임 | 약 68k장, 19GB | CC0: Public Domain | 미명시(파생 추정) | Kaggle 로그인 |
| philosopher0808/gym-workoutexercises-video | 위와 유사 | 운동 종류 | mp4 | 약 10.4GB | Apache 2.0 | Abdillah + YouTube 크롤 | Kaggle 로그인 |
| riccardoriccio/real-time-exercise-recognition-dataset | 스쿼트, 푸시업, 바벨컬, 숄더프레스 | 운동 종류 | 영상(실제+합성) | 약 7.1GB | CC BY-NC-SA 4.0 | Kaggle+InfiniteRep+스톡 | Kaggle 로그인 |
| muhannadtuameh/exercise-recognition(-time-series) | 푸시업, 풀업, 싯업, 점핑잭, 스쿼트 | 운동 종류/자세 단계 | MediaPipe CSV | 1~147MB | CC BY-NC-SA 4.0 | Countix(YouTube) | Kaggle 로그인 |
| dp5995/gym-exercise-mediapipe-33-landmarks | 이두, 어깨, 삼두(좌우), 휴식 | 운동 종류 | 3D 랜드마크 CSV | 2,701행 | Other(조항 없음) → 명시 없음 | 미기재 | Kaggle 로그인 |
| mrigaankjaswal/exercise-detection-dataset | 푸시업, 점핑잭, 풀업, 스쿼트, 러시안 트위스트 | 운동 종류(+각도) | 각도 CSV | 약 4MB | CC0: Public Domain | 자체 촬영 | Kaggle 로그인 |
| mohamadashrafsalama/pushup | 푸시업 | 정/오 | 영상+.npy | 약 24MB | CC BY-NC-SA 4.0 | 미기재 | Kaggle 로그인 |
| wideindeed/physiovision-bicep-curl-analysis-dataset | 바이셉 컬 | 5종 폼 | 3D 랜드마크 CSV(실+합성) | 약 77MB | CC BY-SA 4.0 | 미기재 | Kaggle 로그인 |
| emvega/gym-data-yolo-pose | 데드리프트 3변형, 스쿼트 3변형, 어깨 1 | up/down | YOLO pose txt + 프레임 | 약 528MB | MIT | 미기재 | Kaggle 로그인 |
| shakthisairam123/gym-workout-imu-dataset | 39종(기구/덤벨) | 운동 종류 + 반복 수 | IMU csv | 164세트, 약 195MB | MIT | 자체 촬영(Apple Watch) | Kaggle 로그인 |
| MyDeadlift (Mendeley w5prmmxyt9) | 데드리프트 | 3종 폼 | mp4 + 각도 표 | 191영상 | CC BY 4.0 | 자체 촬영 | Mendeley 공개 |
| 34data/workout-vids (HF) | 22종 | 운동 종류 | mp4+parquet | 652영상, 4.9GB | 명시 없음(unclear) | Kaggle 미러로 추정 | HF 즉시(gated 아님) |
| Voxel51 QEVD 벤치마크 (HF) | 맨몸 위주 | 폼 교정/횟수 시간 이벤트 | 영상 | 74세션, 724MB | Qualcomm Data Research License | Qualcomm | HF |
| Fitness-AQA (GitHub) | 백스쿼트, 오버헤드프레스, 바벨로우 | 세부 동작 품질 | 영상 | 미기재 | 비상업 전용 | 미기재 | 폼 신청 |

Kaggle 다운로드는 로그인 필요(API 목록 조회는 비로그인으로 됐으나 파일 다운로드는 Kaggle 계정/토큰이 필요한 것으로 알려져 있다. 이번 조사에서 직접 다운로드는 시도하지 않았다).

### Gaps
- Kaggle 즉시 다운로드 가능 여부(로그인/약관 동의 요구)는 직접 시도하지 않아 확인하지 못했다.
- 이미 알려진 OPPO2026, VHM_data, Zenodo 17558630은 이번 범위에서 재확인하지 않았다.
