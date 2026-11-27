# 논문 연계 영상/자세 기반 운동 자세 오류·동작 품질 데이터셋 (학술)

> 조사일: 2026-11-25. 제외 대상(EC3D, Zenodo 18859797, Fitness-AQA, MyoMechanix/FLEX, QEVD, InfiniteRep)은 짧게만 언급.
> 라이선스는 1차 페이지에서 확인된 것만 적었고, 확인 못 한 것은 "명시 없음(unclear)"으로 표기.
> 도구 호출 제한(약 15~18회) 때문에 일부 후보는 1차 페이지 확인을 못 해 Gaps에 남김.

## 1. 스쿼트 자세 오류 데이터셋을 공개한 논문/데이터는 무엇인가?

### Takeaway
스쿼트 오류 유형(반복 단위)까지 라벨된 학술 데이터는 EJUST-SQUAT-21(7개 다중 라벨, 반복 단위, 정면/측면 폰 카메라)과 ALEX-GYM-1(스쿼트 6개 기준별 이진 라벨, 정면+측면)이 가장 가깝지만 둘 다 공개 URL·라이선스가 불분명하다. 실제로 받을 수 있는 것은 good/bad 수준이거나 이미지 단위(Zenodo 17558630, Mendeley kgbb3yn47p)라 오류 유형 세분성이 낮다.

### Cited Findings

**EJUST-SQUAT-21** (논문: "Analysis of the Squat Exercise from Visual Data", ICINCO 2022, Youssef·Zaky·Gomaa)
- Fayez et al.(2022) 데이터를 확장한 다중 클래스·다중 라벨 스쿼트 평가 데이터셋 — [SCITEPRESS 논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)
- 참가자 27명(여성 3명, 18~25세), 감독 없이 2세션 × 약 6회 스쿼트, 영상을 반복 1회 단위로 잘라 50프레임으로 표준화 — [논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)
- 오류 7라벨(괄호=영상 수): 발 간격이 어깨보다 좁음(87), 무릎이 발끝 넘어감(98), 뒤꿈치 들림(78), 발 외회전(15), 엉덩이가 평행에 못 미침=깊이 부족(139), 무릎 안쪽 무너짐/valgus(54), 정상(200). 표 합계 약 537 — [논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)
- 라벨 체계 3종: good/bad(2), 숙련도 3단계, 오류 다중 라벨(7). 전문 트레이너가 주석 — [논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)
- 카메라: 모바일 RGB 1대, 세션마다 정면 또는 측면. BlazePose 33 키포인트 사용 — [논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)
- 공개 URL·라이선스: 논문에 명시 없음(unclear) — [논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)

**ALEX-GYM-1** (SCITEPRESS 2025, "ALEX-GYM-1: A Novel Dataset and Hybrid 3D Pose Vision Model for ...")
- 운동: 스쿼트, 런지, 한 발 루마니안 데드리프트 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 스쿼트 6개 기준 이진 라벨(1=충족): 발바닥 평평, 고관절·무릎 동시 굴곡, 엉덩이 뒤로, 허리 중립, 엉덩이가 무릎 아래(깊이), 발 30° 외회전. 런지 7개, 데드리프트 5개 기준 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 정면+측면 동기화 카메라, 45명, 영상 670개(스쿼트 295, 런지 106, 데드리프트 269), 30 FPS 3~8초, 반복 단위; 시점별 16프레임 jpg + MediaPipe 33 랜드마크, 엑셀 메타데이터 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 논문은 "공개" 라고 하고 Hassan et al.(2025) GitHub를 인용하지만 본문에 직접 URL 없음. 데이터 라이선스 명시 없음(unclear)(논문 자체는 CC BY-NC-ND 4.0) — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)

**Squat Dataset (Zenodo 17558630, 2025-11-08)**
- 라벨: Good / Bad Back(척추 정렬 불량) / Bad Heel(발 위치 불량). 측면 이미지(1:1), Dataset.zip 824.1 MB. 영상·자세 좌표 언급 없음, 연계 논문 표시 없음 — [Zenodo](https://zenodo.org/records/17558630)
- 라이선스: "Creative Commons Attribution 4.0 International", Open 접근 — [Zenodo](https://zenodo.org/records/17558630)

**A Multi-View Raw Video Dataset of Seven Fitness Exercises with Good/Bad Form Labels (Mendeley Data, DOI 10.17632/kgbb3yn47p.2, v2 2026-07-13)**
- 7종(맨몸 스쿼트, 푸시업, 덤벨 숄더프레스, 덤벨 로우, 컬, 사이드 벤드, 트라이셉스 익스텐션), 26명, 정면/측면/대각 3시점, 스마트폰 원본 MP4 — [Mendeley](https://data.mendeley.com/datasets/kgbb3yn47p/2)
- 라벨: 피험자·운동·자세 품질(good/bad)만. 페이지에는 오류 유형 라벨·자세 데이터 없음 — [Mendeley](https://data.mendeley.com/datasets/kgbb3yn47p/2)
- 라이선스: CC BY 4.0, "Download All" 즉시 다운로드 — [Mendeley](https://data.mendeley.com/datasets/kgbb3yn47p/2)
- 검색 요약에 따르면 같은 저자(Prashanth257)의 GitHub 저장소들이 이 데이터를 "MV7-FIT"으로 부르며 MediaPipe 2D/3D 스켈레톤, 반복 분할, 오류 유형 코드가 있다고 설명함 — [GitHub GCN](https://github.com/Prashanth257/GCN), [GitHub 스쿼트 시스템](https://github.com/Prashanth257/A-Video-Based-Automated-Squat-Form-Assessment-System) (README 직접 확인 못 함 → Gaps)

**ExeCheck (ExeChecker: Where Did I Go Wrong?, arXiv 2412.10573, 2024-12)**
- 파킨슨 재활용 10종(스쿼트, 전방 런지, 하이니, 암서클 등), 건강한 7명, 각 운동 5회씩 올바름/틀림 쌍, Azure Kinect RGB-D 30fps, 32관절 중 21개 사용 — [arXiv](https://arxiv.org/html/2412.10573v1)
- 틀린 수행에 의도적 실수(어깨 으쓱, 앞으로 기울기, 무릎이 발끝 넘기 등), 반복 수동 분할, 주의 관절 주석 — [arXiv](https://arxiv.org/html/2412.10573v1)
- 공개: "will be publicly available" http://www.cs.bu.edu/faculty/betke/ExeChecker. 데이터 라이선스 명시 없음(unclear) — [arXiv](https://arxiv.org/html/2412.10573v1)

**EgoExo-Fitness (ECCV 2024, Sun Yat-sen Univ.)**
- 1인칭+고정 3인칭 동기화 카메라, 2단계 시간 경계, 기술 키포인트 검증, 자연어 코멘트, 동작 품질 점수 — [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness)
- 획득: License Agreement 서명 후 이메일로 요청. 저장소 Apache-2.0은 코드용으로 보이며 데이터 조건은 License_Agreement.pdf에 있음(본문 미확인) — [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness)
- HF 미러 카드는 license: openrail로 표기, 원본 영상은 없고 30fps 프레임·CLIP 특징만 있음, 원본은 저자 문의 — [HF README](https://huggingface.co/datasets/Lymann/EgoExo-Fitness/blob/main/README.md). 2차 카탈로그는 "research use only"라고 적어 상충 — [awesome-HAR](https://leooo-huang.github.io/awesome-human-activity-recognition/datasets/multimodal/egoexo-fitness/)

**Fit3D / AIFit (CVPR 2021, IMAR)**
- 37종 이상 반복 운동, 611개 다시점 시퀀스, 3D 스켈레톤 약 296만 개, GHUM/SMPL-X 파라미터, 시퀀스당 최소 5회 반복 주석 — [Fit3D](https://fit3d.imar.ro/)
- 페이지에 데이터셋이 자세 오류 라벨을 포함한다는 언급은 없음(AIFit는 오류를 찾는 시스템으로 소개). 라이선스 페이지 존재하나 내용 미확인, 로그인 존재 — [Fit3D](https://fit3d.imar.ro/)

**Pose Trainer (arXiv 2006.11718, 2020)**
- 4종 운동 올바름/틀림 영상 100여 개를 직접 녹화 — [arXiv](https://arxiv.org/pdf/2006.11718)
- GitHub에는 샘플 영상 1개와 poses 폴더, 노트북(바이셉 컬, 프론트 레이즈, 숄더프레스, 슈러그)만 보임. 라벨 언급 없음. 코드 라이선스 GPL-3.0 — [GitHub](https://github.com/stevenzchen/pose-trainer)

**FormCoach (arXiv 2508.07501, 2025)**
- 22종 근력·가동성 운동, 전문가 주석 사용자-기준 영상 쌍 1,700개, "데이터셋과 평가 파이프라인 공개"라고 하나 abs 페이지에 데이터 링크 없음. 데이터 라이선스 명시 없음(unclear) — [arXiv](https://arxiv.org/abs/2508.07501)

**Pose Tutor (CVPRW 2022)**
- Pilates-32, Kungfu-7 데이터셋 구축(헬스 스쿼트 오류 데이터 아님) — [CVF PDF](https://openaccess.thecvf.com/content/CVPR2022W/CVSports/papers/Dittakavi_Pose_Tutor_An_Explainable_System_for_Pose_Correction_in_the_CVPRW_2022_paper.pdf)

**Waseda Squat dataset**
- Fitness-AQA 논문이 언급: 무릎 안쪽(KIE), 볼록/오목 등 굽음(CVRB/CCRB), 얕은 스쿼트(SS), 무릎 앞으로(KFE) 오류, 통제 조건에서 1명이 의도적으로 실수 — [arXiv 2202.14019](https://arxiv.org/abs/2202.14019)

**제외 대상 짧은 언급**
- Fitness-AQA(백스쿼트·바벨로우·OHP, 트레이너 오류 라벨) — [arXiv 2202.14019](https://arxiv.org/abs/2202.14019)
- EC3D(스쿼트·런지·플랭크, 4명, 올바름/실수) — [arXiv 2208.03257](https://arxiv.org/html/2208.03257.pdf)
- FLEX: 20종, 38명, 5시점(4K 4대+OnePlus 7 폰 1대), 3D 포즈·EMG, 단계별 오류 유형+품질 점수, 비상업 학술 연구 한정 License Agreement — [arXiv 2506.03198](https://arxiv.org/html/2506.03198v4)
- Zenodo 18859797, QEVD, InfiniteRep: 범위 외(다른 담당).

### Inferences
- 스쿼트 오류 유형(무릎 valgus, 깊이, 뒤꿈치, 등 굽음)을 반복 단위로 갖춘 학술 데이터는 EJUST-SQUAT-21, ALEX-GYM-1, Waseda가 핵심이며, 모두 공개 경로가 불확실해 저자 연락이 필요할 가능성이 높다.
- 앱의 현재 지적 항목(깊이, 뒤꿈치)과 직접 겹치는 라벨: EJUST-SQUAT-21("hips not parallel", "heels lifting"), ALEX-GYM-1("hips below knees", "feet flat"), Zenodo 17558630("Bad Heel").

### Gaps
- ALEX-GYM-1 GitHub(Hassan et al. 2025) 실제 URL·라이선스 찾지 못함.
- MV7-FIT GitHub README(오류 유형 코드, 스켈레톤 포함 여부, Kaggle 버전) 직접 확인 못 함.
- Fit3D 라이선스 페이지(/license 404) 내용 미확인 — 상업 이용 여부 미확인.
- CoachMe(ECCV 2024), LLM-FIT, AIFit 오류 라벨 데이터 존재 여부는 시간 제한으로 1차 확인 못 함.
- Waseda Squat 데이터의 배포처·라이선스 미확인.

## 2. 지금 바로(승인 없이) 받을 수 있는 것은?

### Takeaway
승인 없이 즉시 다운로드가 확인된 것은 Zenodo 17558630(CC BY 4.0, 이미지 3클래스)과 Mendeley kgbb3yn47p(CC BY 4.0, 7종 good/bad 영상)뿐이다. EgoExo-Fitness는 서명·이메일 요청, FLEX는 License Agreement, 나머지는 공개 링크 미확인.

### Cited Findings
- Zenodo 17558630: Open 접근, Dataset.zip 824.1 MB — [Zenodo](https://zenodo.org/records/17558630)
- Mendeley kgbb3yn47p v2: "Download All" — [Mendeley](https://data.mendeley.com/datasets/kgbb3yn47p/2)
- MV7-FIT Kaggle 판은 계정 필요(검색 요약) — [GitHub GCN](https://github.com/Prashanth257/GCN)
- EgoExo-Fitness: 서명한 License Agreement를 liym266@mail2.sysu.edu.cn로 이메일; HF 미러는 프레임·CLIP 특징만 — [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness), [HF](https://huggingface.co/datasets/Lymann/EgoExo-Fitness/blob/main/README.md)
- ExeCheck: "will be publicly available"(공개 예정 표현) — [arXiv](https://arxiv.org/html/2412.10573v1)
- EJUST-SQUAT-21, ALEX-GYM-1, FormCoach: 논문/초록에 직접 다운로드 링크 없음 — [EJUST](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html), [ALEX-GYM-1](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html), [FormCoach](https://arxiv.org/abs/2508.07501)
- Fit3D: 다운로드 페이지와 로그인 존재, 등록 필요 여부 미확인 — [Fit3D](https://fit3d.imar.ro/)

### Inferences
- 승인 지연 정보(며칠 걸리는지)는 어떤 데이터에서도 1차 출처로 확인되지 않았다.

### Gaps
- EgoExo-Fitness, FLEX의 실제 승인 소요 기간 정보 없음.
- ExeCheck BU 페이지가 실제로 열려 있는지 미확인.

## 3. 라이선스(상업 이용 가능 여부)

### Takeaway
상업 이용이 명시적으로 허용되는 것은 CC BY 4.0인 Zenodo 17558630과 Mendeley kgbb3yn47p 두 개뿐이다. FLEX는 비상업 한정, EgoExo-Fitness는 출처 간 상충(openrail vs research only), 나머지는 명시 없음(unclear).

### Cited Findings
| 데이터셋 | 라이선스(원문) | 상업 이용 | 출처 |
|---|---|---|---|
| Zenodo 17558630 Squat Dataset | Creative Commons Attribution 4.0 International | yes | [Zenodo](https://zenodo.org/records/17558630) |
| Mendeley kgbb3yn47p (7종 다시점) | CC BY 4.0 | yes | [Mendeley](https://data.mendeley.com/datasets/kgbb3yn47p/2) |
| EgoExo-Fitness | 별도 License_Agreement.pdf(본문 미확인); HF 카드 openrail; 2차 카탈로그 research only | unclear | [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness), [HF](https://huggingface.co/datasets/Lymann/EgoExo-Fitness/blob/main/README.md) |
| FLEX(제외 대상) | 비상업 학술 연구 한정 License Agreement | no | [arXiv](https://arxiv.org/html/2506.03198v4) |
| EJUST-SQUAT-21 | 명시 없음(unclear) | unclear | [논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html) |
| ALEX-GYM-1 | 데이터 명시 없음(unclear), 논문은 CC BY-NC-ND 4.0 | unclear | [논문](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html) |
| ExeCheck | 명시 없음(unclear) | unclear | [arXiv](https://arxiv.org/html/2412.10573v1) |
| FormCoach | 데이터 명시 없음(unclear), 논문 CC BY 4.0 | unclear | [arXiv](https://arxiv.org/abs/2508.07501) |
| Fit3D | 라이선스 페이지 내용 미확인 | unclear | [Fit3D](https://fit3d.imar.ro/) |
| Pose Trainer | 코드 GPL-3.0(데이터 별도 미명시) | unclear | [GitHub](https://github.com/stevenzchen/pose-trainer) |

### Inferences
- 논문 PDF의 CC 라이선스(arXiv 등)는 논문에만 적용되며 데이터 라이선스로 간주하면 안 된다.
- 상업 출시 계획을 고려하면, 현재 배포용 학습에 바로 쓸 수 있는 후보는 CC BY 4.0 두 개이며 오류 세분성이 낮다(good/bad, 등/뒤꿈치).

### Gaps
- Fit3D, EgoExo-Fitness 라이선스 원문 미확인.

## 4. 폰 45도 2D 키포인트 모델에 쓸 수 있는가?

### Takeaway
대각(45도 근처) 시점이 명시된 것은 Mendeley kgbb3yn47p(정면/측면/대각 3시점 스마트폰 영상)뿐이다. EJUST-SQUAT-21·ALEX-GYM-1은 정면/측면이고, 대부분 원본 영상이나 BlazePose/MediaPipe 33점을 써서 MediaPipe 기반 2D 파이프라인으로 재추출이 쉽다. Zenodo 17558630은 측면 이미지라 시계열 반복 분석에는 부적합.

### Cited Findings
- Mendeley kgbb3yn47p: front/side/diagonal, 스마트폰, 실내 자연 조명·배경 — [Mendeley](https://data.mendeley.com/datasets/kgbb3yn47p/2)
- EJUST-SQUAT-21: 모바일 카메라 정면 또는 측면, BlazePose 33점 — [논문](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)
- ALEX-GYM-1: 정면+측면 동기화, MediaPipe 33 랜드마크, 다만 공개 프레임은 시점별 16장 샘플 — [논문](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- Fit3D: 다시점 + 3D GT 스켈레톤(임의 시점 2D 투영 가능성) — [Fit3D](https://fit3d.imar.ro/)
- ExeCheck: Azure Kinect 3D 관절(Human3.6M 호환 17점+손발) — [arXiv](https://arxiv.org/html/2412.10573v1)
- EgoExo-Fitness: 3인칭 고정 카메라 + 1인칭 — [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness)
- FLEX: 5시점 중 1대가 1080p 60FPS 스마트폰(주 시점) — [arXiv](https://arxiv.org/html/2506.03198v4)
- Zenodo 17558630: 측면 정지 이미지 — [Zenodo](https://zenodo.org/records/17558630)

### Inferences
- 정면+측면 데이터는 45도 시점과 분포가 달라 그대로 학습하면 성능 저하 가능성이 있으며, 3D가 있는 Fit3D/ExeCheck는 45도 가상 카메라로 투영한 2D를 만드는 방법이 있다(추론, 검증 안 됨).
- ALEX-GYM-1은 16프레임 샘플만 공개된다면 반복 시계열 모델 학습에는 제약이 있다.

### Gaps
- 각 데이터의 카메라 높이·정확한 각도 수치는 확인 못 함.
- Mendeley 데이터의 대각 시점 정확한 각도(45도인지) 미확인.
