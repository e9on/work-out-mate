# 기구(머신/케이블)·당기기 운동 데이터셋 조사

조사일 2026-11-26. 이미 알려진 것(EC3D, Zenodo 18859797, Fitness-AQA, MyoMechanix/FLEX, QEVD, InfiniteRep, Mendeley kgbb3yn47p, REHAB24-6, FMS Azure Kinect, AttentiveSkel-3D)은 제외. 도구 호출 한도(약 15회) 때문에 일부 1차 페이지(UCI, Kaggle, Roboflow, ACM)는 접속 실패(500/403/인증서 만료)했고, 그 부분은 Gaps에 적었다.

## 1. 랫풀다운 등 기구/케이블/당기기 운동이 들어 있는 데이터셋이 있는가

### Takeaway
랫풀다운의 자세 교정(form error) 라벨이 달린 공개 데이터셋은 찾지 못했다. 랫풀다운이 클래스로 들어 있는 것은 (a) Roboflow 이미지 데이터셋, (b) Kaggle "Workout/Exercises Video"(22클래스), (c) 웨어러블 PUSH 논문 정도이고, 모두 운동 종류 분류 수준이다. 풀업은 RepCount(반복 횟수), WAVd(클래스만)에 있다.

### Cited Findings
- Roboflow "lat pulldown" 데이터셋: 이미지 940장, CC BY 4.0(검색 결과 요약 기준). 키포인트가 아니라 라벨 이미지다. 1차 페이지 직접 확인은 403으로 실패 — [Roboflow](https://universe.roboflow.com/universityworkdata/lat-pulldown-gg2hh)
- Roboflow "GYM" 프로젝트: 22클래스에 lat-pulldown 포함(검색 요약. 라이선스 미확인) — [Roboflow GYM](https://universe.roboflow.com/waelai/gym-n5rkv/dataset)
- PUSH 데이터셋(arXiv 2016, "Exercise Motion Classification from Large-Scale Wearable Sensor Data Using CNN"): 50개 헬스 운동 분류, 정확도 92.1%, 전완 착용 센서 1개(가속도+방향). 검색 요약에 wide-grip/narrow-grip lat pull-down with pulley machine 포함. 피험자 수는 초록에 없고, 데이터 공개 여부는 페이지에 명시 없음 — [arXiv abs](https://arxiv.org/abs/1610.07031), [arXiv pdf](https://arxiv.org/pdf/1610.07031)
- 풀업 포즈 기반 반복 횟수 평가는 PoseRAC가 사용, 스마트폰 카운터 Pūioio는 풀업 30개 영상(약 8분 46초)을 자체 수집했고 공개 풀업 데이터셋이 없었다고 서술. 공개 여부는 불명 — [Pūioio arXiv](https://arxiv.org/pdf/2308.02420)
- ALEX-GYM-1: 스쿼트·런지·한발 루마니안 데드리프트, 영상 670개/45명, 정면+측면 2시점, 전문가 이진 기준 라벨(스쿼트 6, 런지 7, 데드 5). 논문은 "publicly available"이라 하나 URL·라이선스 명시 없음. 기구 운동은 아님 — [SCITEPRESS PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)

### Inferences
- 랫풀다운 자세 평가는 공개 라벨 데이터가 사실상 없으므로, 자체 수집 또는 Roboflow 이미지 + 포즈 추정 후 규칙 기반이 현실적이다.

### Gaps
- Roboflow 두 프로젝트의 정확한 라이선스·클래스 목록(403으로 1차 페이지 열람 실패).
- PUSH 데이터의 피험자 수·공개 위치(PDF 텍스트 추출 실패).
- "Gym80", "GymNet"이라는 이름의 데이터셋은 검색에서 찾지 못함(존재 확인 불가).

## 2. 웨어러블/IMU 헬스 데이터셋 (기구 운동 다수)

### Takeaway
RecGym(CC BY 4.0, 즉시 다운로드)이 기구 운동(레그프레스, 레그컬, 어덕터, 벤치프레스, 암컬)을 포함하는 가장 쓸 만한 공개 IMU 데이터다. MyoGym은 30종 헬스 운동의 IMU+EMG로 기구가 많지만 다운로드 위치·라이선스를 확인하지 못했다.

### Cited Findings
- RecGym (Bian, Rey, Yuan, Lukowicz, ABC 2025 — 검색 요약 기준): 12클래스(Adductor, ArmCurl, BenchPress, LegCurl, LegPress, Riding, RopeSkipping, Running, Squat, StairsClimber, Walking + Null), IMU(가속도 3축+자이로 3축)+체정전용량 센서, 손목·주머니·종아리 3위치, 20Hz, 10명 x 5세션(약 1시간) = 50세션, 라이선스 CC BY 4.0 — [RecGym 프로젝트 페이지](https://zhaxidele.github.io/RecGym)
- RecGym UCI 등재(ID 1128, DOI 10.24432/C5PW4K, 약 440만 인스턴스)와 Kaggle/GitHub 배포: 즉시 다운로드. Kaggle: https://www.kaggle.com/datasets/zhaxidelebsz/10-gym-exercises-with-615-abstracted-features/data , GitHub: https://github.com/zhaxidele/Toolkit-for-HBC-sensing/tree/main/Data/GymData — [UCI 검색 결과](https://archive.ics.uci.edu/dataset/1128/recgym:+gym+workouts+recognition+dataset+with+imu+and+capacitive+sensor-7), [RecGym 페이지](https://zhaxidele.github.io/RecGym)
- 라벨은 운동 종류(클래스)뿐이고 자세 품질·반복 횟수 라벨은 확인되지 않음(페이지에 명시 없음) — [RecGym 페이지](https://zhaxidele.github.io/RecGym)
- MyoGym (Koskimäki, Siirtola, Röning, UbiComp '17, pp.537-546, DOI 10.1145/3123024.3124400): Myo 암밴드의 6축 모션+8채널 EMG, 10명, 30종 헬스 운동, 운동당 10회 1세트(검색 요약). 논문은 "open gym data set"이라 소개. 오픈 액세스 여부: 출판사 서비스 "No", 자체 아카이브 "Yes" — [CORE](https://core.ac.uk/works/9929794), [research.fi](https://research.fi/en/results/publication/0282257017)
- StrengthSense (Yang, Leite, Xiao, arXiv 2511.02027): IMU 10개, 29명, 일상 근력 활동 11종+비근력 2종(sit-to-stand, 계단 등). 헬스 기구 운동 아님. 논문 라이선스 CC BY-SA 4.0이나 데이터셋 별도 라이선스는 명시 없음 — [arXiv abs](https://arxiv.org/abs/2511.02027)
- MM-Fit (Edinburgh, 운동 세션 20개 영상, 웨어러블 가속도·자이로·심박 포함): 접근은 Zenodo 공개(https://zenodo.org/records/7672767, DOI 10.5281/zenodo.7672767). 라이선스는 페이지에 구체 명시 없음. 운동 목록은 이 페이지에 없음 — [Edinburgh Research Explorer](https://www.research.ed.ac.uk/en/datasets/mm-fit-dataset-physical-exercise-workout-sessions-video/)
- Mendeley "A multimodal EMG and IMU dataset for assessing the quality of exercises designed for spatially constrained environments"(kbb46m8j9k, 20명, sEMG 4근육+IMU 쿼터니언+손목 심박+전문가 품질 주석). 기구 운동 아님(공간 제약 환경 운동) — [Mendeley](https://data.mendeley.com/datasets/kbb46m8j9k)
- Muscles in Action (MIA): 15종 운동, 10명, 8근육 sEMG와 동기화 영상(검색 요약) — [arXiv 2212.02978](https://arxiv.org/pdf/2212.02978)

### Inferences
- 우리 앱(카메라 기반)에는 IMU 데이터가 직접 학습 자료가 되기 어렵지만, RecGym은 기구 운동 종류 구분 참고용으로 상업 이용이 가능(CC BY 4.0, 표시 필요)한 거의 유일한 사례다.

### Gaps
- MyoGym 실제 다운로드 URL, 30종 운동 목록, 라이선스(ACM·Oulu 페이지 접속 못 함).
- RecGym 원 논문(ABC 2025) 본문, UCI 1차 페이지의 라이선스 문구(UCI 500 오류, beta 사이트 인증서 만료).
- MM-Fit 운동 목록·라이선스(Zenodo 페이지 미확인), MIA 라이선스·접근 방식.
- GymCam(42시간 영상, 597개 운동 주석, 대학 체육관 5일): 데이터 공개 여부 확인 못 함 — [CORE PDF](https://core.ac.uk/download/188193569.pdf)(검색 요약만)

## 3. 헬스장 운동 클래스가 있는 대형 영상 코퍼스

### Takeaway
Kaggle "Workout/Exercises Video"(22클래스, 랫풀다운·풀업·레그익스텐션 등 포함 가능성)는 라이선스를 어디서도 확인하지 못했고 영상 대부분이 YouTube 출처라 상업 학습용으로는 위험하다. RepCount는 풀업 포함 반복 횟수 라벨이 있으나 YouTube 출처이고 라이선스는 이번에 미확인이다.

### Cited Findings
- Kaggle "Workout/Exercises Video"(Kaggle 사용자명은 URL상 hasyimabdillah): 폴더 이름이 운동 이름이고 영상 품질이 다양하며, 대부분 YouTube 출처, 일부는 제작자와 친구가 촬영, 각 영상에 최소 1회 반복 포함. 클래스 수·영상 수·라이선스는 gts.ai 미러 페이지에 명시 없음 — [GTS.ai 미러](https://gts.ai/dataset-download/workout-exercises-video/)
- 같은 데이터로 보이는 Hugging Face 미러 34data/workout-vids: 영상 652개, 22개 라벨, 4.9GB, 라이선스·README 비어 있음(출처 불명) — [Hugging Face](https://huggingface.co/datasets/34data/workout-vids)
- 22클래스 목록(검색 요약, 이미지 쪽 설명이라 영상판과 같은지 불확실): barbell biceps curl, lat pulldown, pull up, leg extension, plank, lateral raises, deadlift, chest fly machine, push up, tricep dips, hip thrust 등 — [DebuggerCafe 글](https://debuggercafe.com/workout-recognition-using-cnn/)
- WAVd(Workout Action Video dataset): 11클래스(PullUps, PushUps, Squats, WeightLifting 등, 기구 운동 없음), 영상 1,805개, 카메라 정보 없음, "학술 연구용, 상업 사용 불가"라고 명시, 서명한 요청서로 신청(avdataset@gmail.com) — [WAVd](https://sites.google.com/view/wavd/home)
- RepCount(TransRAC, CVPR 2022): 영상 1,451개, 약 2만 개 반복 구간 주석, Part-A는 YouTube 1,041개(풀업 등 포함), Part-B는 학생 촬영(싯업, 풀업 등). 라벨은 반복 시작·끝(횟수). 라이선스는 이번에 확인 못 함 — [TransRAC arXiv](https://arxiv.org/pdf/2204.01018)
- Countix: YouTube 기반 반복 영상 모음, workout 범주에 풀업 포함(검색 요약) — [Papers with Code](https://astro.paperswithcode.com/dataset/countix)
- Roboflow "Exercise-Pose": 포즈 키포인트 형식 가능성이 있으나 열람 못 함 — [Roboflow](https://universe.roboflow.com/highlight-84ih7/exercise-pose)

### Inferences
- 사용자 메모리의 상업화 계획상, YouTube 출처이고 라이선스가 명시되지 않은 Kaggle/HF 영상과 WAVd(비상업)는 배포용 학습 데이터로 부적합. 내부 연구·평가용으로만 고려.

### Gaps
- Kaggle 원본 페이지(라이선스·클래스 전체 목록)는 이번 조사에서 내용을 읽지 못함(제목만 반환).
- RepCount 라이선스·다운로드 방식, 풀업 클립 수.
- UCF101/Kinetics의 헬스 클래스는 시간 한도로 확인하지 못함.
- 기구·케이블 운동에 대한 "자세 오류 라벨" 데이터셋은 이번 범위에서 발견되지 않음.
