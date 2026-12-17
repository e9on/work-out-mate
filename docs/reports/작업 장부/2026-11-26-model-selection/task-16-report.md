# Task 16 보고: 후보 9~11 사전학습 관절 몸통

상태: DONE_WITH_CONCERNS (가중치 대기)

## 구현
- `ml/wom_ml/models/pretrained_skel.py`: `AGFormerClassifier(heads, weights, freeze="probe"/"full", variant="s")`.
  MotionAGFormer 몸통 -> rep_logit (B,T,17,512) -> 시간 평균 (B,17,512) -> `motionbert._joint_mlp` 재사용(2048, BN, dropout 0.5).
  `features_joint`, `head_logits`, `param_groups`(full: 몸통 lr x0.1), `backbone_fingerprint`/`loaded_fingerprint`는 MotionBertClassifier와 같은 모양이라 특징 캐시를 쓸 수 있다.
- 가중치 없음: `NoWeightsError(FileNotFoundError)`, `.status == "skipped_no_weights"`. `build_or_skip(...)`은 (None, "skipped_no_weights") 또는 (모델, "ok").
- 9·10번: 새 코드 없음. 전체 19개 운동 heads로 생성·순전파(probe/full) 테스트만 추가.
- 외부 코드: `ml/third_party/MotionAGFormer/` (gitignore 경로, 커밋 안 됨). LICENSE(Apache-2.0)·SOURCE.md 포함.

## 라이선스 결정
- MotionAGFormer 저장소: Apache-2.0 -> 허용, PoseFormerV2로 안 바꿈. SHA 4756fd1eb7cc73f0e991f091ff2280e030ab85f3.
- 주의: `model/modules/ctrgc.py`는 CTR-GCN(CC BY-NC)에서 가져왔다고 머리말에 적혀 있다. MotionAGFormer.py가 import하지 않으므로
  ctrgc.py·ctr_attention.py·metaformer.py는 지웠다(복사본에 비상업 코드 없음).
- 가중치는 H36M으로 학습. 저장소 라이선스는 Apache-2.0이지만 H36M 데이터 자체는 학술 라이선스라 상업 배포 시 가중치 사용 여부를 따로 확인할 것(MotionBERT도 같은 사정).
- 받은 코드는 데이터로 취급: 필요한 모델 파일만 남기고 스크립트 실행 안 함.

## 길이 처리 결정 (T=64)
시간 쪽 GCN이 `BatchNorm1d(num_nodes=n_frames)`라 가중치 모양이 프레임 수에 묶인다(시간 위치 임베딩은 없음). MotionBERT식 "임베딩 잘라 쓰기"는 불가.
입력 시간축을 선형 보간으로 n_frames(S=81)에 맞춘다. 우리 조각은 이미 64프레임 재추출이라 시간 속도가 초와 무관해 의미 변화가 없다.
기본 변형 S(26층, dim 64, 81프레임, 4.8M). B/L(243)은 3.8배 늘려야 하고 무거워 기본에서 제외. XS(27)·B·L은 `variant`로 가능.
파라미터 수(3D 머리 포함, 공개 표와 일치): XS 2,241,531 / S 4,817,119 / B 11,723,811 / L 19,007,111.

## 받아야 할 가중치 (아직 안 받음, 사용자 허락 대기)
| 항목 | 값 |
|---|---|
| 이름 | MotionAGFormer-S, H3.6M 사전학습(81프레임) |
| 우리 경로 상수 | `ml/weights/motionagformer_s_h36m.bin` (`pretrained_skel.DEFAULT_WEIGHTS`) |
| URL | https://drive.google.com/file/d/1DrF7WZdDvRPsH12gQm5DPXbviZ4waYFf (README 평가 표 S 행 H3.6M download) |
| 업스트림 파일명 | `motionagformer-s-h36m.pth.tr`(README 예시 기준, 보장 아님) -> 위 이름으로 바꿔 둔다 |
| 크기 | 알 수 없음(README에 없음). 4.8M 파라미터 -> 가중치만 약 19MB, 옵티마이저 상태 포함이면 약 60MB 추정 |
| 라이선스 | 저장소 Apache-2.0(위 H36M 주의) |
- 다른 변형 필요 시: XS 1Pab7cPvnWG8NOVd0nnL1iqAfYCUY4hDH(27f), B 1Iii5EwsFFm9_9lKBUPfN8bV5LmfkNUMP(243f), L 1WI8QSsD84wlXIdK1dLp6hPZq4FPozmVZ(243f).
- 형식은 업스트림 `{'model': {'module.'+키}, 'min_mpjpe', ...}` 가정(train.py에서 확인). 실제 파일로 로드 확인은 못 했다(합성 체크포인트로만). 받은 뒤 `AGFormerClassifier(heads, DEFAULT_WEIGHTS, "probe")`로 missing=0 확인 필요.
- MotionBERT-Lite 가중치(9·10번)는 이미 있다.

## 테스트 / TDD
- RED: `test_ms_pretrained.py` 작성 후 `ImportError: cannot import name 'pretrained_skel'`.
- GREEN: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_pretrained.py tests/test_motionbert.py -q` -> 35 passed (48초).
  (중간에 테스트 쪽 버그 1건: 지역 클래스는 pickle 불가 -> 모듈 수준으로 이동.)
- 브리프 2종(`test_agformer_loads_weights_or_skips`, `test_forward_shapes`) + 합성 체크포인트 로드(키 일치·unexpected는 head.*만), 안전하지 않은 pickle 거부, 길이 보간, probe/full 학습 대상·lr 그룹, 머리 모양, 파라미터 수, sys.path/'model' 이름 미오염, 9·10번 전체 heads.

## 파일
- 새로: `ml/wom_ml/models/pretrained_skel.py`, `ml/tests/test_ms_pretrained.py`
- 비커밋: `ml/third_party/MotionAGFormer/`

## 자기 검토 / 우려
1. 전체 19개 운동에 joint_mlp 머리를 각각 붙이면 머리만 약 3.4억 파라미터(운동당 17.8M)다(probe 몸통 4.8M). MotionBERT 9·10번도 같다. 8GB VRAM·optimizer 상태(AdamW x3)를 Task 19에서 확인하고, 필요하면 운동별로 머리 하나씩만 올리는 방식을 고려할 것.
2. 가중치로 실제 로드·순전파는 미검증(합성만). 키 불일치가 있으면 missing으로 즉시 RuntimeError.
3. 특징 캐시 키는 몸통 지문 + MotionBERT의 LITE_CFG + dtype이다. AGFormer는 지문이 달라 충돌은 없지만 cfg 항목이 의미 없는 상수다(동작엔 문제 없음).
4. 입력 분포 차이: 업스트림은 H36M 카메라 좌표 root-relative 2D(CPN/SH, conf 포함) 학습. 우리는 crop_scale 정규화라 MotionBERT와 같은 방식의 차이가 있다.
5. 시간 GCN 보간(64->81)은 근거는 있지만 성능 영향은 실험 전엔 모른다.
