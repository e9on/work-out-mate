# 운동·스포츠 도메인 2D 관절 모델 파인튜닝 연구 + RTMPose/MMPose 파인튜닝 레시피

조사일: 2026-11-30. 대상: RTMPose-m(Halpe26 26점, 256x192)을 운동 영상(스쿼트 우선)에 맞게 파인튜닝하는 설계 근거.
도구 호출 약 15회 범위의 조사이므로 빠짐없는 문헌 조사는 아니다. 각 항목에 "확인함/확인 못함"을 분명히 적었다.

## 1. 운동·스포츠 영상에 사전학습 2D 포즈 모델을 파인튜닝한 논문들 — 기반 모델, 데이터 규모, 향상 폭

### Takeaway
스포츠·운동 데이터로 파인튜닝하면 수치가 크게 오른다는 근거는 여러 개다. 2D에서는 RTMPose-M을 도메인 데이터 약 1만 장으로 파인튜닝해 AP 58.7→71.2(+12.5)를 얻은 사례가 있다(아동 자세, 합성 데이터). 3D에서는 스포츠 데이터 학습으로 MPJPE가 약 69~72% 줄었다. 다만 "COCO 사전학습 2D 모델 → 운동 데이터 파인튜닝 전후"를 같은 조건에서 비교한 수치는 드물다. 라벨 양별 효과 곡선(10/50/100/…장)은 이번 조사에서 찾지 못했다.

### Cited Findings
**AthletePose3D (CVPR 2025 CVSports 워크숍, arXiv 2503.07499)**
- 데이터: 스포츠 동작 12종, 약 130만 프레임, 자세 약 16.5만 개. train/val/test는 60/20/20으로 나눔. 종목별 자세 수는 달리기 약 4만, 육상 약 5.2만, 피겨 약 7.3만 — [arXiv HTML v2](https://arxiv.org/html/2503.07499v2)
- 2D 파인튜닝: COCO 사전학습 모델(HRNet, SwinPose, ViTPose, UniFormer, MogaNet)을 3D 점을 COCO 2D 형식으로 투영한 데이터로 학습. 얼굴 점(1~4)은 손실 가중치 0. HRNet 파인튜닝 절차를 따라 **20 epoch**, lr **1e-4 → 1e-5(10 epoch 뒤) → 1e-6(15 epoch 뒤)**. 입력은 384x288(ViTPose만 256x192). 배치·동결층·증강·옵티마이저는 적혀 있지 않음 — [arXiv HTML v2](https://arxiv.org/html/2503.07499v2)
- 2D 결과(검증셋, 파인튜닝 후): HRNet은 PDJ 88.7 / AP 94.0, ViTPose는 PDJ 95.0 / AP 95.8(AP 최고), MogaNet은 PDJ 95.7 / AP 95.6. **파인튜닝 전 2D 수치는 논문에 없어서 2D 향상 폭은 계산할 수 없음.** RTMPose는 실험에 들어가지 않음 — [arXiv HTML v2](https://arxiv.org/html/2503.07499v2)
- 3D 결과(MPJPE, mm): TCPFormer는 H3.6M 학습 213.64 → AP3D 학습 65.80(약 69% 감소) → H3.6M 후 AP3D 파인튜닝 65.07. MotionAGFormer는 237.43 → 67.23(약 72% 감소) → 65.55. 초록에는 "214mm→65mm, 69% 넘게"라고 쓰고 결론에는 "70% 넘게"라고 써서 서로 조금 다름 — [arXiv HTML v2](https://arxiv.org/html/2503.07499v2), [CVF 오픈액세스](https://openaccess.thecvf.com/content/CVPR2025W/CVSPORTS/html/Yeung_AthletePose3D_A_Benchmark_Dataset_for_3D_Human_Pose_Estimation_and_CVPRW_2025_paper.html)
- 2D 각도 상관(모션캡처 대비): 2D 관절각 r = 0.75~0.66, 2D 속도 r = 0.47~0.45 — [arXiv HTML v2](https://arxiv.org/html/2503.07499v2)

**AthleticsPose (arXiv 2507.12905, 2025)**
- 육상 데이터로 학습하니 3D MPJPE가 149.38mm → 41.99mm(평균 약 70% 개선). 정답 2D 입력 조건에서 이 데이터로 학습한 모델은 29.45mm, AthletePose3D로 학습한 모델은 115.91mm(데이터셋·평가 조건이 달라 직접 비교는 안 됨). 처음부터 학습하는 것은 효과가 없어서 COCO 사전학습 가중치에서 파인튜닝했다고 함 — [arXiv 2507.12905](https://arxiv.org/html/2507.12905v1) (검색 요약으로만 확인, 본문 표는 직접 열지 않음)

**Synthetic-Child (arXiv 2603.02598, 2026) — RTMPose-M 파인튜닝의 구체적 사례(운동은 아님)**
- COCO 사전학습 RTMPose-M, 256x192, **전체 네트워크 학습**, AdamW(β 0.9/0.999), **초기 lr 5e-4 + 코사인**, **270 epoch, 배치 128**, RTX 5090 1장, MMPose 사용 — [arXiv 2603.02598](https://arxiv.org/html/2603.02598)
- 데이터: 합성 이미지 11,900장(학습 10,700 / 검증 1,200)
- 증강: 해상도 흔들기(U(0.5,1.0) 배율로 줄였다가 키움), 무작위 자르기(U(0.8,1.0)), 작은 회전(±5°)
- 결과(실제 아동 테스트, 약 300장·4명이라 저자도 예비 결과로 봄): AP 58.7 → 71.2(+12.5), PCK@0.2 71.4 → 84.5. INT8로 바꾼 뒤에도 AP 70.4
- 백본 동결(머리만 학습) 비교 실험이 있다고 하나 자세한 수치는 이번에 확인하지 못함

**M3GYM (CVPR 2025) — 피트니스 데이터셋**
- 카메라 8대, 50명 넘음, 82세션, 4,700만 프레임. 일반 피트니스 51, 필라테스 17, 요가 14세션. 2D·3D 관절, 메시, 500개 넘는 동작 라벨과 전문가 평가가 있음. **비상업 학술 연구 전용**(신청서 필요) — [프로젝트 페이지](https://finalyou.github.io/M3GYM), [CVPR 논문](https://openaccess.thecvf.com/content/CVPR2025/html/Xu_M3GYM_A_Large-Scale_Multimodal_Multi-view_Multi-person_Pose_Dataset_for_Fitness_CVPR_2025_paper.html)
- 검색 요약에는 "RTMPose AP 64.0 → 72.8(파인튜닝 후), 3D MPJPE 132.4 → 113.5mm"라고 나왔다. 그러나 PDF가 403으로 막혀 원문 표로 **확인하지 못했다**. 다른 검색 요약은 이 수치가 RTMPose 논문의 다른 표와 섞였을 가능성을 지적했다. 아래 Gaps를 볼 것

**SUMediPose 파인튜닝 (Taylor & Francis, 2026, "From sparse to dense")**
- 스쿼트 등 기능 운동이 들어간 SUMediPose로 HRNet, ViTPose, YOLO-Pose를 파인튜닝. HRNet-W48(768x576)이 가장 좋았고 59점 설정에서 MPJPE 약 27.83mm. 동작별(스쿼트 포함) 오차도 보고 — [T&F](https://www.tandfonline.com/doi/full/10.1080/21681163.2026.2727484) (검색 요약으로만 확인, 원문은 403)

**수영·멀리뛰기 등 예전 스포츠 연구**
- 수영 채널 영상: 7,146장을 라벨해 일반 스포츠 포즈로 학습한 망을 파인튜닝, 테스트에서 PCK@0.2 90.1% — [arXiv 1802.00634](https://arxiv.org/html/1802.00634.pdf) (검색 요약)
- 수영: 2,500장 라벨로 Mask R-CNN 파인튜닝, 600장으로 PCK 평가 — [arXiv 2004.09776](https://arxiv.org/pdf/2004.09776) (검색 요약, 전후 수치는 확인 못함)
- 세단뛰기·멀리뛰기: COCO 사전학습에서 시작해 **라벨 50장 + 라벨 없는 영상**(반지도 학습)으로 PCK@0.1 88.6% — [Augsburg 논문](https://opus.bibliothek.uni-augsburg.de/opus4/files/86203/SELF-SUPERVISED_LEARNING_FOR_HUMAN_POSE_ESTIMATION_IN_SPORTS.pdf) (검색 요약. PDF 서버 접속이 거부되어 기준선 수치는 확인 못함)
- 스키점프: KDSJ 데이터로 COCO2017 사전학습 ECA-HRNet 파인튜닝 — [Sci. Rep. 2023](https://www.nature.com/articles/s41598-023-32893-x) (수치 확인 못함)
- 2025년 육상 데이터셋 논문: 파인튜닝 뒤 mAP 0.875 → 0.979 — 검색 요약에 나온 내용이며 정확한 논문 URL은 확인하지 못함

### Inferences
- RTMPose-M은 도메인 데이터 약 1만 장, 전체 학습으로 AP를 10점 넘게 올릴 수 있다(Synthetic-Child). 기준선이 낮은(약 60 AP) 어려운 도메인일수록 더 많이 오를 것이다.
- 스쿼트·런지처럼 COCO에 비교적 흔한 자세는 기준선이 높아서, 향상은 대략 몇 AP 수준일 가능성이 크다. 다만 바닥에 가까운 플랭크·푸시업(옆에서 찍은 수평 자세)과 발 점은 더 오를 여지가 있다. 이는 추정이며 직접 근거는 없다.
- 라벨 수 기준점: 50장(반지도), 2,500~7,000장(수영), 1만 장(아동)이 있다. 처음에는 수백~수천 장 규모로 시작해 곡선을 직접 그리는 것이 현실적이다.

### Gaps
- M3GYM의 RTMPose 직접 추론 vs 파인튜닝 AP(64.0→72.8)는 원문 확인 실패. 사용 전에 CVPR PDF의 2D 벤치마크 표를 직접 확인해야 함.
- 같은 모델에서 라벨 수(예: 10/50/100/500/1000장)에 따른 정확도 곡선을 낸 운동·스포츠 2D 연구는 찾지 못함.
- 요가·체조·역도에서 2D 파인튜닝 전후를 비교한 수치는 이번에 확인하지 못함.

## 2. 파인튜닝 방법 — 전체/동결/일부 층/어댑터·LoRA, 하이퍼파라미터, 증강, 파국적 망각

### Takeaway
포즈 분야의 실제 사례는 대부분 **전체 파인튜닝**을 쓴다(AthletePose3D, Synthetic-Child). RTMPose 계열에서 순진하게 파인튜닝하면 원래 데이터(COCO) 성능이 크게 떨어진다(RTMPose-t COCO AP 약 68 → 39). 증류(LwF) 방식이면 62.6까지 지킬 수 있고, 함께 학습(joint)하면 66.5다. 즉 **원래 데이터를 섞어 같이 학습**하는 것이 망각을 막는 가장 확실한 방법이다. ViTPose/RTMPose용 LoRA·어댑터 연구는 찾지 못했다.

### Cited Findings
- **파국적 망각 수치(RTMPose-t)**: COCO → MPII → CrowdPose 순서로 이어서 파인튜닝하면 COCO AP가 약 68에서 한때 10 아래로 떨어짐. 그 하락의 약 85%가 MPII 학습 첫 20 epoch에 일어남. 최종 COCO AP는 정규화 없는 파인튜닝 39.44, EWC 39.7~44.5, LFL 44.36, **LwF(증류) 62.57**, IWD(제안법) 62.87, **joint 학습 66.52**, 따로 학습 67.99. Halpe-Body 26점도 실험에 들어감 — [arXiv 2409.20469](https://arxiv.org/html/2409.20469v1)
  - 주의: 이 실험은 점 정의가 다른 데이터셋으로 바꾼 경우다. 같은 Halpe26 점 정의로 운동 데이터만 추가하는 경우는 망각이 이보다 작을 것으로 추정된다(근거 없음).
- **일부 층만 학습하는 게 나은 경우(S2HAND, arXiv 2611.10416, Sapiens2-5B 손 특화)**: 머리만 학습(0.87M 파라미터)하면 HInt AUC 68.47, rank-64 어댑터 67.49, **중간 블록 38~40만 학습하면 76.56**, 마지막 블록 53~55만 학습하면 72.15. "몇 개 층을 푸느냐"보다 **어느 위치의 층이냐**가 더 중요하다는 결론. 몸·발 AP는 79.09 → 79.28로 떨어지지 않음. lr은 디코더 2e-5, 블록 2e-6, AdamW·BF16·grad clip 1.0 — [arXiv 2611.10416](https://arxiv.org/html/2611.10416)
  - 5B 크기 트랜스포머 결과라서 13.9M짜리 CNN인 RTMPose-m에 그대로 옮기기는 어렵다.
- **ViTPose + LoRA/어댑터로 포즈 도메인 적응**을 다룬 논문은 검색에서 찾지 못함. 일반 ViT용 PEFT(ExPLoRA: 블록 1~2개를 풀고 나머지는 LoRA)만 있음 — [ExPLoRA ICML 2025](https://icml.cc/virtual/2025/poster/45411)
- **하이퍼파라미터 사례**
  - AthletePose3D: 20 epoch, lr 1e-4 → 1e-5 → 1e-6 단계 감소 — [arXiv](https://arxiv.org/html/2503.07499v2)
  - Synthetic-Child(RTMPose-M): AdamW, lr 5e-4 코사인, 270 epoch, 배치 128 — [arXiv](https://arxiv.org/html/2603.02598)
  - 예전 MMPose 파인튜닝 튜토리얼: "보통 더 작은 lr과 더 적은 epoch이 필요"하며 예제는 Adam lr 1e-4. 사전학습 가중치는 `pretrained`(백본만 초기화)가 아니라 `load_from`으로 지정. 점 개수가 바뀌면 머리의 마지막 층은 불러오지 않음 — [MMPose 튜토리얼(구버전)](https://mmpose-ly015.readthedocs.io/en/cn_doc/tutorials/1_finetune.html)
- **증강**: RTMPose 공식(3절 참고)은 좌우 반전 p=0.5, 반신(half-body), 스케일 0.5~1.5, 회전 ±90°, 색 왜곡, Blur/MedianBlur p=0.1, CoarseDropout(가림) p=1.0 → stage2에서 0.5. Synthetic-Child는 해상도 흔들기·자르기·회전 ±5°처럼 약한 증강을 씀 — [MMPose 설정](https://raw.githubusercontent.com/open-mmlab/mmpose/main/projects/rtmpose/rtmpose/body_2d_keypoint/rtmpose-m_8xb512-700e_body8-halpe26-256x192.py), [arXiv 2603.02598](https://arxiv.org/html/2603.02598)
- **MMPose의 층 동결**: `optim_wrapper.paramwise_cfg`로 특정 파라미터를 동결하는 예가 공식 문서에 있음 — [MMPose train_and_test](https://mmpose.readthedocs.io/en/latest/user_guides/train_and_test.html)

### Inferences
- RTMPose-m(13.9M)은 작아서 8GB에서도 전체 학습이 가능하다. LoRA로 얻을 이득(메모리 절약)이 작다. **전체 학습 + 원래 Body7 데이터 일부 섞기(joint/replay)**를 기본으로 두고, 비교용으로 "백본 앞쪽 단계 동결"을 실험하는 구성이 근거에 맞는다.
- 망각 확인용으로 COCO/Halpe 검증셋(또는 Body8 일부)을 항상 같이 평가해야 한다. 앞의 근거에서 망각은 초기 epoch에 대부분 일어나므로, 초반 평가 간격을 촘촘히 두는 것이 좋다.
- lr은 공식 처음부터 학습값(4e-3, 배치 1024 기준)보다 한두 자릿수 낮은 1e-4~5e-4 범위가 사례와 맞는다.

### Gaps
- RTMPose에서 백본 동결 vs 전체 학습을 비교한 정량 결과(Synthetic-Child 비교 실험 수치)는 확인하지 못함.
- 운동 데이터에 원래 데이터를 어떤 비율로 섞어야 하는지 근거가 되는 연구는 찾지 못함.
- 포즈 모델 PEFT(LoRA·어댑터·프롬프트)의 운동 도메인 적용 사례는 찾지 못함.

## 3. RTMPose(MMPose) 공식 파인튜닝 방법 — 설정 구조, 체크포인트, 학습률·스케줄, SimCC, stage2

### Takeaway
공식 Halpe26 설정은 `rtmpose-m_8xb512-700e_body8-halpe26-256x192.py`이다. AdamW lr 4e-3, wd 0.05, 700 epoch(마지막 30 epoch은 stage2 약한 증강), 배치 512(8 GPU 기준), flat→cosine 스케줄, EMA로 되어 있다. 백본은 body7 사전학습 체크포인트에서 시작한다. 파인튜닝할 때는 이 설정을 상속해 `load_from`에 Halpe26 체크포인트를 넣고, 배치·lr·epoch을 줄이면 된다(공식 README 팁: 작은 데이터면 batch_size와 base_lr을 줄일 것).

### Cited Findings
**공식 설정 파일 값 (`rtmpose-m_8xb512-700e_body8-halpe26-256x192.py`)** — [MMPose GitHub raw](https://raw.githubusercontent.com/open-mmlab/mmpose/main/projects/rtmpose/rtmpose/body_2d_keypoint/rtmpose-m_8xb512-700e_body8-halpe26-256x192.py)
- max_epochs 700, stage2_num_epochs 30(epoch 670에 증강 전환), base_lr 4e-3, train_batch_size 512(검증 64), 10 epoch마다 검증
- AdamW, weight_decay 0.05, norm·bias는 decay 0, grad clip max_norm 35
- 스케줄: 처음 1000 iter 선형 warmup(시작 배율 1e-5), epoch 350~700 코사인으로 최소 lr = 0.05×base_lr(iter 단위)
- `auto_scale_lr = dict(base_batch_size=1024)`
- 코덱(SimCC): input_size (192,256), sigma (4.9, 5.66), simcc_split_ratio 2.0, normalize False, use_dark False
- 머리(RTMCCHead): in_channels 768, out_channels 26, final_layer_kernel_size 7, GAU(hidden 256, s 128, expansion 2, dropout 0, SiLU), 손실 KLDiscretLoss(beta 10, label_softmax True, target weight 사용), flip_test 켬
- 백본: CSPNeXt P5, deepen 0.67, widen 0.75, SyncBN, SiLU. `init_cfg`로 RTMPose-m body7 사전학습 체크포인트의 `backbone.` 접두어만 불러옴
- stage1 증강: RandomFlip(p 0.5), RandomHalfBody, RandomBBoxTransform(scale 0.5~1.5, rotate ±90°), PhotometricDistortion, Albumentation[Blur p0.1, MedianBlur p0.1, CoarseDropout p1.0, 구멍 1개, 크기 0.2~0.4]
- stage2 증강: shift_factor 0(이동 없음), scale·회전은 그대로, PhotometricDistortion 뺌, CoarseDropout p0.5
- 학습 데이터 7종(COCO-WholeBody, AIC, CrowdPose, MPII, JHMDB, Halpe, PoseTrack18)을 `KeypointConverter`로 Halpe 26점에 맞춤. 검증은 OCHuman을 더한 8종(=Body8)
- 훅: EMAHook(ExpMomentumEMA, momentum 0.0002), PipelineSwitchHook(epoch 670), best 체크포인트는 AUC 기준
- 평가: PCKAccuracy(0.1), AUC

**공식 체크포인트·성능** — [RTMPose README](https://github.com/open-mmlab/mmpose/blob/main/projects/rtmpose/README.md)
- RTMPose-m Halpe26 256x192: Body8 PCK@0.1 **94.75**, AUC **71.91**, 파라미터 13.93M, 1.95 GFLOPs
- 체크포인트: `https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/rtmpose-m_simcc-body7_pt-body7-halpe26_700e-256x192-4d3e73dd_20230605.pth`
- Body7 = AI Challenger, COCO, CrowdPose, MPII, sub-JHMDB, Halpe, PoseTrack18. Body8 = Body7 + OCHuman(평가용)
- README의 학습 팁: 데이터가 작으면 `batch_size`와 `base_lr`을 줄일 것. "How to Train"은 MMPose Train&Test 문서로 연결만 해 둠

**RTMPose 논문(arXiv 2303.07399)의 학습 설정·기법별 효과** — [arXiv HTML v2](https://arxiv.org/html/2303.07399v2)
- AdamW, lr 0.004, flat-cosine, warmup 1000 iter, 배치 1024, wd 0.05(m/l) / 0(t/s), EMA 0.9998(s/m/l), 사전학습 210 epoch, 파인튜닝 420 epoch, A100 8장
- 두 단계 증강: 강한 단계(스케일 [0.6,1.4], 회전 80, Cutout p1) → 약한 단계 30 epoch(이동 끔, 회전 작게, Cutout p0.5)
- COCO val AP 기법별 효과: UDP 히트맵 사전학습 +0.6(69.7→70.3), EMA +0.1, flat-cosine +0.3, GAU(self-attention) +0.5, 온도 τ=0.1 +0.8, 축별 σ +0.1, 7x7 kernel +0.5, 270/420 epoch +0.2/+0.4, **COCO+AIC 여러 데이터 학습 +1.6**(73.7→75.3)
- SimCC σ = √(W_S/16)(W_S는 축별 bin 수)
- RTMPose-m COCO AP 75.8, i7-11700 CPU 90+ FPS, GTX 1660 Ti 430+ FPS — [arXiv 초록](https://arxiv.org/abs/2303.07399)
- 논문 표에는 AP-10K 등 다른 데이터에 "AIC+COCO 사전학습 후 해당 데이터로 파인튜닝"한 결과가 있음(수치는 이번에 따로 뽑지 않음) — [검색 요약](https://arxiv.org/pdf/2303.07399)

**MMPose 실행 옵션** — [MMPose train_and_test 문서](https://mmpose.readthedocs.io/en/latest/user_guides/train_and_test.html)
- `--amp`: 혼합정밀도. 문서는 정확도를 떨어뜨리지 않고 시간·메모리를 줄인다고 설명
- `--auto-scale-lr`: 실제 배치/원래 배치 비율로 lr을 자동 조정
- `load_from`만 쓰면 가중치만 불러오고 학습 상태는 새로 시작. `--resume`은 학습 상태까지 이어 감
- `--cfg-options key=value`로 설정 덮어쓰기
- `paramwise_cfg`로 파라미터 동결 예시 있음

### Inferences
- 실제 파인튜닝 설정 예시: `_base_`로 공식 halpe26 설정을 상속하고, `load_from=<위 체크포인트>`로 둔다. 26점 정의가 같으므로 머리까지 전부 불러올 수 있다. 백본 `init_cfg`는 지워도 된다(load_from이 덮어씀). 데이터는 운동 데이터 + Body7 일부(망각 방지)를 `CombinedDataset`으로 섞는다.
- 스케줄 예: 50~100 epoch, base_lr 2e-4~5e-4(작은 배치 기준), warmup 짧게, 후반 절반 코사인, 마지막 5~10 epoch을 stage2로. 이는 공식값과 사례를 바탕으로 한 추정이며 검증된 레시피가 아니다.
- SimCC 코덱·머리 설정은 바꾸지 않는 것이 체크포인트를 그대로 쓰는 데 유리하다.
- 운동 앱은 대부분 사람이 서 있는 방향이므로 회전 ±90°는 플랭크·푸시업(수평 자세)에는 도움이 될 수 있다. 스쿼트만 따지면 너무 강할 수 있다(추정).

### Gaps
- MMPose 공식 문서에 RTMPose "파인튜닝 전용" 권장 lr·epoch 수치는 없다(README 팁은 "줄여라" 수준). 이슈 트래커에서 Halpe26 파인튜닝 lr에 대한 공식 답변은 찾지 못했다.
- README가 10만 자에서 잘려 끝부분 약 1천 자는 읽지 못했다.

## 4. GPU 8GB 1장에서 RTMPose-m(256x192) 학습 — 배치·혼합정밀도·누적·학습 시간

### Takeaway
8GB에서 RTMPose-m 학습 메모리·시간을 직접 보고한 출처는 찾지 못했다. 쓸 수 있는 수단은 `--amp`, 배치 축소 + `auto_scale_lr`(base 1024), `optim_wrapper`의 `accumulative_counts`(MMEngine 기능), SyncBN→BN 변경이다.

### Cited Findings
- 공식 배치는 GPU 8장 × 64 = 512. `auto_scale_lr` base_batch_size 1024 — [공식 설정](https://raw.githubusercontent.com/open-mmlab/mmpose/main/projects/rtmpose/rtmpose/body_2d_keypoint/rtmpose-m_8xb512-700e_body8-halpe26-256x192.py)
- `--amp`로 혼합정밀도를 켤 수 있다 — [MMPose 문서](https://mmpose.readthedocs.io/en/latest/user_guides/train_and_test.html)
- RTMPose-M 파인튜닝 사례에서 배치 128을 RTX 5090(32GB) 1장으로 학습(학습 시간 보고 없음) — [arXiv 2603.02598](https://arxiv.org/html/2603.02598)
- MMPose 기반 다른 논문들은 COCO에서 배치 64, MPII에서 16을 씀 — [RSPose arXiv 2511.13857](https://arxiv.org/pdf/2511.13857) (검색 요약)
- 모델 크기: 13.93M 파라미터, 1.95 GFLOPs(256x192) — [RTMPose README](https://github.com/open-mmlab/mmpose/blob/main/projects/rtmpose/README.md)

### Inferences
- 13.9M·1.95 GFLOPs 정도면 8GB + AMP에서 배치 64 안팎이 들어갈 가능성이 높다(추정. 실측 필요). 32GB에서 배치 128이 돌았다는 사례와도 맞는다.
- 1장 학습이므로 `SyncBN`을 `BN`으로 바꾸는 것이 안전하다(MMPose 1장 학습 관행, 출처 미확인).
- 실제 배치를 공식 512에 맞추려면 `optim_wrapper=dict(accumulative_counts=8)`처럼 누적할 수 있다. 다만 BN 통계는 작은 배치 기준이 된다. 파인튜닝에서는 lr을 직접 정하는 편이 단순하다.
- Windows에서는 데이터 로더 병목(num_workers)이 학습 시간을 좌우할 수 있다. 수천~1만 장, 100 epoch이면 몇 시간~하루 수준으로 추정되지만 근거 수치는 없다.

### Gaps
- 8GB GPU에서의 RTMPose-m 메모리 사용량·epoch당 시간 실측 보고는 찾지 못함.
- MMPose 이슈에서 RTMPose 단일 GPU OOM/학습 시간 관련 글은 이번 검색에 나오지 않음.

## 5. "스포츠 데이터로 파인튜닝하니 오차가 몇 % 줄었다" 수치 모음

### Takeaway
확인한 수치는 대부분 3D다(AthletePose3D 약 69~72%, AthleticsPose 약 70% MPJPE 감소). 2D는 RTMPose-M 아동 도메인 AP +12.5, PCK@0.2 +13.1이 원문으로 확인한 유일한 RTMPose 전후 비교다.

### Cited Findings
| 연구 | 모델 | 지표 | 전 → 후 | 감소/증가 | 출처 |
|---|---|---|---|---|---|
| AthletePose3D | TCPFormer(3D) | MPJPE mm | 213.64 → 65.80 | 약 -69% | [arXiv](https://arxiv.org/html/2503.07499v2) |
| AthletePose3D | MotionAGFormer(3D) | MPJPE mm | 237.43 → 67.23 | 약 -72% | [arXiv](https://arxiv.org/html/2503.07499v2) |
| AthletePose3D | H3.6M 후 AP3D 파인튜닝 | MPJPE mm | 65.80 → 65.07(TCPFormer) | 약 -1% 더 | [arXiv](https://arxiv.org/html/2503.07499v2) |
| AthleticsPose | 3D 모델 | MPJPE mm | 149.38 → 41.99 | 약 -70% | [arXiv](https://arxiv.org/html/2507.12905v1) (검색 요약) |
| Synthetic-Child | RTMPose-M(2D) | AP / PCK@0.2 | 58.7 → 71.2 / 71.4 → 84.5 | +12.5 / +13.1 | [arXiv](https://arxiv.org/html/2603.02598) |
| M3GYM | RTMPose(2D) | AP | 64.0 → 72.8 | +8.8 | **확인 못함**(검색 요약만) |
| 연속 학습 망각 | RTMPose-t | COCO AP | 67.99 → 39.44(순진한 파인튜닝) | 망각 -28.5 | [arXiv](https://arxiv.org/html/2409.20469v1) |

### Inferences
- 3D의 큰 감소폭(약 70%)은 주로 "실내 일상 동작(H3.6M) → 스포츠" 분포 차이 때문이다. 2D RTMPose-m(이미 7개 데이터로 학습)에서는 이만큼의 비율을 기대하기 어렵다.
- 앱에서 기대할 만한 2D 향상은 "몇 AP ~ 10 AP 남짓"이 현실적인 범위로 보인다(추정).

### Gaps
- AthletePose3D 2D 파인튜닝 전(COCO 사전학습 그대로) 수치는 논문에 없음.
- 운동(스쿼트·런지·푸시업·플랭크·데드리프트)에서 RTMPose 2D 전후 비교를 원문으로 확인한 출처는 없음. M3GYM 원문 확인이 가장 우선.
