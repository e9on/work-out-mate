# 스쿼트·런지 오류 종류 라벨 공개 데이터셋 — 새 후보 조사 (2026-11 기준)

조사 범위: 사용자가 이미 아는 목록(EC3D, Zenodo 18859797, Fitness-AQA, FLEX, QEVD, REHAB24-6, FMS Azure Kinect, MV7-FIT, AttentiveSkel-3D, Squat Exercise Pose Dataset, Zenodo 17558630, VHM_data, OPPO2026, IntelliRehabDS, InfiniteRep, PhysioVision, MyDeadlift, Mohamad)은 뺐다. 다운로드는 하지 않았고, 페이지·논문 확인만 했다. 검색·열람은 약 15회로 제한했다.

## 1. 2020~2026 논문 중 데이터를 공개한 새 데이터셋

### Takeaway
진짜 "새로" 쓸 만한 것은 두 개다. **REHAB26-ViewAngles**(스쿼트 오류 종류 코드가 반복 단위로 붙음, Zenodo 즉시 공개, CC BY-NC)와 **ALEX-GYM-1**(스쿼트+런지, 45명, 반복/영상 단위 기준별 0/1 라벨, GitHub+Google Drive)이다. 둘 다 상업 이용은 바로 할 수 없다(NC이거나 라이선스 없음).

### Cited Findings

**A. REHAB26-ViewAngles (2026, arXiv 2609.35726 / Zenodo 23018128) — 가장 유력**
- 링크: 논문 https://arxiv.org/abs/2609.35726 , 데이터 https://doi.org/10.5281/zenodo.23018128 — Zenodo 페이지가 살아 있고 공개(Open) 상태임을 확인 — [Zenodo](https://zenodo.org/records/23018128)
- 운동: 팔 벌리기(Ex1), 스쿼트(Ex6), 어깨 신전(Ex7). 런지는 없음. 운동 번호는 REHAB24-6과 같음(같은 연구진의 후속 데이터) — [Zenodo](https://zenodo.org/records/23018128)
- 스쿼트 오류 종류(논문 Table 1): 상체 옆으로 기울어짐(F6), 무릎이 안으로 모임(F9, F10 — 좌/우로 보임), 무릎이 발끝을 넘음(F11, F12), 뒤꿈치 들림(F13, F14), 깊이 부족(F15). 본문은 "운동마다 오류 5개"라 쓰지만 표에는 더 많아 논문 안에서 서로 맞지 않음 — [arXiv HTML](https://arxiv.org/html/2609.35726)
- 라벨 단위: 반복 단위. 1,665개 반복(정상 832, 오류 833)에 시작·끝 프레임, 정오 라벨, 오류 반복에는 오류 종류 코드(Error_types.csv), 사람 방향(0~90°, 10° 간격 + 45°) — [Zenodo](https://zenodo.org/records/23018128). 논문은 1,650개라고 적어 숫자가 조금 다름 — [arXiv HTML](https://arxiv.org/html/2609.35726)
- 형식: RGB MP4 영상(videos.zip 8.4GB), MediaPipe 33관절 2D/3D (frames, 33, 4) numpy(686MB), 전체 9.1GB — [Zenodo](https://zenodo.org/records/23018128)
- 사람 수·규모: 5명(남 2, 여 3, 체형·체력 다양), 약 6시간·약 65만 프레임 — [arXiv HTML](https://arxiv.org/html/2609.35726)
- 촬영 시점: iPhone 16e 3대 동기화(카메라 0°, 45°, 90°) + 사람이 몸 방향을 바꿔 29개 시점 — 폰 촬영임 — [Zenodo](https://zenodo.org/records/23018128), [arXiv HTML](https://arxiv.org/html/2609.35726)
- 오류: 연기(정해진 오류를 일부러 수행), 물리치료사가 라벨링 — [arXiv HTML](https://arxiv.org/html/2609.35726)
- 라이선스: CC BY-NC 4.0, 상업 이용은 저자에게 문의 필요 — [Zenodo](https://zenodo.org/records/23018128)
- 받는 법: 즉시(로그인 없음) — [Zenodo](https://zenodo.org/records/23018128)

**B. ALEX-GYM-1 (2025, SciTePress) — 런지까지 있는 유일한 새 후보**
- 링크: 논문 https://www.scitepress.org/PublishedPapers/2025/136694 , 저장소 https://github.com/AhmedYasserrr/ALEX-GYM-1 (공개, 커밋 13개, 살아 있음) — [GitHub](https://github.com/AhmedYasserrr/ALEX-GYM-1)
- 운동: 스쿼트 295개 영상, 런지 106개, 한 다리 루마니안 데드리프트 269개, 총 670개 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 오류 "종류"가 아니라 기준별 충족 여부(0/1, 다중 라벨):
  - 스쿼트 6개: 발바닥 붙임(=뒤꿈치 들림 반대), 엉덩이·무릎 동시 굽힘, 엉덩이 뒤로 빼기, 허리 중립(=허리 굽음 반대), 엉덩이가 무릎보다 아래(=깊이), 발 30° 벌림
  - 런지 7개: 발뒤꿈치 어깨너비, 시선 앞, 무릎 90°, 자연스러운 팔, 발 정렬, 등 곧게, 뒷무릎 위치
  - 무릎 모임(valgus) 기준은 없음 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 라벨 단위: 영상별 Excel에 반복 번호와 함께 저장. 반복 단위인지 영상 단위인지 논문이 분명히 말하지 않음 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 형식: 30fps, 3~8초 영상을 .jpg 프레임으로 저장, 라벨은 Excel, MediaPipe 33관절 3D 랜드마크(시점별 JSON) — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html), [GitHub](https://github.com/AhmedYasserrr/ALEX-GYM-1)
- 사람 수: 45명(남 33, 여 12; 어린이 4, 10대 7, 20~35세 31, 36~54세 3) — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 촬영 시점: 정면 + 측면 2대 동기화 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 오류가 실제인지 연기인지: 확인 못함 — [논문 PDF](https://www.scitepress.org/publishedPapers/2025/136694/pdf/index.html)
- 라이선스: 저장소·논문 모두 표시 없음 → 상업 이용 불가로 보는 게 안전 — [GitHub](https://github.com/AhmedYasserrr/ALEX-GYM-1)
- 받는 법: 가공 데이터·가중치는 Google Drive 링크. 원본 영상의 출처는 저장소에 적혀 있지 않음 — [GitHub](https://github.com/AhmedYasserrr/ALEX-GYM-1)

**C. 오류 라벨은 있으나 공개 데이터가 1명뿐인 것**
- Waseda Squat dataset (Ogata 외, CVPRW 2019 "Temporal distance matrices for squat classification"): 무릎 안으로 모임(KIE), 등 둥글게/오목하게, 얕은 스쿼트, 무릎 앞으로(KFE) 등 오류 종류 라벨. 공개분은 1명분뿐이라고 함. 2020년 이전 — [typeset 사본](https://typeset.io/pdf/temporal-distance-matrices-for-squat-classification-4r5fzx9cca.pdf), [검색 요약 출처 arXiv 2202.14019](https://arxiv.org/pdf/2202.14019)
- EJUST-SQUAT-21 (2022, "Analysis of the Squat Exercise from Visual Data"): 오류 종류별 스쿼트 영상, 하지만 1명이 오류를 하나씩 연기 — [SciTePress](https://scitepress.org/PublishedPapers/2022/113479/pdf/index.html)

**D. 오류 종류 라벨은 있으나 데이터가 공개되지 않은 것**
- Frontiers in Medical Technology 2025 (IMU 스쿼트·RDL): 15명, Xsens IMU 17개, 연기한 오류(뒤꿈치 들림, 무릎 과도 내전=valgus, 상체 굽힘). 라벨은 정상/오류/쉼 프레임 단위이고, 반복별 오류 종류 라벨은 없어 보임. 데이터는 "요청 시 공유" — [Frontiers](https://www.frontiersin.org/journals/medical-technology/articles/10.3389/fmedt.2025.1725661/full)
- Automatic Error Analysis … in VR (arXiv 1709.09131): 모션캡처 스쿼트 49명 95회, 공개 여부 확인 못함, 2017년 — [arXiv](https://arxiv.org/pdf/1709.09131)

**E. 공개됐지만 오류 종류 라벨이 없는 것(참고)**
- Dual-View Squat Movement Dataset (GitHub nihar787airobotics/squat_dataset_publication): 20명, Galaxy S23+ 폰으로 정면+측면, 100회 반복, MP4 + MediaPipe CSV + 관절각. 라벨은 비대칭·상체 숙임 같은 연속 지표일 뿐 오류 분류가 아니라고 명시. 라이선스 미정, 상업 배포 전 문의 요청 — [GitHub](https://github.com/nihar787airobotics/squat_dataset_publication)

### Inferences
- REHAB26-ViewAngles는 이미 아는 REHAB24-6의 후속이라 형식·코드 체계가 같을 가능성이 크다(운동 번호가 같다고 명시). 사람은 5명뿐이지만 폰 촬영·다시점·반복별 오류 종류 코드(무릎 모임, 발끝 넘음, 뒤꿈치, 깊이)가 있어 검증용으로 적합해 보인다.
- ALEX-GYM-1의 "기준 0/1" 라벨은 오류 종류 라벨로 바꿔 쓸 수 있다(예: "허리 중립=0" → 허리 굽음). 런지 라벨이 있는 새 데이터는 이것뿐이었다.
- 상업 배포용 학습 데이터로 바로 쓸 수 있는 새 후보는 찾지 못했다.

### Gaps
- ALEX-GYM-1의 원본 영상 다운로드 위치, 라이선스, 오류가 실제인지 연기인지: 확인 못함.
- REHAB26의 Error_types.csv 전체 내용(코드별 정확한 이름): 파일을 받지 않아 확인 못함(논문 표로 대신함).
- Waseda 데이터 공개 링크가 지금 살아 있는지: 확인 못함.
- Papers with Code 데이터셋 페이지는 따로 훑지 못함.

## 2. 데이터 저장소(Kaggle, HF, Zenodo, figshare, Mendeley, IEEE DataPort, PhysioNet, Roboflow, GitHub)

### Takeaway
저장소 검색에서 이미 아는 것(Zenodo 17558630, 18859797, MV7-FIT, MyDeadlift) 말고 새로 나온 오류 종류 라벨 데이터는 Zenodo의 REHAB26-ViewAngles와 GitHub의 ALEX-GYM-1뿐이었다. Kaggle·Hugging Face·IEEE DataPort·figshare·PhysioNet에서는 새 후보를 찾지 못했다.

### Cited Findings
- Zenodo: REHAB26-ViewAngles (위 A) — [Zenodo](https://zenodo.org/records/23018128)
- GitHub: ALEX-GYM-1 (위 B) — [GitHub](https://github.com/AhmedYasserrr/ALEX-GYM-1); Dual-View Squat(오류 라벨 없음) — [GitHub](https://github.com/nihar787airobotics/squat_dataset_publication)
- GitHub의 스쿼트 자세 프로젝트 다수는 코드만 있고, 한 프로젝트는 무릎 모임 양성 예가 0개라고, 다른 하나는 녹화가 없어 모의 데이터를 만든다고 적음 — 공개 데이터 부족을 보여 줌 — [검색 결과: MotionIQ 등](https://github.com/Aashritha-2005/MotionIQ-Squat-analysis), [form-check](https://github.com/JacobColeman921/form-check)
- Roboflow "squat-pose-estimation"(Public Domain)은 설명이 없어 라벨 내용 확인 못함 — [Roboflow](https://universe.roboflow.com/project-board-nshz4/squat-pose-estimation)

### Inferences
- 저장소 쪽에서 "여러 사람 + 반복별 오류 종류" 조건을 갖춘 스쿼트·런지 데이터는 여전히 매우 드물다.

### Gaps
- Kaggle, Hugging Face, IEEE DataPort, figshare, PhysioNet, Mendeley는 일반 웹검색으로만 걸렀고 각 사이트 내부 검색은 하지 않음 → 놓친 것이 있을 수 있음.
- UI-PRMD(아이다호대, 2018, 10명, 딥 스쿼트·인라인 런지 포함, 잘못된 동작 포함 — [UI-PRMD](https://webpages.uidaho.edu/ui-prmd/))는 오류 "종류" 라벨이 있는지 확인 못함. 검색 요약은 런지 오류(상체 세우기 실패, 뒷무릎 바닥 닿음, 옆으로 벗어남)를 언급했지만 이는 평가 기준일 수 있고, 같은 요약은 "특정 오류를 지시하지 않았다"고도 함 — [Liverpool 데이터 논문(Sci Data 2025)](https://www.nature.com/articles/s41597-025-05099-1). 원문은 로그인 리디렉션으로 열지 못함.

## 3. 비영어권(한국·중국·일본)과 AI Hub

### Takeaway
AI Hub "피트니스 자세 이미지"(dataSetSn=231)는 정자세/오류자세를 구분하고 운동별 상태(conditions) 다중 라벨이 있는 대규모 다시점 데이터지만, **내국인만 신청 가능(승인제)**이고 라이선스·상업 이용·스쿼트/런지 조건 문구는 공식 페이지에서 확인되지 않았다. 중국어·일본어 검색에서는 새 공개 데이터를 찾지 못했다.

### Cited Findings
- AI Hub 피트니스 자세 이미지: 2020년 구축(2022-02 갱신, v1.2), 슬릭코퍼레이션 주관 — [AI Hub](https://www.aihub.or.kr/aihubdata/data/view.do?dataSetSn=231)
- 구성: 30종 동작 × 5개 운동 상태라고 쓰면서, 같은 페이지에 운동별 32개 상태·총 960개 상태라는 설명도 있어 서로 맞지 않음. 규모도 "200,000만 클립"/"40,000만 Clip"으로 표기가 불분명 — [AI Hub](https://www.aihub.or.kr/aihubdata/data/view.do?dataSetSn=231)
- 한 연구는 41종 운동, 639만 장, 816개 운동 상태, 5개 카메라 각도, 자세마다 24개 신체 지점이라고 보고(공식 페이지 수치와 다름) — [검색 요약, koreascience/ResearchGate 논문](https://www.researchgate.net/publication/374242574_Behavioral_Analysis-based_Labeling_for_Physical_Exercise_Posture_Image_Dataset_using_National_Artificial_Intelligence_Computing_Platform)
- 라벨: COCO 17 keypoint, 3D 좌표 항목 있음, 정자세/오류자세 구분 취득 — [AI Hub](https://www.aihub.or.kr/aihubdata/data/view.do?dataSetSn=231)
- JSON 구조(2차 리뷰): view1~view5(5개 위치), pts(프레임별 관절, 홀수 프레임만), img_key, conditions(운동 자세 상태 다중 이진 라벨), exercise. 초당 2~3장 뽑은 이미지, 분류는 영상 단위. 조건 예시는 푸시업 "이완 시 팔꿈치 90도"뿐이고 실제 영상에서 안 지켜지는 문제가 지적됨. 일부 세트(Body_11, 12)는 3D 좌표만 있음 — [velog 리뷰](https://velog.io/@pre_f_86/Fitness-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EB%A6%AC%EB%B7%B0AIHub)
- 스쿼트 조건 관련 간접 증거: Fit-Fix 프로젝트가 이 데이터를 쓰며 "무릎은 발끝 방향과 맞아야" 등 스쿼트 4개 기준을 사용 — [GitHub Fit-Fix](https://github.com/poqop721/Fit-Fix)
- 오류가 실제인지 연기인지: 공식 페이지는 "정자세와 오류자세를 구분해 취득"이라고만 함 → 연기(의도적 수행)일 가능성이 높으나 확인 못함 — [AI Hub](https://www.aihub.or.kr/aihubdata/data/view.do?dataSetSn=231)
- 이용 조건: "내국인만 데이터 신청이 가능합니다", 다운로드 버튼 → 승인 → API 다운로드, K-ICT 데이터 안심구역 이용도 가능. 해외 이용·상업 이용·라이선스 문구는 페이지에서 찾지 못함 — [AI Hub](https://www.aihub.or.kr/aihubdata/data/view.do?dataSetSn=231)
- 서울 열린데이터광장에 "(AI학습데이터) 헬스케어 적용을 위한 운동이미지 데이터"라는 항목이 있음(내용 미확인) — [서울 열린데이터광장](https://data.seoul.go.kr/dataList/OA-22797/L/1/datasetView.do)
- 중국어 검색: 스쿼트 무릎 모임 라벨 공개 데이터 없음, FLEX(이미 앎)와 일반 자세 분류 데이터(6,000장, 오류 라벨 없음)만 나옴 — [검색 결과: 阿里云](https://developer.aliyun.com/article/1736498)
- 일본어 검색: AthletePose3D 등 3D 자세 추정 벤치마크만 나오고, 스쿼트 오류 라벨 데이터는 없음 — [AthletePose3D](https://arxiv.org/html/2503.07499v1)

### Inferences
- AI Hub 데이터는 사용자가 내국인이면 신청할 수 있지만, AI Hub 데이터는 보통 별도 이용 약관이 붙고 상업 이용 조건이 데이터마다 다를 수 있어, 상업 출시용으로 쓰려면 AI Hub 이용약관과 문의처(슬릭코퍼레이션 이대형, daehyung@sleek.kr — 공식 페이지 기재) 확인이 필요하다(추정).
- conditions가 "5개 상태(체크리스트 항목) 이진값"이라면, 스쿼트의 무릎-발끝 방향·깊이·허리 같은 항목이 오류 종류 라벨로 바로 쓸 수 있을 것이다(추정, 조건 문구 미확인).

### Gaps
- AI Hub 스쿼트·런지 포함 여부와 정확한 조건 문구: 공식 페이지에 없음 → 확인 못함(샘플 데이터나 구축 가이드 문서로 확인 필요).
- AI Hub 라이선스·상업 이용·해외 이용 세부: 확인 못함(내국인 한정만 확인).
- 사람 수: 확인 못함.
- 한국 학술지(KCI)·중국 CNKI의 데이터 공개 논문은 깊게 찾지 못함.
