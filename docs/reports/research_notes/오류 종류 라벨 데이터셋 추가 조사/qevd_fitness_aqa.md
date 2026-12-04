# QEVD · Fitness-AQA · MyoMechanix(FLEX 확장판) — 오류 종류별 판정 모델 시험용 데이터로서의 적합성 (2026-11-29 조사)

> 조사 기준일: 2026-11-29. 각 출처의 날짜를 괄호로 표시함. "확인 못함"은 원문에서 찾지 못한 항목.
> 앱 조건: 폰 카메라, 약 45° 대각, 집에서 맨몸 운동(스쿼트·런지·푸시업·플랭크).

## 1. QEVD (Qualcomm Exercise Video Dataset)

### Takeaway
QEVD는 맨몸 운동(스쿼트·런지·푸시업·플랭크 변형)과 집 같은 환경의 정면 촬영이라 앱 조건에 가장 가깝다. 다만 오류 라벨이 **정해진 오류 종류가 아니라 자유 문장 피드백**이고, 라이선스가 **비영리 연구 전용 + 결과물(학습된 모델)의 상업 이용도 금지 + 제3자 데이터와 결합 금지**라서, 상업 앱의 학습·배포용으로는 못 쓰고 내부 비영리 연구 시험용으로만 가능하다.

### Cited Findings
**구성(하위 세트)**
- QEVD-Fit-300K: 학습 281,660개, 시험 16,429개 짧은 클립(합 298,089, "~300k"), 클립 길이 평균 5.6±1.1초(2~10초 범위), 460+시간, 운동 148종, 세부 클래스 1,842(학습)/1,558(시험), 일반 동작 49종(예: 수건 집기) — [arXiv 2407.08101v2 (NeurIPS 2024)](https://arxiv.org/html/2407.08101v2)
- QEVD-Fit-300K 참여자: 학습 1,800+명, 시험 100명, 전체 "1,900명 이상 고유 참여자" — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)
- QEVD-Fit-Coach(긴 영상, 약 3.5분): 학습 149개, 시험 74개(이 시험 분할이 벤치마크), 참여자 학습 21명/시험 7명, 영상당 운동 5~6종, 고유 운동 23종, 벤치마크 약 4.5시간, 추가 학습 세션 약 9시간 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)
- 전체 474+시간, 긴 영상에 7.5k+개 실시간 피드백(교정 피드백 포함) — [Qualcomm 개발자 페이지](https://developer.qualcomm.com/software/ai-datasets/qevd) (검색 요약 기준, 페이지 본문 직접 읽기는 실패)
- QEVD-FIT-COACH-Benchmark(Hugging Face/FiftyOne 데이터 카드): 74개 영상, 각 1명이 4~5개 운동, 세션 150~166초(평균 158초), 피드백 이벤트 2,511개(운동 전환 498 + 일반 피드백 2,013), 고유 문장 1,592개, 640×360·30FPS·H.264 MP4·소리 없음 — [Voxel51 데이터 카드](https://docs.voxel51.com/dataset_zoo/datasets_hf/qualcomm_exercise_video_dataset_benchmark.html)
- 참고: 논문은 Coach 영상 길이를 약 213초로, 데이터 카드는 벤치마크를 평균 158초로 적어 서로 다름 — [arXiv](https://arxiv.org/html/2407.08101v2) vs [Voxel51](https://docs.voxel51.com/dataset_zoo/datasets_hf/qualcomm_exercise_video_dataset_benchmark.html)

**운동 종류**
- Fit-Coach 23종: 워밍업(점핑잭, 하이니, 버트킥, 에어 줄넘기, 굿모닝), 본운동(푸시업, 플랭크 탭, 무빙 플랭크, 스쿼트, 워킹 런지, 런지 점프, 퍼들 점프, 마운틴 클라이머, 플로어 터치, 퀵 피트, 스쿼트 점프, 스쿼트 킥, 스탠딩 킥, 복싱 스쿼트 펀치), 쿨다운(삼각근·대퇴사두 스트레칭, 숄더 게이터, 토 터처) — [arXiv 2407.08101v2 표 5](https://arxiv.org/html/2407.08101v2)
- 데이터 카드는 플랭크(일반·무빙·탭)를 모두 포함한다고 적음. 논문 표 5에는 일반 플랭크가 없고 변형만 있음 — [Voxel51](https://docs.voxel51.com/dataset_zoo/datasets_hf/qualcomm_exercise_video_dataset_benchmark.html) vs [arXiv](https://arxiv.org/html/2407.08101v2)
- Fit-300K는 148종과 그 변형(흔한 실수·변형 자세 포함) — [Qualcomm 개발자 페이지(검색 요약)](https://developer.qualcomm.com/software/ai-datasets/qevd)

**촬영 시점·환경**
- 참여자가 "가상 피트니스 코칭 상황을 흉내 내도록 카메라를 마주 보고" 촬영. 짧은 클립은 웹 인터페이스로 크라우드 작업자가 시범 영상을 따라 해 수집 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)
- 데이터 카드: "통제된 환경, 1명" — [Voxel51](https://docs.voxel51.com/dataset_zoo/datasets_hf/qualcomm_exercise_video_dataset_benchmark.html)

**오류 피드백 라벨 형식**
- 자유 문장 코칭 피드백. 평균 길이 8.9단어(짧은 클립)/6.3단어(Coach). 종류: 긍정·교정·정보·반복 횟수 세기 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)
- 짧은 클립: 클립당 피드백이 클립 끝에 1번 주어지는 형태(평균 2.0개/영상). Coach 영상: 이벤트에 맞춘 타임스탬프 있음(평균 5.0개/영상) — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)
- 반복(rep) 단위 오류 라벨이라고 설명된 것은 없음. 반복 세기는 피드백 문장의 한 종류 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)
- 벤치마크 라벨 스키마: `label`(피드백 문장), `support`([시작 프레임, 끝 프레임]), `is_transition`, `feedback_type`('transition'/'feedback'). 예: 프레임 [397,460] = 13.23~15.33초 "First up are high knees!" — [Voxel51](https://docs.voxel51.com/dataset_zoo/datasets_hf/qualcomm_exercise_video_dataset_benchmark.html)
- 질의응답 라벨(Fit-300K에서 반자동 생성, LLM으로 변환): 상위 질문 535,299(학습)/31,326(시험), 세부 질문 377,678/28,849. 예: "Is the user doing this right?", "Was the user's squat shallow and used only one arm?" — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)

**예시 문장(오류 종류로 바꿀 수 있는지 판단용)**
- 교정: "Your stance is too narrow!", "Tighten your core!", "Wrong leg pal!" / 격려: "Nice!", "You crushed it!" / 세기: "We are at 5 reps!" / 전환: "Moving on to squats!" — [Voxel51](https://docs.voxel51.com/dataset_zoo/datasets_hf/qualcomm_exercise_video_dataset_benchmark.html)
- 논문의 교정 사례 요약: 무릎을 알맞은 높이로 올리기(하이니), 스쿼트 시 발끝 정렬 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)
- 질문 예 "squat shallow"는 깊이 부족 속성이 Fit-300K 세부 라벨 쪽에 있음을 시사 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)

**라이선스(원문 요지, 2025-02-25판 "Data License Agreement – Research Use")**
- 대상 데이터를 "Qualcomm Exercise Video Dataset"으로 명시 — [Qualcomm 라이선스 PDF (2025-02-25)](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf)
- "Research Use"는 내부 처리와 결과물의 내부 사용으로 "오직 비영리 연구 목적"에 한정, 상업 이용 제외. 라이선스 보유자는 영리·비영리 단체 모두 가능 — [같은 PDF](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf)
- "Commercial Use" 정의가 데이터뿐 아니라 **Results(데이터로 만든 ML 모델·알고리즘)**를 제품·서비스에 쓰거나 수익을 내는 것까지 포함. 상업 이용 시 관련 제품·서비스 금지 명령과 이익 환수 가능 — [같은 PDF](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf)
- 금지: 공개·배포·재라이선스, 필요 이상 복사, **제3자 소유 데이터와 결합**, 상업 이용, 얼굴 인식 등 개인 식별 관련 연구 — [같은 PDF](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf)
- 종료 시 데이터와 결과물(모델) 모두 삭제 의무 — [같은 PDF](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf)
- 받는 방법: 동의 후 다운로드. 통지는 "QTI 웹사이트 등록 양식에 적은 이메일"로 간다고 되어 있어 웹 등록 양식 작성이 필요함 — [같은 PDF](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf); 다운로드 페이지 [qualcomm.com/developer/software/qevd-dataset/downloads](https://www.qualcomm.com/developer/software/qevd-dataset/downloads)
- 논문은 크라우드 작업자 동의서가 "연구 및 상업 이용"을 허락한다고 적었지만, 이는 촬영 동의 범위이고 배포 라이선스는 위 연구용 계약이 우선 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2)

### Inferences
- 자유 문장을 오류 종류로 바꾸는 것은 **부분적으로만** 가능해 보인다. "stance too narrow"(발 간격), "tighten your core"(몸통) 같은 문장은 규칙/LLM으로 매핑 가능하지만, 고유 문장이 1,592개(벤치마크)로 많고 격려·세기 문장이 섞여 있어 정제가 필요하다. 무릎 모임·상체 숙임에 해당하는 문장이 얼마나 있는지는 실제 데이터를 받아 봐야 안다.
- Fit-300K의 "흔한 실수·변형" 세부 클래스(1,842개)가 사실상 정해진 오류 종류에 가까울 수 있어, 피드백 문장보다 시험용 라벨로 더 쓸모 있을 가능성이 있다(확인 필요).
- 정면 촬영이 기본이라 앱의 45° 대각과는 시점 차이가 있다. 집·실내·맨몸·1인이라는 점은 매우 비슷하다.
- 상업 출시 계획(메모리 기준)에서는 학습은 물론, 이 데이터로 만든 모델을 앱에 넣는 것도 계약 위반이 된다. "시험용"도 비영리 연구 목적의 내부 평가로만 허용된다고 보는 것이 안전하다. 또 "제3자 데이터와 결합 금지" 때문에 다른 데이터셋과 섞어 평가 세트를 만드는 것도 걸릴 수 있다.

### Gaps
- 카메라 장치(폰인지 웹캠인지), 정확한 각도·거리: 논문과 데이터 카드에서 확인 못함.
- Fit-300K 세부 클래스 목록에 무릎 모임·깊이 부족·상체 숙임이 들어 있는지: 확인 못함(데이터를 받아야 알 수 있음).
- 다운로드 승인 소요 시간, 개인 개발자 승인 여부: 확인 못함(Qualcomm 다운로드 페이지 본문을 읽지 못함). 라이선스상 개인도 동의만으로 가능해 보이나 확인 못함.
- 상업 이용 별도 라이선스 제공 여부: 확인 못함.

## 2. Fitness-AQA (Parmar, Gharat, Rhodin, ECCV 2022)

### Takeaway
헬스장 바벨 운동 3종(백스쿼트·오버헤드프레스·바벨로우)에 대해 전문 트레이너 2명이 붙인 **정해진 오류 종류 7개, 1회 반복 단위 이진 라벨**이 있는 실제 영상 데이터다. 오류 라벨 형식은 이상적이지만, 운동이 바벨 운동이고 촬영이 헬스장·각양각색 시점이라 앱 조건과 다르며, 비상업 전용이다.

### Cited Findings
- 운동: BackSquat, BarbellRow, OverheadPress(shoulder press) — [arXiv 2202.14019 (ECCV 2022) 4절](https://arxiv.org/pdf/2202.14019); [GitHub README](https://github.com/ParitoshParmar/Fitness-AQA)
- 오류 종류(논문 그림 2): BackSquat — 무릎 안쪽 모임(KIE, Knees Inward Error), 무릎 앞으로 나감(KFE, Knees Forward Error), 얕은 스쿼트(SS, Shallow Squat) / OverheadPress — 팔꿈치(Elbow) 오류, 무릎(Knees) 오류 / BarbellRow — 허리(Lumbar) 오류, 몸통 각도(TorsoAngle) 오류. 총 7종 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019); 7종이라는 숫자는 [Zenodo 기록 (2022-10-23)](https://zenodo.org/records/7310289)
- 오류별로 정적(이미지) 판정인지 여러 프레임(영상) 판정인지 구분. 얕은 스쿼트는 "정적 오류라서 이미지 모델이 적합"하다고 명시 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- 라벨 단위: 샘플은 "자동 처리로 1회 반복만 담도록" 잘림. 라벨은 오류 유무(정상 vs 오류) 이진이며 포즈 정보는 없음("labeled dataset contains only the exercise error as ground-truth annotation and no information related to human pose") — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- 규모(그림 2, PDF 추출 숫자): 정상:오류 비율 쌍 1486:774, 1686:574(합 2,260 영상 → KIE·KFE), 5900:590(합 6,490 이미지 → SS), 5408:1082(합 6,490), 1543:2068(합 3,611), 1387:236, 515:1108(합 1,623). 그 밖에 3,300 V, 4,000 V(라벨 없는 세트로 추정) — [arXiv 2202.14019 그림 2](https://arxiv.org/pdf/2202.14019) (PDF 텍스트 추출이 깨져 어느 숫자가 어느 오류인지 일부 대응은 불확실; 아래 Gaps 참조)
- 분할: 기본 학습/검증/시험 70%/15%/15% — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- 형식·출처: Instagram·YouTube 등 영상 공유 사이트의 실제 헬스장 영상(대본 없음). 라벨 있는 세트 + 자기지도 학습용 라벨 없는 세트 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- 촬영 조건: "다양한 방위각·경사각·거리"에서 자연 촬영, 바벨·랙·벤치 가림, 다양한 옷·배경·조명, 배경에 다른 사람 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- 사람 수: 명시 안 함. "수많은 고유 개인에게서 나왔을 것"이라고만 적음 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- 라벨링: 전문 헬스 트레이너 2명, 아주 미세한 오류부터 심한 오류까지 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- 라이선스: "This dataset shall only be used for non-commercial purposes." 세부 조건은 `fitness_aqa_dataset_license.pdf` — [GitHub README](https://github.com/ParitoshParmar/Fitness-AQA); Zenodo도 비상업·약관 동의 필요로 표시 — [Zenodo](https://zenodo.org/records/7310289)
- 받는 방법: Google Form(forms.gle/PbPTX1eVxGpa3QG88) 신청. 답이 없으면 스팸함 확인 또는 저자 연락. 승인 기간은 안내 없음 — [GitHub README](https://github.com/ParitoshParmar/Fitness-AQA)

### Inferences
- 오류 라벨 형식(반복 단위, 오류 종류별 이진)은 "오류 종류별 판정 모델" 시험에 그대로 맞는다. 특히 KIE(무릎 모임)·SS(깊이 부족)는 앱의 스쿼트 오류와 개념이 같다.
- 그러나 바벨 백스쿼트는 맨몸 스쿼트와 상체 자세·무게중심이 다르고, 시점이 제각각이라 45° 폰 촬영 조건 평가로는 시점 필터링이 필요하다. 런지·푸시업·플랭크는 없다.
- 원본이 SNS 영상이라 원 저작권 문제도 있어 상업 이용 여지는 더 작다.

### Gaps
- 라이선스 PDF 원문(개인 신청 가능 여부, 모델 결과물 사용 조건): 확인 못함.
- 승인 소요 기간, 개인 개발자 승인 사례: 확인 못함(공개 사례를 찾지 못함).
- 그림 2 숫자와 오류의 정확한 대응(특히 OverheadPress·BarbellRow 쪽 3,611/1,623/6,490): PDF 텍스트가 깨져 확인 못함. KIE·KFE=2,260 영상, SS=6,490 이미지는 합계가 맞아 신뢰도 높음.
- 영상 해상도·프레임 수, 관절 데이터 제공 여부(논문상 라벨에 포즈 없음): 배포 파일 구성은 확인 못함.

## 3. MyoMechanix / FLEX AQA

### Takeaway
MyoMechanix(arXiv 2608.26094, 2026-08-26)는 FLEX(arXiv 2506.03198)와 같은 38명·20동작·7,512샘플 규모의 다중 시점·근전도 데이터에 오류 종류·교정 피드백·점수를 붙인 체계로, 원래 FLEX GitHub 저장소가 지금 MyoMechanix 안내로 바뀌어 있다. 20동작이 **모두 바벨·덤벨 운동**이고 맨몸 운동이 없으며, 통제된 실내 공간 촬영·비상업 학술용이라 앱 조건과는 거리가 멀다.

### Cited Findings
**정체·관계**
- `github.com/haoyin116/flex` 주소가 현재 MyoMechanix 안내 페이지를 보여 줌: "멀티모달 숙련 동작 이해·코칭 생태계", 구성요소 Fitness Knowledge Graph(FKG), CUBIST, 하위 과제 MyoMechanix-AQA / -VideoQA / -Video2EMG. 코드는 "Coming Soon". 뉴스: 2026.08 arXiv 게시 — [GitHub haoyin116/flex](https://github.com/haoyin116/flex)
- MyoMechanix 논문: "7,500+ samples of 20 actions from 38 subjects", 다중 시점 RGB·3D 포즈·sEMG·생리 신호, 2026-08-26 v1. 저자 Hao Yin, Paritosh Parmar 외 — [arXiv 2608.26094](https://arxiv.org/abs/2608.26094)
- FLEX 논문 v4(2026-04-03): 7,512샘플, 40시간+, 38명, 20운동, 운동당 10회 반복 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- MyoMechanix 논문·프로젝트 페이지 본문에는 "FLEX"라는 이름이 나오지 않음 — [arXiv 2608.26094 HTML](https://arxiv.org/html/2608.26094v1); [프로젝트 페이지](https://haoyin116.github.io/MyoMechanix/)

**운동(FLEX v4 기준 20종)**
- 바벨 오버헤드프레스, 바벨 컬, 바벨 업라이트 로우, 덤벨 프런트 레이즈, 덤벨 컬, 덤벨 레터럴 레이즈, 벤트오버 덤벨 리버스 플라이, 플랫·인클라인·디클라인 바벨 벤치프레스, 플랫·인클라인 덤벨 벤치프레스, 덤벨 플라이, 시티드 덤벨 숄더프레스, 데드리프트, 스쿼트, 바벨 벤트오버 로우, T바 로우, 덤벨 벤트오버 로우, 덤벨 벤트오버 트라이셉스 익스텐션 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- MyoMechanix: 바벨 10종·덤벨 10종, "무게를 든(weight-loaded) 동작"에 집중. 런지·푸시업·플랭크 언급 없음 — [arXiv 2608.26094 HTML](https://arxiv.org/html/2608.26094v1); [프로젝트 페이지](https://haoyin116.github.io/MyoMechanix/)

**오류 라벨·형식**
- 각 동작을 준비·단축성(올리기)·신장성(내리기) 3단계로 나누고, 단계마다 핵심 단계(AK)·단계별 오류 종류(ET)·교정 피드백(FB)을 붙임 — [프로젝트 페이지](https://haoyin116.github.io/MyoMechanix/)
- 오류 예: 스탠스 너무 좁음, 그립 벌어짐(준비), 몸통 흔들림·팔꿈치 과신전(올리기), 바벨 너무 빨리 내림·척추 과도한 전방 굴곡(내리기), 무릎 안쪽 모임(QA 예시), 호흡 오류 — [arXiv 2608.26094 HTML](https://arxiv.org/html/2608.26094v1); FLEX v4는 "knee valgus", "back rounding"을 예로 듦 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- 오류 묶음별 감점 가중치: 관절 안전 9~10, 코어 안정 7~9, 기본 자세 6~7, 미세 조절 5, 호흡 2. 점수 S = [1 − ΣW_관찰 / ΣW_최대] × 100 — [프로젝트 페이지](https://haoyin116.github.io/MyoMechanix/)
- 라벨 단위: 반복 1회 = 샘플 1개(연속 영상에서 잘라냄), 샘플마다 오류 종류·핵심 단계·0~100 점수. 명시적 타임스탬프 설명은 확인 못함 — [arXiv 2608.26094 HTML](https://arxiv.org/html/2608.26094v1)
- 주석 통계: 평균 점수 68.15(20~100), 샘플당 약 192단어·10문장, 제안 8.41개. VideoQA 30,048쌍 — [프로젝트 페이지](https://haoyin116.github.io/MyoMechanix/)
- FLEX 주석자 16명, 1단계 주석 3명 + 2단계 검증 3명, 불일치 시 다수결 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)

**규모·촬영**
- 38명: 전문가 10, 중급 8, 초보 20. 인구 통계(나이·성별)는 미제공. FLEX v4는 여성 참가자 확장을 "올해 말까지" 예정한다고 적음 — [arXiv 2608.26094 HTML](https://arxiv.org/html/2608.26094v1); [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- 시점 5개: 5m×5m×2m 통제 공간 네 모서리에 Z CAM E2-M4 시네마 카메라 4대(4K 120FPS) + 주 시점에 OnePlus 7 스마트폰 1대(1080p 60FPS). 구체 각도는 미기재 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4); [arXiv 2608.26094 HTML](https://arxiv.org/html/2608.26094v1)
- 모달리티: RGB, 3D 포즈, 16채널 sEMG(2kHz), 심박·호흡 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- 분할: Vanilla / Cross-Subject / Cross-View / Mix-View, 각 60:20:20 — [arXiv 2608.26094 HTML](https://arxiv.org/html/2608.26094v1)

**라이선스·승인**
- 공개 다운로드 불가. 비상업 학술·연구 목적만, 상업 이용은 저자 서면 허가 필요. 재배포·계정 공유·참가자 재식별 금지, 신청 목적과 일치하게 사용, 논문 인용 의무, 오용 시 접근 취소 — [GitHub haoyin116/flex](https://github.com/haoyin116/flex)
- 신청: Google Form(forms.gle/DPm2V1KZyFZ3dQDP6)에 **소속 기관**과 사용 목적을 적고 약관 동의 → 검토 후 승인자에게 접근 안내. 검토 기간 안내 없음 — [GitHub haoyin116/flex](https://github.com/haoyin116/flex)
- 프로젝트 페이지 하단 라이선스 표기 CC BY-NC 4.0(페이지 자체의 표기로 보임), 논문 상태 "Under Review" — [프로젝트 페이지](https://haoyin116.github.io/MyoMechanix/)
- FLEX v4: 데이터 접근은 비상업 학술 연구로 한정된 라이선스 계약 서명 필요 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)

### Inferences
- 같은 38명·7,512샘플이므로 MyoMechanix는 FLEX 원자료에 지식 그래프·오류 체계·피드백을 확장한 후속판으로 보인다(이름 연결은 저장소 주소 변경으로만 확인됨, 논문 본문에는 명시 없음).
- 단계별 정해진 오류 종류 + 반복 단위 라벨이라 형식은 시험용으로 좋다. 그러나 맨몸 운동이 없고, 스쿼트도 바벨이며, 통제 실내·고정 카메라라 앱 조건과 가장 멀다. 스마트폰 시점이 1개 있으나 각도는 미확인.
- 신청서가 "소속 기관"을 요구해 개인 개발자는 승인이 어려울 수 있다(메모리상 FLEX AQA 신청은 승인 대기 중).

### Gaps
- MyoMechanix의 20동작 목록이 FLEX와 같은지 명시: 확인 못함(규모가 같아 같을 것으로 추정).
- 동작별 전체 오류 종류 목록, 배포 파일 형식: 확인 못함(논문 HTML 앞부분만 읽음, 데이터 미공개).
- 스마트폰 시점의 각도(정면/대각): 확인 못함.
- 승인 소요 기간, 개인 승인 사례: 확인 못함.

## 4. 공통 — 앱 조건(폰·약 45° 대각·집·맨몸)과의 유사도

### Takeaway
앱 조건 유사도는 QEVD > Fitness-AQA ≈ MyoMechanix 순이다. 그러나 세 데이터셋 모두 비상업 연구 전용이라 상업 앱 학습·배포에는 못 쓰며, 시험용이라도 비영리 내부 연구 평가로만 쓸 수 있다. 오류 라벨 형식은 반대로 Fitness-AQA·MyoMechanix가 낫고 QEVD가 가장 불리하다.

### Cited Findings
- QEVD: 맨몸 운동(스쿼트·런지·푸시업·플랭크 변형), 1인, 카메라 정면 응시, 크라우드 작업자 자기 환경 촬영(Fit-300K), 640×360 — [arXiv 2407.08101v2](https://arxiv.org/html/2407.08101v2); [Voxel51](https://docs.voxel51.com/dataset_zoo/datasets_hf/qualcomm_exercise_video_dataset_benchmark.html)
- Fitness-AQA: 헬스장 바벨 운동, SNS 영상, 시점·거리 제각각, 기구 가림 — [arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- MyoMechanix/FLEX: 바벨·덤벨 20종, 5m×5m 통제 공간, 시네마 카메라 4 + 폰 1 — [arXiv 2506.03198v4](https://arxiv.org/html/2506.03198v4)
- 라이선스: QEVD 비영리 연구 전용·모델 결과물 상업 이용도 금지 — [Qualcomm 라이선스 PDF](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf); Fitness-AQA 비상업 — [GitHub](https://github.com/ParitoshParmar/Fitness-AQA); MyoMechanix 비상업 학술, 상업은 서면 허가 — [GitHub](https://github.com/haoyin116/flex)

### Inferences
| 항목 | QEVD | Fitness-AQA | MyoMechanix/FLEX |
|---|---|---|---|
| 맨몸 스쿼트·런지·푸시업·플랭크 | 있음(플랭크는 변형 위주) | 없음(바벨 백스쿼트만 관련) | 없음(바벨 스쿼트만 관련) |
| 환경 | 집/실내, 1인 | 헬스장 | 통제 실내 |
| 시점 | 정면 | 제각각(필터링 필요) | 고정 5시점(폰 1, 각도 미확인) |
| 오류 라벨 | 자유 문장 + Fit-300K 세부 클래스 | 정해진 7종, 반복 단위 이진 | 단계별 정해진 오류 종류 + 점수 + 피드백, 반복 단위 |
| 타임스탬프 | Coach에 있음 | 없음(1회 반복 클립) | 확인 못함 |
| 상업 이용 | 불가(모델까지 금지) | 불가 | 서면 허가 시 가능성 |
| 받는 방법 | 웹 등록·동의 후 다운로드 | Google Form | Google Form(소속 기관 필요) |

- 스쿼트 오류(무릎 모임·깊이 부족)만 놓고 보면 Fitness-AQA의 KIE·SS가 라벨이 가장 깔끔한 외부 시험 자료다. 다만 바벨·헬스장 영상이라 맨몸 앱 성능을 그대로 대변하지 않는다.
- 상업 출시를 고려하면 세 데이터셋 모두 "공개 연구 비교용 내부 평가"에 그치고, 배포 모델에는 직접 수집한 데이터가 필요하다. MyoMechanix만 상업 서면 허가 경로가 명시돼 있다.

### Gaps
- 세 데이터셋 중 45° 대각 시점 샘플이 얼마나 있는지: 모두 확인 못함.
- 비영리 연구 목적의 "시험용 평가"가 상업 앱 개발 과정에서 허용되는지에 대한 법적 해석: 확인 못함(법률 검토 필요).
