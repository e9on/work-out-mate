# 오류 종류별 검출 점수 분석

운동 × 오류 칸(anyError 포함)마다 표본 수, 방법별 val AUC와 LOSO AUC(처음 보는 소스), 규칙 결과, 권고.
`*` = 평가 양성이나 음성이 10개 미만(표본 적음). `†` = 그 LOSO 폴드 학습 행에 그 오류 양성·음성이 10개 미만(배울 수 없었음). LOSO 칸은 `평균 (폴드별)`. 평균은 AUC가 나온 폴드 전부, 권고는 `*`·`†`가 없는 폴드 평균만 쓴다.

## 판단 기준

- 표본: 학습 또는 val의 양성·음성 중 하나라도 10개 미만이면 **보류(데이터 부족)**.
- 지도 방법(단일 특징·LR·기존 후보) 중 가장 좋은 val AUC < 0.7이면 **보류**. 쓸 수 있는 LOSO 폴드가 있고 그 평균의 방법별 최고값 < 0.7이어도 **보류**(처음 보는 소스에서 안 됨).
- LOSO 폴드는 평가 표본이 충분하고(양성·음성 각 10개 이상), 지도 방법이면 그 폴드의 학습 행(그 소스를 뺀 train)에 그 칸 양성·음성이 각 10개 이상일 때만 권고에 쓴다(`†` = 학습에 그 오류 양성이 거의 없어 배울 수 없었던 폴드). 종류 칸 라벨은 사실상 EC3D(squat·lunge·plank)·mydeadlift·physiovision·zenodo(squat shallow 양성)에만 있어, 그 소스를 빼면 대부분 학습 양성이 0이 된다.
- 단일 특징 val ≥ 0.8 이고 LOSO(쓸 수 있는 폴드 평균) ≥ 0.8이면 **규칙/단일 특징으로 충분**. 단일 특징 val ≥ 0.8인데 쓸 수 있는 LOSO 폴드가 없으면 **단일 특징 유망(LOSO 확인 불가)**.
- 나머지 중 가장 좋은 val ≥ 0.7이면 **작은 모델 필요**(LOSO가 없으면 '확인 불가'를 덧붙임).
- 이상 탐지 점수(r1·r4)는 오류 라벨 없이 바른 자세만 학습한 점수라 참고로만 싣고 권고에는 쓰지 않는다.
- 규칙(0번)은 점수가 없어 AUC 대신 잡은 비율·오경보율. 규칙 출력은 mendeley·rehab 반복에만 있고 그 소스는 종류 칸이 모름(-1)이라 kneeIn·shallow 칸은 채점할 수 없다(anyError만).

## 방법

- 단일 특징: 각도 특징 88개 중 **학습 분할만으로** AUC가 0.5에서 가장 먼 특징·방향을 고름(LOSO는 그 소스를 뺀 학습 행으로 다시 고름).
- LR: 각도 특징 + 표준화 + 로지스틱 회귀(class_weight balanced, C=1), 학습 분할로 학습.
- 09·10·11·15: 기존 후보의 저장 확률에서 그 칸 열. val은 full/select(제대로 학습 고르기)가 있으면 그것, 없으면 2단계 fold val 평균. LOSO는 2단계 probs_loso_test(LOSO 운동 squat·lunge·pushup·curl만).
- 01 LR·02 LGBM(1단계): 확률 파일이 없어(val.json·test.json만) 칸별 AUC 없음.
- r1·r4: 바른 자세만으로 학습한 이상 탐지 점수(run_oneclass.score_setting 재계산).
- 규칙: 0번 규칙 반복별 출력을 같은 행에 맞춤. 잡은 비율/오경보율(점수 없음).

## 요약·권고

| 운동 | 오류 | 학습 양/음 | val 양/음 | 단일 특징(방향) | 단일 val | LR val | 09 val | 10 val | 11 val | 15 val | r1 val | r4 val | 권고 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| squat | kneeIn | 65/400 | 25/168 | knee_ankle_ratio_max (-) | 0.82 | 0.87 | 0.98 | 0.64 | 0.95 | - | 0.70 | 0.74 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.817(가장 좋은 val 0.978 cand_09); 쓸 수 있는 LOSO 폴드 없음 |
| squat | shallow | 66/399 | 36/157 | r_knee_min (+) | 0.81 | 0.75 | 0.73 | 0.74 | 0.73 | - | 0.55 | 0.80 | **규칙/단일 특징으로 충분** — 단일 특징 val 0.815, LOSO 0.832 |
| squat | feetWide | 65/400 | 25/168 | ankle_hip_ratio_atext (+) | 0.96 | 0.86 | 0.93 | 0.62 | 0.93 | - | 0.51 | 0.44 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.956(가장 좋은 val 0.956 single); 쓸 수 있는 LOSO 폴드 없음 |
| squat | trunkLean | 55/410 | 30/163 | lrdiff_knee (+) | 0.71 | 0.77 | 0.90 | 0.86 | 0.93 | - | 0.73 | 0.30 | **작은 모델 필요** — 가장 좋은 val 0.931(cand_11), 단일 특징 val 0.706; LOSO 확인 불가 |
| squat | anyError | 1158/1130 | 255/181 | r_hip_atext (+) | 0.74 | 0.70 | 0.74 | 0.71 | 0.76 | 0.77 | 0.60 | 0.58 | **보류** — val은 0.771(cand_15)이지만 LOSO(쓸 수 있는 폴드) 최고 0.578 < 0.7 |
| lunge | shallow | 100/215 | 50/110 | r_hip_range (-) | 0.82 | 0.94 | 1.00 | 1.00 | 1.00 | - | 0.42 | 0.47 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.815(가장 좋은 val 1.000 cand_11); 쓸 수 있는 LOSO 폴드 없음 |
| lunge | kneeOverToe | 100/215 | 55/105 | r_knee_range (+) | 0.76 | 0.87 | 0.87 | 0.92 | 0.93 | - | 0.57 | 0.51 | **작은 모델 필요** — 가장 좋은 val 0.930(cand_11), 단일 특징 val 0.760; LOSO 확인 불가 |
| lunge | anyError | 566/237 | 181/101 | trunk_maxvel (+) | 0.46 | 0.68 | 0.74 | 0.85 | 0.83 | 0.85 | 0.49 | 0.54 | **보류** — val은 0.853(cand_15)이지만 LOSO(쓸 수 있는 폴드) 최고 0.561 < 0.7 |
| plank | archedBack | 55/190 | 55/115 | l_shoulder_min (-) | 0.98 | 0.99 | 1.00 | 1.00 | 1.00 | - | 0.56 | 0.46 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.979(가장 좋은 val 1.000 cand_09); 쓸 수 있는 LOSO 폴드 없음 |
| plank | hunchBack | 100/145 | 55/115 | l_shoulder_atext (+) | 1.00 | 0.95 | 0.96 | 0.95 | 0.97 | - | 0.82 | 0.95 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.995(가장 좋은 val 0.995 single); 쓸 수 있는 LOSO 폴드 없음 |
| plank | anyError | 155/90 | 110/60 | l_shoulder_range (+) | 0.61 | 0.62 | 0.77 | 0.75 | 0.71 | - | 0.86 | 0.89 | **작은 모델 필요** — 가장 좋은 val 0.772(cand_09), 단일 특징 val 0.610; LOSO 확인 불가 |
| pushup | anyError | 530/580 | 113/95 | r_hip_max (-) | 0.48 | 0.70 | 0.78 | 0.84 | 0.78 | 0.89 | 0.75 | 0.72 | **작은 모델 필요** — 가장 좋은 val 0.894(cand_15), 단일 특징 val 0.479 |
| deadlift | kneeForward | 40/80 | 10/32 | r_knee_atext (-) | 0.98 | 0.93 | 1.00 | 0.97 | 0.99 | 0.62 | 0.69 | 0.73 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.984(가장 좋은 val 1.000 cand_09); 쓸 수 있는 LOSO 폴드 없음 |
| deadlift | roundBack | 40/80 | 10/32 | trunk_range (+) | 1.00 | 0.93 | 1.00 | 0.99 | 0.99 | 0.59 | 0.78 | 0.67 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 1.000(가장 좋은 val 1.000 single); 쓸 수 있는 LOSO 폴드 없음 |
| deadlift | anyError | 80/40 | 20/22 | ankle_hip_ratio_max (+) | 0.45 | 0.67 | 0.86 | 0.87 | 0.78 | 0.48 | 0.84 | 0.79 | **작은 모델 필요** — 가장 좋은 val 0.869(cand_10), 단일 특징 val 0.445; LOSO 확인 불가 |
| curl | drag | 3/27 | 2/4 | r_hip_atext (-) | 0.62*† | 0.75*† | 1.00* | 0.94* | 1.00* | - | 0.75* | 0.75* | **보류** — 데이터 부족(학습 3/27, val 2/4 — 양성·음성 중 10개 미만) |
| curl | half | 6/24 | 0/6 | l_elbow_min (+) | - | - | - | - | - | - | - | - | **보류** — 데이터 부족(학습 6/24, val 0/6 — 양성·음성 중 10개 미만) |
| curl | heave | 7/23 | 0/6 | trunk_max (+) | - | - | - | - | - | - | - | - | **보류** — 데이터 부족(학습 7/23, val 0/6 — 양성·음성 중 10개 미만) |
| curl | swing | 5/25 | 1/5 | r_shoulder_atext (+) | 1.00*† | 1.00*† | 1.00* | 1.00* | 1.00* | - | 1.00* | 1.00* | **보류** — 데이터 부족(학습 5/25, val 1/5 — 양성·음성 중 10개 미만) |
| curl | anyError | 701/548 | 100/79 | r_knee_maxvel (-) | 0.57 | 0.71 | 0.80 | 0.70 | 0.70 | 0.56 | 0.70 | 0.44 | **작은 모델 필요** — 가장 좋은 val 0.804(cand_09), 단일 특징 val 0.571 |
| shoulderPress | anyError | 509/446 | 58/84 | l_elbow_atext (-) | 0.45 | 0.68 | 0.74 | 0.66 | 0.64 | 0.63 | 0.54 | 0.65 | **작은 모델 필요** — 가장 좋은 val 0.740(cand_09), 단일 특징 val 0.451; LOSO 확인 불가 |
| row | anyError | 628/602 | 86/71 | r_hip_range (+) | 0.58 | 0.68 | 0.78 | 0.56 | 0.76 | 0.64 | 0.51 | 0.38 | **작은 모델 필요** — 가장 좋은 val 0.777(cand_09), 단일 특징 val 0.583; LOSO 확인 불가 |
| triceps | anyError | 748/566 | 89/87 | l_hip_maxvel (-) | 0.59 | 0.65 | 0.77 | 0.63 | 0.76 | 0.50 | 0.44 | 0.62 | **작은 모델 필요** — 가장 좋은 val 0.775(cand_09), 단일 특징 val 0.589; LOSO 확인 불가 |
| abs | anyError | 450/357 | 58/33 | l_shoulder_max (+) | 0.90 | 0.46 | 0.47 | 0.66 | 0.53 | 0.79 | 0.53 | 0.71 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.900(가장 좋은 val 0.900 single); 쓸 수 있는 LOSO 폴드 없음 |
| rehab_armAbduction | anyError | 102/110 | 22/20 | l_elbow_maxvel (+) | 0.52 | 0.74 | 0.96 | 0.97 | 0.98 | 1.00 | 0.68 | 0.67 | **작은 모델 필요** — 가장 좋은 val 0.999(cand_15), 단일 특징 val 0.523; LOSO 확인 불가 |
| rehab_armVW | anyError | 140/104 | 20/20 | wrist_shoulder_ratio_min (-) | 0.54 | 0.84 | 0.98 | 0.95 | 0.96 | 0.81 | 0.67 | 0.38 | **작은 모델 필요** — 가장 좋은 val 0.980(cand_09), 단일 특징 val 0.542; LOSO 확인 불가 |
| rehab_tablePushup | anyError | 44/62 | 20/0 | l_hip_min (-) | - | - | - | - | - | - | - | - | **보류** — 데이터 부족(학습 44/62, val 20/0 — 양성·음성 중 10개 미만) |
| rehab_legAbduction | anyError | 90/144 | 20/22 | trunk_range (+) | 0.94 | 0.68 | 0.88 | 0.72 | 0.82 | 0.97 | 0.66 | 0.78 | **단일 특징 유망(LOSO 확인 불가)** — 단일 특징 val 0.943(가장 좋은 val 0.974 cand_15); 쓸 수 있는 LOSO 폴드 없음 |
| fms_hurdleStep | anyError | 250/62 | 58/14 | trunk_max (+) | 0.42 | 0.65 | 0.55 | 0.67 | 0.62 | - | 0.54 | 0.56 | **보류** — 가장 좋은 val AUC 0.667(cand_10) < 0.7 |
| fms_aslr | anyError | 179/130 | 65/6 | r_hip_maxvel (-) | 0.47* | 0.21* | 0.30* | 0.41* | 0.46* | - | 0.78* | 0.54* | **보류** — 데이터 부족(학습 179/130, val 65/6 — 양성·음성 중 10개 미만) |
| fms_shoulderMobility | anyError | 78/26 | 24/0 | l_hip_atext (+) | - | - | - | - | - | - | - | - | **보류** — 데이터 부족(학습 78/26, val 24/0 — 양성·음성 중 10개 미만) |
| fms_rotary | anyError | 564/14 | 134/8 | lrdiff_elbow (+) | 0.41* | 0.49* | 0.32* | 0.35* | 0.34* | - | - | - | **보류** — 데이터 부족(학습 564/14, val 134/8 — 양성·음성 중 10개 미만) |

방향: `+` = 값이 클수록 오류, `-` = 값이 작을수록 오류.

## LOSO(처음 보는 소스) AUC

그 칸 라벨이 있는 폴드만 나온다. 기존 후보 LOSO는 2단계 LOSO 운동만.

| 운동 | 오류 | 단일 특징 | LR | 09 | 10 | 11 | 15 | r1 | r4 |
|---|---|---|---|---|---|---|---|---|---|
| squat | kneeIn | - | - | 0.54 (ec3d 0.54†) | 0.59 (ec3d 0.59†) | 0.55 (ec3d 0.55†) | - | 0.58 (ec3d 0.58) | 0.52 (ec3d 0.52) |
| squat | shallow | 0.88 (ec3d 0.92†, zenodo 0.83) | 0.69 (ec3d 0.88†, zenodo 0.49) | 0.70 (ec3d 0.72†, zenodo 0.67) | 0.54 (ec3d 0.62†, zenodo 0.46) | 0.64 (ec3d 0.64†, zenodo 0.64) | - | 0.61 (ec3d 0.41, zenodo 0.81) | 0.53 (ec3d 0.39, zenodo 0.67) |
| squat | feetWide | - | - | 0.43 (ec3d 0.43†) | 0.49 (ec3d 0.49†) | 0.39 (ec3d 0.39†) | - | 0.56 (ec3d 0.56) | 0.63 (ec3d 0.63) |
| squat | trunkLean | - | - | 0.57 (ec3d 0.57†) | 0.59 (ec3d 0.59†) | 0.58 (ec3d 0.58†) | - | 0.47 (ec3d 0.47) | 0.30 (ec3d 0.30) |
| squat | anyError | 0.52 (ec3d 0.36, fms 0.59, mendeley 0.59, rehab 0.39, zenodo 0.68) | 0.58 (ec3d 0.68, fms 0.49, mendeley 0.62, rehab 0.63, zenodo 0.48) | 0.57 (ec3d 0.80, fms 0.51, mendeley 0.62, rehab 0.58, zenodo 0.32) | 0.56 (ec3d 0.76, fms 0.56, mendeley 0.51, rehab 0.45, zenodo 0.52) | 0.51 (ec3d 0.69, fms 0.55, mendeley 0.66, rehab 0.50, zenodo 0.15) | 0.55 (mendeley 0.61, rehab 0.50) | 0.52 (ec3d 0.52, fms 0.42, mendeley 0.45, rehab 0.39, zenodo 0.81) | 0.51 (ec3d 0.40, fms 0.53, mendeley 0.47, rehab 0.48, zenodo 0.67) |
| lunge | shallow | - | - | 0.61 (ec3d 0.61†) | 0.48 (ec3d 0.48†) | 0.57 (ec3d 0.57†) | - | 0.34 (ec3d 0.34) | 0.22 (ec3d 0.22) |
| lunge | kneeOverToe | - | - | 0.55 (ec3d 0.55†) | 0.51 (ec3d 0.51†) | 0.50 (ec3d 0.50†) | - | 0.62 (ec3d 0.62) | 0.68 (ec3d 0.68) |
| lunge | anyError | 0.46 (ec3d 0.42, fms 0.45, rehab 0.50) | 0.42 (ec3d 0.27, fms 0.48, rehab 0.51) | 0.43 (ec3d 0.35, fms 0.49, rehab 0.44) | 0.53 (ec3d 0.62, fms 0.54, rehab 0.42) | 0.56 (ec3d 0.73, fms 0.49, rehab 0.46) | - | 0.51 (ec3d 0.47, fms 0.53, rehab 0.53) | 0.46 (ec3d 0.42, fms 0.45, rehab 0.53) |
| pushup | anyError | 0.48 (fms 0.53, mendeley 0.47, mohamad 0.45) | 0.52 (fms 0.42, mendeley 0.53, mohamad 0.61) | 0.49 (fms 0.37, mendeley 0.52, mohamad 0.57) | 0.55 (fms 0.35, mendeley 0.56, mohamad 0.75) | 0.50 (fms 0.41, mendeley 0.51, mohamad 0.58) | 0.72 (mendeley 0.58, mohamad 0.87) | 0.59 (fms 0.43, mendeley 0.64, mohamad 0.70) | 0.52 (fms 0.45, mendeley 0.54, mohamad 0.57) |
| curl | drag | - | - | 0.79 (physiovision 0.79*†) | 0.53 (physiovision 0.53*†) | 0.82 (physiovision 0.82*†) | - | 0.77 (physiovision 0.77*) | 0.68 (physiovision 0.68*) |
| curl | half | - | - | 0.06 (physiovision 0.06*†) | 0.27 (physiovision 0.27*†) | 0.36 (physiovision 0.36*†) | - | 0.19 (physiovision 0.19*) | 0.33 (physiovision 0.33*) |
| curl | heave | - | - | 0.44 (physiovision 0.44*†) | 0.56 (physiovision 0.56*†) | 0.53 (physiovision 0.53*†) | - | 0.59 (physiovision 0.59*) | 0.74 (physiovision 0.74*) |
| curl | swing | - | - | 0.06 (physiovision 0.06*†) | 0.19 (physiovision 0.19*†) | 0.46 (physiovision 0.46*†) | - | 0.61 (physiovision 0.61*) | 0.94 (physiovision 0.94*) |
| curl | anyError | 0.51 (mendeley 0.52†, physiovision 0.50) | 0.54 (mendeley 0.51†, physiovision 0.57) | 0.66 (mendeley 0.52†, physiovision 0.81) | 0.50 (mendeley 0.49†, physiovision 0.51) | 0.72 (mendeley 0.53†, physiovision 0.91) | - | 0.57 (physiovision 0.57) | 0.89 (physiovision 0.89) |

LOSO에서 고른 단일 특징(폴드별):

- squat/kneeIn: zenodo: knee_ankle_ratio_max(-) → -
- squat/shallow: ec3d: l_knee_min(+) → 0.92†; zenodo: l_knee_min(+) → 0.83
- squat/feetWide: zenodo: ankle_hip_ratio_atext(+) → -
- squat/trunkLean: zenodo: lrdiff_knee(+) → -
- squat/anyError: ec3d: ankle_hip_ratio_min(-) → 0.36; fms: r_hip_atext(+) → 0.59; mendeley: l_hip_atext(+) → 0.59; rehab: r_hip_atext(+) → 0.39; zenodo: r_hip_atext(+) → 0.68
- lunge/anyError: ec3d: trunk_maxvel(+) → 0.42; fms: r_shoulder_max(-) → 0.45; rehab: r_hip_range(-) → 0.50
- pushup/anyError: fms: r_hip_max(-) → 0.53; mendeley: trunk_min(-) → 0.47; mohamad: r_hip_max(-) → 0.45
- curl/anyError: mendeley: r_shoulder_min(+) → 0.52†; physiovision: r_knee_maxvel(-) → 0.50

## 규칙(0번) — 스쿼트

| 오류 | 결과(설정별) |
|---|---|
| kneeIn | 라벨 없음(종류 칸 -1) |
| shallow | 라벨 없음(종류 칸 -1) |
| anyError | val 잡음 0.65/오경보 0.61; fold_mendeley 잡음 0.61/오경보 0.57; fold_rehab 잡음 0.76/오경보 0.78 |

## 표본 현황(채점 가능 행, 양성/음성)

| 운동 | 오류 | train | val | test |
|---|---|---|---|---|
| squat | kneeIn | ec3d 65/280, zenodo 0/120 | ec3d 25/135, zenodo 0/33 | zenodo 0/27 |
| squat | shallow | ec3d 60/285, zenodo 6/114 | ec3d 25/135, zenodo 11/22 | zenodo 0/27 |
| squat | feetWide | ec3d 65/280, zenodo 0/120 | ec3d 25/135, zenodo 0/33 | zenodo 0/27 |
| squat | trunkLean | ec3d 55/290, zenodo 0/120 | ec3d 30/130, zenodo 0/33 | zenodo 0/27 |
| squat | anyError | ec3d 245/100, fms 196/116, mendeley 657/634, rehab 54/166, zenodo 6/114 | ec3d 105/55, fms 48/24, mendeley 71/60, rehab 20/20, zenodo 11/22 | fms 48/24, mendeley 83/108, rehab 20/20, zenodo 0/27 |
| lunge | shallow | ec3d 100/215 | ec3d 50/110 | - |
| lunge | kneeOverToe | ec3d 100/215 | ec3d 55/105 | - |
| lunge | anyError | ec3d 200/115, fms 280/32, rehab 86/90 | ec3d 105/55, fms 52/20, rehab 24/26 | fms 48/24, rehab 42/0 |
| plank | archedBack | ec3d 55/190 | ec3d 55/115 | - |
| plank | hunchBack | ec3d 100/145 | ec3d 55/115 | - |
| plank | anyError | ec3d 155/90 | ec3d 110/60 | - |
| pushup | anyError | fms 126/30, mendeley 370/523, mohamad 34/27 | fms 36/4, mendeley 72/83, mohamad 5/8 | fms 36/0, mendeley 72/98, mohamad 5/8 |
| deadlift | kneeForward | mydeadlift 40/80 | mydeadlift 10/32 | mydeadlift 0/11 |
| deadlift | roundBack | mydeadlift 40/80 | mydeadlift 10/32 | mydeadlift 0/11 |
| deadlift | anyError | mydeadlift 80/40 | mydeadlift 20/22 | mydeadlift 0/11 |
| curl | drag | physiovision 3/27 | physiovision 2/4 | physiovision 1/6 |
| curl | half | physiovision 6/24 | physiovision 0/6 | physiovision 1/6 |
| curl | heave | physiovision 7/23 | physiovision 0/6 | physiovision 0/7 |
| curl | swing | physiovision 5/25 | physiovision 1/5 | physiovision 1/6 |
| curl | anyError | mendeley 680/539, physiovision 21/9 | mendeley 97/76, physiovision 3/3 | mendeley 93/92, physiovision 3/4 |
| shoulderPress | anyError | mendeley 509/446 | mendeley 58/84 | mendeley 59/109 |
| row | anyError | mendeley 628/602 | mendeley 86/71 | mendeley 124/122 |
| triceps | anyError | mendeley 748/566 | mendeley 89/87 | mendeley 108/92 |
| abs | anyError | mendeley 450/357 | mendeley 58/33 | mendeley 53/64 |
| rehab_armAbduction | anyError | rehab 102/110 | rehab 22/20 | rehab 20/20 |
| rehab_armVW | anyError | rehab 140/104 | rehab 20/20 | rehab 24/20 |
| rehab_tablePushup | anyError | rehab 44/62 | rehab 20/0 | rehab 16/10 |
| rehab_legAbduction | anyError | rehab 90/144 | rehab 20/22 | rehab 32/22 |
| fms_hurdleStep | anyError | fms 250/62 | fms 58/14 | fms 60/12 |
| fms_aslr | anyError | fms 179/130 | fms 65/6 | fms 36/36 |
| fms_shoulderMobility | anyError | fms 78/26 | fms 24/0 | fms 16/8 |
| fms_rotary | anyError | fms 564/14 | fms 134/8 | fms 130/0 |

계산 시간 28.6초.
