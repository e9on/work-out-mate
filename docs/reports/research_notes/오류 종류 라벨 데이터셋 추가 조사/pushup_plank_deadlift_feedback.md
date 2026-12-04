# 푸시업·플랭크·데드리프트 오류 종류 라벨 데이터셋 + 영상-텍스트 피드백 데이터셋 + 재활 데이터셋 라벨 확인 (2026-11 기준)

조사 범위 메모: 다운로드는 하지 않았고, 논문·저장소 페이지·검색 결과만 봤다. 검색 요약만으로 확인한 것은 "(검색 요약 기준)"이라고 표시했다. 확인하지 못한 것은 "확인 못함"으로 적었다.

## 1. 푸시업·플랭크·데드리프트 오류 종류 라벨이 있는 공개 데이터셋은 무엇인가?

### Takeaway
세 운동에 대해 "여러 사람 + 반복/클립 단위 오류 종류 라벨 + 바로 받을 수 있음 + 상업 이용 가능"을 모두 만족하는 데이터셋은 찾지 못했다. 가장 가까운 후보는 플랭크의 **IMCD**(엉덩이 높음/낮음, 폰 촬영, 연기, 전체 공개는 "채택 후 공개" 예정)와 푸시업의 **FitAQA**(깊이 부족·허리 처짐·팔꿈치 벌어짐 라벨, 단 영상 출처가 QEVD)이다. 데드리프트는 "등 굽음" 라벨 논문은 있으나 공개 여부를 확인하지 못했다.

### Cited Findings

**(A) FitAQA — 30개 맨몸 운동, 38개 오류 분류 (MLLM 벤치마크)**
- 링크: 논문 arXiv 2608.08736, 데이터 https://huggingface.co/datasets/Kelly0510/FitAQA — [arXiv abs](https://arxiv.org/abs/2608.08736), [HF](https://huggingface.co/datasets/Kelly0510/FitAQA)
- 규모: 영상 2,219개, QA 5,512개, 30개 맨몸 운동 — [arXiv abs](https://arxiv.org/abs/2608.08736)
- 오류 분류: 38개 반복 오류, 6개 품질 차원(정렬·대칭·안정성·협응·템포·완결성), 스포츠과학 전문가와 함께 만듦 — [arXiv abs](https://arxiv.org/abs/2608.08736)
- 푸시업 오류 라벨: insufficient depth(깊이 부족), hip sagging(허리 처짐), elbow flare(팔꿈치 벌어짐)가 있다 (검색 요약 기준, 원문 PDF 본문은 직접 읽지 못함) — [arXiv PDF](https://arxiv.org/pdf/2608.08736)
- 주석 방식: 해당하는 오류 라벨을 모두 고르고, 각 오류가 영상에서 어떻게 보이는지 글로 설명 (검색 요약 기준) — [arXiv PDF](https://arxiv.org/pdf/2608.08736)
- 과제: perception, judgement, temporal grounding(오류 시간 위치 찾기) — [arXiv abs](https://arxiv.org/abs/2608.08736)
- HF 카드: 객관식 subset 5.12k행, temporal_grounding subset 388행, test split만, parquet, 라이선스 태그 apache-2.0, 게이트 표시 없음 — [HF](https://huggingface.co/datasets/Kelly0510/FitAQA)
- **영상 출처: 각 행의 source dataset이 "QEVD-FIT-300k"로 적혀 있음** (보이는 예시 행 기준) — [HF](https://huggingface.co/datasets/Kelly0510/FitAQA)
- 보이는 예시 행의 오류 라벨 예: Insufficient Range of Motion, Incorrect Support Placement, Excessive Elbow Flexion, Trunk Instability 등 — [HF](https://huggingface.co/datasets/Kelly0510/FitAQA)
- 플랭크·데드리프트 포함 여부: 확인 못함 (30개 "맨몸" 운동이라 데드리프트는 없을 가능성 높음 — 추론)
- 사람 수·촬영 시점: 확인 못함 (QEVD 기반이면 QEVD와 같음)

**(B) IMCD (Isometric-Multiclass Dataset) — 플랭크 엉덩이 높음/낮음**
- 링크: arXiv 2506.11774 — [arXiv](https://arxiv.org/html/2506.11774v1)
- 자세 6개(Cobra, Triangle, Warrior-2, Plank, Tree, Superman), 자세마다 정답 1 + 실수 2 클래스 — [arXiv](https://arxiv.org/html/2506.11774v1)
- 플랭크 오류: hips too high(엉덩이 들림), hips too low(허리 처짐) — [arXiv](https://arxiv.org/html/2506.11774v1)
- 규모: "3,600개 이상 클립"이라 쓰였으나 표 2의 자세별 반복 수 합은 4,339로 서로 안 맞음. 플랭크는 557회(검색 요약 기준) — [arXiv](https://arxiv.org/html/2506.11774v1)
- 사람: 약 10명, 모두 남성 — [arXiv](https://arxiv.org/html/2506.11774v1)
- 촬영: 여러 종류의 휴대폰, 거리 다양, 일반인이 촬영, 정면(운동자와 평행) 배치, 실내·실외 — [arXiv](https://arxiv.org/html/2506.11774v1)
- 오류는 **연기**: 참가자에게 시연할 실수를 지시 — [arXiv](https://arxiv.org/html/2506.11774v1)
- 형식: 영상 + 자세 CSV — [arXiv](https://arxiv.org/html/2506.11774v1)
- 공개: Google Drive에 샘플만, 전체는 "채택 후 공개" 예정. 라이선스 명시 없음 — [arXiv](https://arxiv.org/html/2506.11774v1)

**(C) EgoExo-Fitness (ECCV 2024) — 푸시업·무릎 푸시업 포함, 키포인트 검증 + 코멘트 + 점수**
- (질문 2와 겹침, 아래 2번에 상세)

**(D) 데드리프트 — "등 굽음" 라벨 논문들 (공개 여부 확인 못함)**
- MDPI AI 2025(6권 7호 148) "Automated Deadlift Techniques Assessment and Classification Using Deep Learning": 데드리프트 스타일·폼 분류에 Rounded Back(등 굽음) 카테고리가 있고, 등 굽음 시퀀스에 키포인트를 주석 (검색 요약 기준, 페이지는 403으로 직접 확인 못함). 데이터 공개 여부 확인 못함 — [MDPI](https://www.mdpi.com/2673-2688/6/7/148)
- PMC "Sparse frame selection for graph-based deadlift form assessment": 전문가 감독하에 데드리프트 클립 377개, IFPA 인증 트레이너가 good/bad 이진 라벨(관절 정렬·엉덩이 움직임·척추 자세·바 컨트롤 기준). 오류 "종류" 라벨은 아님, 공개 여부 확인 못함 (검색 요약 기준) — [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC13569836/)
- GitHub sebastjanbas/machine-vision-exercise-monitoring: 영상 18개 → 반복 339개, 데드리프트 good/bad, bad 기준이 허리 굽음. 촬영자 본인 1명 (검색 요약 기준) — [GitHub](https://github.com/sebastjanbas/machine-vision-exercise-monitoring)

**(E) 푸시업 Kaggle/GitHub 소형 데이터 (대부분 정답/오답 이진)**
- Kaggle hasyimabdillah/workoutfitness-video: 여러 운동 영상 모음, 푸시업 약 50개. 폼 라벨 없음(운동 종류 라벨) (검색 요약 기준) — [arXiv 2411.11548](https://arxiv.org/html/2411.11548v1)
- GitHub atran109/ANN_Final_Project: Kaggle "Push-up Exercise Dataset" 사용, 정답 50 / 오답 50 클립, 키포인트 배열 (검색 요약 기준, 이진) — [GitHub](https://github.com/atran109/ANN_Final_Project)
- GitHub Kathit873/PushAI: correct/incorrect 폴더 + MediaPipe .npy (이진) — [GitHub](https://github.com/Kathit873/PushAI)
- Kaggle 노트북 youssefemad004 기반 bad 2,156 / good 1,518 샘플(프레임 단위로 보임, 이진) — [samy101 Edge AI](http://www.samy101.com/edge-ai-26/projects/pushup_form/)
- 위 Kaggle 데이터들의 라이선스·사람 수: 확인 못함

**(F) 비공개 또는 공개 불명 (참고)**
- arXiv 2310.07221 "Learnable Physics for Real-Time Exercise Form Recommendations": 7명이 스쿼트·푸시업·런지·싯업을 정면·측면에서 촬영, 오답은 여러 클래스에 동시 속할 수 있고(다중 라벨) 트레이너가 교정 주석. 독점(proprietary) 데이터 — [arXiv](https://arxiv.org/pdf/2310.07221)
- arXiv 2608.12145 원격재활 논문의 PROZIS 데이터셋: 스쿼트·싯업·푸시업·점핑잭, 푸시업은 데이터 부족·불균형으로 학습 수렴 안 함. 공개 여부·라벨 종류 확인 못함 — [arXiv](https://arxiv.org/pdf/2608.12145)
- IEEE 10798440 (YOLOv5+MediaPipe 파워리프팅 자세 교정): 플랭크·스쿼트 이미지 2,400장, 'hips too low'/'correct'/'hips too high' 3클래스. 공개 언급 없음 (검색 요약 기준) — [IEEE](https://ieeexplore.ieee.org/document/10798440/)
- EJUST-SQUAT-21: 스쿼트만, 다중 라벨 7클래스(나쁜 스쿼트 6 + 좋은 1). 세 운동 범위 밖 — [SciTePress](https://www.scitepress.org/Papers/2022/113479/113479.pdf)

**(G) 제외 목록 데이터셋 한 줄 언급**
- EC3D: 스쿼트·런지·**플랭크** 포함, 지시에 따른 연기 오류 — [arXiv 2208.03257](https://arxiv.org/pdf/2208.03257)
- Fitness-AQA: 실제 체육관 영상이지만 오류 라벨은 주로 오버헤드프레스·스쿼트 계열, 푸시업 없음 (검색 요약 기준) — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019v1)
- QEVD: 푸시업·플랭크 등 포함 운동 영상 + 피드백 문장(아래 FitAQA·bio-fit-coach가 QEVD 영상 재사용) — [arXiv 2407.08101](https://arxiv.org/html/2407.08101)
- Mohamad(Kaggle pushup): 정답/오답 폴더 이진, MediaPipe .npy — [Kaggle](https://www.kaggle.com/datasets/mohamadashrafsalama/pushup)

### Inferences
- FitAQA는 푸시업 오류 종류(깊이 부족·허리 처짐·팔꿈치 벌어짐)가 사용자 원하는 목록과 거의 그대로 맞는다. 다만 영상이 QEVD-FIT-300k에서 오므로, HF 태그가 apache-2.0이어도 영상 자체의 이용 조건은 QEVD 라이선스를 따라야 할 가능성이 높다 → 상업 배포용으로는 위험. QEVD 라이선스 원문은 이번에 확인 못함.
- FitAQA는 test split뿐인 벤치마크라 학습용 규모는 작다(QA 5.5k, 영상 2.2k, 30개 운동으로 나뉨). 평가·라벨 체계 참고용으로 가장 쓸모 있다.
- IMCD는 폰 촬영·플랭크 2종 오류라 앱 조건과 잘 맞지만, 10명 남성·연기·정면만·전체 미공개라 실사용 학습 데이터로는 약하다. 저자에게 문의할 가치는 있다.
- 데드리프트 오류 종류(등 굽음·무릎 앞으로) 라벨이 있는 공개 데이터는 이번 조사에서 확인 못함. 직접 수집이 필요할 가능성이 높다.
- 푸시업 Kaggle 데이터는 거의 모두 이진(정답/오답)이라 오류 종류 학습에는 바로 못 쓴다.

### Gaps
- FitAQA 원문의 운동 30개 목록, 플랭크 포함 여부, 사람 수, 라벨 단위(클립/반복): PDF 본문을 읽지 못해 확인 못함.
- QEVD 라이선스가 FitAQA 파생물에 어떻게 적용되는지: 확인 못함.
- MDPI 데드리프트 논문의 데이터 공개 여부·사람 수·시점: 페이지 403으로 확인 못함.
- IMCD 전체 공개가 실제로 이뤄졌는지(2026-11 시점): 확인 못함.
- Roboflow Universe에서 푸시업/플랭크/데드리프트 오류 클래스 데이터셋: 직접 검색 결과에서 찾지 못함(일반 자세 교정 데이터만 나옴) — [Roboflow 예시](https://universe.roboflow.com/posturecorrection/posture_correction_v4).

## 2. 영상-텍스트 피드백 데이터셋은 무엇이 있나? 피드백 문장을 오류 종류로 바꿀 수 있나?

### Takeaway
쓸 만한 것은 **EgoExo-Fitness**(푸시업·무릎 푸시업 포함, 키포인트별 통과/불통과 + 코멘트, 자연스러운 수행, 신청 필요), **FormCoach**(데드리프트 포함 22개 운동, 반복 단위 짧은 교정 문장, Fit3D 기반), **FitAQA**(오류 라벨 + 설명), **QEVD-bio-fit-coach**(QEVD 확장)이다. EgoExo-Fitness의 "키포인트 검증"은 사실상 운동별 체크리스트라 오류 종류 라벨로 바꾸기 가장 쉽다.

### Cited Findings

**EgoExo-Fitness (ECCV 2024)**
- 링크: arXiv 2406.08877, GitHub iSEE-Laboratory/EgoExo-Fitness — [arXiv](https://arxiv.org/html/2406.08877v2), [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness)
- 12개 동작: Kneeling Push-ups, **Push-ups**, Kneeling Torso Twist, Knee Raise and Abdominal Muscles Contract, Shoulder Bridge, Sit-ups, Leg Reverse Lunge, Leg Lunge with Knee Lift, Sumo Squat, Jumping Jacks, High Knee, Clap Jacks. **플랭크·데드리프트 없음** — [arXiv](https://arxiv.org/html/2406.08877v2)
- 규모: 32시간, 교차 시점 시퀀스 영상 1,276개, 단일 동작 6,000개 이상 — [arXiv](https://arxiv.org/abs/2406.08877?context=cs)
- 사람: 40명(남 28, 여 12) — [arXiv](https://arxiv.org/html/2406.08877v2)
- 카메라 6대: 1인칭 3대(GoPro 정면, Insta-Go3 좌우 하향) + 3인칭 3대(정면, **좌전방, 우전방** = 대각) — [arXiv](https://arxiv.org/html/2406.08877v2)
- 수행: 사전에 글 안내만 주고 자연스러운 동작을 원함 → 오류를 일부러 연기시켰다는 언급 없음 — [arXiv](https://arxiv.org/html/2406.08877v2)
- 주석: 두 단계 시간 경계, technical keypoint verification(기술 요점별 충족 여부), 수행에 대한 자연어 코멘트 + 개선 방법 문장, 1~5점 품질 점수(전문가 2명 이상 평균). 단위는 단일 동작(=반복) — [arXiv](https://arxiv.org/html/2406.08877v2)
- 푸시업 기술 요점의 구체 내용: 본문에 없음(Clap Jacks·Sumo Squat 예시만) → 확인 못함 — [arXiv](https://arxiv.org/html/2406.08877v2)
- 받는 법: License Agreement 서명 후 이메일 신청. 2025-02-11부터 Hugging Face에도 있다고 표기. 코드 저장소는 Apache-2.0, 데이터는 별도 License_Agreement.pdf — [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness)
- 상업 이용: 확인 못함(License_Agreement.pdf 내용 미확인)

**FormCoach (arXiv 2508.07501)**
- 22개 근력·가동성 운동, **데드리프트 포함, 푸시업·플랭크 없음** — [arXiv](https://arxiv.org/html/2508.07501)
- 사용자-참조 영상 쌍 1,700개(Fit3D 다시점 녹화로 만든 약 1만 쌍에서 균등 추출), 클립 1개 = 반복 1회(평균 3.8초) — [arXiv](https://arxiv.org/html/2508.07501)
- 주석: 전문가가 두 영상을 나란히 보고 15단어 미만의 짧고 실행 가능한 교정 문장 작성. 오류 분류 체계는 없음 — [arXiv](https://arxiv.org/html/2508.07501)
- 사람 수·실제/연기 여부·라이선스: 논문에 없음 → 확인 못함 — [arXiv](https://arxiv.org/html/2508.07501)
- 받는 법: Hugging Face youdahua/fit3d — [arXiv](https://arxiv.org/html/2508.07501)

**QEVD-bio-fit-coach (arXiv 2603.26938)**
- QEVD를 확장해 생체역학 근거 피드백 주석을 추가. 기본 QEVD-fit-coach 테스트는 74개 영상, 23개 운동, 시간 표시 피드백 약 2,484개 — [arXiv](https://arxiv.org/html/2603.26938)
- 관련 후속: Drexel BioCoach(2026-06)가 QEVD 기반으로 Stream-VLM보다 텍스트 품질·정확성에서 앞섬 — [Drexel](https://drexel.edu/provost/ai/about/news/drexel-news/2026/June/BioCoach-AI-CV-exercise-form-coaching/)
- 라이선스·받는 법: 확인 못함 (QEVD 파생이므로 QEVD 조건을 따를 가능성 — 추론)

**FitAQA** (1번 참고): 오류 라벨을 고른 뒤 각 오류가 어떻게 보이는지 설명 문장을 붙임(검색 요약 기준) — [arXiv PDF](https://arxiv.org/pdf/2608.08736)

**LiFT (arXiv 2506.06480)**: 언어-비전 원격 운동 모니터링 모델, 3D 키포인트와 운동 라벨 사용. 폼 오류 라벨은 검색 결과에서 보이지 않음 → 해당 여부 확인 못함 — [arXiv](https://arxiv.org/html/2506.06480v1)

### Inferences
- 피드백 문장 → 오류 종류 변환 난이도: EgoExo-Fitness(키포인트 검증이 이미 체크리스트, 가장 쉬움) < FitAQA(이미 라벨 있음) < FormCoach(15단어 미만 자유 문장, 키워드/LLM으로 분류 가능하지만 분류 체계 직접 설계 필요) < QEVD 계열(격려·카운트 등 섞임).
- 상업 출시 목표 기준: Fit3D(FormCoach의 원본)와 QEVD(FitAQA·bio-fit-coach의 원본)는 연구용 라이선스로 알려져 있어 배포용 학습에는 부적합할 가능성이 높다. 이번 조사에서 각 라이선스 원문을 다시 확인하지는 못했으므로 "확인 필요"로 둔다.
- EgoExo-Fitness는 대각 시점(좌전방·우전방)과 실제 수행이 있어 폰 대각 촬영 앱과 조건이 가장 비슷한 피드백 데이터다. 다만 상업 이용 가능 여부는 라이선스 문서 확인이 필요하다.

### Gaps
- EgoExo-Fitness 푸시업 키포인트 목록(예: 몸통 일직선, 가슴 깊이 등)과 License_Agreement 상업 조항: 확인 못함.
- FormCoach 데이터의 사람 수(Fit3D 원본은 피험자 수가 적은 것으로 알려짐, 이번에 재확인 못함).
- ExpertAF, PoseFix 등 다른 피드백 데이터셋은 이번 예산 안에서 조사하지 못함(피트니스 특화가 아님으로 알려짐, 미확인).

## 3. 재활 데이터셋(KIMORE, UI-PRMD, UCO 등)의 라벨은 오류 종류인가 점수인가?

### Takeaway
KIMORE는 **점수**, UI-PRMD는 **정답/오답 이진**, UCO Physical Rehabilitation은 **자세 정답 좌표만**(품질 라벨 없음)이다. 오류 "종류" 라벨이 있는 재활 데이터는 **KERAAL**(요통 재활 3개 운동, 운동별 오류 3종 + 신체 부위 + 시간 구간)이 확인됐다. 단 푸시업·플랭크·데드리프트와는 운동이 다르다.

### Cited Findings
- **KIMORE**: 물리치료사가 매긴 점수 주석(0~50), 한 운동 안 모든 반복이 같은 점수 → 오류 종류 아님 — [arXiv 2403.02772 등 검색 요약](https://arxiv.org/html/2403.02772v2); KIMORE에 신체 부위 정보는 있으나 시간 정보는 없다는 평가도 있음 — [arXiv 2407.00521](https://arxiv.org/html/2407.00521v1)
- **UI-PRMD**: 정답/오답 이진 라벨, 오류 종류·시간은 없음, 점수도 없음. 오답은 일부러 한 실제 녹화 — [arXiv 2407.00521](https://arxiv.org/html/2407.00521v1), [ExeChecker](https://arxiv.org/html/2412.10573v1)
- **UCO Physical Rehabilitation (Sensors 2023)**: 27명(여 7, 남 20, 23~60세), 상·하체 각 4개 운동 × 좌우 = 16개 활동, RGB 카메라 5대 다시점, IR 센서로 3D 정답 좌표. 각 운동 4회 천천히 — [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10648737/), [GitHub](https://github.com/AVAuco/ucophyrehab)
- UCO는 자세 추정 벤치마크용으로 정답/오답·오류·점수 라벨 언급 없음. 라이선스 명시 없음, inforeha@uco.es로 이름·소속·연구 목적을 보내 신청 — [GitHub](https://github.com/AVAuco/ucophyrehab)
- **KERAAL**: 요통 환자 12명 + 건강인 6명(그룹 2, 자유롭게 정답/오류) + 건강인 3명(그룹 3, 흔한 오류를 연기, Vicon) = 21명 — [arXiv 2407.00521v2](https://arxiv.org/html/2407.00521v2)
  - 운동과 오류: 몸통 회전(팔 덜 올림 / 회전 부족 / 몸이 옆으로 기울어짐), 옆구리 스트레칭(반대 팔이 몸에 안 붙음 / 몸 안 기울임 / 위팔 안 굽힘), 얼굴 가리기(팔 덜 올림 / 팔 덜 벌림 / …), 전역 라벨 incomplete·motionless — [arXiv 2407.00521v2](https://arxiv.org/html/2407.00521v2)
  - 주석: 의료진 2명, 정답/오답 + 오류 종류·심각도 + 원인 신체 부위 + 시작·끝 시간(프레임 단위) — [arXiv 2407.00521v2](https://arxiv.org/html/2407.00521v2)
  - 형식: Kinect V2 스켈레톤, RGB 영상, OpenPose·BlazePose 2D/3D, Vicon(그룹 3만). 녹화 2,622개 중 환자 1,881개 — [arXiv 2407.00521v2](https://arxiv.org/html/2407.00521v2), [HAL](https://hal.univ-lille.fr/LAB-STICC_RAMBO/hal-04629541v1)
  - 받는 법: http://nguyensmai.free.fr/KeraalDataset.html , https://github.com/nguyensmai/KeraalDataset . 데이터 라이선스·상업 이용·촬영 시점: 확인 못함 — [arXiv 2407.00521v2](https://arxiv.org/html/2407.00521v2)
  - 후속: 오류 분류 Transformer 논문(arXiv 2504.13866), 2026-01 임상시험 논문(arXiv 2601.06138)이 "3개 운동·환자 수 적음"을 한계로 지적 — [arXiv 2504.13866](https://arxiv.org/pdf/2504.13866), [arXiv 2601.06138](https://arxiv.org/pdf/2601.06138)
- TRSP(Toronto Rehab)와 IRDS는 임상의가 점수와 오류 라벨을 함께 매겼다는 언급이 있음(IRDS=IntelliRehabDS, 제외 목록) — [arXiv 2407.00521](https://arxiv.org/html/2407.00521v1)

### Inferences
- 재활 데이터에서 오류 종류 라벨을 그대로 가져올 수 있는 것은 KERAAL 정도이며, 운동이 달라 푸시업·플랭크·데드리프트 분류기 학습에 직접 쓰기 어렵다. "오류 종류 + 신체 부위 + 시간 구간" 주석 형식은 앱의 라벨 설계 참고용으로 좋다.
- KIMORE·UI-PRMD·UCO는 오류 종류 학습 데이터로는 쓸 수 없다(점수/이진/라벨 없음).

### Gaps
- TRSP의 오류 라벨 구체 내용과 공개 상태: 이번에 확인 못함.
- KERAAL 라이선스와 카메라 시점: 확인 못함.
- arXiv 2609.12491 PhysioAI 등 2026년 신규 재활 데이터의 라벨 형태: 확인 못함 — [arXiv](https://arxiv.org/html/2609.12491)

## 요약 표 (빽빽 목록)

| 이름 | 운동(세 운동 관련) | 오류 종류 | 단위 | 형식 | 사람·규모 | 시점 | 실제/연기 | 라이선스·상업 | 받는 법 |
|---|---|---|---|---|---|---|---|---|---|
| FitAQA | 푸시업(확인), 플랭크·데드리프트 확인 못함 | 깊이 부족·허리 처짐·팔꿈치 벌어짐 등 38종 | 확인 못함 | 영상+QA(parquet) | 영상 2,219 / QA 5,512 | QEVD 기반(확인 못함) | QEVD 원본(확인 못함) | HF 태그 apache-2.0, 영상은 QEVD 조건 가능성 | HF 즉시(게이트 표시 없음) |
| IMCD | 플랭크 | 엉덩이 높음/낮음 | 반복·클립 | 영상+자세 CSV | 약 10명(남), 3,600+ 클립 | 폰, 정면 | 연기 | 명시 없음 | 샘플만, 전체 미공개(예정) |
| EgoExo-Fitness | 푸시업·무릎 푸시업 | 키포인트 검증(내용 확인 못함)+코멘트+점수 | 단일 동작 | 6시점 영상 | 40명, 6,000+ 동작 | 정면·좌우 대각+1인칭 | 실제(자연 수행) | 별도 동의서, 상업 확인 못함 | 신청(이메일)/HF |
| FormCoach | 데드리프트 | 분류 없음, 짧은 교정 문장 | 반복 | 영상 쌍 | 1,700쌍, 사람 수 확인 못함 | Fit3D 다시점 | 확인 못함 | 명시 없음(Fit3D 원본 조건 확인 필요) | HF youdahua/fit3d |
| QEVD-bio-fit-coach | 확인 못함 | 생체역학 피드백 문장 | 시간 표시 | 영상+텍스트 | 74 영상, 피드백 ~2,484 | QEVD | QEVD | 확인 못함 | 확인 못함 |
| MDPI 데드리프트(2025) | 데드리프트 | 등 굽음 등 | 확인 못함 | 영상·키포인트 | 확인 못함 | 확인 못함 | 확인 못함 | 확인 못함 | 공개 여부 확인 못함 |
| PMC 데드리프트 377 | 데드리프트 | 없음(good/bad) | 클립 | 영상 | 377 클립 | 확인 못함 | 확인 못함 | 확인 못함 | 확인 못함 |
| sebastjanbas GitHub | 데드리프트 | 없음(good/bad, 기준 허리 굽음) | 반복 | 영상 | 1명, 339회 | 확인 못함 | 확인 못함 | 확인 못함 | GitHub |
| Kaggle 푸시업들 | 푸시업 | 없음(이진) | 클립 | 영상/.npy | 50+50 등 | 고정 시점 | 확인 못함 | 확인 못함 | Kaggle 로그인 |
| KERAAL | (요통 재활 3종) | 운동별 3종+신체부위+시간 | 프레임 구간 | Kinect·RGB·2D/3D·Vicon | 21명, 2,622 녹화 | 확인 못함 | 환자 실제+건강인 연기 | 확인 못함 | 웹/GitHub |
| KIMORE | 재활 | 없음(점수 0~50) | 운동 | Kinect | — | — | 실제 | — | — |
| UI-PRMD | 재활 | 없음(이진) | 반복 | Vicon·Kinect | — | — | 연기 오답 | — | — |
| UCO PhysRehab | 재활 16활동 | 없음(자세 좌표만) | — | RGB 5시점+2D/3D | 27명 | 다시점 | — | 명시 없음 | 이메일 신청 |
