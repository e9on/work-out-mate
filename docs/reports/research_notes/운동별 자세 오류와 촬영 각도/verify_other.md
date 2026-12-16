# 기타 출처 확인 (arXiv·SciTePress·CS231n·GitHub·ExRx·Topend Sports·블로그)

확인일: 2026-12-03. 대상 보고서: `docs/reports/운동별 자세 오류와 촬영 각도.md` (보고서 파일은 고치지 않음)

표시: **[논문 근거 아님]** = 블로그·코드 저장소·상업 웹페이지를 근거로 든 문장

| 보고서 문장(짧게) | 출처 | 출처 성격 | 원문 읽음 여부 | 본문을 읽은 주소 | 원문 값·문장(15단어 미만 인용 또는 요약) | 판정 | 고칠 문장 제안 |
|---|---|---|---|---|---|---|---|
| 정지한 스쿼트 자세 둘레로 카메라를 돌리면 추정 무릎 각도가 크게 바뀌었다 | Turner 등 2026, arXiv 2608.24384 | 프리프린트(동료 심사 전, arXiv) | 읽음(HTML 본문) | https://arxiv.org/html/2608.24384 | 4.3절: 약 270° 회전 실험, "knee angle changed substantially even when ... fixed squat posture". 회전 실험의 수치는 본문에 없음(그림만) | 맞음 | "(동료 심사 전 프리프린트)"를 덧붙이면 좋음. 수치 인용은 하지 말 것 |
| 저자들은 측면을 권장 시점으로 결론지었다 | 위와 같음 | 프리프린트 | 읽음 | https://arxiv.org/html/2608.24384 | "identify sagittal recording as the preferred viewpoint" | 맞음 | 그대로 |
| 스마트폰+MoveNet 턱걸이 자동 채점, 카메라를 동작 바로 정면에 둠 | dos Santos 등, SciTePress 2026 | 학회 발표 논문(BIOSTEC 2026, BIOSIGNALS) | 읽음(PDF) | https://www.scitepress.org/publishedPapers/2026/146126/pdf/index.html | "camera needs to be positioned right in front of the movement" | 맞음 | 출처 표기를 "dos Santos 등, BIOSTEC 2026"으로 바꾸면 성격이 분명해짐 |
| 시작 팔꿈치 158° 초과, 당긴 팔꿈치 45° 미만, 턱이 봉 기준선 통과 | 위와 같음 | 학회 논문 | 읽음 | 위와 같음 | 158° 초과(손이 어깨선 위), 45° 미만(어깨가 손 선에 접근), 턱 기준은 수치 없이 "봉 기준 높이 통과". 32~37° 여유 임계값도 있음 | 맞음 | 그대로 |
| 기준 방법과 100% 일치 | 위와 같음 | 학회 논문 | 읽음 | 위와 같음 | CEFID 기준과 20개 봉에서 100% 일치. 단 Bland-Altman은 n=18 | 맞음 | "검증 표본 20건에서 100% 일치(소규모)"로 표본 크기 명시 권장 |
| 사람 평가자 16~17명, 같은 영상에서 최대 13회까지 갈림 | 위와 같음 | 학회 논문 | 읽음 | 위와 같음 | 평가자 17명 중 1명 제외해 16명 평균. 차이 1~13회 | 맞음 | 그대로 |
| 측면에서 찍은 영상은 관절 검출이 안 돼 제외됐다 | 위와 같음 | 학회 논문 | 읽음 | 위와 같음 | 영상 1개가 "inadequate camera positioning"(측면 구도)으로 핵심 점을 못 잡아 제외 | 맞음(단, 1건) | "측면에서 찍은 영상 1건은 관절 검출이 안 돼 제외됐다" |
| 턱을 과하게 젖힌 피험자 1명이 사람·자동 채점 모두 오류 | 위와 같음 | 학회 논문 | 읽음 | 위와 같음 | 시작부터 턱 과신전, 평가자 간 불일치와 자동 시스템 점 오인식 유발, 제외 | 맞음 | 그대로 |
| 파워리프팅 판정에서 "팔꿈치 깊이 부족"이 실격 사유로 기준화 | Alluri 등, CS231n 2024 | 학생 보고서(스탠퍼드 수업 최종 보고서, 동료 심사 없음) | 읽음(PDF 글자 추출) | https://cs231n.stanford.edu/2024/papers/automating-powerlifting-judging-through-keypoint-detection.pdf | 표 1: 벤치 레드카드 = "Insufficient Elbow Depth", IPF 기술 규정 인용 | 맞음(2차 인용) | 규정 자체는 IPF Technical Rules를 직접 인용하는 편이 맞음 |
| 정면 계열 시점 판정에서 벤치 **깊이 판정 정확도 74~79%**, 스쿼트 83~86% | 위와 같음 | 학생 보고서 | 읽음 | 위와 같음 | 표 3 "Accuracy for each lift": 벤치 PTL 74%·PV 79%, 스쿼트 83%·86%. 깊이만의 정확도가 아니라 판정 전체(심판 불빛 맞힘·유효 여부) 정확도. 대회 중계가 정면 각도로 바뀌는 영상 사용 | 틀림(지표 오기) | "벤치 판정 전체 정확도(불빛 일치 74%, 유효/무효 일치 79%)가 스쿼트(83%·86%)보다 낮았다(학생 보고서)" |
| 주된 실패가 깊이 불일치였다 | 위와 같음 | 학생 보고서 | 읽음 | 위와 같음 | 오류 3범주 중 첫째로 깊이 판단 불일치를 듦. "주된" 원인이라는 표현·비율은 없음 | 원문에 없음("주된"은 과장) | "실패 유형 중 하나로 깊이 판단 불일치를 들었다" |
| [논문 근거 아님] 측면에서 투영 팔꿈치 각도가 바닥에서 약 23°까지 작아짐, 3D 문헌값(65~95°)을 그대로 쓰면 안 됨 | FormCheck (zhaoyahui1122/formcheck) | 코드 저장소(README) | 읽음 | https://github.com/zhaoyahui1122/formcheck | "~23° at a full touch", "Published 65–95° figures are 3D values." 23°·65~95°의 출처 표기 없음. "쓰면 안 된다"는 함의(임계값을 2D 측면값으로 보정) | 맞음 | 보고서가 이미 "동료심사 없는 오픈소스"라고 밝힘. "근거 수치 출처 미표기"도 덧붙이면 좋음 |
| [논문 근거 아님] 벤치 때문에 2D 관절 가림이 심해 벤치프레스를 뺀 프로젝트 | 03y/pose-estimation-for-powerlifting | 코드 저장소(README) | 읽음 | https://github.com/03y/pose-estimation-for-powerlifting | "excluded due to the practical challenges ... 2D camera" + 괄호로 "(obstructed joints)". 벤치(기구)가 가린다고는 안 함 | 맞음(약간 확대 해석) | "2D 카메라에서 관절이 가려지는 문제로 벤치프레스를 뺀 프로젝트도 있었다" |
| FMS 몸통 안정성 푸시업 최고점 기준 "한 덩어리로, 척추 처짐(lag) 없이" | ExRx (와 Cook 등 PubMed 25133083) | 일반 운동 정보 웹사이트(2차 정리) | 못 읽음(ExRx 403 차단, PubMed는 쿠키 안내만 반환) | 없음(검색 결과 요약만 확인) | 검색 요약상 ExRx·FMS 채점표 문구 "body lifts as a unit with no lag in the spine"과 일치. 3점·2점 공통 기준이고 점수는 손 위치로 갈림 | 원문 접근 불가(검색 요약으로는 일치) | "3점(2점도 동일) 기준은 몸이 한 덩어리로 올라오고 척추 처짐이 없는 것이며, 점수는 손 위치로 나뉜다" |
| 체력검사 턱걸이: 완전 신전 매달림 시작, 턱이 봉 윗면 통과, 다시 완전 신전, 휘두르기·차기·키핑 불인정 | Topend Sports (pull-up PFT) | 일반 체력검사 정보 웹사이트(2차 정리) | 읽음 | https://www.topendsports.com/testing/tests/pull-up-pft.htm | 미 해병대 PFT. "chin has cleared the top of the bar", "Whipping, kicking, kipping ... not allowed". 참고문헌에 MCO 6100.13A(2024) | 맞음 | "미 해병대 PFT 규정(MCO 6100.13A, 2차 정리)"처럼 어느 기관 규정인지 명시 |
| (위 문장의 원 명령서 확인) | MCO 6100.13A (해병대 공식) | 군 공식 명령서 | 못 읽음(fitness.marines.mil·marines.mil 모두 403) | 없음 | 검색으로 현행본이 MCO 6100.13A W/ADMIN CH-5(2025-05-28)임만 확인. 조문 원문 미확인 | 원문 접근 불가 | 보고서의 "(원 명령서 미확인)" 표기 유지 |
| [논문 근거 아님] 가슴 높이 카메라가 가장 좋았다는 실무 보고(정량 평가 없음) | Labellerr 블로그 | 기업 블로그 | 읽음 | https://www.labellerr.com/blog/ai-pull-up-counter-yolo11-pose/ | "placing the camera at chest height provided the best results". 정확도 등 수치 없음 | 맞음 | 그대로 |
| [논문 근거 아님] 네거티브 "3~5초"는 실무 권고 | BullBarFit 블로그 | 상업 업체 블로그 | 읽음 | https://bullbarfit.com/blogs/q-as/how-to-use-pull-up-negatives-to-improve-performance | "Aim for a 3-5 second descent initially", 이후 5~10초. 인용 연구 없음 | 맞음 | 그대로 |
| [논문 근거 아님] 매달리기가 어깨 충돌을 낫게 한다는 92명 연구는 설립자의 자가 출판물 | Substack(Alexander Cortes 글, 현재 broscienceclub.com으로 이동) | 개인 블로그(뉴스레터) | 읽음 | https://www.broscienceclub.com/p/the-power-of-dead-hangs | Kirsch 박사 92명 사례 연구, 90명 호전. 2004년 학술지 게재 거절 후 책·자기 연구소 사이트로 공개 | 맞음(단, "설립자"·"자가 출판"은 글의 직접 표현 아님) | "92명 사례 연구는 학술지 게재가 거절된 뒤 저자 본인의 책으로 공개된 자료다" |
| [논문 근거 아님] 성인 매달리기 시간 규준도 자료마다 엇갈린다 | BOXROX | 피트니스 매체 기사 | 읽음 | https://www.boxrox.com/?p=254135 | 여러 자료를 비교하지 않음. 오히려 "no established adult age norms" 라고 하면서 출처 없는 연령별 목표표(10~20초→30초)를 제시 | 원문에 없음 | "확립된 성인 매달리기 시간 규준은 없다(BOXROX도 그렇게 밝히면서 출처 없는 목표치만 제시)" |

## 요약
- 확인 대상 출처 11곳(+ 해병대 원 명령서 1곳 시도). 원문을 읽은 곳 9곳, 접근 불가 2곳(ExRx, MCO 6100.13A 원문).
- 틀림 1건: CS231n의 74~79%·83~86%는 "깊이 판정 정확도"가 아니라 리프트 판정 전체 정확도.
- 원문에 없음 2건: CS231n "주된 실패가 깊이 불일치", BOXROX "규준이 자료마다 엇갈린다".
- 표현 보완 권장: SciTePress 측면 영상 제외는 1건, 03y 저장소는 "벤치가 가린다"고 하지 않음, Substack "설립자·자가 출판"은 해석임.
