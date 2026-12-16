# PMC 출처 원문 확인 (verify_pmc)

- 대상 보고서: `docs/reports/운동별 자세 오류와 촬영 각도.md` (24·26·28·30·34·44·57·59·67줄)
- 확인 날짜: 2026-12-03
- 방법: Europe PMC 공식 API(`fullTextXML`)로 본문 XML을 받아 본문·표·그림 설명까지 읽음. 초록·검색 요약만으로는 "맞음" 판정하지 않음.
- 결과 요약: 12건 중 11건 본문 읽음, 1건(PMC5380858) 본문 접근 불가(공개 접근 논문이 아니라 API가 본문을 주지 않음, 초록만 받음).

## 확인 표

| 보고서 문장(짧게) | 출처 | 원문 읽음 여부 | 원문 값·문장(15단어 미만 인용 또는 요약) | 판정 | 원문 위치 | 고칠 문장 제안 | 본문을 읽은 주소 |
|---|---|---|---|---|---|---|---|
| (28줄) MoveNet으로 폰 위치를 바꿔 반복 수를 셈 | PMC12978916 (Oliosi 등 2026, JMIR) | 읽음 | 온디바이스 MoveNet(클라우드는 EvoPose2D·ViTPose) + 자체 상태 분류·마르코프 반복 세기. 44명(스쿼트 22, 푸시업 22, 운동별 따로 배정), 폰 3종을 **바닥에 가로로** 놓고 정면 0°·대각 45°·측면 90° × 90/180/200/360 cm = 12조건. 정답은 평가자 2명이 센 반복 수 | 맞음(조건 보완 필요) | Methods: Experimental Setup, Model Selection, Pipeline Implementation | "MoveNet 기반 앱으로 44명(운동별 22명)을 폰을 바닥에 둔 채 3방향×4거리에서 찍어 반복 수를 센 실험" | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC12978916/fullTextXML |
| (28줄) 스쿼트도 푸시업도 대각 약 2 m가 가장 좋았다 | PMC12978916 | 읽음 | 스쿼트: 대각 200 cm 95.5%, MAE 0.045로 최고. 푸시업: 정확도 최고는 **대각 90·180 cm 85.7%(MAE 0.286)**, MAE 최저는 **대각 200 cm 0.227(정확도 81.8%)** | 일부 틀림(푸시업은 "2 m가 가장 좋다"가 MAE 기준에서만 맞음) | 표 2(푸시업), 표 3(스쿼트), Results·Discussion: Main Findings | "스쿼트는 대각 2 m가 가장 좋았고(95.5%), 푸시업은 대각 90~200 cm가 비슷하게 좋았다(정확도 81.8~85.7%, 대각 2 m가 MAE 최저 0.23)" | 같은 주소 |
| (28줄) 측면 90 cm는 스쿼트 검출 0%로 최악, 정면 360 cm는 푸시업 검출 20% | PMC12978916 | 읽음 | 스쿼트 측면 90 cm 0%(MAE 5), 푸시업 정면 360 cm 20%(MAE 2.70) | 맞음(용어 주의) | 표 2·표 3 | "검출"은 사람 검출이 아니라 **반복 수를 정확히 센 비율**(원문 detection rate). "반복 수 정확도 0%/20%"로 바꾸기 | 같은 주소 |
| (28줄) "대각은 사람 검출과 반복 세기에 강하고…" | PMC12978916 | 읽음 | 원문 detection rate는 "반복 수를 정확히 센 비율"로 정의됨. 사람(골격) 검출률은 따로 재지 않음. 관절 각도도 평가하지 않음 | 틀림(사람 검출은 원문에 없음) | Methods: Statistical Analysis | "대각은 반복 세기에 강하고, 측면은 시상면 각도에 강하다" | 같은 주소 |
| (28줄) 두 노트가 푸시업 수치를 다르게 옮김(대각 200 cm MAE 0.227 대 대각 90~180 cm MAE 0.28, 85.7%). 어느 쪽이 맞는지 정하지 않음 | PMC12978916 | 읽음 | **둘 다 원문 값**: 0.227은 표 2의 대각 200 cm 행(정확도 81.8%), "90~180 cm, 85.7%, MAE 0.28"은 초록 문구(표 2는 0.286, 본문은 0.29). 서로 다른 조건의 값을 옮긴 것이라 모순 아님 | 정답 확정 가능 | 초록 Results, 표 2 | "푸시업: 대각 90·180 cm는 정확도 85.7%(MAE 0.29), 대각 200 cm는 정확도 81.8%로 조금 낮지만 MAE 0.23으로 가장 낮았다" 로 두 값을 함께 적고 "정하지 않았다" 문장 삭제 | 같은 주소 |
| (59줄) 반복 세기는 대각이 가장 좋았다는 실험이 있다(푸시업) | PMC12978916 | 읽음 | 푸시업은 대각이 정면보다 유의하게 좋음. 저자 결론 "푸시업은 대각 권장". 단 측면 180 cm(77.3%)와 대각 사이 차이는 유의하지 않음 | 맞음 | Results: Push-Up Performance, Conclusions | 그대로 두되 "(측면 180 cm도 77%로 큰 차이는 없었다)" 덧붙이기 권장 | 같은 주소 |
| (30줄) MediaPipe 측면 검증, 카메라 무릎 높이·2.0 m, 바닥 표시로 위치 고정 | PMC13730411 (Yue 등 2026) | 읽음 | iPhone 17 Pro 삼각대, 측면, 무릎 높이, 2.0 m, 바닥 표시로 사람·카메라 위치 표준화. 15명, BlazePose **Heavy** | 맞음 | Methods: Equipment and Setup | 그대로(조건 보완: "15명, BlazePose Heavy, 비교 기준은 3D 모캡이 아닌 Kinovea 2D 수작업 각도") | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC13730411/fullTextXML |
| (30줄) 신뢰도 낮은 프레임을 거르자 스쿼트 무릎 ICC 0.428→0.773 | PMC13730411 | 읽음 | 거르지 않으면 스쿼트 ICC 0.428(RMSE 25.43°), 목표 프레임 신뢰도 ≥0.3 조건부 ICC 0.773(n=71). 0.3 기준은 분석 중 정한 사후 기준이고 근거 보정 없음 | 맞음(단서 보완) | 초록 Results, Methods: Confidence-Based Frame Filtering | "…0.773으로 올랐다(비교 기준은 2D 수작업 각도이며, 0.3 기준은 사후에 정함)" | 같은 주소 |
| (30줄) 웹캠 측면, 거리·방향 고정하자 선형 보정만으로 무릎 RMSE 10.9°→3.9° | PMC13347614 (Iizuka 등 2026) | 읽음 | 무릎 RMSE 10.9°±3.3° → 3.9°±1.5°(엉덩이 11.6°→4.0°). 30명 남성, 노트북 웹캠 오른쪽 2.00 m·높이 약 0.975 m(대전자 높이), MoveNet Lightning, OptiTrack 비교, LOSO 교차검증. 거리를 바꾼 조건은 없음 | 수치 맞음, 표현 일부 틀림 | 초록, Results: Efficacy of the proposed linear correction model, Methods | "거리·방향을 고정하자"는 고정 전후 비교로 읽힘. → "거리(2 m)·높이(0.975 m)·방향을 고정한 조건에서 선형 보정만으로 무릎 RMSE가 10.9°에서 3.9°로 줄었다(30명, MoveNet Lightning)" | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC13347614/fullTextXML |
| (24줄) OpenPose 네 대각 시점(45° 간격) Vicon 비교, 무릎 RMSE 15.5~29.4°, 엉덩이 15.2~25.3° | PMC11819822 (Baldinger 등 2025) | 읽음 | 표 3: 무릎 15.50~29.44°, 엉덩이 15.20~25.25°. iPad Pro 4대 45° 간격(FL·FR·BL·BR), Vicon 12대, 20명 모집·16명 분석, 앞으로 런지 6회 | 맞음 | 2.1·2.2절, 표 3 | 그대로(조건 "16명"만 보완 가능) | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11819822/fullTextXML |
| (24줄) 어깨는 어느 시점에서도 만족스럽지 않음(한 시점 ICC 0.28), 뒤쪽 대각이 나음(런지 한 동작) | PMC11819822 | 읽음 | 어깨 ICC(2,1) 앞오른쪽 0.28. 결론: 어깨는 어느 시점도 만족스럽지 않음, 뒤쪽 카메라가 퍼센트 편차 최저(어깨 빼면 13%). 한계에 "한 운동만" 명시 | 맞음 | 표 2, 표 6, 5절 Conclusions, 4절 한계 | 그대로 | 같은 주소 |
| (24줄) 측면 카메라 쪽 다리 무릎 편향 1.5°(LoA −6.5~9.6°), 가려진 쪽 편향 SD 무릎 약 69%·엉덩이 약 108% 큼, 가려진 관절 빼라고 권함 | PMC10635560 (Wade 등 2023) | 읽음 | 표 1: 카메라 쪽 무릎 편향 1.5°, SD 4.1°, LoA −6.5~9.6°. 가려진 쪽 SD가 발목·무릎·엉덩이 40%·69%·108% 큼. "occluded joints should be discounted" | 수치 맞음, 조건 누락 | 표 1, Results: Sagittal plane joint angle, Discussion | 과제가 **보행(걷기)**이고 OpenPose·15명·Qualisys 비교임을 밝혀야 함. 스쿼트 문단 안에 있어 스쿼트 결과로 오해될 수 있음. → "보행을 측면에서 찍은 OpenPose 연구(15명)에서 카메라 쪽 무릎은…" | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10635560/fullTextXML (첫 요청은 500 오류, 재요청으로 받음) |
| (26줄) 2D 정면 투영각은 굽힘 0~75°에서 3D 내반·외반각과 평균 12.5°±8.9° 달랐다 | PMC6350144 (Duke, 2019 OJSM) | 읽음 | 시야각 0°에서 굽힘 0~75° 범위 CPA–VVA 차이 12.5°±8.9° | 맞음(조건 보완) | Results 마지막 문장 | 실제 카메라가 아니라 **MRI 뼈 모델+이평면 투시 영상으로 2D 투영을 시뮬레이션**한 연구(남성 8명, 정지 한쪽 다리 런지)임을 밝히기 | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6350144/fullTextXML |
| (26줄) 카메라를 15°만 돌려도 내반이 외반으로 바뀜, 굽을수록 차이 커져 굽힘이 외반처럼 보일 수 있음 | PMC6350144 | 읽음 | 그림 3 설명: 굽힘 15°에서 시야각 0°는 내반, 15°는 외반. 본문: 굽힘이 클수록·시야각이 나쁠수록 차이 커짐, "굽힘이 외반으로 해석될 수 있다" | 맞음(15° 예시는 그림 3 설명에만 있음) | 그림 3 설명, Results, Discussion | "…(굽힘 15° 자세의 예시, 그림 3)" 덧붙이기 | 같은 주소 |
| (44줄) 깊어질수록 헛경보가 늘 수 있음(추정, PMC6350144 근거) | PMC6350144 | 읽음 | 굽힘이 클수록 투영 외반각 오차 증가는 원문과 일치. "헛경보" 자체는 저자 주장이 아닌 추론 | 맞음(추정 표시 적절) | Results, Discussion | 그대로 | 같은 주소 |
| (34줄) 밴드 리뷰는 "과도한 외반은 ACL 손상 위험과 연관될 수 있다"고만 쓰고 근거 수준 5 | PMC10547095 (Forman 등 2023) | 읽음 | 초록 문구 "may be associated with a greater risk"와 Level of Evidence 5는 맞음. 그러나 본문 도입부는 "considerable evidence has shown" 외반이 ACL 위험을 높인다고 더 강하게 쓰고, 동시에 Cronström 메타분석(어떤 운동학 지표도 ACL 손상을 예측 못 함)도 소개 | 일부 틀림("~고만 썼다"는 본문과 다름) | 초록, Level of Evidence, Introduction, "The Problem" 절 | "밴드 리뷰(근거 수준 5)는 외반과 ACL 위험의 연관을 인정하면서도, 전향 연구 메타분석에서는 어떤 무릎 운동학 지표도 ACL 손상을 예측하지 못했다고 함께 소개했다" | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10547095/fullTextXML |
| (34줄) 허리 말림과 부상의 연결은 "결론 없음"(원문 미확인) | PMC11368446 (Berglund 등, IJSPT 2024) | 읽음 | "it is unclear whether deviation from a neutral position… could be a risk factor". 18명 숙련 리프터, 70% 1RM 백스쿼트, IMU로 전원이 요추골반 굴곡(평균 18.4°) | 맞음 | Introduction 끝 문단, Results | "(원문 미확인)" 삭제. 덧붙일 만한 값: 숙련자 18명 전원이 평균 18.4° 굴곡 | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC11368446/fullTextXML |
| (57줄) 평가자끼리 이 항목 일치도 kappa 약 0.48~0.49(원문 미확인) | PMC4633255 (Lockie 등 2015) | 읽음 | 본문·표 어디에도 kappa 값 없음. Shultz 등(2013)이 평가자 간 신뢰도 한계를 보고했다고만 언급. 연구 주제는 FMS 점수와 동적 균형(mSEBT) 관계, 41명 | 원문에 없음 | Methods: FMS 절 | 이 출처로는 kappa 수치를 뒷받침할 수 없음. 수치 삭제하거나 원 출처(Shultz 등 2013 추정)를 직접 확인해 바꾸기. 임시 문장: "FMS 평가자 간 신뢰도에는 한계가 보고돼 있다" | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4633255/fullTextXML |
| (57줄) 16명 연구, 어깨 외전이 클수록 날개뼈 후방경사·외회전 감소, 스스로 고른 외전 평균 약 54°(원문 미확인) | PMC4327800 | 읽음 | **다른 논문**: San Juan 등 2015 "push-up plus 변형과 팔꿈치 각도에 따른 지면반력·근전도", 22명. 어깨 외전 각도·날개뼈 후방경사 결과나 54° 값 없음 | 원문에 없음(PMC 번호 잘못) | 초록, Methods: Participants | 이 번호로는 인용 불가. 원 논문을 다시 찾아 번호를 고치거나, 찾을 때까지 수치 삭제 | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4327800/fullTextXML |
| (67줄) 와이드·역그립 턱걸이가 충돌 관련 운동학 패턴, 충돌 직접 측정 안 함, 매달린 시작 구간 빠짐 | PMC4916995 (Prinold & Bull 2016) | 읽음 | 와이드·역그립이 충돌 위험과 연관된 패턴(결론). 견봉하 공간은 재지 않고 문헌으로 추론. 0%를 첫 힘 정점으로 잡아 매달린 구간의 견갑 움직임은 "포착되지 않았을 것". 11명 남성, 올라가는 구간만, Vicon+견갑 추적기 | 맞음 | Abstract, Methods, Discussion | 그대로(조건 "11명, 올라가는 구간만" 보완 가능) | https://www.ebi.ac.uk/europepmc/webservices/rest/PMC4916995/fullTextXML |
| (59줄) 한쪽 다리 스쿼트에서 측면 2D와 3D 몸통 각도 차이 평균 1.68° | PMC5380858 (Schurr 등 2017, IJSPT) | 읽지 못함 | 초록만 확인: 몸통 1.68°(엉덩이 2.60°, 무릎 0.74°, 발목 3.12°)는 "조용히 선 자세 대비 관절 **변위량**"의 평균 차이. 26명, 2D 카메라 3대. 정면 몸통 차이는 7.92° | 원문 접근 불가 | (초록 Results) | 본문 확인 전까지 "(초록 기준)" 표시. 값의 뜻을 "몸통 각도"가 아니라 "선 자세 대비 몸통 움직임 크기의 평균 차이"로 고치기 권장 | 본문 실패: https://www.ebi.ac.uk/europepmc/webservices/rest/PMC5380858/fullTextXML (500 오류 4회), https://europepmc.org/article/PMC/PMC5380858 (403), PMC OAI(비공개 접근이라 본문 제공 안 함). 초록만: https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=5380858 |

## 같은 출처를 다르게 옮긴 곳 — 정답

- **PMC12978916 푸시업**: 두 값이 모두 원문에 있다. 서로 다른 조건의 값일 뿐이다.
  - 대각 90 cm·180 cm: 정확도 85.7%, MAE 0.286(초록은 0.28, 본문은 0.29로 반올림)
  - 대각 200 cm: 정확도 81.8%, MAE 0.227(MAE 가장 낮음)
  - 정확도가 가장 낮은 조건: 정면 360 cm 20%, MAE 2.70
  - 주의: 원문 "detection rate"는 사람 검출률이 아니라 **반복 수를 정확히 센 비율**이다.

## 그 밖에 눈에 띈 점

- PMC4633255와 PMC4327800은 보고서 문장을 뒷받침하지 못한다. 앞의 것은 kappa 값이 없고, 뒤의 것은 아예 다른 논문이다. 두 문장 모두 "(원문 미확인)"으로 표시돼 있었다.
- PMC10635560(Wade)은 걷기 연구라서, 스쿼트 시점 문단에 넣을 때 과제를 밝혀야 한다.
- PMC13730411(Yue)의 ICC 비교 기준은 3D 모캡이 아니라 Kinovea 2D 수작업 각도다.
