# Task 18 보고: 후보 13~15 영상 모델

## 구현
`ml/wom_ml/models/video.py` — `VideoClassifier(heads, arch, pretrained, freeze)`, `build_or_skip`, `clips_to_input`.
- 입력 (B,16,3,H,W) uint8(또는 0~1 float). 모델 안에서 쌍선형(antialias) 크기 줄이기 + 가중치별 평균·표준편차 정규화.
- 운동별 머리 `Sequential(Dropout, Linear)` ModuleDict, 없는 운동은 KeyError. probe/full은 pretrained_skel과 같은 방식(requires_grad 끄기, train() 오버라이드로 몸통 eval, full은 몸통 lr 1/10 `param_groups`).
- 가중치 없으면 `pretrained_skel.NoWeightsError`(status=skipped_no_weights)를 그대로 재사용.
- 13 `tsm_mbv2`: 순수 PyTorch MobileNetV2 + 시간 이동(blockres, shift_div 8, 잔차 있는 10개 블록). 원 저장소와 같은 층 이름이라 공개 체크포인트 키를 접두어(module.base_model.)만 떼고 읽음. 16프레임 중 8프레임 균등 추출(사전학습 분할 수), 프레임별 특징 평균(avg consensus). 기본 크기 224.
- 14 `x3d_s`: pytorchvideo `create_x3d`(S 설정) 그대로, 분류층만 버리고 2048차원 특징. 고정 풀링 커널을 AdaptiveAvgPool3d로 바꿈(가중치 없는 층). 기본 크기 160.
- 15 `videomae_s`: transformers `VideoMAEModel`(384차원, 12층, 16프레임, tubelet 2) + fc_norm. pretrained는 HF 폴더. 기본 크기 224.
- `grad_accum`: 모델은 안 쓰고 `VideoClassifier.train_defaults(arch)` / `ARCHS[arch]`에 batch_size·grad_accum·size로 정의(VideoMAE 4x4=16, X3D 8x2, TSM 16x1). Task 19 학습 루프가 읽음.

### 13번 결정: MoViNet 대신 TSM-MobileNetV2
MoViNet은 PyPI에 패키지가 없고(`pip download movinets` 실패) pytorchvideo에도 없어 외부 저장소(Atze00) 코드를 third_party로 복사해야 하며 스트리밍 버퍼 구조가 무겁다. TSM은 구조가 단순해 라이브러리 없이 직접 구현했고 가중치 라이선스도 MIT. 브리프의 "둘 다 되면 MoViNet"에는 어긋나지만 "구현 의존성" 기준으로 TSM을 택함. `movinet_a0`는 NotImplementedError. MoViNet을 꼭 원하면 Atze00 코드 복사 허락을 따로 받아야 함.

## 설치(전역 Python 3.11, torch 2.11.0+cu126·numpy 2.4.4 불변 확인)
pytorchvideo 0.1.5(--no-deps; av 의존성 회피), fvcore 0.1.5.post20221221, iopath 0.1.10, parameterized 0.9.0, portalocker 4.4.2, yacs 0.1.8, tabulate 0.10.0, termcolor 3.3.0, transformers 5.24.1(huggingface_hub 2.4.0, tokenizers 0.23.3, safetensors 0.8.0). 전부 `ml/requirements.txt`에 기록. pip가 pytorchvideo의 av 의존성 충돌 경고를 냈지만 X3D 구성에는 불필요.

## 테스트
`ml/tests/test_ms_video.py` 16개 통과(20초, CPU, `OMP_NUM_THREADS=4`). 내용: 아키텍처별 모양, 가중치 없을 때 skip(3종), movinet 미구현·잘못된 인자, probe/full 고정·학습률, TSM 이동 규칙, TSM 8프레임·이동 블록 10개, 세 모델의 합성 체크포인트 왕복 로드, train_defaults·clips_to_input.
TDD: RED는 video.py를 치우고 돌려 수집 오류(import 실패)로 확인. 정직하게 적으면 구현을 먼저 쓰고 테스트를 뒤에 썼으므로 순서는 엄밀한 TDD가 아니다. GREEN은 첫 실행에 전부 통과(실패 후 수정 사이클 없음).

## 파일
- ml/wom_ml/models/video.py (새), ml/tests/test_ms_video.py (새), ml/requirements.txt (수정)
- ml/data, ml/weights에는 쓰지 않음. 가중치 다운로드 없음.

## 자기 검토 / 우려
- TSM 체크포인트 키 대응은 원 저장소 코드 기억과 WebFetch로 확인한 README에 근거하며 실제 파일로는 미검증(합성 체크포인트만). 받은 뒤 load_report의 missing이 비어야 하고, 아니면 RuntimeError로 즉시 드러난다. 같은 이유로 TSM shift_div=8이 MobileNetV2에 맞는지(파일명 shift8)도 파일 로드 뒤 확인 필요.
- X3D는 사전학습이 13프레임이고 우리는 16프레임을 넣는다(시간 합성곱이라 동작하나 분포가 조금 다름).
- VideoMAE-S 가중치 라이선스는 CC-BY-NC-4.0이라 상업 출시 의도(메모리)와 충돌: 비교 실험용으로만, 배포 후보에서는 제외해야 한다. HF 모델 카드에서 파일 크기·정규화 값은 확인하지 못했다(ImageNet 평균·표준편차 사용, 일반적 설정).
- VideoMAE를 `from_pretrained`로 읽을 때 폴더에 model.safetensors(또는 pytorch_model.bin)가 있어야 한다. 외부 파일이므로 safetensors를 권장.
- X3D 가중치(.pyth)는 torch.load(weights_only=True)로 읽는다. 텐서만 든 딕셔너리라 통과해야 하나 실제 파일은 미확인.

## 받아야 할 가중치 표 (사용자 허락 전, 받지 않음)
| 후보 | 이름 | URL | 파일명(두는 곳 ml/weights/) | 크기 | 라이선스 | 학습 데이터 |
|---|---|---|---|---|---|---|
| 13 | TSM MobileNetV2, 8프레임, blockres, shift8 | https://hanlab18.mit.edu/projects/tsm/models/TSM_kinetics_RGB_mobilenetv2_shift8_blockres_avg_segment8_e100_dense.pth (저장소 mit-han-lab/temporal-shift-module README) | TSM_kinetics_RGB_mobilenetv2_shift8_blockres_avg_segment8_e100_dense.pth | 미확인(약 10~15MB 추정) | MIT | Kinetics-400 (README 표 69.5%) |
| 14 | X3D-S (pytorchvideo model zoo) | https://dl.fbaipublicfiles.com/pytorchvideo/model_zoo/kinetics/X3D_S.pyth | X3D_S.pyth | 미확인(약 15~30MB 추정) | Apache-2.0 | Kinetics-400 |
| 15 | VideoMAE-S 미세조정 | https://huggingface.co/MCG-NJU/videomae-small-finetuned-kinetics (config.json, model.safetensors 등 폴더째) | videomae-small-finetuned-kinetics/ (폴더) | 미확인(약 90MB 추정, 22M 파라미터) | CC-BY-NC-4.0(비상업) | Kinetics-400 미세조정(자기지도 사전학습 후) |
URL 중 13번은 WebFetch로 README에서 확인, 14번은 pytorchvideo 모델 zoo 표기를 기억에서 가져왔으니 받기 전에 한 번 더 확인 필요. 크기 칸의 추정값은 확인하지 못한 값이다.

## 메모리 어림 (RTX 4060 Ti, fp16 autocast, 224 uint8 입력 학습 한 스텝 최대 할당, 다른 프로세스 약 1GB 별도)
| 모델 | 몸통 파라미터 | probe 배치 4 / 16 | full 배치 4 / 8 / 16 |
|---|---|---|---|
| TSM-MBv2 (8프레임 x224) | 2.2M | 0.24 / 0.97 GB | 1.37 / - / 5.37 GB |
| X3D-S (x160) | 3.0M | 0.18 / 0.60 GB | 0.94 / 1.85 / 3.64 GB |
| VideoMAE-S (x224) | 21.9M | 0.25 / 0.61 GB | 1.43 / - / 5.41 GB |
세 모델 모두 8GB에서 실효 배치 16이 한 번에 들어간다(기본 batch_size는 브리프의 VideoMAE 4를 따르고 나머지는 보수적으로 잡음). 무작위 입력 기준이라 실제 데이터 적재 비용은 포함하지 않음.

---
## 수정 보고 (리뷰 반영)
바꾼 것 (ml/wom_ml/models/video.py)
1. Important: `_apply_freeze` 끝에서 probe면 `backbone.eval()`을 호출. 생성 직후 .train()/.eval() 없이 바로 써도 BatchNorm 통계가 안 변한다.
2. Minor: VideoMAE 경로가 폴더가 아니거나, 폴더에 config.json·(model.safetensors|pytorch_model.bin)이 없으면 HF를 부르기 전에 NoWeightsError. `build_or_skip`이 (None, "skipped_no_weights")를 준다.
테스트 추가 (ml/tests/test_ms_video.py, 5개 늘어 총 21개)
- test_probe_backbone_is_eval_right_after_construction[3종]: 생성 직후 training False, 모드 호출 없이 forward 뒤 몸통 state_dict(BN 통계 포함) 불변, full은 training True. 수정 줄을 빼고 돌리면 3개 모두 FAILED(RED 확인), 복원 후 통과.
- test_missing_keys_rejected: TSM·X3D 체크포인트에서 키 일부를 빼면 RuntimeError("가중치에 없는 몸통 키").
- test_videomae_empty_or_file_path_skips: 빈 폴더, 파일 경로 둘 다 skip.
명령: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_video.py -q` 출력: `21 passed, 7 warnings in 19.34s`
