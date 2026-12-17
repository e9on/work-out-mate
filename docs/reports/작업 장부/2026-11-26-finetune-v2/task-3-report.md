# Task 3 보고: 관절 유지 머리, 특징 캐시, AUC 기준 선택

상태: 완료. 커밋 `5f63b6e` (브랜치 feat/finetune-experiment, push 안 함)

## 바꾼 것

- `ml/wom_ml/models/motionbert.py`
  - `MotionBertClassifier(..., head="mean_linear"|"joint_mlp")`. 기본값은 mean_linear이고, 1차와 코드 경로·초기화 난수 순서가 같다.
  - joint_mlp: `Flatten → Linear(17*512→2048) → BatchNorm1d → ReLU → Dropout(0.5) → Linear(2048→칸 수)`. 운동마다 하나씩 둔다.
  - `features_joint(x) -> (B,17,512)`(시간만 평균), `head_logits(feat, ex)`(특징에서 로짓; mean_linear에 (B,17,512)를 주면 관절 평균을 낸다).
  - 가중치를 읽은 직후 몸통 지문 `loaded_fingerprint`(state_dict 값의 sha256 16자)를 남기고, `weights_path`를 기록한다.
- `ml/wom_ml/feature_cache.py`(새 파일)
  - `feature_key(model, X)` = `<가중치 파일 sha256 16자>_<배열 sha256 16자(모양·dtype 포함)>_joint`. weights=None인 시험 모델은 몸통 지문을 쓴다.
  - `cached_features(model, X, key, device=None, batch_size=256, cache_dir=None)`: 기본 위치는 `ml/data/interim/feat_cache/<key>.npy`(git 밖, .gitignore의 ml/data/). 계산은 eval·no_grad 상태에서 배치로 하고, 임시 파일에 다 쓴 다음 `os.replace`로 이름을 바꾼다. 읽을 때 모양과 dtype을 확인한다.
  - 거부하는 경우: probe가 아닌 모델, 가중치를 읽은 뒤 몸통 값이 바뀐 모델(그러면 파일 해시가 몸통을 대표하지 못함).
- `ml/wom_ml/train.py`
  - DEFAULT_CFG에 `select="loss"`, `head=None`(값을 주면 model.head와 같은지 확인), `use_feature_cache=False`, `feature_cache_dir=None`을 더했다.
  - `fit(..., sample_weight=None)`
    - select=auc: 매 epoch마다 val AUC 평균(`mean_auc`, 양성·음성이 모두 있는 칸만)을 계산하고 가장 높은 epoch를 고른다. 갱신 조건은 `score > best + min_delta`라서, 같은 값이면 앞 epoch가 남는다.
    - 학습 뒤 `tune_thresholds`로 칸별 임계값을 정한다.
    - val에 쓸 수 있는 칸이 하나도 없으면 손실 기준으로 대신 고르고, 이를 `select_used`에 남긴다.
  - 결과 dict에 `select, select_used, val_auc, thresholds, feature_cache, feature_cache_seconds, head, sample_weight`를 더했다. `val_loss`는 고른 epoch의 val 손실이다.
  - `use_feature_cache=True`: probe 모델만 받는다. train·val 특징을 캐시에서 가져온 뒤 `_HeadOnly` 감싸개로 머리만 학습하고 val도 그 위에서 계산한다. state_dict는 원래 모델 것을 저장한다.
  - `sample_weight`: train 분할 행 수와 길이가 같아야 하며, 0 이상의 유한값만 받는다. `_masked_bce(..., weight=)`의 가중 평균(가려진 칸은 뺌)에만 쓴다.
  - 모델에 BatchNorm이 있으면 학습 중 크기 1 배치를 건너뛴다(BN이 없는 1차 모델은 동작이 그대로다).
  - `tune_thresholds(y, prob, names, meta)`: 맨 먼저 `assert_not_test(meta)`를 부른다. 후보는 그 칸 확률의 고유값이고 예측은 `확률 >= 임계값`이다. F1이 같으면 0.5에 가까운 값, 그것도 같으면 작은 값을 고른다. 양성이나 음성이 없는 칸은 0.5다.
  - `predict(..., thresholds=None)`: 임계값을 주면 0/1(int8)을 돌려준다. `evaluate(..., thresholds=None)`: 주지 않으면 0.5다.
  - `train_model` 결과에 `thresholds`를 더했다(`threshold: 0.5`는 1차 기록 호환용으로 남김). `final_eval`은 `train_result["thresholds"]`를 쓰고, data에 있는 그 밖의 `test_*`(v2의 own2·mendeley·rehab)도 파일에 쓴다.
  - select=loss일 때는 임계값이 모두 0.5이고, 조기 종료 판단·오류 문구도 1차와 같다.
- `ml/tests/test_models.py`: train_model 결과 키 집합에 `thresholds` 하나를 더했다.
- 새 시험
  - `ml/tests/test_models_v2.py`(15개): joint_mlp 모양·구조, probe에서는 머리만 학습되는지, features_joint, 캐시를 쓴 로짓과 쓰지 않은 로짓이 1e-5 안에서 같은지(두 머리 모두, 실가중치 포함), 캐시 재사용, 키, 몸통 변경·non-probe·잘못된 모양 거부.
  - `ml/tests/test_train_v2.py`(19개)
    - auc 선택이 '아무것도 지적 안 함' epoch를 피하는지: 가짜 모델로 1 epoch는 AUC 1이지만 손실이 크고, 2 epoch는 상수 로짓이라 AUC 0.5지만 손실이 작게 만들었다. loss 기준은 2를, auc 기준은 1을 고른다.
    - 그 밖: 동점이면 앞 epoch, mean_auc(동점과 칸 제외), 임계값(F1 최대, 0.5 대체값, 동점 처리), test·own·own2·EC3D 피험자 4 메타를 거부하는지, train_model·final_eval·predict가 임계값을 쓰는지, sample_weight, 캐시 probe와 비캐시 probe의 동등성, probe 전용 확인, BN 크기 1 배치.

## 명령·출력 요약

- Step 2(구현 전): `test_models_v2.py`는 `ModuleNotFoundError: wom_ml.feature_cache`로 수집 단계에서 실패, `test_train_v2.py`는 19개 모두 실패.
- 구현 뒤 `cd ml; python -m pytest -q`: **198 passed**(건너뜀 0, 실가중치 시험 포함), 약 38초.
- 중간에 실패한 기존 시험 2개를 고쳤다.
  - 결과 키 집합: 인터페이스에 따라 `thresholds`를 더했다.
  - 오류 문구 정규식: loss일 때 원래 문구 "검증 손실이 한 번도 좋아지지 않아…"를 그대로 쓰도록 되돌렸다.

## 판단

- AUC: 전역 Python에 sklearn 1.8.0이 있어서 `roc_auc_score`를 썼다. 동점은 sklearn 방식(반씩 셈)으로 처리한다. 새 패키지는 설치하지 않았다.
- 임계값을 정하는 건 select=auc일 때만이다. loss는 1차와 같아야 하므로 0.5로 고정했다. 따로 cfg 키를 두지 않고 select에 묶었다.
- 캐시 키는 지시대로 가중치 '파일' sha256을 쓴다. 다만 run_all의 init_from처럼 다른 체크포인트를 덮어쓰면 파일 해시와 실제 몸통이 어긋날 수 있다. 그래서 읽은 직후의 몸통 지문과 지금 지문을 비교해 다르면 ValueError를 낸다. 이 비교는 매번 약 0.1초 걸린다.
- 캐시-비캐시 학습 동등성 시험에서는 머리 파라미터를 직접 비교하지 않고 epoch별 손실·AUC(1e-3)와 고른 epoch를 비교했다. 처음에는 파라미터를 비교했는데 최대 차이가 0.006이었다. 원인은 기울기가 0 근처인 파라미터에서 AdamW가 1e-7 수준의 부동소수 차이(배치 크기에 따른 합산 순서)를 부호 차이로 키우는 것이다(최대 lr×step). 로짓 동등성(Review Focus 5)은 따로 1e-5로 확인한다. 같은 시험에서 캐시를 쓰면 몸통 forward가 1번만 일어나는 것도 확인한다.
- 업스트림 ActionHeadClassification은 dropout을 '입력 특징'에 걸지만, 여기서는 브리프 순서(숨은층 BN·ReLU 뒤)를 따랐다. 모듈 docstring에 적어 두었다.
- 브리프에 없던 작은 것들
  - BN 크기 1 배치 건너뛰기: 없으면 학습 중에 오류가 난다.
  - final_eval이 그 밖의 test_*도 쓰게 한 것: 1차 data에는 test_ec3d·test_own뿐이라 결과가 같다.
  - `select_used`로 손실 기준 대체.
- run_all.py는 건드리지 않았다(1차 단계 구조). head·select·use_feature_cache를 연결하는 건 다음 Task다.
- 소스 불균형은 다루지 않았다. sample_weight 길만 열어 두었다(fit·train_model의 키워드 인자).

## 캐시 계산 시간·VRAM(작은 확인, 합성 입력)

RTX 4060 Ti, 실가중치, joint_mlp probe, 배치 256, N=2048, (64,17,3):

| 항목 | 값 |
|---|---|
| 키 계산(가중치 파일 해시·지문·배열 해시) | 0.11초 |
| 특징 계산(첫 CUDA 준비 포함) | 14.9초(약 7.3ms/샘플) |
| 최대 VRAM | 할당 3.73GiB, 예약 4.41GiB |
| 다시 읽기 | 0.02초 |
| 캐시 크기 | 68MiB(샘플당 34KB) |

캐시는 scratchpad 임시 폴더에 썼고 프로젝트 캐시 폴더는 만들지 않았다. 실데이터 전체 학습은 돌리지 않았다.

## 우려

- 특징 캐시는 train 전체를 GPU 텐서로 올린다(샘플당 34KB, 1만 개면 약 350MB). 배치 256 계산 최대치 3.7GiB와 합쳐도 8GB 안이지만, run_all의 VRAM 상한 비율에 따라 배치를 줄여야 할 수도 있다.
- 캐시 key가 입력 배열 해시라서 data_seed(증강)가 바뀌면 새 캐시가 생긴다. 시드 세 개 × 운동 세 개 × train/val이면 파일이 늘어난다(용량은 작다).
- val이 작으면(EC3D 피험자 3 + Zenodo p03) AUC가 epoch마다 출렁여 고른 epoch가 불안정할 수 있다. min_delta(1e-4)가 AUC에도 그대로 적용된다.
- 고유값 후보로 정한 임계값은 val 양성 하나의 확률에 딱 맞춰진다. val이 작으면 test에서 경계가 흔들릴 수 있다. 중간값 후보가 더 안정적일 수 있으니 다음 Task에서 결과를 보고 정하면 된다.

## 리뷰 수정 1회차

- **Important 1** `tune_thresholds`: 임계값 후보를 정렬한 고유 확률의 인접 중점으로 바꾸고, 최저값 아래(u0/2, 전부 양성)와 최고값 위((u_max+1)/2, u_max가 1이면 1보다 조금 큰 값, 전부 음성) 후보를 더했다(`_threshold_candidates`). 평가의 `>=`는 그대로다.
  - 동점 규칙 시험의 기대값을 0.4에서 0.35로 바꿨다(후보 0.05와 0.35의 F1이 같고, 0.5에 가까운 0.35를 고름).
  - 새 시험: 임계값이 샘플 확률에서 1e-3보다 멀리 있고 ±1e-6을 흔들어도 예측이 같은지, 후보가 전부 양성·전부 음성 경우를 덮는지.
- **Minor 2**: BN 머리가 모든 배치를 건너뛰어 `nb == 0`이면 ValueError("학습한 배치가 없음…")를 낸다.
- **Minor 1**: 캐시 키의 앞부분을 가중치 파일 해시에서 `sha256({loaded_fingerprint, LITE_CFG, 몸통 dtype})` 앞 16자로 바꿨다. 파일은 더 이상 읽지 않는다. 지금 몸통 지문이 읽은 지문과 다르면 거부하는 동작은 그대로 유지한다. 새 시험: 모델을 만든 뒤 같은 경로의 파일을 덮어써도 키가 그대로이고, 새로 읽은 모델은 키가 다르다.
- **Minor 4**: 결과에 `select_fallback`을 더했다. auc를 골랐는데 val이 없으면 `"no_val"`(고정 epoch, 임계값 0.5), AUC를 낼 칸이 없으면 `"no_auc_columns"`(손실 기준), 그 밖에는 None이다.
- **Minor 7**: `fit` docstring의 sample_weight 설명에 "BN 머리(joint_mlp)에서는 가중치 0 행도 배치 통계에 들어간다"를 더했다.
- 3·5·6은 지시대로 그대로 두었다.

명령·출력:
- `python -m pytest -q tests/test_train_v2.py tests/test_models_v2.py -k "threshold or fallback or all_batches or key_follows or cache_key or feature_key"`: 15 passed, 24 deselected
- `cd ml; python -m pytest -q`: **203 passed**(건너뜀 0, 실가중치 시험 포함), 39.5초
