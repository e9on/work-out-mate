# 정답 관절 라벨 없이 2D 포즈 모델 정확도 올리기 — 의사 라벨·지식 증류·준지도·시간/다시점 일관성

(조사일 2026-11-30. 목표: RTMPose-m(Halpe26)을 큰 교사 의사 라벨로 운동 영상에 파인튜닝. GPU 8GB 1장. 실험용, 라이선스는 표시만.)

## 1. 큰 교사 → 작은 학생 증류·의사 라벨의 효과와 교사 오류 전파·신뢰도 필터링

### Takeaway
DWPose 논문에서 **RTMPose-m 학생이 정답(GT) 없이 RTMPose-l 교사의 출력(logit)만으로 학습해도 GT로 학습한 것보다 0.5 AP 높았다**(60.9 vs 60.4). 즉 "큰 모델로 새 데이터에 라벨을 달아 작은 모델 학습"은 근거가 있다. 다만 증류 이득은 보통 +0.2~+2.4 AP 수준이고, 몸통(body)만 보면 +1 AP 안팎으로 작다. 교사 오류를 거르는 표준 방법(좌우 뒤바뀜 검출 등)은 포즈 분야에서 정리된 정량 연구를 찾지 못했다.

### Cited Findings
**DWPose (ICCV 2023 Workshop, Yang et al.) — 2단계 증류(TPD)**
- 1단계: 교사의 중간 특징(feature)과 최종 logit(SimCC 분포, 보이지 않는 관절 포함)으로 학생을 처음부터 학습. 증류 손실 가중치를 epoch에 따라 선형으로 줄이는 weight-decay 전략 r(t)=1−(t−1)/t_max 사용. 2단계: 학습된 학생이 자기 자신을 가르치는 head-aware self-KD, 전체 학습의 약 1/5(20%) 시간만 머리(head)를 파인튜닝 — [DWPose arXiv 2307.15880](https://arxiv.org/abs/2307.15880)
- 교사 배정: DWPose-l은 RTMPose-x가, DWPose-m/s/t는 RTMPose-l이 교사 — [DWPose 논문 Table 1](https://arxiv.org/pdf/2307.15880)
- COCO-WholeBody v1.0 결과(전신 AP): RTMPose-m 256×192 58.2 → DWPose-m 60.6(+2.4). 몸통 AP는 67.3 → 68.5(+1.2). RTMPose-l 384×288 64.8 → DWPose-l 66.5로 교사 RTMPose-x(65.3)를 넘음. 단, DWPose 결과에는 UBody 추가 데이터 효과가 섞여 있다(RTMPose-l 256: COCO만 61.1, +UBody 62.1, +TPD 63.1) — [DWPose 논문 Table 1·2](https://arxiv.org/pdf/2307.15880); 논문 본문은 DWPose-m 이득을 "4.1%"라고 쓰는데 표 차이는 2.4 AP로 불일치(상대 비율로 보임)
- 단계별 효과(RTMPose-x→l, COCO+UBody): 증류 없음 62.1 / 1단계만 62.9 / 2단계만 62.2 / 둘 다 63.1 — [DWPose Table 4](https://arxiv.org/pdf/2307.15880)
- 2단계(self-KD)만 기존 모델에 적용: RTMPose-m 60.0→60.4, RTMPose-m*(COCO+UBody) 60.4→60.6, RTMPose-x* 63.0→63.2. 즉 self-KD만으로는 +0.2~0.4 AP — [DWPose Table 5](https://arxiv.org/pdf/2307.15880)
- **1단계 구성요소 ablation(교사 RTMPose-l, 학생 RTMPose-m, GT 박스, 전신 AP)**: GT만 60.4 / GT+특징 61.8 / **교사 logit만(GT 없음) 60.9** / 특징+logit 61.4 / GT+특징+logit 62.0 / +weight decay 62.3. 저자: "새 데이터를 사람이 라벨링하는 대신 교사 모델로 라벨링할 수 있다"고 명시. 단 특징 증류와 함께 쓸 때는 GT가 있는 쪽이 더 좋았음 — [DWPose Table 6](https://arxiv.org/pdf/2307.15880)
- logit 증류 시 target weight mask(보이지 않는 관절 가림)를 쓰면 60.9→59.8로 오히려 떨어짐 → 교사가 보이지 않는 관절에 준 값도 유용 — [DWPose Table 7](https://arxiv.org/pdf/2307.15880)
- 실험 환경: GPU 8장, MMPose 기반. 1단계 학습 설정은 학생 단독 학습과 동일 — [DWPose 4.1절](https://arxiv.org/pdf/2307.15880)
- 공식 코드(Apache-2.0)에 MMPose용 증류 설정 파일 제공: `configs/distiller/ubody/s1_dis/rtmpose_x_dis_l__coco-ubody-256x192.py`, `s2_dis/dwpose_l-ll__coco-ubody-256x192.py`, 체크포인트 변환 `pth_transfer.py` — [IDEA-Research/DWPose GitHub](https://github.com/IDEA-Research/DWPose)
- DWPose 크기별(COCO-WholeBody val, 256×192): t 48.5 / s 53.8 / m 60.6 / l 63.1, FLOPs 0.5/0.9/2.2/4.5G — [DWPose GitHub](https://github.com/IDEA-Research/DWPose)

**ViTPose 지식 토큰·출력 증류**
- 교사 ViTPose-L → 학생 ViTPose-B(COCO val 75.8 AP): 토큰 증류 76.0(+0.2), 출력(heatmap) 증류 76.3(+0.5), 둘 다 76.6(+0.8). 학습 메모리 14,090M→15,565M — [ViTPose arXiv 2204.12484 Table 8](https://arxiv.org/html/2204.12484v3)

**RTMPose/RTMW**
- MMPose RTMPose 프로젝트 페이지는 DWPose로 증류한 133관절 전신 모델(COCO-WholeBody+UBody로 학습·증류)을 제공한다고 기재 — [MMPose RTMPose 프로젝트](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose)
- RTMW(14개 데이터셋 Cocktail14) 전신 AP: RTMW-m 256 58.2 / RTMW-l 256 66.0 / RTMW-x 256 67.2 / RTMW-l 384 70.1 / RTMW-x 384 70.2 — [MMPose RTMPose 프로젝트](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose)

**학생(현재 쓰는 모델) 기준 수치 — Halpe26 Body8**
- RTMPose-m 256×192 Halpe26: PCK@0.1 94.75, AUC 71.91, 13.93M params, 1.95 GFLOPs. RTMPose-l 256: 95.37/73.19, 28.11M. RTMPose-x 384×288: 95.74/74.82, 50.0M, 17.29G — [MMPose RTMPose 프로젝트](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose)
- Body8 = AI Challenger, COCO, CrowdPose, MPII, sub-JHMDB, Halpe, PoseTrack18(+OCHuman은 평가만) — 같은 출처

**교사 오류·신뢰도 필터링**
- 비디오 포즈 다듬기 연구(SST-A)는 현재 프레임 포즈 신뢰도가 임계값보다 낮으면 시퀀스에서 버리고 남은 포즈를 의사 정답으로 자기 학습에 사용 — [arXiv 2011.05358](https://arxiv.org/pdf/2011.05358) (검색 요약으로만 확인, 임계값 수치는 미확인)
- 3D 손 준지도 연구는 공간 제약 → 연속 프레임 간 시간 필터 순으로 신뢰 못할 의사 라벨을 거름 — [arXiv 2106.05266](https://arxiv.org/pdf/2106.05266) (요약 확인)
- 합성 동물 포즈 연구(CC-SSL)는 의사 라벨에 세 가지 일관성 검사(그중 하나가 시간 일관성, 광류로 신뢰 높은 프레임의 라벨을 낮은 프레임으로 전파)로 거짓 양성을 줄임 — [Learning from Synthetic Animals, arXiv 1912.08265](https://arxiv.org/pdf/1912.08265)
- 스포츠(세단뛰기·멀리뛰기) 연구: 여러 증강(augmentation)에서 예측이 가장 일관된 것만 의사 라벨로 고르는 방법, 라벨 50장+비라벨 영상 122개로 PCK@0.1 88.6% — [Augsburg "Self-supervised learning for human pose estimation in sports"](https://opus.bibliothek.uni-augsburg.de/opus4/files/86203/SELF-SUPERVISED_LEARNING_FOR_HUMAN_POSE_ESTIMATION_IN_SPORTS.pdf) (검색 요약만 확인, 원문 접속 실패. 기준선 수치·연도 미확인)
- Video Pose Distillation(ICCV 2021): 스포츠 영상에서 교사 포즈가 "신뢰할 만할 때만" 학생 특징을 교사 출력에 맞추게 학습(신뢰 구간만 증류) — [VPD, arXiv 2109.01305](https://arxiv.org/pdf/2109.01305)

### Inferences
- 우리 상황(운동 영상 다수, 정답 거의 없음)에는 DWPose Table 6의 "교사 logit만으로 학습" 결과가 가장 직접적인 근거다. 교사-학생 크기 차이가 l→m 정도일 때 GT 학습보다 +0.5 AP. 교사를 더 크게(RTMPose-x, RTMW-x, ViTPose-H, Sapiens) 하면 더 좋을 수도 있으나 확인된 수치는 없다.
- SimCC 기반 RTMPose 학생이면 heatmap 교사(ViTPose/Sapiens)보다 같은 SimCC 계열 교사(RTMPose-x/RTMW)가 logit 증류에 직접 맞는다. 다른 계열 교사는 좌표(하드 라벨)만 의사 라벨로 쓰게 된다.
- 몸통 관절만 보면 증류 이득이 +1 AP 안팎이라, 운동 영상 도메인 이동(특이 자세·가림)을 메우는 효과가 더 큰지 직접 실험해야 한다.
- Halpe26(26관절, 발 포함)과 교사 관절 체계(COCO-WholeBody 133, Sapiens 308)의 대응(발끝·뒤꿈치 등)을 맞춰야 한다. Halpe26 머리·목·골반 점은 133 체계에 직접 없을 수 있어 대응표 확인 필요(추론).

### Gaps
- 포즈 의사 라벨에서 "좌우 뒤바뀜(left-right swap) 자동 검출"을 정량 평가한 논문은 찾지 못함. 좌우 반전(flip) 시험 일치 검사, 앙상블 일치는 일반적인 기법이지만 효과 수치 미확인.
- 교사 앙상블(ViTPose-H + RTMW + Sapiens 일치) 의사 라벨의 효과 수치 미확인.
- RTMPose 원 논문(arXiv 2303.07399) 자체의 증류 실험 수치는 확인하지 못함(증류는 DWPose 쪽에서 수행).

## 2. 준지도·자기 학습(도메인 적응)과 비디오 시간 일관성·다시점 일관성의 효과

### Takeaway
COCO 준지도 벤치마크에서 이중 네트워크(Dual)·SSPCM·Teacher-Reviewer-Student 계열은 라벨 1K일 때 지도 학습 대비 +13~19 AP(ResNet18 31.5→50.9)로 크게 올리지만, 라벨이 많아질수록(10K) 이득이 줄어든다. 단일 mean teacher식 일관성 학습은 "붕괴(collapse)" 문제가 보고되어 두 네트워크 구조가 표준이 됐다. 다시점 삼각측량 자기지도는 주로 3D 지표로 보고된다.

### Cited Findings
- SSPCM(CVPR 2023): 위치 불일치 기반 의사 라벨 보정 모듈 + 보조 교사(총 3개 네트워크), 두 네트워크가 만든 의사 라벨의 위치 불일치로 이상 라벨 보정 — [SSPCM CVPR 2023](https://openaccess.thecvf.com/content/CVPR2023/papers/Huang_Semi-Supervised_2D_Human_Pose_Estimation_Driven_by_Position_Inconsistency_Pseudo_CVPR_2023_paper.pdf); [arXiv 2303.04346](https://arxiv.org/pdf/2303.04346)
- COCO val AP, 라벨 1K/5K/10K (ResNet18): 지도만 31.5/46.4/51.1, PseudoPose 37.2/50.9/56.0, DataDistill 37.6/51.6/56.6, Dual 44.6/55.6/59.6, SSPCM 46.9/57.5/60.7, Teacher-Reviewer-Student 50.9/60.4/62.9 — [arXiv 2501.09565 Table II](https://arxiv.org/html/2501.09565)
- 같은 표 ResNet50: 지도 34.4/50.3/56.3, Dual 48.7/61.2/65.0, SSPCM 49.4/61.6/65.4, TRS 52.2/63.5/67.6 — [arXiv 2501.09565](https://arxiv.org/html/2501.09565)
- COCO train 전체를 라벨로, COCO-WholeBody를 비라벨로 쓴 설정: 지도 ResNet50 70.9 AP → Dual 73.9, SSPCM 74.2 (ResNet101: Dual 75.3, SSPCM 75.5) — [arXiv 2501.09565](https://arxiv.org/pdf/2501.09565) (검색 요약으로 확인) → 라벨이 충분해도 비라벨 추가로 +3 AP
- TRS 방법 요소: 두 네트워크가 번갈아 교사/학생, EMA로 갱신되는 reviewer 2개, 다층 특징 학습, 교사 예측 관절 주변 패치를 섞는 Keypoint-Mix — [arXiv 2501.09565](https://arxiv.org/html/2501.09565)
- "Collapsing problem" 연구(Xie et al., Dual networks의 원 논문): 일관성 기반 방법은 몇 번 반복만에 모든 픽셀을 배경으로 예측하는 붕괴가 생김 → 두 네트워크가 서로 가르치는 구조 제안 — [arXiv 2011.12498](https://arxiv.org/pdf/2011.12498)
- Zhou et al.(arXiv 2402.11566): 단일/이중 네트워크 틀을 재검토, 더 적은 학습 시간·파라미터로 여러 준지도 벤치마크 SOTA 주장 — [arXiv 2402.11566](https://arxiv.org/pdf/2402.11566v2.pdf) (수치 미확인)
- 원천 데이터 없는(source-free) 포즈 도메인 적응(ICCV 2023)은 Mean Teacher로 믿을 만한 의사 라벨 생성 + 사람 자세 사전지식(prior) 사용 — [Prior-guided SFDA, ICCV 2023](https://openaccess.thecvf.com/content/ICCV2023/papers/Raychaudhuri_Prior-guided_Source-free_Domain_Adaptation_for_Human_Pose_Estimation_ICCV_2023_paper.pdf) (수치 미확인)
- 희소 라벨 비디오 연구(arXiv 2501.15073): 라벨 프레임에서 비라벨 프레임으로 포즈를 전파해 의사 라벨 생성. 간격 T=7(라벨 프레임 16.7%만 사용)이면 성능이 눈에 띄게 떨어짐 — [arXiv 2501.15073](https://arxiv.org/pdf/2501.15073)
- 다시점 삼각측량 자기지도(Roy et al.): 시점별 2D 예측을 다시점 일치도로 가중한 미분 가능 삼각측량 → 재투영과 맞도록 2D 검출기 자체를 학습. Human3.6M "S1만 라벨" 설정 PMPJPE 48.4mm(Kocabas EpipolarPose 60.2, Iqbal 51.4), 라벨 10% 설정 MPJPE 56.9mm. 자체 SportCenter 데이터에서 가중치 없는 삼각측량은 80.5mm vs 가중치 있는 전체 방법 66.9mm — [Roy et al. arXiv 2203.15865](https://arxiv.org/html/2203.15865v3)
- 같은 논문: 2D 검출기를 고정하면 노이즈 있는 2D로 만든 의사 라벨 오류가 고쳐지지 않는다는 점을 한계로 지적 — [arXiv 2203.15865](https://arxiv.org/pdf/2203.15865.pdf)
- 삼각측량 품질은 2D 관절 출처에 크게 좌우: GT 2D면 거의 완벽, 다른 데이터로 학습된 검출기면 저하 — [Kocabas et al. arXiv 1903.02330](https://arxiv.org/pdf/1903.02330)
- 다시점 영상의 2D를 삼각측량해 3D 의사 라벨로 시간 리프팅 네트워크 학습(Human3.6M·MPI-INF-3DHP SOTA 보고) — [Bouazizi et al. arXiv 2110.07578](https://arxiv.org/abs/2110.07578)

### Inferences
- 우리 문제는 "비라벨이 많고, 교사가 이미 강함" 상황이라 COCO 1K 준지도 설정(학생이 약함)보다 COCO 전체+비라벨 설정(+3 AP)에 가깝다. 따라서 Dual/SSPCM 같은 복잡한 상호 학습보다 "강한 교사 의사 라벨 + 필터 + 증류"가 비용 대비 낫다고 판단(추론).
- 이중 네트워크·EMA 교사 구조는 8GB에서 RTMPose-m 두 개 정도는 충분히 올라갈 것으로 보이나 실측 필요.
- 다시점 삼각측량은 사용자가 카메라 여러 대로 찍을 때만 가능. 단일 폰 영상이 주라면 적용 범위가 작다.

### Gaps
- 2D 준지도 방법을 "운동/피트니스 영상"에 적용한 정량 결과는 찾지 못함.
- 다시점 삼각측량으로 2D 지표(PCK/AP)가 얼마나 오르는지 직접 보고한 수치는 확인하지 못함(Roy et al.은 3D 지표만).

## 3. 의사 라벨을 시간 스무딩·삼각측량·3D 리프팅으로 다듬은 뒤 쓰면 얼마나 좋아지나

### Takeaway
단순 시간 스무딩의 직접 효과는 작다(TTP 논문에서 Penn Action +0.4~0.6 mPCK). 광류 전파·시간 일관성 필터는 거짓 의사 라벨을 줄이는 데 쓰이지만, "다듬은 의사 라벨로 학습 → 2D 정확도 몇 점 상승"을 깔끔하게 측정한 2D 사람 포즈 연구는 찾지 못했다.

### Cited Findings
- Test-Time Personalization 논문 Table 5: Penn Action에서 시간 스무딩을 더하면 방법별 +0.4~0.6 정도만 개선 — [TTP arXiv 2107.02133v3](https://arxiv.org/html/2107.02133v3)
- CC-SSL(합성→실제 동물): 광류로 신뢰 높은 프레임 라벨을 낮은 프레임으로 전파하는 시간 일관성 검사 — [arXiv 1912.08265](https://arxiv.org/pdf/1912.08265) (수치 미확인)
- 다시점 삼각측량 가중치 유무: 80.5mm → 66.9mm(3D MPJPE, SportCenter) — [arXiv 2203.15865](https://arxiv.org/html/2203.15865v3)
- CVPRW 2024(Suzuki et al.): 다시점 3D 추정 결과(2D에 ViTPose 사용)를 의사 라벨로 단안 3D 모델을 스포츠 영상에 비지도 파인튜닝 — [CVPRW 2024 CVsports](https://openaccess.thecvf.com/content/CVPR2024W/CVsports/papers/Suzuki_Pseudo-label_Based_Unsupervised_Fine-tuning_of_a_Monocular_3D_Pose_Estimation_CVPRW_2024_paper.pdf) (수치 미확인)

### Inferences
- 시간 스무딩은 "라벨 값을 바꾸는 도구"보다 "튀는 프레임(좌우 뒤바뀜, 순간 오검출)을 찾아 버리는 필터"로 쓰는 편이 합리적(추론). 예: 이웃 프레임 대비 관절 이동량이 뼈 길이 대비 비정상적으로 크면 그 프레임 제외.
- 3D 리프팅(예: MotionBERT류)으로 뼈 길이 일정성·좌우 대칭을 검사해 필터하는 것도 가능하나 근거 수치 없음.

### Gaps
- "스무딩/3D 리프팅으로 정제한 의사 라벨 vs 원본 의사 라벨"로 학생을 학습해 2D AP를 비교한 연구는 찾지 못함 → 직접 실험 항목.

## 4. 시험 시점 적응(TTA)·개인화

### Takeaway
같은 사람의 비라벨 영상으로 시험 시점에 적응하면 2D에서 +2.5~6.6 mPCK 개선(NeurIPS 2021 TTP). 단, 오래 적응하면 표류(drift)와 과적합이 생겨 EMA/리셋 같은 장치가 필요하다.

### Cited Findings
- TTP(Li et al., NeurIPS 2021): 자기지도 과제(관절 기반 이미지 재구성)와 포즈 추정을 Transformer로 연결, 사람별 비라벨 영상으로 시험 시 파인튜닝 — [TTP arXiv 2107.02133](https://arxiv.org/abs/2107.02133); [NeurIPS 2021](https://neurips.cc/virtual/2021/poster/26306)
- 결과(기준선 → online TTP / offline TTP): Human3.6M mPCK 85.42 → 91.70(+6.28) / 92.05(+6.63); Penn Action 85.23 → 87.75 / 88.98; BBC Pose mAcc 88.69 → 92.51 / 92.21 — [TTP v3 Table 1](https://arxiv.org/html/2107.02133v3)
- 교차 데이터(Penn Action→Human3.6M): 기준선 52.60 → online 60.14 / offline 61.04(약 +8.4) — 도메인 차이가 클수록 이득이 큼 — [TTP v3 Table 6](https://arxiv.org/html/2107.02133v3)
- 실패 사례: Penn Action online에서 업데이트 반복을 2→3회로 늘리면 88.01→76.27로 급락(단일 프레임 과적합). Human3.6M·BBC Pose는 약 600프레임 이후 이득이 줄어드는 표류 — [TTP v3](https://arxiv.org/html/2107.02133v3)
- 장기 TTA(3D, arXiv 2511.18851, 2025-11): 한 사람의 스트리밍 영상에서 연속 자기 학습의 오류 누적을 동작 이산화와 EMA 모델로의 주기적 "소프트 리셋"으로 완화, Ego-Exo4D·3DPW 평가 — [arXiv 2511.18851](https://arxiv.org/pdf/2511.18851)
- 추정 2D 입력 기반 온라인 TTA(3D): 노이즈 있는 2D 추정의 오류 전파를 줄이는 적응적 집계 — [arXiv 2503.11194](https://arxiv.org/pdf/2503.11194); 의미 인지 TTA + 가려진 2D 관절 보완 — [arXiv 2502.10724](https://arxiv.org/pdf/2502.10724v2)

### Inferences
- 개인화는 "같은 사용자·같은 운동·같은 카메라 위치"가 반복되는 앱 상황과 잘 맞는다. 다만 폰에서 온라인 학습은 무겁고 TTP는 별도 자기지도 머리가 필요한 구조라 RTMPose-m에 바로 붙이기 어렵다. 현실적 대안은 "사용자 영상 → 서버/PC에서 교사 의사 라벨 → 사용자별 작은 파인튜닝(또는 LoRA류)"(추론, 미검증).
- 표류 방지: 업데이트 횟수 제한, EMA 교사, 주기적 원래 가중치 리셋이 문헌상 공통 처방.

### Gaps
- RTMPose처럼 SimCC 기반 경량 모델에 TTA를 적용한 2D 연구 수치는 찾지 못함.
- 2026년 발표된 2D 포즈 TTA 신규 논문은 이번 검색에서 확인하지 못함.

## 5. 교사 모델 크기·속도와 8GB GPU 오프라인 라벨링 가능성

### Takeaway
ViTPose-H(632M), Sapiens-1B(1.17B, 입력 1024×768, 4.6 TFLOPs)는 파라미터 기준으로 8GB에서 배치를 작게 하면 추론 가능할 것으로 보이나, **공식 추론 VRAM 수치는 어느 출처에서도 찾지 못했다**(추정만 가능). RTMPose-x·RTMW-x(약 50M, 수십 GFLOPs)는 8GB에서 여유 있게 오프라인 라벨링 가능.

### Cited Findings
- ViTPose 크기·처리량(A100 1장, 배치 64): B 86M 944fps, L 307M 411fps, H 632M 241fps, G 약 1B — [ViTPose arXiv 2204.12484 Table 9](https://arxiv.org/html/2204.12484v3)
- ViTPose COCO val AP(256×192): S 73.8, B 75.8, L 78.3, H 79.1; 다중 데이터 학습 H 79.5, G(576×432) 81.0. ViTPose++-H 79.4. 전신 ViTPose++-H 61.2 AP. 라이선스 Apache-2.0 — [ViTPose GitHub](https://github.com/ViTAE-Transformer/ViTPose)
- ViTPose+-H 전신 122.9 GFLOPs(256×192) — [DWPose Table 1](https://arxiv.org/pdf/2307.15880)
- Sapiens(ECCV 2024): 0.3B 0.336B params 1.242 TFLOPs / 0.6B 0.664B 2.583T / 1B 1.169B 4.647T / 2B 2.163B 8.709T, 입력 1024×768. Humans-5K 전신 AP: 0.3B 53.4, 0.6B 56.2, 1B 59.4, 2B 61.1 (같은 표 DWPose-l 53.1, RTMPose-x 51.9, ViTPose+-H 48.3) — [Sapiens arXiv 2408.12569v3](https://arxiv.org/html/2408.12569v3)
- Sapiens 논문은 추론 지연·메모리를 보고하지 않고 FLOPs만 제시. 0.3B는 해상도 때문에 ViT-L 대비 약 20배 FLOPs — [Sapiens arXiv](https://arxiv.org/html/2408.12569v3)
- Sapiens-Lite: 추론 전용, 약 4배 빠름, 의존성 최소화. 체크포인트 0.3b/0.6b/1b/2b. 라이선스는 저장소 LICENSE 파일(일부 Apache 2.0 파생) — [Sapiens GitHub](https://github.com/facebookresearch/sapiens)
- 후속 Sapiens2가 포즈에서 +4 mAP 개선했다는 언급 — [ICLR 2026 포스터 페이지](https://iclr.cc/virtual/2026/poster/10010297) (검색 요약만, 세부 미확인)
- RTMPose-x 384×288 Halpe26: 50.0M, 17.29 GFLOPs. RTMW-x 384: 29.3 GFLOPs, 전신 70.2 AP. RTMPose-m 256 지연 TRT-FP16 GTX 1660Ti 2.29ms — [MMPose RTMPose 프로젝트](https://github.com/open-mmlab/mmpose/tree/main/projects/rtmpose)

### Inferences (추정, 실측 아님)
- 가중치 메모리만 계산하면 fp16 기준 ViTPose-H 약 1.3GB, Sapiens-1B 약 2.3GB, Sapiens-2B 약 4.3GB(파라미터×2바이트). 활성값은 Sapiens 1024×768 입력(패치 16 → 토큰 약 3,072개)에서 배치 1이면 수 GB 이내일 가능성이 높아 1B까지는 8GB에서 fp16/bf16 배치 1~수 장 추론이 가능해 보인다. 2B는 빠듯할 수 있음. → 실측 필요.
- 속도 추정: ViTPose-H는 A100에서 241fps(배치 64)이므로 소비자 8GB GPU에서도 초당 수십 장 수준 예상 → 영상 수만 프레임 오프라인 라벨링은 수 시간 단위로 가능(추정). Sapiens-1B는 FLOPs가 ViTPose-H(256×192) 대비 약 38배라 훨씬 느림.
- 관절 체계: Sapiens는 308관절, ViTPose는 COCO17(+전신 133), RTMW는 133, 학생은 Halpe26 → 교사별로 Halpe26 대응표 작성 필요.
- 실용 순서 제안: (1) RTMW-x/RTMPose-x(같은 SimCC 계열, 빠름)로 전체 라벨링 + logit 증류, (2) ViTPose-H·Sapiens-1B는 일부 샘플에서 앙상블 일치 검사용 "심판"으로 사용.

### Gaps
- ViTPose-H·Sapiens-0.3B/1B/2B의 8GB GPU 실측 추론 VRAM·속도: 공식 수치 없음.
- Sapiens 라이선스 정확한 종류(상업 이용 가능 여부): 이번 조사에서 확인 못함(저장소 LICENSE 파일 직접 확인 필요).
- RTMW 파라미터 수: 페이지에 없음.
