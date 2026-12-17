# Task 5 보고 — 결과 해석

- 상태: DONE_WITH_CONCERNS
- 커밋: b4aa289 (BASE d455606)
- 시험: `cd ml; python -m pytest -q` → 255 passed

## 한 일

| 파일 | 내용 |
|---|---|
| `docs/finetune-experiment-results.md` | `python -m wom_ml.report`로 report-v2:start~end 생성(문서 끝, 표식이 없어 새 절). 그 뒤 '2차 해석' 절 1~8(한 줄 요약, 1차 대비 붕괴, 본인 녹화 규칙 대비, 소스별 anyError, I-a 정정, 사전학습 효과, 한계, 다음에 할 것). 머리 목록에 2차 한 줄, '1. 한 줄 요약' 맨 위에 2차 인용 한 단락. 1차 report:start~end는 바이트 단위로 같음(diff 확인), 보고서 재생성 멱등 확인 |
| `ml/README.md` | '2차 실험(v2) 실행 순서' 절: run_all --config experiments_v2.yaml → retune_v2.py → v1_anyerror.py → report 표, junction 위치(D:\work-out-mate-data\{ml-data,ml-runs,ml-weights}), 시간·VRAM 표(run_all_status.json, retune 7분 15초는 Task 4 기록) |
| `ml/wom_ml/report.py` | m3: `_nd_cols`·`_f1_nd` — 종류 칸이 val AUC 0.55 미만이면 칸 F1 옆 [판별력 없음](2-표 2·3), 설명 문장 추가. 추가: `_f1_v2` — 2차 표 칸 F1에서 양성이 있는데 지적이 없는 시드(f1=None)를 0으로 센다(1차 체크포인트 행 포함, 1차 절 `_f1`은 그대로) |
| `ml/scripts/retune_v2.py` | m1: 학습 때 임계값(train_info.thresholds·thresholds_f1)을 train_info에서 빼서 `train_time_thresholds`(+ note)로. 기존 runs/v2 결과는 다시 만들지 않음(덮지 않기) |
| 시험 | test_report_v2: 종류 칸 판별력 없음 표시, `_f1_v2` 손계산. test_run_all_v2 retune 시험에 m1 단언 |
| m4 | 그대로 둠 |

## 핵심 결과(해석 절 요약)

- 본인 녹화에서 규칙(test_own 9/16·2/28, test_own2 4/10·0/10)보다 나은 모델 없음. 설계 5절 성공 기준 미달.
- 1차 붕괴 모양(① 28/28 전부 지적, ②③ 거의 안 지적)은 kneeIn·shallow 기준에선 사라짐(2차 ① 42%·1%, ② 19%·1%) — 대신 적게 지적하는 쪽(시드별 '경계'·'아무것도 안 지적' 있음). anyError는 test_own 68~90% 오지적, test_own2는 모든 모델·시드 '전부 지적'.
- 7.3 기준: test_own anyError F1은 1차보다 높음(0.54~0.61 대 ≤0.53, 규칙 0.67 미만), test_own2는 1차보다 낮음(0.67 대 1차 A·③ 1.00). Mendeley·REHAB는 ①·② 무너지지 않음, 작은 GRU는 Mendeley에서 2/3 전부 지적.
- I-a 정정 확인(숫자 결과 파일에서 직접): 스쿼트 Youden 임계값 small 0.0002·0.0004·0.57, raw 0.036, ① 0.053~0.093, ② 0.016~0.086. val EC3D는 모든 모델·시드 100%/100%(J 0), Mendeley val AUC 0.52~0.62(TPR−FPR 0.05~0.14), Zenodo 27회·REHAB 82회가 결정. test_own2 AUC ①·②·raw_lr 0.93~1.00(도메인 이동), small 0.14·0.03·0.00(순서 뒤집힘).
- 플랭크: val EC3D 하나, 임계값 raw 1.0·① 0.92~0.99·② 0.99~1.00(small 0.38~0.73). raw_lr 잡은 오류 11%(10/90). 판별력 없음 칸은 어디에도 없음(플랭크 val AUC 0.66~0.94).
- 사전학습: EC3D·REHAB에서 AUC가 raw_lr보다 높고, Mendeley(0.74 대 0.66·0.64)·본인 녹화에선 아님.

## 우려

1. **F1 표시 변경을 결과를 본 뒤에 함**: 2차 metrics의 칸 F1이 '양성 있는데 지적 0'이면 None이고 report가 None을 빼고 평균해 ① test_own shallow가 1.00(시드 1개 값)으로 보였다. 0으로 세게 고쳤다(모델·임계값 불변, 표시만). 해석 절 3·7에 밝혔다. 이 변경으로 2차 자동 표의 일부 F1 숫자가 바뀌었다(예: ① shallow 1.00 → 0.33±0.47, 1차 ② kneeIn 0.15 → 0.10, 1차 보고서 값과 일치하게 됨). anyError 열의 F1(`_ae_cells`)은 그대로 None 제외(1차 방식 A '—').
2. m1 변경은 앞으로의 retune 실행에만 적용된다. 지금 runs/v2의 metrics_youden.json에는 여전히 train_info.thresholds가 남아 있다(README에 적음). 덮지 말라는 규칙 때문에 다시 만들지 않았다.
3. test_own2는 20회 한 번 촬영이라, 1차 체크포인트가 완벽히 맞힌 것도 '쉬운 대비'일 수 있다(추정으로 적음).
4. 브리프가 예상한 '플랭크 판별력 없음'은 실제로는 해당 없음(val AUC 0.66~0.94).

## 수정 1회차(리뷰 반영, 문서만)

- I1: 요약 두 곳(1차 요약 위 인용, 2차 요약)을 "주 세트 test_own에서는 없었다 + test_own2 shallow는 일부 모델·시드(작은 GRU 93%, ① 시드 둘 10/10, 오지적 0)가 규칙 40%보다 많이 잡았지만 시드 편차가 크고 anyError는 전부 지적"으로 고침.
- I2: 5절 제목·본문, 2절, 4절 표, 요약의 원인 단정을 "도메인 이동 가능성(추정), 소스 균형 Youden이 고른 낮은 임계값(①·②·raw_lr 0.02~0.09 — 결과 파일 값 ① 0.053~0.093, ② 0.016~0.086, raw 0.036)의 영향과 구분 못 함(test_own2 점수 분포를 val과 비교 안 함)"으로 고침. 'MediaPipe lite, 45°' 단정은 지움. 다음에 할 것 1에 "점수 분포 비교로 먼저 가르기"를 더함.
- I3: 1차 ① 0.533 = 2p/(1+p), p=16/44(계산 0.533 확인), small 0.55·raw 0.54도 거의 같다는 단서를 넣음. 7.3 기준별 판정을 한 줄씩: test_own은 숫자로는 충족(자명한 값 단서), test_own2는 미달, Mendeley·REHAB는 ①②·raw 통과, 작은 GRU는 Mendeley 시드 2개 전부 지적으로 미달.
- Minor: Mendeley TPR−FPR을 0.05~0.15로(raw 159/186−113/160=0.149 확인), test_own AUC는 방법별 평균 0.55~0.64·시드별 0.50~0.64로 밝힘, 5절 제목은 "스쿼트 anyError 낮은 임계값 해석"으로, 6절에 구조 차이 섞임과 작은 GRU 대비(EC3D 스쿼트 ① 0.90 대 0.75) 한 줄, 요약에 F1 표시 정정 한 줄.
- 1차 report 절과 1차 해석 본문은 바꾸지 않음(diff 확인: 158행 2차 인용과 593행 이후만). 자동 절은 다시 만들지 않음.
