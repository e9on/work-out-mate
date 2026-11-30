# 운동 동작 관절 정답(GT keypoints) 공개 데이터셋 조사 — RTMPose-m(Halpe26) 파인튜닝·평가용

조사 기준일: 2026-11-30. 웹 검색·공식 페이지·arXiv 원문을 열람해 확인한 것만 "확인"으로 적었고, 열람하지 못했거나 기억에만 의존하는 내용은 Gaps 또는 '확인 못함'으로 분리했다.

## 1. 운동 전용 3D/2D 정답 데이터셋 — 후보별 세부 정보

### Takeaway
스쿼트·푸시업·데드리프트·런지를 모션캡처 정답과 보정된 다중 RGB 카메라로 함께 담은 데이터셋은 **Fit3D(AIFit)** 가 가장 적합하다(13명, 37종 운동, 4대 RGB, VICON 12대, 약 296만 개 3D 골격). 그 다음은 스쿼트·런지·플랭크만 담은 소규모 **EC3D**, 스쿼트·데드리프트가 들어 있고 스마트폰 시점이 있는 **FLEX**(무마커 모캡, 공개 여부 불확실), 피트니스 60종에 폰 영상이 있는 **FLAG3D** 순서다. 셋 다 발 끝점(엄지·새끼발가락·뒤꿈치)을 Halpe26과 그대로 맞출 수 있는지는 확인하지 못했다.

### Cited Findings

**Fit3D / AIFit (CVPR 2021, IMAR·Lund)**
- 13명(공인 피트니스 강사 1명, 숙련자 1명 포함), 4대 RGB 카메라, 피험자 3D 스캔 포함, 300만 장 이상 이미지 — [AIFit 논문 PDF](https://mihaifieraru.github.io/publication/fieraru_2021_cvpr/Fieraru_2021_CVPR.pdf)
- 37종 운동. 단순 동작 예로 "push-up, squat, dumbbell biceps raise", 복합 동작 예로 burpees·clean and press를 든다. 각 운동은 최소 5회 반복 — [AIFit 논문 PDF](https://mihaifieraru.github.io/publication/fieraru_2021_cvpr/Fieraru_2021_CVPR.pdf)
- VICON 12대 모션 카메라와 4대 RGB를 동기화. 반사 마커는 피부 또는 옷에 붙였고, 피험자는 몸에 붙는 운동복 착용. 덤벨 2개·바벨·고무밴드 사용 — [AIFit 논문 PDF](https://mihaifieraru.github.io/publication/fieraru_2021_cvpr/Fieraru_2021_CVPR.pdf)
- 2,964,236개 모캡 3D 골격이 RGB 이미지와 동기화. 각 골격에 마커에 맞춰 적합한 GHUM 파라미터 제공. 학습·검증 10명(2,278,572장), 테스트 3명 — [AIFit 논문 PDF](https://mihaifieraru.github.io/publication/fieraru_2021_cvpr/Fieraru_2021_CVPR.pdf)
- 공식 페이지: 611개 다중 시점 시퀀스, 2,964,236개 GT 3D 골격, GHUM·SMPL-X 포즈·체형 파라미터, "37개 이상 반복 운동" — [fit3d.imar.ro](https://fit3d.imar.ro/)
- 25관절 골격으로 제공, 공개 벤치마크는 학습 8명·테스트 3명이며 테스트 3D GT는 온라인 평가용으로 비공개라는 제3자 서술 — [WebSearch 요약: arXiv 2611.02929 등](https://arxiv.org/pdf/2611.02929) (원문 직접 열람 실패, 수치 간 불일치: 논문 본문은 학습·검증 10명)
- 받는 법: 프로젝트 사이트(fit3d.imar.ro)에서 접근 신청 후 다운로드. 공식 도구 저장소 코드는 MIT지만 데이터셋 라이선스는 별개라고 명시 — [imar_vision_datasets_tools GitHub](https://github.com/sminchisescu-research/imar_vision_datasets_tools)
- 라이선스 페이지 본문은 열람 실패(https://fit3d.imar.ro/license 404) — [fit3d.imar.ro](https://fit3d.imar.ro/)

**EC3D (Exercise Correction 3D, ACCV 2022, EPFL)**
- 스쿼트 132, 런지 127, 플랭크 103 시퀀스, 11개 지시(오류) 라벨, 4명이 올바른 동작과 지시된 실수 동작을 수행. 1~3번 학습, 4번 테스트 — [arXiv 2208.03257](https://arxiv.org/pdf/2208.03257)
- 3D 포즈는 자동으로 주석, 동작·지시 라벨은 수작업 — [arXiv 2208.03257](https://arxiv.org/pdf/2208.03257)
- 25개 골격 노드. `data.pickle`에 프레임별 2D·3D 좌표와 카메라 파라미터 포함, `data_3D.pickle`은 (29789, 3, 25). 여러 카메라("각 동작·피험자·카메라별 이미지") 사용, 대수는 미기재. Google Drive로 배포. 라이선스 미기재 — [GitHub Jacoo-Zhao](https://github.com/Jacoo-Zhao/3D-Pose-Based-Feedback-For-Physical-Exercises)
- 프로젝트 페이지 — [senakicir.github.io](https://senakicir.github.io/projects/exercise_feedback)

**FLEX (arXiv 2506.03198, 2025) — 사용자가 이미 신청한 데이터셋**
- 하중 운동 20종, Squat·Deadlift 포함(런지·푸시업·플랭크 없음). 38명(전문가 10, 아마추어 8, 초보 20; 논문 내 ID 표기 불일치) — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- 카메라 5대: 5m×5m 공간 네 모서리에 ZCAM E2-M4 4대(모서리 배치라 대각 시점에 가까움) + 주 시점에 OnePlus 7 스마트폰 1대 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- 3D는 FASTMOVE 무마커 모션캡처로 획득. 키포인트 수·발 점·보정값·2D 키포인트 제공 여부는 본문 앞부분에서 확인 못함 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- 비상업 학술 연구 한정 라이선스 동의서 서명 필요, 심사 중 미공개였다는 서술 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)

**FLAG3D (CVPR 2023, Tsinghua)**
- 60개 피트니스 동작, 18만 시퀀스, 문장 단위 언어 지시 — [CVPR 2023 Open Access](https://openaccess.thecvf.com/content/CVPR2023/html/Tang_FLAG3D_A_3D_Fitness_Activity_Dataset_With_Language_Instruction_CVPR_2023_paper.html)
- VICON 24대, 마커 77개로 강사 3D 포즈 캡처. 구성: 모캡 시퀀스 + SMPL 파라미터로 렌더링한 영상 + 실내외 스마트폰 실영상 — [arXiv 2212.04638](https://arxiv.org/pdf/2212.04638)
- 예시 동작명 "Squat With Alternate Knee Lift". 순수 스쿼트·런지·푸시업 포함 여부는 페이지에 목록 없음. 폰 영상 시점 각도 미기재, 2D 키포인트 형식 미언급, 보정값 미언급 — [FLAG3D 프로젝트 페이지](https://andytang15.github.io/FLAG3D/)
- 받는 법: 지도교수/기관 대표가 License_FLAG3D.pdf에 서명해 이메일 제출. 렌더링 영상 1,800개 하위집합 공유 — [FLAG3D 프로젝트 페이지](https://andytang15.github.io/FLAG3D/)
- 제3자 목록은 "연구 전용(비상업)"이라 표기(공식 확인 아님) — [awesome-HAR 페이지](https://leooo-huang.github.io/awesome-human-activity-recognition/datasets/emerging/flag3d/)

**AthletePose3D (arXiv 2503.07499, 2025)**
- 12종 동작: 달리기, 육상 투척 5종, 피겨 점프 6종 — 스쿼트·데드리프트 등 근력 운동 없음. 8명, 약 130만 프레임·16.5만 자세 — [arXiv 2503.07499v2](https://arxiv.org/html/2503.07499v2)
- Qualisys Miqus Video 4/8/12대, 1920×1080, 60/120fps, 보정 오차 1mm 미만. 키포인트 55/86개. 3D를 카메라 내·외부 파라미터로 COCO 2D에 투영해 사용 — [arXiv 2503.07499v2](https://arxiv.org/html/2503.07499v2)
- 배포: [GitHub calvinyeungck/AthletePose3D](https://github.com/calvinyeungck/AthletePose3D). 논문 자체는 CC BY-NC-SA 4.0, 데이터 라이선스는 확인 못함 — [arXiv 2503.07499v2](https://arxiv.org/html/2503.07499v2)

**SportsPose (CVPRW 2023, DTU)**
- 축구·배구·점프·야구 투구·테니스 5종, 24명, 17점, 7대 카메라. 스쿼트 없음 — [arXiv 2304.01865](https://arxiv.org/pdf/2304.01865); 표는 [AthletePose3D 논문 Table 1](https://arxiv.org/html/2503.07499v2)
- 무마커 방식, 상용 마커 시스템 대비 평균 오차 34.5mm. 학술 전용 맞춤 라이선스, 요청 후 접근 — [DTU 데이터 저장소](https://data.dtu.dk/articles/dataset/The_SportsPose_dataset/29382803/1), [프로젝트 페이지](https://christianingwersen.github.io/SportsPose)

**MoVi (York Univ., PLoS ONE 2021)**
- 90명(여 60, 남 30), 일상·스포츠 동작 20종 + 자유 동작 1종. 보정·동기화된 영상 + 광학 모캡 + IMU 5개 하위집합. F 라운드 67마커, S1·S2는 12마커 — [arXiv 2003.01888](https://arxiv.org/pdf/2003.01888), [PMC 논문](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8211257/)
- 라이선스: 복사·공유·재배포 금지, 인체 데이터는 AMASS 라이선스 적용 — [York BML MoVi](https://www.yorku.ca/research/biomotionlab/?p=531)
- 20개 동작에 스쿼트 등 운동 포함 여부는 확인 못함.

**2D 정답(사람 주석·합성) 데이터셋**
- Penn Action: YouTube 클립 2,326개, 15개 동작(squats·bench press·pull ups·jumping jacks 등), 13관절 + 가시성 표시. 학습 1,258 / 테스트 1,068 — [Penn Action 공식](https://dreamdragon.github.io/PennAction), [2D HPE 서베이](https://arxiv.org/pdf/2204.07370). 푸시업 클래스는 확인 못함. 발 점 없음(발목까지).
- InfiniteForm: 합성 6만 장, 피트니스 자세 15종, 2D 키포인트 등 픽셀 단위 라벨, **CC BY 4.0(상업 가능)** — [arXiv 2110.01330](https://arxiv.org/pdf/2110.01330). 스쿼트 범주 포함·발 점 정의는 확인 못함.
- Fitness-AQA(ECCV 2022): BackSquat·BarbellRow·OverheadPress, 21,284 샘플(웹 영상), 형태 오류 라벨이며 관절 GT 아님. 비상업 전용 — [Zenodo](https://zenodo.org/records/7310289), [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- ALEX-GYM-1(2025): 스쿼트·런지·루마니안 데드리프트 다중 카메라, 기준별 주석 — [SciTePress](https://www.scitepress.org/PublishedPapers/2025/136694). 관절 GT 형식·공개 여부 확인 못함.
- 기타: 7종 운동 다중 시점 원본 영상(관절 GT 아님) — [Mendeley Data](https://data.mendeley.com/datasets/kgbb3yn47p/2); FollowMeUp Sports(운동 포함 2D 키포인트 벤치마크, 상세 확인 실패 — Papers with Code가 Hugging Face로 리다이렉트됨).

**일반 3D 벤치마크 비교(AthletePose3D 논문 Table 1)**
- Human3.6M 11명·26점·4카메라, MPI-INF-3DHP 8명·28점·14카메라, 3DPW 7명·24점·1카메라, TotalCapture 5명·25점·8카메라, CMU Panoptic 8명·18점·31카메라, AIST++ 30명·17점·9카메라, ASPset-510 17명·17점·3카메라 — [arXiv 2503.07499v2](https://arxiv.org/html/2503.07499v2)

### Inferences
- Halpe26 발 6점(양발 엄지·새끼발가락·뒤꿈치)과 직접 맞는 GT는 이번 조사로 확인한 데이터셋 중 하나도 없다. Fit3D·EC3D의 "25관절"은 개수만 같고 정의가 Halpe26과 같다는 근거가 없다(OpenPose BODY_25 발 점과 같은지도 확인 못함). 가장 현실적인 경로는 (a) Fit3D의 SMPL-X/GHUM 메쉬에서 발가락·뒤꿈치 정점을 골라 2D로 투영해 발 점을 만들거나, (b) 몸 17점은 GT로 평가하고 발 점은 별도 소량 수작업 주석으로 평가하는 것이다.
- 대각(45°) 시점: Fit3D 4대·FLEX 모서리 4대·EC3D 다중 카메라 모두 대각에 가까운 시점이 있을 가능성이 높지만, 각도 수치는 어느 논문에서도 확인하지 못했다. 카메라 외부 파라미터가 있으면 직접 계산해 45° 근처 시점만 골라 쓸 수 있다.
- 스쿼트 정답 양 우선순위(추정): Fit3D(스쿼트·데드리프트·푸시업·런지 계열, 300만 프레임) > FLEX(스쿼트·데드리프트, 폰 시점, 공개 대기) > EC3D(스쿼트 132·런지 127·플랭크 103, 소규모) > FLAG3D(렌더링 위주, 동작 목록 불명) > Penn Action(스쿼트 2D, 13점, 웹 영상) > MoVi/AthletePose3D/SportsPose(깊은 굽힘 운동 거의 없음).
- 상업화 관점: 확인한 것 중 상업 가능 라이선스는 InfiniteForm(CC BY 4.0, 합성)뿐이다. Fit3D·FLEX·FLAG3D·Fitness-AQA·SportsPose·MoVi는 학술/비상업 또는 재배포 금지라 실험용으로만 써야 한다.

### Gaps
- Fit3D: 라이선스 원문(404로 열람 실패), 37종 운동 전체 목록(데드리프트·런지 명칭 확인은 못함 — 논문 본문에서 확인된 것은 push-up·squat·burpees·clean and press·바벨/덤벨/요가), RGB 해상도·fps, 카메라 각도, 25관절 이름(발 점 포함 여부), 카메라 보정값 배포 형식 — 모두 확인 못함.
- EC3D: 카메라 대수·각도, 3D 산출 방식(삼각측량 여부), 라이선스 — 확인 못함.
- FLEX: 키포인트 정의·보정값·2D 키포인트·현재 공개 여부 — 확인 못함(논문 후반 8만 자는 미열람).
- FLAG3D: 60종 목록, 폰 영상 시점, 라이선스 원문 — 확인 못함.
- Human3.6M(운동 유사 동작·라이선스), 3DPW, TotalCapture, ASPset-510, Yoga-82, PoseTrack, COCO-WholeBody·Halpe 내 운동 장면 비율, Leeds Sports Pose, MPII 운동 범주: 이번 조사에서 공식 페이지를 열람하지 못해 운동 종류·라이선스는 확인 못함. (참고로 Halpe-FullBody와 COCO-WholeBody가 발 6점을 정의한다는 점은 RTMPose 학습 배경상 알려져 있으나 이번 조사에서 출처로 재확인하지 않음.)
- AIFit 논문의 서술(학습·검증 10명)과 제3자 서술(학습 8명·테스트 3명)이 다르다 — 공식 배포 기준 확인 필요.

## 2. 3D 모션캡처를 2D로 투영해 정답으로 쓸 때 주의점

### Takeaway
모캡 "관절"은 피부/옷 위 마커에서 추정한 값이라 해부학적 관절 중심이나 COCO/Halpe 사람 주석 위치와 체계적으로 어긋난다. 또 이미지 속 반사 마커가 모델에 편향을 준다. 정의 차이·마커 노출·연조직 흔들림을 고려하고, 평가는 PCK/OKS 같은 2D 지표로 하되 시스템 오프셋을 따로 분석해야 한다.

### Cited Findings
- 마커 위치가 실제 해부학적 관절 중심과 바로 대응하지 않아, 마커 기반 GT로 MPJPE를 재면 그 오프셋이 그대로 들어간다는 서술 — [WebSearch 요약: 관련 문헌](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8526586/)
- OpenPose·AlphaPose·DeepLabCut의 3D 관절 중심은 보행·달리기·점프에서 마커 기반 모캡과 아직 일관되게 비교 가능하지 않다는 결론(Scientific Reports 2021) — [Nature Sci Rep](https://www.nature.com/articles/s41598-021-00212-x.pdf)
- 2D 주석 데이터셋에는 카메라 자세와 인체 자세 모두에 의존하는 편향이 있고, Human3.6M 3D는 모캡으로 얻었다는 지적(PoseRN) — [arXiv 2107.03000](https://arxiv.org/pdf/2107.03000)
- 훈련 이미지 속 반사 마커가 포즈 추정 모델 학습에 편향을 주며, 인페인팅으로 마커를 지우는 방법을 검토한 2026년 학위논문 — [ÉTS espace2](https://espace2.etsmtl.ca/33775/1/Gervais-S-2026-33775.pdf)
- 주석자는 관절 중심(몸 내부 위치)을 찍도록 지시받는다는 점, SportsPose는 같은 도메인에서 GT 검증을 한 유일한 공개 데이터셋이라 주장 — [arXiv 2304.01865](https://arxiv.org/pdf/2304.01865)
- 재투영한 마커 데이터로 정면·측면 2D 무마커 관절 중심의 체계적·무작위 차이를 계산한 연구 — [PMC10635560](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10635560/)
- Fit3D 자체도 마커가 피부 또는 옷에 부착 — [AIFit 논문 PDF](https://mihaifieraru.github.io/publication/fieraru_2021_cvpr/Fieraru_2021_CVPR.pdf)
- AthletePose3D는 3D를 카메라 파라미터로 COCO 2D에 투영하고 얼굴 1~4번 점의 가중치를 낮춤(모캡에서 얼굴 점이 부정확하므로) — [arXiv 2503.07499v2](https://arxiv.org/html/2503.07499v2)

### Inferences
- 실무 체크리스트(추론): ① 투영 시 렌즈 왜곡 계수까지 적용, ② 다른 신체에 가려진 점(자기 가림)은 깊이로 가시성 플래그 계산, ③ 엉덩이·어깨처럼 마커-관절 오프셋이 큰 점은 COCO 주석 정의와 평균 차이를 먼저 측정해 보정하거나 평가에서 분리 보고, ④ 마커가 보이는 이미지로만 학습하면 실제 폰 영상에서 성능이 떨어질 수 있으니 무마커 데이터(FLEX, Penn Action)와 섞기, ⑤ 머리·목·발 점은 SMPL-X 정점에서 뽑을 경우 정점 선택 규칙을 문서화.
- 깊은 스쿼트 바닥 자세에서 엉덩이 관절은 피부 이동이 커서 오프셋이 특히 커질 가능성이 있다(추론, 정량 근거 미확인).

### Gaps
- 마커 기반 관절과 COCO/Halpe 주석 위치 간 차이를 관절별로 수치화한 연구는 찾지 못했다.
- 스쿼트·데드리프트처럼 고관절이 깊게 굽는 동작에서 마커 오프셋을 정량화한 문헌은 확인 못함.

## 3. 스쿼트 등 깊은 굽힘 동작 정답이 많은 데이터셋 우선순위와 받는 방법 요약

### Takeaway
1순위 Fit3D(신청, 학술), 2순위 FLEX(이미 신청함, 폰 시점·스쿼트·데드리프트), 3순위 EC3D(Google Drive 즉시, 스쿼트·런지·플랭크), 4순위 FLAG3D(서명 동의서), 보조로 Penn Action(스쿼트 2D 즉시 다운로드)·InfiniteForm(합성, CC BY 4.0).

### Cited Findings
| 데이터셋 | 운동(확인된 것) | 사람/규모 | 시점 | 정답 | 받는 법 | 라이선스 |
|---|---|---|---|---|---|---|
| Fit3D | 37종, push-up·squat·burpees 등 | 13명, 611 시퀀스, 약 296만 골격 | RGB 4대 | VICON 3D + GHUM/SMPL-X | 사이트 신청 | 확인 못함(학술 추정) — [논문](https://mihaifieraru.github.io/publication/fieraru_2021_cvpr/Fieraru_2021_CVPR.pdf), [공식](https://fit3d.imar.ro/) |
| FLEX | 20종, squat·deadlift | 38명, 7,500+ 녹화 | 모서리 4대+폰 1대 | 무마커 모캡 3D | 동의서 서명 | 비상업 학술 — [arXiv](https://arxiv.org/html/2506.03198v4) |
| EC3D | squat 132·lunge 127·plank 103 | 4명, 29,789 프레임 | 다중(대수 미상) | 2D+3D 25점, 카메라 파라미터 | Google Drive | 미기재 — [GitHub](https://github.com/Jacoo-Zhao/3D-Pose-Based-Feedback-For-Physical-Exercises) |
| FLAG3D | 60종 피트니스 | 18만 시퀀스 | 렌더링+폰 실영상 | VICON 77마커, SMPL | 서명 동의서 | 맞춤 동의서 — [프로젝트](https://andytang15.github.io/FLAG3D/) |
| Penn Action | squats 등 15종 | 2,326 클립 | 웹 영상 | 2D 13점(발 없음) | 공개 다운로드 | 확인 못함 — [공식](https://dreamdragon.github.io/PennAction) |
| InfiniteForm | 피트니스 15종 | 6만 장(합성) | 다양 | 2D 키포인트 | pixelate.ai | CC BY 4.0 — [arXiv](https://arxiv.org/pdf/2110.01330) |
| AthletePose3D | 달리기·투척·피겨 | 8명, 130만 프레임 | 4/8/12대 | 3D 55/86점→COCO 2D | GitHub | 확인 못함 — [arXiv](https://arxiv.org/html/2503.07499v2) |
| SportsPose | 축구·배구·점프 등 | 24명 | 7대 | 무마커 3D 17점 | 요청 | 학술 전용 — [DTU](https://data.dtu.dk/articles/dataset/The_SportsPose_dataset/29382803/1) |
| MoVi | 일상·스포츠 20종 | 90명 | 보정 영상 | 모캡 3D | 신청 | 재배포 금지·AMASS — [York](https://www.yorku.ca/research/biomotionlab/?p=531) |

### Inferences
- 평가 세트 구성안(추론): Fit3D 테스트 피험자의 스쿼트·푸시업 계열을 대각 카메라로 2D 투영(몸 17점 평가) + 앱 대상 폰 영상 소량에 Halpe26 26점 직접 주석(발·머리·골반 평가) 조합이 현실적이다.
- 파인튜닝 학습 세트로는 마커 노출 문제를 줄이기 위해 Fit3D + FLEX(무마커) + EC3D를 섞고, 발 점은 SMPL-X 정점 투영 또는 기존 RTMPose 예측을 의사 라벨로 쓰는 방안을 검토할 만하다.

### Gaps
- Fit3D 신청 절차의 승인 조건·소요 기간 확인 못함.
- FLEX 데이터가 현재(2026-11) 실제 배포 중인지 확인 못함(사용자 신청 승인 대기 상태와 일치).
- Penn Action 라이선스, InfiniteForm 다운로드 페이지 현행 여부 확인 못함.
- 사람이 직접 Halpe26 형식으로 주석한 운동 영상 데이터셋은 찾지 못했다.
