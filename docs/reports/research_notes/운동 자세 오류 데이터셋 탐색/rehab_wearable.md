# 재활·물리치료 / 웨어러블(IMU) 운동 자세 정오(正誤) 라벨 데이터셋

> 조사일: 2026-11-25. 제외 대상(EC3D, Zenodo 18859797, Fitness-AQA, MyoMechanix/FLEX, QEVD, InfiniteRep)은 다루지 않음.
> 라이선스는 1차 페이지에서 확인된 것만 적고, 확인 못 한 것은 "명시 없음(unclear)" 또는 "미확인"으로 표기.

## 1. 데이터셋별 기록 (스쿼트·런지·sit-to-stand 포함 여부, 라벨, 형식, 규모, 라이선스, 접근)

### Takeaway
스마트폰 2D 키포인트 자세 분류기에 바로 쓸 만한 1순위는 **FMS Azure Kinect 데이터셋(딥스쿼트·인라인 런지 포함, 전문가 0~3점, 2D 픽셀 좌표까지 포함, CC0)** 이다. 그다음은 **REHAB24-6(스쿼트·런지, 반복별 정/오 라벨, 2D 투영 좌표 포함, 단 CC BY-NC 4.0 → 상업 불가)**, **UI-PRMD(딥스쿼트·인라인/사이드 런지·sit-to-stand, 정/오, Vicon+Kinect, 단 공식 페이지 현재 404)**, **IntelliRehabDS(CC BY 4.0, 정/오 라벨, 하지만 스쿼트 없음으로 보임)** 순이다.

### Cited Findings

#### (A) FMS 데이터셋 — "Functional movement screen dataset collected with two Azure Kinect depth sensors" (Xing et al., Scientific Data, 2022) ★가장 관련 높음
- 논문: Scientific Data 2022, DOI 10.1038/s41597-022-01188-7 — [Nature](https://www.nature.com/articles/s41597-022-01188-7) / [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8956653/)
- 데이터: Figshare+ 컬렉션 DOI 10.25452/figshare.plus.c.5774969 — [Figshare+ collection](https://plus.figshare.com/collections/Datasets_supporting_Functional_movement_screen_dataset_collected_with_two_Azure_Kinect_depth_sensors_/5774969)
- 동작: deep squat, hurdle step, in-line lunge, shoulder mobility, active straight raise, trunk stability push-up, rotary stability (FMS 7종) — [Figshare API: Skeleton data 항목](https://api.figshare.com/v2/articles/18144266)
- 라벨: "각 episode를 하나의 record로 저장, FMS 전문가 3명이 0~3점으로 annotate" (원문: "annotated from 0 to 3 by three FMS experts") — [Figshare API](https://api.figshare.com/v2/articles/18144266)
- 형식: 32관절의 3D 궤적, quaternion, **2D 픽셀 궤적**("three-dimensional trajectories, quaternions, and 2D pixel trajectories of 32 joints") + RGB/깊이 이미지 — [Figshare API](https://api.figshare.com/v2/articles/18144266)
- 카메라: 동기화된 Azure Kinect 2대, 피험자 **정면과 측면** — [Figshare API](https://api.figshare.com/v2/articles/18144266); 센서 높이 96 cm, 추가 컬러 카메라도 사용(검색 요약 기준) — [Nature](https://www.nature.com/articles/s41597-022-01188-7)
- 규모: 45명(18~59세), 1,812 recordings, 3,624 episodes, 전체 약 158 GB (논문 요약에 190 GB라는 수치도 등장 — 출처 간 불일치) — [Figshare API](https://api.figshare.com/v2/articles/18144266); [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8956653/)
- 스켈레톤 파일만 받으면: `Skeleton data.rar` 약 995 MB — [Figshare API](https://api.figshare.com/v2/articles/18144266)
- 라이선스: **CC0 1.0 (Public Domain Dedication)** → 상업 이용: **yes** (스켈레톤 항목 기준. 컬러/깊이 이미지 항목은 개별 확인 필요) — [Figshare API](https://api.figshare.com/v2/articles/18144266)
- 접근: Figshare+ **즉시 다운로드**(로그인 불필요로 보이나 웹 페이지 직접 확인은 403으로 실패, API로 확인)

#### (A-2) 참고: "Three-Dimensional Motion Capture Data of a Movement Screen from 183 Athletes" (Scientific Data, 2023)
- 존재 확인만 함(마커 기반 모캡 무브먼트 스크린, 183명) — [Nature](https://www.nature.com/articles/s41597-023-02082-6). 동작 목록·점수 유무·라이선스는 페이지 접근 실패로 **미확인**.

#### (B) UI-PRMD — University of Idaho Physical Rehabilitation Movements Data Set (Vakanski et al., Data, 2018)
- 논문: Data 2018, 3(1), 2 — [MDPI](https://www.mdpi.com/2306-5729/3/1/2); [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5773117/)
- 동작 10종: E1 Deep squat, E2 Hurdle step, E3 Inline lunge, E4 Side lunge, E5 Sit to stand, E6 Standing active straight leg raise, E7 Standing shoulder abduction, E8 Standing shoulder extension, E9 Standing shoulder internal–external rotation, E10 Standing shoulder scaption — [Liao, Vakanski, Xian 2019, arXiv 1901.10435 Table I](https://arxiv.org/pdf/1901.10435)
- 라벨: 정상(correct) / 비정상(incorrect, 근골격 제약 환자 흉내) 이분. 파일명 끝 `_inc` — [검색 요약/UI-PRMD 사이트](https://webpages.uidaho.edu/ui-prmd/)
- 규모: 건강인 10명 × 운동당 10회 반복(정/오 각각) — [arXiv 1901.10435](https://arxiv.org/pdf/1901.10435)
- 형식: Vicon 광학 모캡(39관절 위치·방향각, 117차원 각도 시퀀스) + Kinect(22관절 위치·방향각) — [arXiv 1901.10435](https://arxiv.org/pdf/1901.10435); [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5773117/)
- 라이선스: **Open Data Commons PDDL v1.0** 이라고 검색 요약에 나옴(작성자 사이트·논문 기재로 요약됨) — [검색 결과: UI-PRMD 사이트](https://webpages.uidaho.edu/ui-prmd/). **단, 1차 페이지 직접 확인 실패**: 2026-11-25 현재 `webpages.uidaho.edu/ui-prmd/` 가 `uidaho.edu/404.htm` 으로 301 리다이렉트됨. MDPI 페이지는 403. → 상업 이용: PDDL이 맞다면 yes, **현재로선 1차 확인 불가(unclear)**
- 접근: 원래 대학 페이지 즉시 다운로드였으나 **현재 공식 링크 깨짐**. 미러는 찾지 못함.

#### (C) REHAB24-6 (Černek, Sedmidubský, Budíková, SISAP 2024)
- 데이터: [Zenodo 13305826](https://zenodo.org/records/13305826) (2024-08-28, v1); 논문 DOI 10.1007/978-3-031-75823-2_2 — [MUNI](https://is.muni.cz/publication/2505537/en/Pose-Estimation-Analysis-and-Fine-Tuning-on-the-REHAB24-6-Rehabilitation-Dataset/Cernek-Sedmidubsky-Budikova)
- 동작 6종: Arm abduction, Arm VW, Push-ups(테이블 짚고), Leg abduction, **Leg lunge**, **Squats** — [Zenodo](https://zenodo.org/records/13305826)
- 라벨: 반복별 시간 분할(시작/끝 프레임) + **이진 정/오(correctness)**, 운동 방향, 조명 조건. 물리치료사 지도하에 피험자당 최소 정 5회 + 오 5회 — [Zenodo](https://zenodo.org/records/13305826)
- 형식: OptiTrack(16대) 41마커 → 26관절 3D, **3D를 단순 핀홀 모델로 투영한 2D 관절 좌표(2d_joints)**, 마커 2D/3D, RGB 영상 — [Zenodo](https://zenodo.org/records/13305826)
- 카메라: 방 모서리 RGB 2대(30 FPS). 한 카메라를 보면 다른 카메라엔 측면, 두 카메라 사이 벽을 보면 양쪽 모두 **반측면(half-profile, 대략 45°)** — [Zenodo](https://zenodo.org/records/13305826)
- 규모: 10명, 65 recordings, 184,825 프레임, 1,072 반복; 총 5.7 GB(2d_joints 693 MB) — [Zenodo](https://zenodo.org/records/13305826)
- 라이선스: **CC BY-NC 4.0** + "academic or non-profit organization noncomercial research use only", 상업 목적은 info@visioncraft.ai 문의 → 상업 이용: **no** — [Zenodo](https://zenodo.org/records/13305826)
- 접근: Zenodo Open, **즉시 다운로드**

#### (D) KIMORE (Capecci et al., IEEE TNSRE, 2019)
- 논문 DOI 10.1109/TNSRE.2019.2923060; 데이터 페이지 — [UNIVPM VRAI](https://vrai.dii.univpm.it/node/204704)
- 동작 5종(요통 재활): arm lifting, lateral trunk tilt, trunk rotation, pelvis rotation, **squatting** — [검색 요약](https://www.pubmed.gov/31217121/)
- 대상: 건강인 44명 + 운동기능장애 환자 34명(요통·파킨슨·뇌졸중), Kinect v2 — [arXiv 1901.10435](https://arxiv.org/pdf/1901.10435)
- 라벨: 임상의 점수 [0, 50] 범위, **같은 피험자의 모든 반복에 동일 점수**(반복별 라벨 아님) — [arXiv 1901.10435](https://arxiv.org/pdf/1901.10435)
- 라이선스: "free dataset"이라는 표현만 확인, 명시적 라이선스 **명시 없음(unclear)** — [검색 요약](https://vrai.dii.univpm.it/node/204704)
- 접근: 대학 페이지 다운로드(4개 하위 폴더 분할 다운로드 안내). 2026-11-25 직접 접속 시 연결 거부(ECONNREFUSED) — [UNIVPM](https://vrai.dii.univpm.it/node/204704)

#### (E) IntelliRehabDS (IRDS) (Miron et al., Data, 2021)
- 데이터: [Zenodo 4610859 (v2.0.1)](https://zenodo.org/records/4610859); 구버전 v1.0.0은 Restricted
- 대상: 환자 15명 + 건강인 14명, 일부 의자/휠체어 착석, 일부 서서 — [Zenodo](https://zenodo.org/records/4610859)
- 라벨: CorrectLabel 1=correct, 2=incorrect, 어노테이터 2명 독립 라벨링; 제스처 라벨 0~8(9종으로 추정) — [Zenodo](https://zenodo.org/records/4610859)
- 형식: Kinect 3D 스켈레톤(SkeletonData.zip 199 MB) + 깊이 이미지(총 41.4 GB) — [Zenodo](https://zenodo.org/records/4610859); Microsoft Kinect One(=Kinect v2), 30 fps, 프레임마다 25관절 3D 좌표 + 깊이맵, 9개 제스처(이름은 논문 Table 1) — [MDPI Data 6(5) 46](https://mdpi.com/2306-5729/6/5/46)
- 스쿼트/런지 포함 여부: Zenodo 페이지에 동작 이름 없음 → **미확인**(상지 위주 재활 동작으로 알려져 있으나 이번에 1차 확인 못 함)
- 라이선스: **CC BY 4.0** → 상업 이용: **yes**(출처 표기) — [Zenodo](https://zenodo.org/records/4610859)
- 접근: **즉시 다운로드**

#### (F) UCO Physical Rehabilitation (Aguilar-Ortega et al., Sensors, 2023)
- [Sensors 23(21) 8862](https://mdpi.com/1424-8220/23/21/8862); [GitHub AVAuco/ucophyrehab](https://github.com/AVAuco/ucophyrehab)
- 동작 16종(좌/우): 앉아서/누워서 무릎 굽힘·다리 들기, 어깨 굴곡·회전 등. **스쿼트·런지 없음**, 정/오 라벨 언급 없음 — [GitHub](https://github.com/AVAuco/ucophyrehab)
- 형식: RGB 5대(다른 각도·높이) + OptiTrack 3D → 2D 투영 좌표 — [GitHub](https://github.com/AVAuco/ucophyrehab)
- 규모: 건강인 27명 — [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10648737/)
- 라이선스: **명시 없음(unclear)**. 접근: inforeha@uco.es 로 **이메일 요청** — [GitHub](https://github.com/AVAuco/ucophyrehab)

#### (G) MM-Fit (Strömbäck et al., IMWUT 2020)
- [mmfit.github.io](https://mmfit.github.io); 영상 [Zenodo 7672767](https://zenodo.org/records/7672767)
- 동작 10종: **squats**, push-ups, shoulder press, **lunges**, rows, sit-ups, tricep extension, bicep curls, lateral raise, jumping jacks — [mmfit.github.io](https://mmfit.github.io)
- 형식: Orbbec Astra Pro RGB-D + 2D/3D 포즈 추정치, 스마트워치·이어버드·스마트폰 IMU — [mmfit.github.io](https://mmfit.github.io)
- 라벨: **정/오 자세 라벨 없음**(운동 종류·반복 인식용) — [mmfit.github.io](https://mmfit.github.io) (페이지에 언급 없음)
- 라이선스: 페이지엔 "Copyright © 2020"만 있음 → **명시 없음(unclear)** — [mmfit.github.io](https://mmfit.github.io)
- 접근: S3 zip **즉시 다운로드**

#### (H) IMU/웨어러블 계열
- **KneE-PAD** (Scientific Data 2025, DOI 10.1038/s41597-025-04963-4): 무릎 질환 환자 31명, IMU+sEMG 8채널, squat·seated knee extension·gait; 물리치료사 정의 정 1 + 오 2 변형(스쿼트 오류: 건강한 다리로 체중 이동, 환측 다리 앞으로) — [PMC11992047](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11992047/); [arXiv 2607.01838](https://arxiv.org/pdf/2607.01838). 라이선스·저장소 **미확인**.
- **PHYTMO** (Scientific Data 2022): 30명(20~70세), 운동 6종 + 보행 3종, 관성센서 4개 + 광학 레퍼런스, CSV 3.7 GB, **CC BY 4.0**, 즉시 다운로드 — [Zenodo 6319979](https://zenodo.org/records/6319979). 동작명·정/오 라벨은 Zenodo 페이지에 없음(**미확인**).
- **GAITEX** (arXiv 2025): 건강인 19명, Xsens IMU 9개 + Qualisys 33마커; 정/오 라벨은 resisted dorsiflexion·resisted gait simulation뿐(스쿼트 없음). 데이터 Zenodo 10.5281/zenodo.15729055, 데이터 라이선스 **미확인** — [arXiv](https://arxiv.org/html/2507.21069v2)
- **Multimodal EMG+IMU 운동 품질 데이터셋**(Mendeley kbb46m8j9k): 건강인 20명, 좁은 공간 전신운동 30분 프로토콜, 물리치료사 품질 주석, Xsens IMU 4개, **CC BY 4.0**. 동작명·라벨 형태 미확인 — [Mendeley](https://data.mendeley.com/datasets/kbb46m8j9k)
- **RecGym** (Bian et al., 2025): 10명, 손목·주머니·종아리 IMU+체정전용량, 11종 운동+Null, **CC BY 4.0**, UCI 즉시 다운로드. 운동 인식용이며 정/오 라벨 없음 — [UCI](https://archive.ics.uci.edu/dataset/1128/recgym:+gym+workouts+recognition+dataset+with+imu+and+capac)
- 17센서 IMU squat/RDL 정·오 데이터(건강인 15명), 단일 IMU 스쿼트 7가지 편차(UCD 2015, 22명) — 공개 여부 미확인 — [검색 결과 UCD](https://researchrepository.ucd.ie/handle/10197/8673)

### Inferences
- 스쿼트 계열 반복별/에피소드별 품질 라벨 + 상업 가능 라이선스를 모두 만족하는 것은 이번 조사 범위에서 **FMS Azure Kinect(CC0)** 가 사실상 유일하다. 다만 FMS는 맨몸 딥스쿼트(양손 막대 머리 위)라 일반 스쿼트와 자세가 다르다는 점은 감안해야 한다(FMS 프로토콜 일반 지식, 이번에 출처 미확인).
- REHAB24-6은 품질은 좋지만 CC BY-NC라 상업 배포 모델 학습용으로는 쓸 수 없고 연구·검증용으로만 적합.
- KIMORE는 피험자 단위 점수라 반복별 정/오 분류기 라벨로는 약하다.

### Gaps
- UI-PRMD 라이선스(PDDL)를 1차 페이지에서 직접 확인하지 못함(공식 페이지 404, MDPI 403). 미러도 못 찾음.
- KIMORE의 명시적 라이선스, 현재 다운로드 가능 여부(서버 연결 거부).
- IntelliRehabDS 9개 동작 이름(스쿼트 포함 여부).
- MM-Fit, UCO, KneE-PAD, GAITEX 데이터 라이선스.
- Toronto Rehab(TRSP/Toronto Rehab Stroke Pose), PhysioNet 내 재활 운동 정/오 데이터셋, MyoGym은 이번 도구 호출 한도 내에서 검증하지 못함. PhysioNet 검색에서는 정/오 라벨이 붙은 스쿼트 데이터셋을 찾지 못함.
- FMS 데이터셋 컬러/깊이 이미지 항목의 라이선스(스켈레톤 항목만 CC0 확인).

## 2. 즉시 다운로드 가능 여부와 라이선스 요약

### Takeaway
즉시 다운로드 + 상업 가능(CC0/CC BY): FMS Azure Kinect(CC0), IntelliRehabDS(CC BY 4.0), PHYTMO(CC BY 4.0), RecGym(CC BY 4.0), Mendeley EMG+IMU(CC BY 4.0). 즉시 다운로드지만 상업 불가: REHAB24-6(CC BY-NC 4.0). 라이선스 불명: KIMORE, MM-Fit, UCO(요청제), UI-PRMD(링크 깨짐).

### Cited Findings
| 데이터셋 | 스쿼트/런지/STS | 라벨 | 형식 | 라이선스 | 상업 | 접근 |
|---|---|---|---|---|---|---|
| FMS Azure Kinect (2022) | 딥스쿼트, 인라인 런지, 허들스텝 | 전문가 3명 0~3점 | Azure Kinect 32관절 3D+2D픽셀, RGB-D, 정면+측면 | CC0 1.0 ([Figshare](https://api.figshare.com/v2/articles/18144266)) | yes | 즉시 |
| REHAB24-6 (2024) | 스쿼트, 런지 | 반복별 정/오 | 모캡 26관절 3D + 2D 투영, RGB 2대 | CC BY-NC 4.0 ([Zenodo](https://zenodo.org/records/13305826)) | no | 즉시 |
| UI-PRMD (2018) | 딥스쿼트, 인라인·사이드 런지, sit-to-stand | 정/오 | Vicon 39관절, Kinect 22관절 | PDDL(검색 요약, 1차 미확인) | unclear | 공식 링크 404 |
| KIMORE (2019) | 스쿼트 | 피험자별 임상점수 0~50 | Kinect v2 | 명시 없음 | unclear | 대학 페이지(접속 실패) |
| IntelliRehabDS (2021) | 미확인 | 정/오(1/2) | Kinect 3D + 깊이 | CC BY 4.0 ([Zenodo](https://zenodo.org/records/4610859)) | yes | 즉시 |
| UCO PhyRehab (2023) | 없음 | 없음 | RGB 5대 + 3D/2D | 명시 없음 | unclear | 이메일 요청 ([GitHub](https://github.com/AVAuco/ucophyrehab)) |
| MM-Fit (2020) | 스쿼트, 런지 | 정/오 없음 | RGB-D 2D/3D 포즈 + IMU | 명시 없음 ([site](https://mmfit.github.io)) | unclear | 즉시 |
| PHYTMO (2022) | 미확인 | 미확인 | IMU 4 + 광학 | CC BY 4.0 ([Zenodo](https://zenodo.org/records/6319979)) | yes | 즉시 |
| RecGym (2025) | 운동 인식 | 정/오 없음 | IMU+정전용량 | CC BY 4.0 ([UCI](https://archive.ics.uci.edu/dataset/1128/recgym:+gym+workouts+recognition+dataset+with+imu+and+capac)) | yes | 즉시 |
| KneE-PAD (2025) | 스쿼트 | 정 1 + 오 2 변형 | IMU+sEMG | 미확인 | unclear | 미확인 ([PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11992047/)) |

### Inferences
- 상업 출시를 염두에 두면 학습용 배포 데이터로는 FMS(CC0)·IRDS(CC BY)가 안전하고, REHAB24-6은 내부 평가용으로만 쓰는 것이 맞다.

### Gaps
- Figshare+ 웹 페이지가 403이라 컬렉션 전체 라이선스는 API의 스켈레톤 항목으로만 확인.

## 3. 3D 스켈레톤 → 45° 2D 투영으로 폰 모델 증강이 가능한가

### Takeaway
가능하며, 실제로 REHAB24-6과 UCO가 3D 모캡을 핀홀 모델로 2D 투영해 2D 좌표를 제공하고 있다. FMS 데이터셋은 아예 Kinect의 2D 픽셀 좌표를 정면·측면 두 시점으로 제공한다. 다만 관절 정의(Azure Kinect 32 / Kinect v2 25 / Kinect 22 / Vicon 39 / 모캡 26)를 폰 포즈 추정기의 관절 집합으로 매핑해야 한다.

### Cited Findings
- REHAB24-6: 3D 관절을 "simplified pinhole model"로 픽셀 좌표에 투영한 2D 관절 제공, 반측면 시점 영상 포함 — [Zenodo](https://zenodo.org/records/13305826)
- UCO: 관절 IR 마커 3D 정답에서 투영으로 2D 점을 얻음; 저자들은 선택한 시점에서 2D 포즈 추정기로 관절각 추정이 충분하며 정면이 가장 편리하다고 결론 — [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10648737/)
- FMS: 32관절 3D 궤적 + quaternion + 2D 픽셀 궤적, 정면·측면 Azure Kinect — [Figshare API](https://api.figshare.com/v2/articles/18144266)
- UI-PRMD: Vicon 39관절 / Kinect 22관절(위치+방향각) — [arXiv 1901.10435](https://arxiv.org/pdf/1901.10435); KIMORE는 Kinect v2 — [arXiv 1901.10435](https://arxiv.org/pdf/1901.10435)
- Kinect v2는 정확도가 Vicon보다 낮아 점수 예측 편차가 더 컸다는 보고 — [arXiv 1901.10435](https://arxiv.org/pdf/1901.10435)

### Inferences
- 3D 좌표를 수직축 기준 45° 회전 → 카메라 높이(폰 거치 높이 근사) 설정 → 핀홀 투영 → 폰 모델 관절(COCO-17/MediaPipe 33)과 공통 관절(어깨·엉덩이·무릎·발목·팔꿈치·손목)만 남기는 방식이면 증강이 가능하다고 본다.
- 주의: Kinect/모캡 "엉덩이 관절"은 해부학적 고관절 중심이고, 폰 2D 추정기의 hip 키포인트는 정의가 달라 무릎 각도·깊이 기준값이 체계적으로 어긋날 수 있다. 투영 데이터로 학습한 뒤 실제 폰 영상으로 보정(파인튜닝)하는 것이 필요할 것.
- Kinect 자체 스켈레톤은 측면/가림 상황에서 노이즈가 커서, 측면 카메라 데이터나 투영 후 노이즈 증강을 고려해야 함.

### Gaps
- Azure Kinect 32관절 ↔ MediaPipe/COCO 관절 매핑의 정량적 오차를 다룬 1차 자료는 이번에 찾지 않음.
- 투영 증강이 실제 폰 2D 분류 정확도를 얼마나 올리는지에 대한 근거는 찾지 못함.
