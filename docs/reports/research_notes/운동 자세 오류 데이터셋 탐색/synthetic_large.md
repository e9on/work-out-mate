# 합성·대규모 피트니스 동작 데이터셋 (스쿼트 등 자세 오류 모델 사전학습·증강 후보)

조사일: 2026-11-25. 제외 대상(EC3D, Zenodo 18859797, Fitness-AQA, MyoMechanix/FLEX, QEVD)은 다루지 않음. InfiniteRep은 이미 알려진 것이라 짧게만 적음.
라이선스는 1차 페이지에서 확인한 문구만 적고, 확인 못 하면 "명시 없음(unclear)"으로 적음.

## 요약 표

| 이름 | URL | 운동 내용 | 오류/품질 라벨 | 형식 | 규모 | 라이선스(원문 기준) | 상업 이용 | 접근 |
|---|---|---|---|---|---|---|---|---|
| InfiniteForm (합성) | https://arxiv.org/abs/2110.01330 , 다운로드 안내 https://pixelate.ai/InfiniteForm | 피트니스 자세 15개 범주 (스쿼트 포함 여부는 논문 본문에서 확인 못 함) | 없음. 범주 라벨만 있음. 3D 키포인트가 있어 깊이·무릎 각도 계산 가능 | 이미지 + 2D/3D 키포인트, 분할, 깊이맵, SMPL-X 아바타 | 이미지 6만 장(640x480), 한 장에 1~5명 | "licensed under a Creative Commons Attribution 4.0 License" | 가능(CC BY 4.0) | 공개 다운로드 안내(링크가 지금도 살아 있는지는 확인 못 함) |
| InfiniteRep (합성, 이미 알려짐) | toinfinity.ai/infiniterep (집계 사이트 기준) | 반복 운동 아바타 영상 1,000개 | 반복 횟수 라벨 | 영상 + 라벨 | 영상 1,000개 | CC BY 4.0은 집계 사이트에만 적혀 있고 공식 페이지에서는 확인 못 함 | 확인 못 함 | 확인 못 함 |
| Fit3D (AIFit) | https://fit3d.imar.ro/ | 반복 운동 37종 이상, 주요 근육군 전체 (페이지에 운동 목록 없음) | 시퀀스마다 반복 5회 이상 주석. 품질·오류 라벨은 없음. 3D 정답이 있어 자동 라벨링에 아주 적합 | 다시점 영상, 3D 스켈레톤, GHUM·SMPL-X | 다시점 시퀀스 611개, 3D 스켈레톤 2,964,236개, 이미지 300만 장 이상 | 비상업 연구만 허용. 상업용 신경망 학습도 금지 | 불가(상업 라이선스는 licenses@imar.ro로 문의) | 로그인/등록 필요 |
| FLAG3D | https://andytang15.github.io/FLAG3D/ | 일상 피트니스 동작 60종 (예: "Squat With Alternate Knee Lift") | 오류 라벨 없음. 동작마다 문장 단위 지도 문구 있음 | MoCap 원본, SMPL, 렌더링 영상, 실제 폰 영상 | 시퀀스 약 18만 개 (렌더링 영상은 1,800개만 공유) | 라이선스 PDF에 서명 필요 (본문은 확인 못 함) | 명시 없음(unclear). 지도교수·기관 서명 방식이라 연구용일 가능성이 큼 | 요청제(서명본을 이메일로 보냄) |
| EgoExo-Fitness | https://github.com/iSEE-Laboratory/EgoExo-Fitness , https://huggingface.co/datasets/Lymann/EgoExo-Fitness | 피트니스 시퀀스 (팔굽혀펴기류 예시 있음, 스쿼트는 확인 못 함) | 있음: "technical keypoint verification"(동작이 기술 요점을 지켰는지), 품질 점수, 자연어 코멘트 | 1인칭 + 3인칭 동기화 영상 | 32시간, 교차시점 시퀀스 1,276개, 단일 동작 6,000개 이상, HF 기준 73.7GB | HF 카드에는 "openrail"로 적혀 있지만 GitHub은 서명식 License_Agreement.pdf를 요구함 (서로 다름) | 불확실 | HF는 게이트(정보 공유 동의), GitHub은 서명 후 이메일 |
| MM-Fit | https://mmfit.github.io/ , 영상 https://zenodo.org/records/7672767 | 스쿼트, 팔굽혀펴기, 런지 등 10종 | 없음. 2D/3D 포즈 추정치가 있어 깊이 계산 가능 | RGB-D 다시점 영상, 2D/3D 포즈, IMU | 멀티모달 데이터 800분 이상 | 웹사이트에는 라이선스 없음. GitHub 코드 저장소는 MIT (데이터에도 적용되는지 불명) | 명시 없음(unclear) | 공개 다운로드(Zenodo) |
| RepCount (RepCount-A) | https://svip-lab.github.io/dataset/RepCount_dataset.html | 스쿼트를 포함한 운동, 체조, 기타 반복 동작 | 반복 시작·끝 주석만 있음 | 영상 (Part-A는 YouTube) | 영상 1,451개(Part-A 1,041개), 주석 19,280개 | 데이터 페이지에 라이선스 없음 (코드 저장소는 Apache-2.0) | 명시 없음(unclear) | OneDrive/Baidu 공개 링크 |
| Countix | https://sites.google.com/view/repnet , countix.tar.gz | Kinetics에서 뽑은 반복 영상 (스쿼트, 턱걸이 등 포함) | 반복 횟수만 있음 | YouTube 영상 ID + 주석 | 영상 8,757개 (비교표 기준) | 명시 없음(unclear). 집계 사이트에는 "Other"로 적힘 | 불확실 (영상은 YouTube 저작물) | 주석은 즉시 다운로드, 영상은 직접 수집해야 함 |
| Penn Action | https://dreamdragon.github.io/PennAction | "squats" 클래스 포함 | 없음. 2D 관절 13개가 있어 2D 각도 계산 가능 | 영상 + 프레임별 2D 키포인트 | 확인 못 함 | 명시 없음(unclear) (인용 요청만 확인) | 불확실 | 공개 |
| UCF101 BodyWeightSquats | (UCF101 공식 페이지는 확인 못 함) | 맨몸 스쿼트 클래스 | 없음. 관절 주석도 없음 | 영상 | 확인 못 함 | 확인 못 함 | 불확실 | 공개 |
| AMASS | https://amass.is.tue.mpg.de/ | 여러 MoCap 모음 (운동 동작이 일부 섞여 있음) | 없음. SMPL이라 각도 계산 가능 | SMPL/SMPL-H 계열 | 대규모 | 비상업 연구만. 상업용 학습 금지 | 불가 | 로그인 |
| CMU MoCap | https://mocap.cs.cmu.edu/ | 일반 동작 MoCap (운동 동작 일부) | 없음 | BVH/C3D/AMC 등 | — | 미러 사이트 기준으로는 상업 제품에 넣는 건 되고 데이터 재판매는 안 됨 (1차 페이지는 인증서 오류로 직접 확인 못 함) | 조건부 가능 (재확인 필요) | 즉시 |
| Motion-X | https://github.com/IDEA-Research/Motion-X | 별도 피트니스 하위셋은 없음 | 없음 | SMPL-X + 텍스트 | 대규모 | "non-commercial purposes" (Motion-X License PDF) | 불가 | Google 폼으로 요청 |

---

## Q1. 자세 변형(무릎 안쪽 쏠림, 깊이 등)을 조절할 수 있는 스쿼트 합성 데이터셋이 있나? 라이선스는?

### Takeaway
공개 합성 피트니스 데이터는 사실상 Infinity AI 쪽(InfiniteForm, InfiniteRep)뿐입니다. InfiniteForm은 CC BY 4.0이고 SMPL-X 3D 정답이 있지만, 오류 유형별로 변형을 조절한 라벨은 없습니다. 무릎 안쪽 쏠림이나 깊이 같은 "조절 가능한 자세 오류" 합성셋은 이번 조사에서 찾지 못했습니다.

### Cited Findings
- InfiniteForm: 오픈소스 합성 데이터. 이미지 6만 장, 피트니스 자세 15개 범주, 1인·다인 장면(최대 5명), 조명·카메라 각도·가림 변화 포함 — [arXiv 2110.01330](https://arxiv.org/abs/2110.01330)
- InfiniteForm 주석: 자세 분류, 2D/3D 키포인트, 가려진 관절, 의미·인스턴스 분할, 32-bit 깊이맵, 3D 박스 — [arXiv PDF](https://arxiv.org/pdf/2110.01330)
- InfiniteForm 아바타는 SMPL-X로 만들었고 Blender에서 레이트레이싱으로 렌더링함. 실제 영상에서 자세를 가져와 "생체역학적으로 가능한 범위 안에서 미세 변형"을 주는 생성 절차를 씀. 다만 변형은 다양성을 위한 것이고, 오류 유형 라벨은 아님 — [arXiv PDF](https://arxiv.org/pdf/2110.01330)
- 라이선스 원문: "InfiniteForm is licensed under a Creative Commons Attribution 4.0 License." 다운로드는 https://pixelate.ai/InfiniteForm 로 안내 — [arXiv PDF](https://arxiv.org/pdf/2110.01330)
- InfiniteRep: 반복 운동 아바타 영상 1,000개, 프레임 단위 반복 횟수 라벨, 깊이 라벨은 info@toinfinity.ai로 요청. CC BY 4.0은 집계 사이트에만 적혀 있음 — [PapersWithCode(집계)](https://cs.paperswithcode.com/dataset/infiniterep)
- FLAG3D는 SMPL 메시를 입힌 렌더링 영상(합성)을 제공하지만 1,800개만 공유하고, 나머지는 이메일로 요청해야 함 — [FLAG3D](https://andytang15.github.io/FLAG3D/)

### Inferences
- InfiniteForm 논문 텍스트에서는 "squat"라는 단어를 찾지 못했습니다(15개 범주 표는 그림으로 들어 있었을 수 있음). 그래서 스쿼트가 들어 있는지는 직접 받아서 확인해야 합니다.
- 조절 가능한 오류 합성셋이 없으니, 현실적인 방법은 직접 만드는 것입니다. 상업 이용이 가능한 SMPL-X 스쿼트 동작에 무릎 외반각·골반 깊이 파라미터를 덧씌우고, 2D로 투영해 학습 데이터를 생성하는 식입니다. 다만 SMPL-X 모델 자체의 라이선스도 상업 이용 가능 여부를 따로 확인해야 합니다(이번 조사 범위 밖).

### Gaps
- pixelate.ai/InfiniteForm 링크가 지금도 동작하는지 확인 못 함. Infinity AI 공식 사이트의 InfiniteRep 라이선스도 1차 확인 못 함.
- Infinity AI의 다른 공개 데이터셋은 검색에서 나오지 않음.
- BEDLAM, SURREAL, AGORA 같은 일반 합성 인체 데이터셋의 피트니스 동작 포함 여부와 라이선스는 이번에 조사하지 않음.

## Q2. 스쿼트 반복이 많은 2D/3D 대규모 데이터 중 규칙(허벅지 각도, 무릎 외반)으로 자동 라벨링해 사전학습·증강에 쓸 만한 것은?

### Takeaway
3D 정답 품질은 Fit3D(GHUM/SMPL-X, 스켈레톤 약 296만 개)와 FLAG3D(MoCap+SMPL, 18만 시퀀스)가 가장 좋습니다. 이 둘로 허벅지 각도·무릎 외반을 규칙으로 계산하기 쉽지만 둘 다 연구용입니다. 공개 영상 쪽은 MM-Fit(스쿼트 포함, RGB-D + 2D/3D 포즈), RepCount-A·Countix(스쿼트 포함 반복 영상), Penn Action(squats, 2D 관절)이 있고, 포즈 추정기를 돌려 2D 기준으로 라벨링해야 합니다. 이미 자세 판정 라벨이 있는 곳은 EgoExo-Fitness(technical keypoint verification, 품질 점수)가 유일합니다.

### Cited Findings
- Fit3D: 반복 운동 37종 이상, 다시점 시퀀스 611개, 3D 스켈레톤 2,964,236개, 이미지 300만 장 이상, GHUM·SMPL-X 파라미터, 시퀀스마다 반복 5회 이상 주석 — [Fit3D](https://fit3d.imar.ro/)
- FLAG3D: 피트니스 동작 60종, 약 18만 시퀀스, MoCap 원본·SMPL·렌더링 영상·실제 폰 영상, 문장 단위 지도 문구 — [FLAG3D](https://andytang15.github.io/FLAG3D/)
- EgoExo-Fitness: 32시간, 시퀀스 1,276개, 단일 동작 6,000개 이상. 주석은 시간 경계, "technical keypoint verification", 자연어 코멘트, 품질 점수 — [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness), [arXiv 2406.08877](https://arxiv.org/abs/2406.08877)
- EgoExo-Fitness의 기술 요점(technical keypoint)은 FLAG3D 지도 문구에서 GPT-4로 뽑은 것 — [ECCV 보충자료](https://www.ecva.net/papers/eccv_2024/papers_ECCV/papers/03057-supp.pdf)
- MM-Fit: 스쿼트, 팔굽혀펴기, 덤벨 숄더프레스, 런지 등 10종. Orbbec RGB-D 다시점 영상 + 2D/3D 포즈 추정치 + IMU, 800분 이상. RGB·깊이는 Zenodo에서 받음 — [MM-Fit](https://mmfit.github.io/), [Zenodo 7672767](https://zenodo.org/records/7672767)
- RepCount: 영상 1,451개(Part-A YouTube 1,041개), 주석 19,280개, 운동 활동에 squatting 포함, OneDrive/Baidu로 배포 — [RepCount 페이지](https://svip-lab.github.io/dataset/RepCount_dataset.html)
- Countix: Kinetics 클립에서 뽑은 반복 영상. 운동 예시로 스쿼트·턱걸이 포함, 영상 8,757개(비교표 기준) — [Google Research 블로그](https://research.google/blog/repnet-counting-repetitions-in-videos/), [OVR 논문 비교표](https://arxiv.org/html/2407.17085v1)
- Penn Action: "squats" 클래스, 프레임별 2D 관절 13개 + 가시성 + 시점 라벨 — [Penn Action](https://dreamdragon.github.io/PennAction)
- UCF101에는 BodyWeightSquats 클래스가 있지만 관절 주석은 없음 — [arXiv 1704.07160](https://arxiv.org/pdf/1704.07160)
- Motion-X에는 별도 피트니스 하위셋이 없음 (AMASS, EgoBody, GRAB, IDEA400, AIST++, HAA500, HuMMan 등으로 구성) — [Motion-X GitHub](https://github.com/IDEA-Research/Motion-X)

### Inferences
- 3D가 있는 Fit3D·FLAG3D로는 깊이(허벅지와 수평 사이 각도)와 무릎 외반(정면 투영에서 무릎이 발목·엉덩이 선 안쪽으로 들어가는 정도)을 자동으로 정확히 계산할 수 있습니다. 2D로 투영해 앱 입력 형식(MediaPipe 등)으로 바꾸면 연구용 사전학습에 쓸 수 있습니다. 다만 상업 모델에는 못 씁니다.
- RepCount·Countix·Penn Action은 반복 분할에 쓸 수 있습니다. 깊이 판정은 측면 영상이면 2D로도 어느 정도 되지만, 무릎 외반은 정면 시점이 필요하고 시점 라벨도 없어서 노이즈가 큽니다(추론).
- EgoExo-Fitness의 판정 라벨은 앱의 "규칙 기반 지적"과 성격이 가장 비슷합니다. 하지만 스쿼트 포함 여부와 라이선스 충돌(openrail 대 서명 계약)부터 확인해야 합니다.

### Gaps
- Fit3D의 37종 운동 목록(스쿼트 포함 여부)은 페이지에 없어서 확인 못 함.
- FLAG3D 60종에 일반 스쿼트가 따로 있는지 확인 못 함. 예시로 확인한 것은 "Squat With Alternate Knee Lift"뿐.
- 각 데이터셋의 스쿼트 반복 수는 아무 곳에서도 확인 못 함.
- Kinetics의 "squat" 클래스 규모와 Kinetics 주석 라이선스는 이번에 1차 확인 못 함.

## Q3. 상업 친화 라이선스(CC BY, CC0, MIT, Apache)와 비상업 라이선스 구분

### Takeaway
1차 출처로 상업 이용 가능이 확인된 것은 InfiniteForm(CC BY 4.0) 하나입니다. Fit3D, AMASS, Motion-X는 명시적으로 비상업이고 상업용 학습도 금지합니다. FLAG3D와 EgoExo-Fitness는 서명 계약식, RepCount·MM-Fit·Countix·Penn Action은 데이터 라이선스 명시가 없습니다. CMU MoCap은 상업 제품 포함은 허용되고 재판매만 금지되는 것으로 보이지만 1차 페이지를 직접 확인하지는 못했습니다.

### Cited Findings
- InfiniteForm: "licensed under a Creative Commons Attribution 4.0 License" — [arXiv PDF](https://arxiv.org/pdf/2110.01330)
- Fit3D: "non-commercial scientific research" 전용. "any use for commercial purposes, is prohibited". 상업용 신경망 학습도 금지. 상업 문의는 licenses@imar.ro, 제목 "[Fit3D Commercial Use]" — [Fit3D legal](https://fit3d.imar.ro/legal)
- AMASS: "non-commercial scientific research" 전용. 데이터셋으로 상업용 신경망 학습하는 것 금지. 상업 문의는 ps-license@tue.mpg.de — [AMASS license](https://amass.is.tue.mpg.de/license.html)
- Motion-X: "non-commercial purposes"로만 접근. AMASS·GRAB 부분은 각 원본 약관을 따로 따라야 함 — [Motion-X GitHub](https://github.com/IDEA-Research/Motion-X)
- FLAG3D: 지도교수나 기관 대표가 라이선스 계약서에 서명해 이메일로 보내야 함 (계약서 본문은 확인 못 함) — [FLAG3D](https://andytang15.github.io/FLAG3D/)
- EgoExo-Fitness: GitHub은 License_Agreement.pdf 서명 후 이메일 요청 방식. HF 카드에는 "openrail"로 적혀 있고 게이트가 있음. 두 출처의 조건이 서로 다름 — [GitHub](https://github.com/iSEE-Laboratory/EgoExo-Fitness), [HF](https://huggingface.co/datasets/Lymann/EgoExo-Fitness)
- RepCount: 데이터 페이지에 라이선스 없음. 코드 저장소만 Apache-2.0 — [RepCount 페이지](https://svip-lab.github.io/dataset/RepCount_dataset.html), [TransRAC GitHub](https://github.com/SvipRepetitionCounting/TransRAC)
- MM-Fit: 웹사이트에는 "Copyright © 2020"만 있고 라이선스 없음. GitHub 코드는 MIT — [MM-Fit](https://mmfit.github.io/), [GitHub](https://github.com/KDMStromback/mm-fit)
- Countix: RepNet 페이지에 라이선스 없음. 집계 사이트는 "Other"로 표기 — [RepNet](https://sites.google.com/view/repnet), [HyperAI(집계)](https://hyper.ai/en/datasets/20466)
- CMU MoCap: 미러된 FAQ 기준으로 모든 용도에 무료이고 상업 판매 제품에 포함해도 되지만, 데이터 자체를 재판매하는 것은 금지(변환한 형태 포함). 1차 페이지 mocap.cs.cmu.edu는 TLS 인증서 오류로 직접 열지 못함 — [PapersWithCode 미러](https://paperswithcode.com/dataset/cmu-motion-capture), [CMU resources](https://mocap.cs.cmu.edu/resources.php)

### Inferences
- 상업 출시를 생각하면 배포용 모델 학습에 바로 쓸 수 있는 것은 InfiniteForm뿐이고, CMU MoCap은 조건부로 가능합니다. 나머지는 내부 실험·검증용으로만 쓰거나, 상업 라이선스를 문의해야 합니다(Fit3D, AMASS는 문의처가 공개돼 있음).
- 코드 저장소의 MIT/Apache 표시를 데이터 라이선스로 오해하기 쉽습니다(RepCount, MM-Fit, EgoExo-Fitness 모두 해당).

### Gaps
- CMU FAQ 원문을 직접 인용하지 못함(인증서 오류). 브라우저로 http://mocap.cs.cmu.edu/faqs.php 를 직접 확인하는 게 좋음.
- FLAG3D·EgoExo-Fitness 계약서 PDF 본문(상업 조항)을 확인 못 함.
- Penn Action·UCF101·Kinetics 라이선스를 1차 확인 못 함.

## Q4. 실제 다운로드 크기와 수고

### Takeaway
가장 수고가 적은 것은 InfiniteForm(공개, 링크 생존 여부 확인 필요), MM-Fit(Zenodo), RepCount(OneDrive)입니다. Fit3D·AMASS·Motion-X는 등록·약관 동의, FLAG3D·EgoExo-Fitness는 서명 계약이 필요합니다. Countix는 주석만 배포하므로 영상은 YouTube에서 직접 모아야 하고, 이미 없어진 영상도 생깁니다.

### Cited Findings
- EgoExo-Fitness 전체 파일 73.7GB, HF 게이트 동의 필요 — [HF](https://huggingface.co/datasets/Lymann/EgoExo-Fitness)
- Countix 주석은 storage.googleapis.com/deepmind-media/Datasets/countix.tar.gz 에서 바로 받을 수 있음 — [RepNet](https://sites.google.com/view/repnet)
- RepCount는 OneDrive(코드 repcount), Baidu(코드 svip)로 배포. Part-B 원본 영상은 공개할 수 없다고 함 — [RepCount 페이지](https://svip-lab.github.io/dataset/RepCount_dataset.html), [TransRAC GitHub](https://github.com/SvipRepetitionCounting/TransRAC)
- MM-Fit RGB·깊이는 Zenodo 레코드 7672767 — [MM-Fit](https://mmfit.github.io/)
- Fit3D는 로그인·다운로드 페이지 방식 — [Fit3D](https://fit3d.imar.ro/)
- FLAG3D는 서명 계약 후 이메일 — [FLAG3D](https://andytang15.github.io/FLAG3D/)
- Motion-X는 Google 폼 승인 후 링크를 이메일로 받음 — [Motion-X GitHub](https://github.com/IDEA-Research/Motion-X)

### Inferences
- GPU VRAM 8GB 환경에서 사전학습을 한다면, 영상 원본보다 3D/2D 키포인트 시퀀스만 쓰는 게 저장 공간과 연산 모두에서 현실적입니다.

### Gaps
- InfiniteForm, Fit3D, FLAG3D, MM-Fit, RepCount의 파일 크기는 1차 페이지에 없어서 확인 못 함.
