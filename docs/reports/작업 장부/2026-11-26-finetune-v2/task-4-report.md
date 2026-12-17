# Task 4 보고: v2 실행 설정, 단계 실행, 비교 대상, 보고서 절

상태: 구현·시험·dry-run·smoke 끝. 전체 학습(run_all 전체)과 보고서 문서 갱신(Step 5·6)은 지시대로 하지 않았다(리뷰 뒤 사용자가 실행).
커밋: `0bf69ff feat(ml): 2차 실행 설정과 단계 실행(...), anyError 평가, 보고서 v2 절`

## 바꾼 것

| 파일 | 내용 |
|---|---|
| `ml/configs/experiments_v2.yaml` (새) | `version: 2`, `runs_dir: runs/v2`, 단계 rules·small·raw_lr·mb2_probe·mb2_full(브리프 값 그대로). 학습 단계 모두 `balance_sources: true`, `common.select: auc`. mb2_full `batch_size: 12`, `oom_fallback_batch: 8`. raw_lr `single_seed: true`(결정적). `smoke: {max_epochs: 2, patience: 1}` |
| `ml/scripts/run_all.py` | 설정의 `version: 2`면 `main_v2`. `validate_v2`(단계 목록, 학습 단계 설정 어디에든 `test*` 문자열 금지, train/val만, full 배치 ≤16·body_lr_ratio 0.1·init_from=앞선 같은 머리 probe, probe는 init_from·OOM 대체 금지), `plan_v2`, `_print_plan_v2`(dry-run), `run_seed_v2`, `summarize_v2`, `run_rules_v2`, `--smoke`(epoch 축소 + 기본 폴더 `runs/v2_smoke`), `--runs` 기본은 1차 `runs/`·2차 `runs_dir`. 1차 경로는 그대로(1차 시험 통과) |
| `ml/wom_ml/rules_v2.py` (새) | 규칙 입력: test_own(1차와 같음), test_own2(own._lite_load, 마지막 반복 제외, mediapipe 경로), test_mendeley(포즈 JSON Halpe26 원 키포인트 그대로, halpe 경로, 반복 경계는 로더 meta start·end·bottom), test_rehab(스쿼트만, 엉덩이·무릎·발목을 Halpe 11~16에, 발 점 점수 0 → 뒤꿈치 판정 안 함, 30fps 시각). `split_metrics`: anyError = kneeIn 또는 shallow, 종류 칸 아는 분할만 kneeIn·shallow F1 |
| `ml/wom_ml/raw_lr.py` (새) | T×17×3 평탄화 → StandardScaler → 칸마다 LogisticRegression(class_weight balanced, sample_weight). C는 운동마다 val AUC 평균(양성·음성 있는 칸)으로 0.01/0.1/1 중(동점이면 작은 C), 임계값은 `tr.tune_thresholds`(val). train 한 클래스 칸은 상수 확률(constant_columns 기록). 결과 모양은 train_model/final_eval과 같다 |
| `ml/wom_ml/metrics.py` | `app_style`을 **알려진 칸 기준**으로: 행 일부 -1이면 알려진 칸만 보고, 모르는 칸 지적은 잡음도 오지적도 아님. 전부 -1인 행만 뺀다(1차 데이터는 일부 -1 행이 없어 값 동일 — 시험으로 확인). 새 `auc`, `any_error`(AUC·F1·잡은 오류·오지적), `any_error_by`(소스별) |
| `ml/wom_ml/train.py` | `score_split`(신경망·raw_lr 공용: 칸별 auc, any_error, any_error_by_source, by_yaw), `evaluate`가 이를 사용(값은 예전과 같고 키만 늘어남). `balance_source_weights`(그 운동 행 안에서 소스별 가중치 합이 같게, 평균 1) |
| `ml/wom_ml/report.py` | `render_report_v2`(표 5개), `update_doc_v2`(START_V2~END_V2만, 표식이 없으면 문서 끝에 새 절로 붙임, 반쪽 표식은 ValueError), `collapse`. `main` 기본은 2차 절만 갱신(`--version 1`이면 예전처럼 1차 절만) |
| `ml/wom_ml/sources/mendeley.py`, `rehab24_6.py` | meta에 `start`·`end`·`bottom`(프레임 번호)만 추가(규칙이 같은 경계를 쓰려고). X·라벨·분할은 그대로 |
| `ml/wom_ml/sources/own.py` | `raw_sets`의 lite 세트 만들기를 `lite_raw_set`으로 뗌(own2가 같이 씀). 동작 동일 |
| `ml/scripts/rules_baseline.py` | `run_node(..., bundle=None)` — v2는 `runs/v2/rules/run_rules.cjs`에 묶어 1차 `runs/rules`를 건드리지 않음 |
| 시험 | `tests/test_run_all_v2.py`(19), `tests/test_report_v2.py`(8), `tests/test_metrics.py`에 5개(행 일부 -1 사례 포함) |

## 명령·출력 요약

- 시험 먼저 작성 → 실패 확인(모듈·함수 없음 11개 실패) → 구현.
- `cd ml; python -m pytest -q` → **240 passed**(건너뜀 0, node·esbuild 규칙 실행 시험 2개 포함: 1차 deep/shallow, 새 REHAB 발 점 없는 입력).
- 1차 결과 폴더(`ml/runs/rules` 등) 수정 시각 그대로(11-25), `git status`에 runs 없음(git 밖).

## dry-run 계획(`python ml/scripts/run_all.py --config ml/configs/experiments_v2.yaml --dry-run`)

- [rules] 앱 규칙, 평가 test_own·test_own2·test_mendeley·test_rehab
- [small] GRU, lr 1e-3, 배치 64, 최대 100 epoch, patience 15, 시드 0·1·2
- [raw_lr] 표준화 + 로지스틱 회귀, C 후보 [0.01, 0.1, 1.0], 시드 [0]
- [mb2_probe] freeze=probe head=joint_mlp, 특징 캐시, lr 1e-3, 배치 64, 최대 200 epoch, patience 20
- [mb2_full] freeze=full head=joint_mlp, 시작 `mb2_probe/seed<k>/plank` 체크포인트(운동마다 새로), lr 1e-4(몸통 1e-5), 배치 12(OOM이면 8), 최대 60 epoch, patience 10
- 모든 학습 단계·운동: 학습 train | 선택 val AUC 평균 + 임계값 val F1 | 소스 균형 가중치 | 최종 평가 val + test 5개(파일에만)

## smoke 결과(`--smoke --stages small mb2_probe --seeds 0`, 결과 `ml/runs/v2_smoke/`)

- 1분 39초에 끝. VRAM 상한 6.41GiB(남은 6.91 - 0.5). small 4.6초·최대 0.38GiB, mb2_probe 84.8초(특징 캐시 계산 36초 포함)·최대 3.91GiB.
- 파일: 각 단계 `seed0/{squat,lunge,plank}/{model.pt, val_metrics.json, metrics.json}`, `seed0/{metrics.json, done.json}`, `summary.json`, `run_all_status.json` 모두 생김.
- metrics.json에 test 5개 모두 있음. 반복 수: test_ec3d 155(양성 105/음성 50), test_own 44(16/28 — 1차와 같음), test_own2 20(10/10), test_mendeley 289(127/162), test_rehab 스쿼트 80(40/40)·런지 90. select_used=auc, feature_cache=True, head=joint_mlp.
- 추가 검증(지시 밖이지만 가볍고 실제 데이터 경로라 같은 smoke 폴더에서): `--stages rules raw_lr --seeds 0` 21초.
  - 규칙 v2의 test_own 값이 1차 규칙과 **정확히 같음**(kneeIn F1 0.588, shallow 0.80, 9/16, 2/28).
  - Mendeley·REHAB 규칙 반복 집합이 모델 평가 반복과 같음(빠짐 0, 남는 것 0).
  - raw_lr 스쿼트 5.6초, C 선택 스쿼트 1.0·런지 0.01·플랭크 1.0.
- mb2_full은 학습하지 않고, 실제 MotionBERT로 probe(smoke) 체크포인트를 full 모델에 읽기(키 모두 일치)와 배치 12 학습 3걸음만 확인: 최대 5.32GiB(상한 6.41 안).
- `python -m wom_ml.report --stdout --runs-v2 runs/v2_smoke`로 표 5개가 그려지는지 확인(문서 파일은 안 고침). smoke면 절 머리에 '성능 해석에 쓰지 말 것' 경고가 붙는다.

## 판단

- **app_style 수정 방식**: '알려진 칸만 본다'를 택했다. Mendeley·REHAB 행은 이 규칙으로 자연히 anyError 한 칸 계산이 되고, 별도로 `any_error`(AUC 포함)와 `any_error_by_source`도 낸다. 모르는 칸(예: Mendeley의 kneeIn) 지적은 오지적으로 세지 않는다.
- **mb2_full은 운동마다 새 모델**로 probe 마지막 체크포인트(세 머리 모두 학습된 plank)에서 시작한다(설계 '운동마다 돈다'). 한 모델을 이어 쓰면 스쿼트 몸통 학습이 런지 결과에 섞이기 때문.
- **OOM 대체**: 배치 12에서 OOM이 나면 그 운동부터 8로 새 모델을 만들어 다시 학습하고 `metrics.json.oom_retries`·`done.json`·보고서 단계 표에 남긴다. probe(한 모델을 이어 씀)에는 허용하지 않는다.
- **소스 균형 가중치**: 운동별로, 그 운동 행(증강·반전·EC3D 5방향 포함 샘플 수 기준) 안에서 소스별 합이 같도록. raw_lr도 같은 가중치를 fit sample_weight로(class_weight balanced와 곱해짐).
- **규칙 지표**: 판정 못 한 반복(noPerson·oneLeg)은 앱처럼 '지적 안 함'. 규칙은 점수가 없어 AUC '—'.
- **보고서 main 기본값**을 2차 절 갱신으로 바꿨다(브리프 Step 6 명령이 `python -m wom_ml.report`). 1차 절은 `--version 1`일 때만 다시 쓴다.
- 1차 붕괴 비교는 test_own의 kneeIn·shallow 두 칸 앱 방식(1차 표 1과 같은 기준)으로 시드마다 판정한다.

## 우려(리뷰 때 봐 주세요)

1. **anyError 임계값이 '전부 지적' 쪽으로 기울 수 있다.** 임계값을 val F1 최대로 정하는데 val anyError 양성 비율이 높아(스쿼트 val 약 55%) 판별이 약하면 '모두 양성'의 F1(≈0.7)이 이긴다. smoke(2 epoch)에서는 probe anyError 임계값이 0.13이라 여러 test에서 오지적 100%가 나왔다. 전체 학습 뒤에도 같으면 Task 3 규칙의 구조적 한계로 보고서에 적어야 한다(지금은 바꾸지 않음).
2. **REHAB 규칙 기준선이 이상하게 나쁘다**(smoke: 스쿼트 오지적 32/40, oneLeg 9). 모캡 투영 2D의 시점(측면·반측면)과 '서 있음 기준값'이 앱 촬영과 달라서일 가능성. 규칙 입력 변환(엉덩이·무릎·발목 Halpe 자리)은 시험으로 확인했지만, 해석 때 주의가 필요하다.
3. test_own2는 kneeIn 양성이 없어 kneeIn F1이 '—'이다(정상 10 + 하프 10).
4. smoke 폴더 `ml/runs/v2_smoke/`와 특징 캐시(`ml/data/interim/feat_cache/`, 같은 몸통·같은 배열이면 본 실행이 다시 씀)가 남아 있다. 둘 다 git 밖이고 본 실행 결과 폴더(`runs/v2/`)와 섞이지 않는다.
5. 본 실행 예상: mb2_probe는 시드당 약 1~2분(캐시 재사용), mb2_full은 1차 full 기준 운동 3개 × 시드 3개라 수 시간이 걸릴 수 있다.

## 리뷰 뒤 실행할 명령

```
python ml/scripts/run_all.py --config ml/configs/experiments_v2.yaml   # 백그라운드 권장, 결과 ml/runs/v2/
cd ml; python -m wom_ml.report                                          # docs/finetune-experiment-results.md에 2차 절만 붙임/갱신
```

---

# 수정 1회차 (리뷰 반영, 설계 7.4절 사전 등록 규칙)

## 바꾼 것

| 지적 | 고친 것 |
|---|---|
| I1 | `train.tune_thresholds(..., any_rule="youden")`: anyError 칸만 val **소스 균형 Youden J**(`balanced_youden`: 양성·음성이 모두 있는 소스마다 TPR−FPR 평균) 최대, 후보는 기존 중점 후보, 동점은 0.5에 가까운 값. 종류 칸은 F1 그대로. 그런 소스가 없으면 F1로 대신. `fit`·`raw_lr`은 `thresholds`(Youden)와 함께 `thresholds_f1`(보조), `threshold_rule`을 기록한다. 새 `ml/scripts/retune_v2.py`: runs/v2/<단계>/seed*/<운동>/model.pt(raw_lr은 model.npz, 없으면 기록된 C로 다시 맞춤 → `_refit/`)로 val 확률을 다시 내고, `metrics_youden.json`(주)·`metrics_f1.json`(보조, 같은 확률로 다시 계산)을 같은 폴더에, 단계마다 `summary_youden.json`·`summary_f1.json`을 쓴다. 기존 metrics.json은 그대로. val 칸별 AUC가 0.55 미만이면 `no_discrimination`. `--device`(기본 cpu), `--force` |
| I2 | 새 `ml/scripts/v1_anyerror.py`: 1차 체크포인트(small·mb_probe·mb_partial·mb_full, 칸 수 `V1_HEADS={squat:4, lunge:2, plank:2}`로 명시, 1차 설정의 모델 구성, head mean_linear, strict 로딩)를 2차 test_own·test_own2 배열로 평가(임계값 0.5, anyError 예측 = 종류 칸 OR, 점수 = 종류 칸 확률 최댓값) → `runs/v2/v1_anyerror/<단계>/seed<k>.json`. 보고서 표 1·2·5에 1차 행 |
| I3 | 표 5-1: 4개 test 분할(test_own·test_own2·test_mendeley·test_rehab) × anyError 붕괴를 시드별로. 표 5-2는 예전 kneeIn·shallow 기준(1차 test_own2는 체크포인트를 다시 돌린 값) |
| 보고서 | 모델 행은 `metrics_youden.json`이 주 지표(없으면 `[F1 규칙 — Youden 재조정 전]` 표시), 표 1-2에 F1 규칙 보조 표, `[판별력 없음]` 표시, 단계 표에 'Youden 재조정' 열 |
| M2 | `metrics.app_style` 주석: 2차에서 모든 칸을 넘기면 anyError도 알려진 칸이라 '모든 칸' 오지적·잡음에 anyError가 들어간다는 뜻을 적음 |
| M3 | `rehab24_6._bottom_offset`: 한 줄로 뭉친 바닥 계산을 함수로, 전체 NaN 프레임은 빼고 한쪽 엉덩이만 있으면 그 값, 모두 NaN이면 가운데(경고 없음, 시험 추가) |
| M4 | `score_split`에 `any_error_by_view`(Mendeley view, REHAB orientation, '소스/시점'), 보고서 표 1-3 |
| M5 | `raw_lr` 모델을 배열(표준화 평균·배율, 칸별 계수·절편·상수)로 들고 `model.npz`로 저장·읽기(sklearn predict_proba와 같은 값 시험) |
| M6 | 2차 절의 ± 설명을 `note_std(실제 시드 수)`로(1차 절의 NOTE_STD는 그대로) |
| M1 | 2차 절 머리 '참고(한계)' 한 줄: 소스 균형 가중치는 샘플 행 기준, pos_weight는 무가중 비율, BatchNorm 통계엔 가중치 미반영 |

## 실행·확인

- 시험: `cd ml; python -m pytest -q` → **253 passed**(건너뜀 0). 덮는 시험만: `tests/test_train_v2.py tests/test_run_all_v2.py tests/test_report_v2.py tests/test_sources_v2.py tests/test_metrics.py` → **97 passed**.
  - 새 시험: Youden 손계산(소스 A·B 동점 → 0.7, F1은 0.25), 전부 양성을 고르지 않음, 한쪽 클래스뿐인 소스 제외, fit의 thresholds_f1 기록, raw_lr npz 왕복·sklearn 일치, retune(주·보조 파일, 학습 때 임계값과 같음, 판별력 없음, npz 없을 때 다시 맞춤, 다시 돌리면 건너뜀), v1_anyerror(칸 4개 로딩, anyError=OR, 5칸 체크포인트는 예외), 보고서(Youden 파일이 주, F1 보조 표, 재조정 전 표시, 판별력 없음, 1차 행이 표 1·2·5에, 표 5-1의 4개 분할 시드별, note_std), REHAB 바닥 NaN.
- 학습이 끝난 `ml/runs/v2/`에 새 파일만 씀(기존 118개 파일 sha256 그대로 확인):
  - `python ml/scripts/retune_v2.py --device cuda` → 7분 15초, 30개(단계·시드·운동) 모두. F1 규칙 임계값 재계산이 원래 metrics.json 값과 전부 같음(차이 경고 없음). raw_lr은 npz 저장 전 실행이라 기록된 C로 다시 맞춤(`_refit/`).
  - `CUDA_VISIBLE_DEVICES="" python ml/scripts/v1_anyerror.py --device cpu` → 12개 시드. test_own 앱 방식 값이 1차 실행 기록과 12/12 같음(로딩·배열이 맞다는 확인).
- `python -m wom_ml.report --stdout`로 2차 절이 실제 결과에서 그려지는지만 확인(재조정 전 표시 0건). **docs 파일은 만들지 않았다.**

## 우려

1. 스쿼트 anyError는 Youden으로 바꿔도 임계값이 매우 낮다(시드별 0.000~0.09, small 시드2만 0.57). val anyError AUC가 0.61~0.68로 약해서다. 본인 폰 녹화 2차(test_own2)는 모든 2차 모델·시드가 anyError '전부 지적'으로 판정된다(표 5-1). 규칙을 바꾼 것으로 해결되지 않는 판별력 문제다.
2. 플랭크 Youden 임계값이 0.98~1.0으로 높다(val이 EC3D뿐). raw_lr 플랭크는 1.000(사실상 아무것도 지적 안 함 쪽).
3. mb2_full은 실행 중 OOM으로 배치 8로 내려간 시드가 있다(status batch_sizes [12, 8], 보고서 단계 표에 표시됨).
4. `runs/v2/raw_lr/seed0/<운동>/_refit/`에 다시 맞춘 모델·val 기록이 새로 생겼다(원래 결과와 별개).
