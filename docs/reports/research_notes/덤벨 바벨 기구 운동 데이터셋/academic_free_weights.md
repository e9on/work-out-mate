# 학술 프리웨이트·짐 운동 데이터셋 목록 (바벨/덤벨/케틀벨/맨몸)

조사일: 2026-11-26. 이미 알려진 것(EC3D, Zenodo 18859797, Fitness-AQA, MyoMechanix/FLEX, QEVD, InfiniteRep, Mendeley kgbb3yn47p, REHAB24-6, FMS Azure Kinect, Zenodo 17558630, AttentiveSkel-3D)은 간단히만 언급. 라이선스는 1차 페이지에서 확인한 것만 적고, 확인 못 하면 "명시 없음(unclear)"로 적음.

## 질문 1. 바벨 리프트(벤치·데드·OHP·로우·스쿼트)에 오류 라벨이 있는 데이터셋

### Takeaway
바벨 종목 오류 라벨이 있는 공개 데이터는 매우 적다. 확인된 신규 후보는 MyDeadlift(데드리프트 3클래스, CC BY 4.0, 즉시 다운로드)가 사실상 유일하게 상업 이용이 가능해 보이는 것이고, 종목 폭은 FLEX(바벨 10종, 비상업 학술 + 서명)가 압도적이다. 벤치프레스·스내치·클린 전용의 오류 라벨 공개 데이터셋은 이번 조사에서 확인하지 못했다.

### Cited Findings
- **MyDeadlift Dataset** (Ivan Conanta, Gloria Virginia, Duta Wacana Christian University; Mendeley Data, DOI 10.17632/w5prmmxyt9.1, 페이지상 게시일 2026-07-21): 데드리프트 영상 191개, 남성 7명. 라벨 3클래스 = Correct Movement(83) / Rounded Back(54) / Knees Beyond Toes(54). 고정 측면(시상면) 단일 뷰, iPhone 13 후면 카메라 1920x1080 30fps. 프레임별 무릎·고관절·등-수직 각도 표(MediaPipe Pose, 21,813행) 포함. 학습 131개(5명) / 테스트 60개(2명). 라이선스 CC BY 4.0, "Download All" 제공(로그인 제한 언급 없음). 연결 논문은 페이지에 명시 없음. 상업 이용: CC BY 4.0이므로 가능(출처표기) — [Mendeley](https://data.mendeley.com/datasets/w5prmmxyt9/1)
- **FLEX** (이미 알려진 것; 구성만 재확인): 20종 = 바벨 10 + 덤벨 10. 목록: Standing Barbell Overhead Press, Barbell Bicep Curl, Barbell Upright Row, Dumbbell Front Raise, Dumbbell Bicep Curl, Dumbbell Lateral Raise, Bent-Over Dumbbell Reverse Fly, Flat/Incline/Decline Barbell Bench Press, Flat/Incline Dumbbell Bench Press, Dumbbell Fly, Seated Dumbbell Shoulder Press, Deadlift, Squat, Barbell Bent-Over Row, T-Bar Row, Dumbbell Bent-Over Row, Dumbbell Bent-Over Triceps Extension. 38명(전문가 10, 아마추어 8, 초보 20; 논문 내 수치 불일치 가능), 7,512 샘플, 종목당 10회. 5뷰(ZCAM 4K 120fps x4 + 스마트폰 1080p 60fps), 영상+3D 스켈레톤+sEMG+생리신호. 라벨: 품질 점수, 키스텝, 오류 유형, 교정 피드백. 논문은 CC BY-NC-SA 4.0, 데이터는 라이선스 계약 서명 후 비상업 학술 한정. arXiv v4 본문에서 "공개 예정"과 "GitHub 있음"이 서로 충돌 — [arXiv v4](https://arxiv.org/html/2506.03198v4)
- **ALEX-GYM-1** (SciTePress 2025): 스쿼트 295 + 런지 106 + 싱글레그 루마니안 데드리프트 269 = 670 영상, 45명(남33·여12, 어린이~성인), 정면+측면 동기화 2뷰. 라벨은 종목별 이진 다중라벨(스쿼트 6항목, 런지 7항목, 데드 5항목: 균형·등 정렬·완전 신전·통제된 반전·지지 무릎 각도). 논문은 "공개"라 하나 URL이 본문에 없고 Hassan et al. 2025 인용의 GitHub를 가리킨다고만 함. 라이선스 명시 없음(unclear) — [SciTePress PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- **Gilerson 등 데드리프트 프리프린트(SportRxiv, 2024)**: 영상마다 폼(good/bad)과 촬영 각도 라벨, 거의 100% 정확도 보고(검색 요약 기준). 페이지가 403이라 데이터 공개 여부·라이선스·규모는 확인 못 함 — [SportRxiv](https://sportrxiv.org/index.php/server/preprint/view/471)
- **MDPI AI 2025 데드리프트 논문**: 컨벤셔널/스모/루마니안 3스타일 + 실행 형태 라벨(검색 요약 기준). 데이터 공개 여부 미확인 — [MDPI](https://mdpi.com/2673-2688/6/7/148)
- **Roboflow "Deadlift" 프로젝트**: 클래스 5개(Bad-Form, Good-Form, Lean-Left, Lean-Right, Unlabeled). 설명 없음, 라이선스 미확인, 학술 논문 아님 — [Roboflow](https://universe.roboflow.com/m-vg0ar/deadlift-py3zr)
- **PL-Vision (Stanford CS231n 2024 프로젝트)**: 파워리프팅 심판 자동화용 관절 키포인트 라벨 데이터. 공개 여부·라이선스 미확인 — [CS231n 보고서](https://cs231n.stanford.edu/2024/papers/automating-powerlifting-judging-through-keypoint-detection.pdf)
- **Choudhary et al. 2013 ACVC (Halo Trainer)**: 52개 폼 오류 유형, 심각도 0~3 라벨(검색 요약). PDF 텍스트 추출 실패로 종목·규모·공개 여부 미확인(상업 서비스 데이터라 비공개 가능성 높음) — [PDF](https://itzsid.github.io/publications/Choudhary13acvc.pdf)
- 스내치/클린앤저크: 올림픽 중계 영상에서 프레임 단위 동작 라벨을 붙인 데이터를 제안한 논문이 있으나 라벨은 키포인트가 아니라 동작 클래스이며, 바벨 궤적 연구는 대회 스내치 영상 10개(약 6000프레임) 수준 — [검색 결과 프로젝트 페이지](https://cepdnaclk.github.io/e15-4yp-sports-action-recognition)

### Inferences
- 벤치프레스는 FLEX(플랫/인클라인/디클라인 바벨, 플랫/인클라인 덤벨)가 사실상 유일한 오류 라벨 소스다. 상업 앱 학습용으로는 직접 수집이 필요할 가능성이 높다.
- 데드리프트는 MyDeadlift(CC BY 4.0)가 라이선스 면에서 가장 안전하지만 7명·측면 단일 뷰·3클래스로 작다. 대신 각도 표가 있어 규칙 기반 검증에 쓸모가 있다.
- 올림픽 리프트(스내치/클린)는 오류 라벨 공개 데이터가 사실상 없다.

### Gaps
- Gilerson 데드리프트 데이터, MDPI 데드리프트 데이터, ALEX-GYM-1의 실제 다운로드 위치와 라이선스는 확인 못 함(페이지 403/본문에 URL 없음).
- 벤치프레스·OHP·바벨로우 전용 오류 라벨 공개 데이터셋은 검색에서 나오지 않음(Fitness-AQA, FLEX 외).
- Fitness-AQA, EC3D 등 이미 알려진 것의 세부는 이번에 재검증하지 않음.

## 질문 2. 덤벨 종목(컬·레터럴레이즈·숄더프레스·로우·플라이) 정/오 라벨 데이터셋

### Takeaway
덤벨 종목 폼 라벨은 FLEX(덤벨 10종), 이미 알려진 Mendeley kgbb3yn47p(덤벨 숄더프레스·얼터네이팅 컬·벤트오버 로우 포함 7종, 좋음/나쁨), 그리고 IMU 기반 Velloso 2013(덤벨 컬 5클래스)이 있다. 영상+오류 유형을 갖춘 것은 FLEX가 가장 풍부하나 비상업이다.

### Cited Findings
- **Weight Lifting Exercises Dataset (Velloso & Ugulino 2013, UCI id 273)**: 건강한 젊은 6명이 바벨 아닌 덤벨 단측 바이셉 컬을 5가지 방식으로 수행(1개가 정답 폼, 나머지는 의도적 오류). 감독 하에 1세트 10회(2차 자료 기재). IMU(x,y,z + 오일러각), 39,242 인스턴스, 1.6MB ZIP/CSV. 라이선스 CC BY 4.0. DOI 10.24432/C5WK63. 논문: "Qualitative Activity Recognition of Weight Lifting Exercises", AH '13. 즉시 다운로드 — [UCI](https://archive.ics.uci.edu/dataset/273/weight+lifting+exercises+monitored+with+inertial+measuremen)
  - 참고: UCI 페이지는 IMU 개수를 명시하지 않음. 원 연구는 장갑·암밴드·벨트·덤벨에 센서를 부착한 것으로 알려져 있으나 이번에 1차 확인은 못 함.
- **Mendeley kgbb3yn47p** (이미 알려짐): 7종 좋음/나쁨, 다중 뷰, 스마트폰, 헬스장 녹화. 검색 요약상 덤벨 숄더프레스·얼터네이팅 덤벨 컬·벤트오버 덤벨 로우 포함 — [Mendeley](https://data.mendeley.com/datasets/kgbb3yn47p/2)
- **FLEX**: 위 질문 1 참조(덤벨 컬, 레터럴 레이즈, 프론트 레이즈, 리버스 플라이, 덤벨 플라이, 숄더프레스, 벤트오버 로우, 트라이셉스 익스텐션, 덤벨 벤치).

### Inferences
- 덤벨 컬은 Velloso(IMU) + FLEX(영상)로 양쪽이 가능하지만 상업 적용은 Velloso의 CC BY 4.0 센서 데이터만 해당(영상 모델에는 부적합).

### Gaps
- 케틀벨 스윙 등 케틀벨 종목 오류 라벨 데이터셋은 이번에 못 찾음(검색하지 않음에 가깝다 — 추가 조사 필요).
- 숄더 프레스·로우의 공개 CC 라이선스 영상 데이터는 확인 못 함.

## 질문 3. 라벨이 없거나 종목 분류·횟수 라벨 위주인 대규모 멀티 운동 데이터셋

### Takeaway
종목 인식/횟수 세기용으로는 MM-Fit(CC BY 4.0 영상, 덤벨 5종 포함)과 RecGym(CC BY 4.0, 벤치프레스 포함 IMU)이 라이선스가 명확하고 즉시 받을 수 있다. 대형 3D 데이터(Fit3D, FLAG3D, M3GYM)는 로그인·서명·승인이 필요하고 비상업이다. LLM-FIT, FitClic, PoseFit, Gym80은 이번 검색에서 확인되지 않았다.

### Cited Findings
- **MM-Fit** (Strömbäck, Huang, Radu, IMWUT 2020, "MM-Fit: Multimodal Deep Learning for Automatic Exercise Logging Across Sensing Devices"): 10종 = 스쿼트, 푸시업, 덤벨 숄더프레스, 런지, 스탠딩 덤벨 로우, 싯업, 덤벨 트라이셉스 익스텐션, 바이셉 컬, 앉아서 덤벨 레터럴 레이즈, 점핑잭. 모달리티: RGB+깊이(Orbbec Astra Pro 30Hz), eSense 이어버드·TicWatch Pro 2개·스마트폰 2대의 가속도/자이로/자력계(65~500Hz), 심박. 2D/3D 포즈 추정치 포함. 라벨은 활동 분할과 종목 인식(폼 라벨 없음). 참가자 수는 프로젝트 페이지에 명시 없음. 프로젝트 페이지(mmfit.github.io)에는 라이선스 명시 없음, 다운로드는 S3 ZIP 직접 — [MM-Fit 프로젝트](https://mmfit.github.io)
  - 영상 부분 Zenodo 레코드(DOI 10.5281/zenodo.7672767, 2023-02-01 v2): 영상 20세션 mp4(w00~w20_rgb.mp4), 합계 39.1GB, 공개 접근, 라이선스 CC BY 4.0 — [Zenodo](https://zenodo.org/records/7672767)
- **RecGym** (Sizhen Bian, Paul Lukowicz, UCI id 1128, 2025-02-18 기증): 자원자 10명, 5일 x 세션(약 1시간) = 50세션. 11종 + Null: Adductor, ArmCurl, BenchPress, LegCurl, LegPress, Riding, RopeSkipping, Running, Squat, StairsClimber, Walking. IMU + 체정전용량 센서를 손목·주머니·종아리에 착용, 20Hz, 약 440만 인스턴스. 라이선스 CC BY 4.0. 기계 위주라 프리웨이트는 벤치프레스·스쿼트 정도 — [UCI](https://archive.ics.uci.edu/dataset/1128/recgym:+gym+workouts+recognition+dataset+with+imu+and+capacitive+sensor) , 수치 보조 확인 [검색 결과](https://archive.ics.uci.edu/dataset/1128)
- **Fit3D (AIFit, Fieraru et al., CVPR 2021)**: 13명, 47종(워밍업·바벨·덤벨·맨몸 군으로 구분), 611 시퀀스, 시퀀스당 5회 이상, RGB 4대 900x900 50fps, 약 296만 3D 스켈레톤(GHUM, SMPL-X 파라미터 포함). 다운로드 페이지는 "To access the data, you have to be logged in with a valid account!" 라고 명시(학습 18GB, 테스트 1.4GB). 라이선스 본문은 페이지에서 확인 못 함(License 링크만 존재) → 명시 확인 불가(unclear). 정확한 바벨·덤벨 종목명과 오류 라벨(AIFit은 반복 단위 피드백 모델)은 이번에 1차 확인 못 함 — [Fit3D 다운로드](https://fit3d.imar.ro/download) , [Fit3D 메인](https://fit3d.imar.ro/)
- **FLAG3D** (Tang et al., 2022, arXiv 2212.04638): 60 활동, 180K 시퀀스. 모캡 SMPL, 스켈레톤, 원시 모캡, 렌더링 영상(1,800개 공유), 스마트폰 실사 영상, 문장 단위 언어 지시문. 바벨/덤벨 종목 여부는 페이지에 나와 있지 않음. 접근: 지도교수/기관 대표 서명 라이선스 계약서를 이메일 제출 — [FLAG3D](https://andytang15.github.io/FLAG3D/)
- **M3GYM** (CVPR 2025): 일반 피트니스·필라테스·요가, 500+ 액션 라벨, 프레임별 2D/3D 키포인트·메시, 전문가 평가 포함. 82세션(40~60분), 50명 이상, 약 4,700만 프레임, 8대 카메라, 거울 환경, 조명 7종. 웹사이트 CC BY-SA 4.0이나 데이터는 비상업 학술 한정, 신청서 승인 후 이메일로 링크 — [M3GYM](https://finalyou.github.io/M3GYM)
- **EgoExo-Fitness** (ECCV 2024): 12종(키모릴 푸시업, 푸시업, 니링 토르소 트위스트, 숄더 브리지, 싯업, 리버스 런지, 런지+니업, 스모 스쿼트, 점핑잭, 하이니, 클랩잭 등)으로 모두 맨몸 위주, 6131 단일 동작, 1276 시퀀스, 32시간, 에고+엑소 동기화. 키포인트 검증, 자연어 코멘트, 품질 점수 라벨. 2차 목록에서 연구용 비상업이라 함(1차 확인은 못 함). 허깅페이스 `Lymann/EgoExo-Fitness` — [ECCV 논문](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03057.pdf) , [HF](https://huggingface.co/datasets/Lymann/EgoExo-Fitness/blob/main/README.md)
- **GymCam** (Khurana et al., 2018): 헬스장 단일 카메라로 동시 운동 분할(84.6%), 종목 인식(93.6%), 횟수(±1.7). 논문·프로젝트 페이지에 데이터 공개 언급 없음 — [GymCam](https://karan-ahuja.com/gymcam.html)
- **자유중량 가슴 가속도계 데이터(Sensors 2022)**: UCI에 공개된 것으로 검색 결과가 언급. 정확한 이름·종목·라이선스는 미확인 — [PMC9002367](https://pmc.ncbi.nlm.nih.gov/articles/PMC9002367)
- **FineGym**: 체조 데이터라 우선순위 낮음(조사하지 않음).

### Inferences
- 앱의 "종목 자동 인식 + 횟수" 기능의 시험용으로는 MM-Fit 영상(Zenodo, CC BY 4.0)이 현 시점에 가장 쓸만한 합법적 덤벨 영상(약 39GB, 라벨은 별도 CSV)이다.
- Fit3D는 바벨/덤벨 종목 폭이 크지만 계정 로그인 + 라이선스 불명이라 상업 학습 데이터로는 보류가 안전하다.

### Gaps
- LLM-FIT, FitClic, PoseFit, Gym80은 검색에서 해당 데이터셋을 찾지 못함(존재하지 않거나 이름이 다를 수 있음).
- Fit3D 라이선스 전문, 정확한 바벨/덤벨 종목 목록은 로그인 필요 페이지라 확인 못 함.
- RecGym 종목별 라벨 형식, MM-Fit 참가자 수 확인 못 함.
- EgoExo-Fitness 1차 라이선스 문구 확인 못 함.

## 질문 4. 다운로드·라이선스 요약표

### Takeaway
즉시 다운로드 + 상업 가능으로 보이는 것은 MyDeadlift, Velloso WLE, MM-Fit(Zenodo 영상), RecGym 4개뿐이다(모두 CC BY 4.0, 1차 페이지 확인). 나머지는 비상업이거나 라이선스 불명이다.

### Cited Findings
| 데이터셋 | 종목 | 라벨 | 형식 | 규모 | 라이선스 | 접근 |
|---|---|---|---|---|---|---|
| MyDeadlift ([링크](https://data.mendeley.com/datasets/w5prmmxyt9/1)) | 데드리프트 | 올바름/둥근 등/무릎 과전진 | 영상 + 각도 표 | 7명, 191클립, 측면 1뷰 | CC BY 4.0 (상업 가능) | 즉시 |
| Velloso WLE ([링크](https://archive.ics.uci.edu/dataset/273/weight+lifting+exercises+monitored+with+inertial+measuremen)) | 덤벨 바이셉 컬 | 5클래스(정답 1 + 오류 4) | IMU | 6명, 39,242행 | CC BY 4.0 (상업 가능) | 즉시 |
| MM-Fit ([링크](https://zenodo.org/records/7672767)) | 덤벨 5종 + 맨몸 5종 | 종목/분할(폼 없음) | RGB-D 영상, IMU, 심박 | 20세션, 39.1GB | CC BY 4.0 (Zenodo 레코드 기준; 프로젝트 페이지는 명시 없음) | 즉시 |
| RecGym ([링크](https://archive.ics.uci.edu/dataset/1128)) | 벤치프레스·스쿼트·암컬 등 11종 | 종목 | IMU+정전용량 | 10명, 50세션 | CC BY 4.0 (상업 가능) | 즉시 |
| FLEX ([링크](https://arxiv.org/html/2506.03198v4)) | 바벨10+덤벨10 | 점수·오류·키스텝 | 영상+3D+sEMG | 38명, 7,512 | 비상업 학술, 서명 | 신청 |
| Fit3D ([링크](https://fit3d.imar.ro/download)) | 47종(바벨·덤벨 포함) | 3D 포즈, 반복 | RGB 4뷰+3D | 13명, 611시퀀스 | 명시 없음(unclear) | 로그인 |
| FLAG3D ([링크](https://andytang15.github.io/FLAG3D/)) | 60종 | 언어 지시문 | 모캡+영상 | 180K | 서명 계약(조건 본문 미확인) | 서명·이메일 |
| M3GYM ([링크](https://finalyou.github.io/M3GYM)) | 피트니스·요가 | 액션·전문가 평가 | 2D/3D+메시 | 50명+, 4,700만 프레임 | 비상업 학술 | 신청 |
| EgoExo-Fitness ([링크](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03057.pdf)) | 맨몸 12종 | 품질 점수·코멘트 | 에고+엑소 영상 | 6131 동작 | 비상업(2차 출처), 1차 미확인 | HF(조건 미확인) |
| ALEX-GYM-1 ([링크](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)) | 스쿼트·런지·싱글레그 RDL | 기준별 이진 | 2뷰 영상 | 45명, 670클립 | 명시 없음(unclear) | GitHub(URL 미확인) |

### Inferences
- 상업 출시 계획(메모리: 배포용 학습 데이터는 상업 가능 라이선스만)을 고려하면 위 표의 CC BY 4.0 4개만 배포용 모델에 안전하다. 나머지는 연구·벤치마크용으로 구분하는 것이 좋다.

### Gaps
- 라이선스가 CC BY 4.0이어도 영상 속 인물의 초상·동의 문제는 별도 확인 필요(페이지에 언급 없음).
- 이번 조사는 도구 호출 수 한도로 인해 Fitness-AQA, QEVD 등 기존 보유 데이터와 Kaggle/HuggingFace의 비학술 데이터(예: 34data/workout-vids)는 확인하지 않았다.
