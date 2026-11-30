# 운동 자세 분석에서 2D 포즈 추정의 약점(자기 가림·카메라 시점·발 점)과 관절 각도 오차로 포즈 모델을 평가한 연구

조사 기준일: 2026-11-30. 앱 맥락: RTMPose-m(Halpe26) 2D 관절, 폰 영상, 대각 45° 권장, 스쿼트 우선.
표시 규칙: "(검색 요약만 확인)"은 원문 본문을 직접 열지 못하고 검색 결과 요약으로만 본 수치. 표시 없는 수치는 원문 페이지에서 확인.

## 1. 마커리스 포즈 추정과 모션캡처의 관절 각도 오차(운동·카메라 각도·깊이별)

### Takeaway
측면(시상면) 카메라에서 무릎·고관절 굴곡 오차는 대체로 4~11° 수준이고, 시점이 측면에서 벗어나면 오차가 15~30°까지 커진다. 45° 대각 카메라만으로 런지를 찍은 연구에서 무릎 RMSE가 15.5~29.4°로 나와, 앱의 "대각 45° 권장"은 각도 정확도 면에서 불리한 시점이라는 근거가 있다.

### Cited Findings
- **45° 대각 4방향 OpenPose(런지, 16명)**: 카메라를 피험자 기준 앞왼쪽·앞오른쪽·뒤왼쪽·뒤오른쪽 45° 간격에 둠. 최대 무릎 굴곡 RMSE(°) 앞오른쪽 18.23 / 앞왼쪽 29.44 / 뒤왼쪽 16.66 / 뒤오른쪽 15.50, 고관절 RMSE 19.00 / 25.25 / 15.72 / 15.20. 오른쪽 무릎 평균 절대 편차 22.7 / 30.2 / 9.4 / 8.9°. 앞왼쪽이 가장 나빴고(전 관절 평균 절대 편차 23.8°, 다른 시점 14.1~14.9°), 저자는 그 원인 일부를 반대쪽(오른쪽) 다리가 잘 안 보이는 것으로 봄. 뒤쪽 대각이 가장 좋았음 — [Baldinger et al., Sensors 2025, 25(3):799 (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11819822/)
- 같은 연구 요약: "시점에 따라 유의한 편향(bias)"이 있고, 45° 시점은 2D에서 관절이 겹치기 쉽다는 한계를 언급 — [Baldinger et al., Sensors 2025 (TUM 포털)](https://portal.fis.tum.de/en/publications/influence-of-the-camera-viewing-angle-on-openpose-validity-in-mot/)
- **측면 단일 웹캠 MoveNet Lightning(스쿼트, 30명, 광학 모션캡처 비교)**: 보정 전 고관절 RMSE 11.6±4.2°, 무릎 10.9±3.3°, 체계적 편향 고관절 −11.2°, 무릎 −10.6°(과소추정). 선형 회귀 보정 후 고관절 4.0±2.3°, 무릎 3.9±1.5°(피험자별 무릎 1.8~6.6°). 오차가 무작위가 아니라 체계적(투영 기하) — [Iizuka et al., Frontiers in Sports and Active Living 2026, 8:1831625 (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC13347614/)
- **BlazePose(스쿼트·데드리프트·벤치, Kaggle 영상 89개)**: 스쿼트 무릎 각도 평균 RMSE 17.56°(SD 6.56°), 반복별 13.18~37.50°. 정지 스쿼트를 카메라가 약 270° 돌며 찍었을 때 자세는 그대로인데 무릎 각도가 "크게 변함"(수치는 본문에 없음, 그림만). 랙 기둥이 하체를 가릴 때 편차 최대. 결론: 시점이 가장 큰 제약, 시상면 촬영 권장. 3D 복원은 비시상면에서 일부만 회복 — [Turner, Clark, Keshtmand, arXiv:2608.24384, 2026-08](https://arxiv.org/html/2608.24384)
- **정면 2D 무릎 외반(valgus), OpenPose, 드롭 버티컬 점프(21명)**: 카메라를 무릎 정면에 수직, 3 m 거리, 120 Hz. 착지 구간 무릎 외반 각도 MAE 2.4°(95% CI 1.9~3.0°), 사람이 손으로 찍은 2D는 3.2°. ICC(1,3) 0.86~1.00, 3D와의 r 0.846~0.966. 외반각은 2D 고관절-무릎-발목 중심으로 계산, 6 Hz 저역 통과 필터 적용. 한계: 카메라에 대한 피험자 방향에 의존 — [Ino et al., J Sports Sci Med 2024, 23:515–525](https://www.jssm.org/jssm-23-515.xml%3EFulltext)
- **MediaPipe, 한발 드롭 착지 무릎 외반**: 절대 외반 각도의 동시 타당도가 낮아, 특정 시점 대비 "변화량"으로 쓰라고 권고. 깊이(z) 성분은 신뢰도가 확립되지 않아 제외 (검색 요약만 확인) — [Heliyon 2024 (PMC11399566)](https://pmc.ncbi.nlm.nih.gov/articles/PMC11399566/)
- **2D 정면 지표 비교(40 cm 드롭 점프, 3D 대비)**: 무릎-발목 간격 비(KASR) ICC 0.96, 무릎 간격 거리(KSD) ICC 0.94로 우수, 반면 정면 투영각(FPPA)은 ICC 0~0.57로 나쁨~보통 (검색 요약만 확인) — [2D vs 3D 무릎 외반 신뢰도·타당도 (ResearchGate)](https://www.researchgate.net/publication/303671015_Reliability_and_concurrent_validity_between_two-dimensional_and_three-dimensional_evaluations_of_knee_valgus_during_drop_jumps), [PMC4890697](https://pmc.ncbi.nlm.nih.gov/articles/PMC4890697)
- **단일 카메라 3D 포즈(여러 운동)**: 무릎 굴곡 등 모든 운동에서 각도 RMSE 10° 이내 (검색 요약만 확인) — [Heliyon 2024, Exercise quantification from single camera view](https://pmc.ncbi.nlm.nih.gov/articles/PMC10951609/)
- **OpenCap(아이폰 2대)**: 걷기·스쿼트·앉았다 일어서기·드롭 점프, 10명, 하지 관절각 RMSE 2.0~10.2° (리뷰를 통한 검색 요약만 확인, 스쿼트만의 수치는 미확인). 백스쿼트 파일럿에서는 평균 차이 16.9°(SD 18.3°), RMSE 24.9° (검색 요약만 확인) — [OpenCap 관련 리뷰 (eScholarship)](https://escholarship.org/content/qt2bw98461/qt2bw98461.pdf?t=rwr9xu), [Current Issues in Sport Science 2024 (DOAJ)](https://doaj.org/article/2f8bee3e12284d718a78a40be7d59c36)
- **3대 카메라 MediaPipe 삼각측량(깊은 스쿼트·런지, 6명, Vicon)**: 평균 각도 오차 6.4°, 관절 위치 오차 중앙값 45.4 mm (검색 요약만 확인) — [Sensors 2026, Multi-View 3D Markerless 오차 특성 (PMC13766164)](https://pmc.ncbi.nlm.nih.gov/articles/PMC13766164)
- **스마트폰 정면 단독, 반동 점프(CMJ)**: 시상면 고관절·무릎 각도 MAE 4.5° 미만 (검색 요약만 확인) — [AI-스마트폰 CMJ (PMC11451555)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11451555/)
- **2026 스코핑 리뷰**: 관절각 검증은 시상면 하지에 몰려 있고, 시상면 추정치의 약 절반이 5° 오차를 넘음 (검색 요약만 확인) — [arXiv:2609.18667 PRISMA-ScR 리뷰](https://arxiv.org/pdf/2609.18667)

### Inferences
- 대각 45°는 측면(시상면 굴곡)과 정면(외반·무릎 간격) 둘 다 "반쯤" 보이는 타협 시점이지만, 근거상 두 각도 모두 오차가 커진다. 특히 카메라에서 먼 쪽 다리(가려지는 쪽)는 오차가 두 배 가까이 됨(앞오른쪽 18° vs 앞왼쪽 29°).
- 앱이 쓰는 "무릎 간격 비"는 2D FPPA보다 3D와의 일치도가 높은 것으로 보고된 지표(KASR ICC 0.96)와 성격이 같아, 각도보다 비율 지표가 시점·투영에 더 강할 가능성이 있다. 다만 그 근거는 정면 촬영 기준.
- 측면 연구에서 오차가 체계적(일정 방향 편향)이면 회귀 보정으로 약 11°→4°까지 줄었다. 파인튜닝 전에 "편향 vs 무작위 오차"를 나눠 재는 것이 중요하다.

### Gaps
- RTMPose(특히 Halpe26) 2D 관절로 스쿼트 무릎각을 모션캡처와 비교한 연구는 찾지 못함.
- 45° 대각에서 "스쿼트" 무릎각 오차를 잰 연구는 찾지 못함(위 45° 연구는 런지).
- 스쿼트 깊이(얕음/평행/깊음)별 오차를 층화한 수치는 찾지 못함. MoveNet 연구는 깊이 의존성을 언급하지만 방향 서술이 논문 안에서 모순됨(저자 서술: 완전 신전 쪽으로 갈수록 과소추정 심화).
- 몸통 기울기(trunk lean) 각도 오차 수치는 확보 못함(BlazePose 연구가 trunk RMSE를 계산했다고 하나 본문 수치 미확인).

## 2. 깊은 스쿼트의 자기 가림, 좌우 뒤바뀜, 발 점(뒤꿈치·발끝) 오차와 개선 방법

### Takeaway
좌우 뒤바뀜은 2D 보행 연구에서 약 5% 프레임으로 보고되었고, 발 점은 발목 각도 오차를 키우는 주원인(발목 MAE 7.4°로 고관절 4.0°·무릎 5.6°보다 큼)이다. 깊은 스쿼트 자기 가림을 정량화한 연구는 찾지 못했고, 가림 시 편차가 커진다는 정성적 보고만 있다.

### Cited Findings
- **좌우 뒤바뀜**: 2D OpenPose 보행 분석에서 모델이 약 5% 프레임에서 좌우 관절을 잘못 바꿈. 고관절·무릎·발목·뒤꿈치·엄지발가락 점을 후처리로 바로잡음 (검색 요약만 확인) — [Automated Gait Analysis Based on a Marker-Free Pose Estimation Model (PMC10384445)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10384445/)
- **발목 각도 오차**: OpenPose 보행에서 시상면 고관절·무릎·발목 각도 MAE 각각 4.0°, 5.6°, 7.4° — 발목이 가장 나쁨 (검색 요약만 확인) — [PMC8099131](https://pmc.ncbi.nlm.nih.gov/articles/PMC8099131)
- 석사 논문: 발목 각도 RMSE 8.5° 미만, MAE 6.5° 미만, 최대 오차의 원인을 OpenPose 발 점 추정 부정확으로 봄(동료 심사 아님) (검색 요약만 확인) — [Politecnico di Torino 학위논문](https://webthesis.biblio.polito.it/17536/1/tesi.pdf)
- 발 진행각(foot progression angle)이 커지는 등 평면 밖 움직임이 커질수록 오차 증가, 최대 발목 각도 오차가 상당함. 발에 IMU를 붙여 OpenPose와 융합해 개선 시도 (검색 요약만 확인) — [Scientific Reports 2022, s41598-022-22246-5](https://www.nature.com/articles/s41598-022-22246-5.pdf)
- COCO 등은 발 라벨이 발목뿐이라 OpenPose가 엄지·새끼발가락·뒤꿈치 라벨을 따로 추가함 — [OpenPose, arXiv:1812.08008](https://arxiv.org/pdf/1812.08008)
- Halpe 데이터셋은 뒤꿈치·발가락 점을 포함해 COCO 대신 쓰였음(Cotton 등, GaitRite 보도와 비교했으나 수치 미확인) (검색 요약만 확인) — [arXiv:2303.02413](https://arxiv.org/pdf/2303.02413v2.pdf)
- **가림**: 정지 스쿼트를 돌며 찍었을 때 랙이 하체를 가린 구간에서 편차가 가장 컸고, 벤치프레스는 쓸 만한 프레임이 73.6%(스쿼트 99.7%)에 그침 — [arXiv:2608.24384](https://arxiv.org/html/2608.24384)
- 45° 앞왼쪽 시점에서 오른쪽 다리 가시성이 나빠 오차 최대(평균 절대 편차 23.8°) — [Baldinger et al., Sensors 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11819822/)
- MediaPipe 정확도 리뷰: 관절각 추정은 대체로 믿을 만하나 가림·어려운 시점에서 성능 저하 (검색 요약만 확인) — [Accuracy Evaluation of 3D Pose Estimation with MediaPipe Pose (ResearchGate)](https://www.researchgate.net/publication/374081734_Accuracy_Evaluation_of_3D_Pose_Estimation_with_MediaPipe_Pose_for_Physical_Exercises)
- 헐렁한 옷이 실루엣을 왜곡해 2D 고관절 좌표가 실제보다 낮게 잡힘(스쿼트 판정 연구) (검색 요약만 확인) — [Non-Standard Squat Posture Detection, Computers 15(5):293](https://www.mdpi.com/2073-431X/15/5/293)
- **개선 방법(후처리)**: 관절각을 고차 푸리에 급수로 근사해 "정답"을 만들고 양방향 RNN으로 다듬는 JAR — 잘못 인식된 관절 교정·궤적 평활화를 주장하나 초록에 수치 없음 — [Peng et al., arXiv:2507.11075 (v2 2026-05)](https://arxiv.org/abs/2507.11075)
- SmoothNet: 영상 포즈를 다듬는 플러그인 네트워크, 흔들림 지표로 가속도 오차 사용 — [SmoothNet, ECCV 2022](https://www.ecva.net/papers/eccv_2022/papers_ECCV/papers/136650615.pdf)

### Inferences
- 대각 45°에서는 카메라 먼 쪽 다리가 깊이 앉을수록 앞다리·몸통에 가려질 가능성이 높아, 좌우 뒤바뀜과 먼 다리 각도 오차가 함께 커질 것으로 보인다. 파인튜닝 데이터에 "깊은 스쿼트 + 대각 + 먼 다리 가림" 프레임을 의도적으로 많이 넣는 것이 합리적이다.
- 좌우 뒤바뀜은 모델 학습만이 아니라 시간 일관성 검사(이전 프레임과 좌우 교환 비용 비교)로 상당 부분 잡을 수 있다(보행 연구가 후처리로 교정한 사례).
- Halpe26 발 점(뒤꿈치·엄지·새끼발가락)은 보행 연구 기준으로 다른 관절보다 부정확하므로, 발 점을 쓰는 규칙(발 너비, 뒤꿈치 들림)은 별도 평가가 필요하다.

### Gaps
- 깊은 스쿼트에서 깊이별 가림 비율·관절별 오차를 정량화한 연구는 찾지 못함.
- RTMPose/Halpe26 뒤꿈치·발끝 점 정확도를 모션캡처와 비교한 수치는 찾지 못함.
- 스쿼트에서 좌우 뒤바뀜 비율을 보고한 연구는 찾지 못함(보행 약 5%만 확인, 그것도 검색 요약).

## 3. 시점 때문에 생기는 2D 각도 투영 오차의 규모

### Takeaway
측면에서도 약 11°의 체계적 과소추정이 있었고(회귀 보정으로 약 4°), 45° 대각에서는 무릎 RMSE 15.5~29.4°까지 커졌다. 정지 자세에서 카메라만 돌려도 무릎각이 크게 바뀐다는 보고가 있다.

### Cited Findings
- 측면 웹캠에서 스쿼트 시 대퇴가 시상면 밖으로 회전하면 투영 길이가 짧아져 굴곡을 과소추정; 보정 전 무릎 편향 −10.6°, 보정 후 0°, RMSE 10.9°→3.9° — [Iizuka et al., Frontiers 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13347614/)
- 45° 대각 4시점 런지: 시점에 따라 무릎 편향 0.53~6.33°, 고관절 편향 −2.31~13.74°, RMSE 15.50~29.44° — [Baldinger et al., Sensors 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11819822/)
- 비시상면 시점은 2D 각도를 오도할 수 있고, 3D 복원으로도 가동 범위를 완전히 회복하지 못함 — [arXiv:2608.24384](https://arxiv.org/html/2608.24384)
- 2D 픽셀 기반 MediaPipe 스쿼트 연구: 관절각을 체계적으로 과대추정, 카메라 정렬·화각의 작은 차이가 고관절·무릎 각도를 해칠 수 있음 (검색 요약만 확인) — [Biomechanics 6(1):1, 2026](https://doi.org/10.3390/biomechanics6010001)
- 정면 2D 외반 측정은 피험자 방향에 의존한다는 한계(정면 수직일 때 MAE 2.4°) — [Ino et al., JSSM 2024](https://www.jssm.org/jssm-23-515.xml%3EFulltext)

### Inferences
- 45° 대각에서 2D 무릎각은 "실제 3D 무릎 굴곡"이 아니라 투영각이므로, 모델을 아무리 고쳐도(완벽한 2D 점이라도) 실제 각도와 십수 도 차이가 날 수 있다. 따라서 파인튜닝 평가 지표는 (a) 2D 점 정확도(투영 공간 안에서의 정답 대비)와 (b) 3D 실제 각도 대비 오차를 분리해야 한다. 파인튜닝으로 줄일 수 있는 것은 (a)뿐이다.
- 규칙 임계값은 "실제 각도" 대신 "대각 45° 투영 각도" 기준으로 따로 정하거나, 시점별 회귀 보정을 두는 방안이 근거상 효과적이다(측면 회귀 보정 11°→4° 사례).

### Gaps
- 순수 기하 시뮬레이션으로 "대각 θ°에서 실제 무릎각 X°가 2D로 몇 도로 보이는지"를 표로 낸 연구는 찾지 못함(직접 계산 가능).

## 4. 포즈 모델 평가 지표(관절각 오차·흔들림·좌우 뒤바뀜)와 "얼마나 정확하면 충분한가"

### Takeaway
생체역학 쪽은 관절각 RMSE/MAE와 McGinley 기준(2° 이하 좋음, 2~5° 쓸 만함, 5° 초과 오도 가능)을 쓰고, 컴퓨터 비전 쪽은 흔들림을 가속도 오차로 잰다. 좌우 뒤바뀜 비율을 표준 지표로 정의한 연구는 찾지 못했다. 위치 오차(MPJPE)가 30% 차이 나도 관절각 MAE 차이는 1° 미만일 수 있어, 각도 지표를 따로 재야 한다는 주장이 있다.

### Cited Findings
- McGinley 등(2009) 기준을 마커리스 연구가 차용: 2° 이하 허용, 2~5° 합리적이나 고려 필요, 5° 초과는 오도 가능. 원래 마커 기반 3D 보행용 기준이며, 허용 오차는 임상 질문·측정하려는 편차 크기에 따라 다르다는 지적 (McGinley 원문 미확인, 2차 출처) — [arXiv:2609.18667 스코핑 리뷰](https://arxiv.org/pdf/2609.18667), [Frontiers in Human Neuroscience 2022](https://www.frontiersin.org/articles/10.3389/fnhum.2022.867474/full)
- 정면 2D 외반 MAE 2.4°를 "임상 평가에 허용 가능한 정확도"로 판단 — [Ino et al., JSSM 2024](https://www.jssm.org/jssm-23-515.xml%3EFulltext)
- 위치 정확도와 각도 정확도의 괴리: HRNet-W48이 ViTPose-B보다 3D 위치 오차가 약 30% 낮았지만 관절각 MAE 차이는 대체로 1° 미만, 저자는 관절각 MAE가 생체역학에 더 맞는 기준이라 주장 (검색 요약만 확인, 원문 403) — [From sparse to dense, Computer Methods in Biomechanics and Biomedical Engineering 2026](https://www.tandfonline.com/doi/full/10.1080/21681163.2026.2727484)
- 단거리 달리기: RTMPose-L 단일 모델의 고관절·무릎 각도 RMSE 5.30°로 최고, RTMPose가 오류 조건에 가장 강건 (검색 요약만 확인) — [VideoRun2D, arXiv:2608.19480](https://arxiv.org/pdf/2608.19480)
- 킥복싱: ViTPose-L 대퇴 각도 오차 중앙값 약 6.95° (검색 요약만 확인) — [Sensors 26(19):5997](https://www.mdpi.com/1424-8220/26/19/5997)
- 흔들림 지표: SmoothNet은 관절 가속도 오차(Accel, 2D는 pixel/frame²) 사용 — [SmoothNet, ECCV 2022](https://www.ecva.net/papers/eccv_2022/papers_ECCV/papers/136650615.pdf). 피트니스 3D 평가는 프레임별 PA-MPJPE가 흔들림을 못 잡는다며 속도 차이(mm/frame)를 함께 보고 (검색 요약만 확인) — [arXiv:2611.02929](https://arxiv.org/pdf/2611.02929). 스포츠 HPE 프로젝트는 박스 높이 대비 가속도(%)·팔다리 길이 변동계수를 안정성 지표로 사용 (검색 요약만 확인) — [GitHub HPE-in-sports-analysis](https://github.com/codebreakre/HPE-in-sports-analysis)
- 운동 판정용 점수 예: 유사도 S = max(0, 100 − 2·RMSE), 쓸 만한 프레임 비율 — [arXiv:2608.24384](https://arxiv.org/html/2608.24384)
- AthletePose3D: 운동 영상에서 관절각 상관은 높으나(2D 하지 r=0.66, 3D 하지 r=0.81) 모든 파형이 정답과 유의하게 다름, 속도 상관은 낮음(하지 2D r=0.45) — [AthletePose3D, arXiv:2503.07499](https://arxiv.org/html/2503.07499v2)

### Inferences
- 앱 평가 지표 후보: (1) 2D 관절별 정규화 거리 오차·PCK(특히 무릎·발목·발 점), (2) 규칙에 쓰는 각도·비율 자체의 MAE/RMSE와 편향, (3) 좌우 뒤바뀜 비율(자체 정의), (4) 가속도 기반 흔들림, (5) 최종 규칙 판정의 일치율(정답 라벨 대비). 상관계수만으로는 부족(AthletePose3D에서 상관 높아도 유의한 차이).
- 목표치: 근거상 "5° 이내"가 흔한 기준이지만, 2D 대각 촬영에서 실제 3D 각도 대비 5°는 비현실적일 수 있다. 2D 투영 공간 정답 대비 무릎각 MAE ≤ 5°, 판정 일치율 같은 응용 지표로 목표를 잡는 편이 현실적이다.

### Gaps
- "자세 판정(맞음/틀림)에 충분한 각도 오차"를 실험적으로 정한 연구는 찾지 못함. McGinley 기준은 보행 임상용.
- 좌우 뒤바뀜 비율을 표준 지표로 정의·보고한 연구는 찾지 못함.

## 5. 운동 동작용으로 포즈 모델을 고치거나 학습해 각도 오차를 줄인 사례

### Takeaway
운동·스포츠 데이터로 파인튜닝하면 3D 위치 오차가 약 70% 줄고(AthletePose3D), 합성 데이터로 촘촘한 점을 학습시키면 관절각 오차가 약 절반으로 준다(SynthPose). 2D 관절 모델을 스쿼트 전용으로 파인튜닝해 관절각 오차를 보고한 사례는 찾지 못했다.

### Cited Findings
- AthletePose3D(육상·피겨 등 12동작): Human3.6M만 학습한 TCPFormer MPJPE 213.64 mm → AthletePose3D 추가 학습 후 65.07 mm(약 69.5% 감소), MotionAGFormer 237.43 → 65.55 mm(약 72.4%). 2D 벤치는 HRNet·SwinPose·ViTPose·UniFormer·MogaNet(RTMPose는 미평가) — [AthletePose3D, arXiv:2503.07499](https://arxiv.org/html/2503.07499v2)
- SynthPose(OpenCapBench, WACV 2025): 관절 중심만 있는 희소 점은 해부학적 회전축을 못 정해 관절각 오차가 큼. 합성 데이터로 사전학습 2D 모델을 촘촘한 점(해부학 마커) 예측으로 파인튜닝하면 관절각 오차 약 2배 감소 (검색 요약만 확인) — [Gozlan et al., OpenCapBench, WACV 2025](https://openaccess.thecvf.com/content/WACV2025/papers/Gozlan_OpenCapBench_A_Benchmark_to_Bridge_Pose_Estimation_and_Biomechanics_WACV_2025_paper.pdf), [arXiv:2406.09788](https://www.arxiv.org/pdf/2406.09788)
- OpenCap "marker enhancer": 희소 키포인트를 촘촘한 해부학 마커로 바꿔 관절 운동학 개선 (검색 요약만 확인) — [arXiv:2406.09788](https://www.arxiv.org/pdf/2406.09788)
- 측면 스쿼트 각도에 단순 선형 회귀 보정만으로 RMSE 약 11° → 4° — [Iizuka et al., Frontiers 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC13347614/)
- JAR(관절각 기반 정제 RNN): 피겨·브레이킹 등 어려운 동작에서 기존 정제 네트워크보다 낫다고 주장, 수치 미확인 — [arXiv:2507.11075](https://arxiv.org/abs/2507.11075)
- 마커가 찍힌 영상으로 HRNet·ViTPose를 파인튜닝한 연구(희소→조밀): 모든 학습·평가 이미지에 모션캡처 마커가 보였다는 한계 (검색 요약만 확인) — [From sparse to dense, CMBBE 2026](https://www.tandfonline.com/doi/full/10.1080/21681163.2026.2727484)

### Inferences
- 앱 파인튜닝 목표는 (a) 깊은 스쿼트·대각 시점·먼 다리 가림 프레임의 2D 점 정확도와 좌우 일관성 개선, (b) 각도 오차의 체계적 편향은 모델이 아니라 시점별 보정(회귀)으로 처리하는 이원화가 근거와 맞는다.
- 모션캡처 정답이 없다면 2D 수작업 라벨 기준 각도 오차로 평가할 수밖에 없고, 이것은 "투영 공간 정확도"만 잰다는 점을 명시해야 한다.

### Gaps
- RTMPose를 운동 영상으로 파인튜닝해 관절각 오차 변화를 보고한 연구는 찾지 못함.
- 상업 사용 가능한 라이선스의 스쿼트 + 모션캡처 정답 데이터셋 여부는 이번 조사 범위에서 확인 못함.
