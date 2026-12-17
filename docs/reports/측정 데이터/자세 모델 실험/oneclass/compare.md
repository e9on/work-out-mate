# 바른 자세 이상 탐지 — 표현 비교

- 지표: 운동별 anyError(마지막 칸) AUC, scorable 행만, 운동 균등 평균(select_train.mean_over_exercises)
- 행: 풀 = build_data_ms(전 소스 loso, include_final=False)의 비증강 행. val 설정: train 분할 바른 자세로 학습, val 분할 평가. LOSO s: train 분할 중 s 아닌 바른 자세로 학습, s의 train·val·test 사람 평가(2단계와 같은 운동 ['squat', 'lunge', 'pushup', 'curl']만)
- 오경보: 평가 바른 자세 중 점수 > 학습 바른 자세 점수 95분위(threshold95) 비율
- 학습 바른 자세 30개 미만 운동은 None(평균에서 뺌)

- PCA 분산 유지 var_keep = 0.95, 기준점: 학습 바른 자세 행 5겹(seed 0) 겹 밖 점수의 95분위. 최종 탐지기는 전체 학습 행으로 fit
- 소스 안: 운동마다 바름·오류가 둘 다 있는 소스별 AUC의 평균(소스 식별 효과를 뺀 값). LOSO는 한 소스라 합친 값과 같다

## 운동 평균 AUC (괄호: 스쿼트)

| 표현 | val 합침 | val 소스 안 | fold_ec3d | fold_fms | fold_mendeley | fold_mohamad | fold_physiovision | fold_rehab | fold_zenodo | LOSO 평균 |
|---|---|---|---|---|---|---|---|---|---|---|
| r1_2d_angles | 0.639 (0.596) | 0.627 (0.553) | 0.492 (0.517) | 0.459 (0.423) | 0.543 (0.450) | 0.697 (-) | 0.574 (-) | 0.456 (0.387) | 0.806 (0.806) | 0.575 |
| r2_3d_angles | 0.642 (0.607) | 0.630 (0.522) | 0.428 (0.507) | 0.504 (0.527) | 0.527 (0.498) | 0.698 (-) | 0.569 (-) | 0.440 (0.399) | 0.367 (0.367) | 0.505 |
| r3_motionbert | 0.468 (0.428) | 0.466 (0.464) | 0.372 (0.310) | 0.455 (0.429) | 0.509 (0.494) | 0.655 (-) | 0.426 (-) | 0.553 (0.641) | 0.870 (0.870) | 0.549 |
| r4_norm3d | 0.617 (0.584) | 0.632 (0.616) | 0.406 (0.397) | 0.475 (0.533) | 0.505 (0.470) | 0.572 (-) | 0.887 (-) | 0.502 (0.477) | 0.667 (0.667) | 0.574 |

## val 운동별 AUC: 합침 / 소스 안(소스별)

- r1_2d_angles: abs 0.53/0.53 [mendeley 0.53]; curl 0.70/0.85 [mendeley 0.69, physiovision 1.00]; deadlift 0.84/0.84 [mydeadlift 0.84]; fms_aslr 0.78/0.78 [fms 0.78]; fms_hurdleStep 0.54/0.54 [fms 0.54]; lunge 0.49/0.46 [ec3d 0.49, fms 0.45, rehab 0.45]; plank 0.86/0.86 [ec3d 0.86]; pushup 0.75/0.49 [fms 0.16, mendeley 0.76, mohamad 0.55]; rehab_armAbduction 0.68/0.68 [rehab 0.68]; rehab_armVW 0.67/0.67 [rehab 0.67]; rehab_legAbduction 0.66/0.66 [rehab 0.66]; row 0.51/0.51 [mendeley 0.51]; shoulderPress 0.54/0.54 [mendeley 0.54]; squat 0.60/0.55 [ec3d 0.80, fms 0.39, mendeley 0.53, rehab 0.16, zenodo 0.89]; triceps 0.44/0.44 [mendeley 0.44]
- r2_3d_angles: abs 0.75/0.75 [mendeley 0.75]; curl 0.51/0.69 [mendeley 0.50, physiovision 0.89]; deadlift 0.68/0.68 [mydeadlift 0.68]; fms_aslr 0.69/0.69 [fms 0.69]; fms_hurdleStep 0.65/0.65 [fms 0.65]; lunge 0.52/0.53 [ec3d 0.48, fms 0.37, rehab 0.74]; plank 0.87/0.87 [ec3d 0.87]; pushup 0.85/0.57 [fms 0.22, mendeley 0.87, mohamad 0.62]; rehab_armAbduction 0.68/0.68 [rehab 0.68]; rehab_armVW 0.56/0.56 [rehab 0.56]; rehab_legAbduction 0.68/0.68 [rehab 0.68]; row 0.47/0.47 [mendeley 0.47]; shoulderPress 0.51/0.51 [mendeley 0.51]; squat 0.61/0.52 [ec3d 0.72, fms 0.59, mendeley 0.72, rehab 0.42, zenodo 0.17]; triceps 0.59/0.59 [mendeley 0.59]
- r3_motionbert: abs 0.56/0.56 [mendeley 0.56]; curl 0.39/0.42 [mendeley 0.39, physiovision 0.44]; deadlift 0.74/0.74 [mydeadlift 0.74]; fms_aslr 0.66/0.66 [fms 0.66]; fms_hurdleStep 0.35/0.35 [fms 0.35]; lunge 0.47/0.49 [ec3d 0.41, fms 0.66, rehab 0.40]; plank 0.53/0.53 [ec3d 0.53]; pushup 0.64/0.52 [fms 0.26, mendeley 0.60, mohamad 0.70]; rehab_armAbduction 0.40/0.40 [rehab 0.40]; rehab_armVW 0.50/0.50 [rehab 0.50]; rehab_legAbduction 0.00/0.00 [rehab 0.00]; row 0.36/0.36 [mendeley 0.36]; shoulderPress 0.58/0.58 [mendeley 0.58]; squat 0.43/0.46 [ec3d 0.25, fms 0.42, mendeley 0.14, rehab 0.50, zenodo 1.00]; triceps 0.40/0.40 [mendeley 0.40]
- r4_norm3d: abs 0.71/0.71 [mendeley 0.71]; curl 0.44/0.72 [mendeley 0.43, physiovision 1.00]; deadlift 0.79/0.79 [mydeadlift 0.79]; fms_aslr 0.54/0.54 [fms 0.54]; fms_hurdleStep 0.56/0.56 [fms 0.56]; lunge 0.54/0.62 [ec3d 0.48, fms 0.54, rehab 0.86]; plank 0.89/0.89 [ec3d 0.89]; pushup 0.72/0.54 [fms 0.52, mendeley 0.66, mohamad 0.45]; rehab_armAbduction 0.67/0.67 [rehab 0.67]; rehab_armVW 0.38/0.38 [rehab 0.38]; rehab_legAbduction 0.78/0.78 [rehab 0.78]; row 0.38/0.38 [mendeley 0.38]; shoulderPress 0.65/0.65 [mendeley 0.65]; squat 0.58/0.62 [ec3d 0.68, fms 0.47, mendeley 0.49, rehab 0.45, zenodo 1.00]; triceps 0.62/0.62 [mendeley 0.62]

## 오경보율 평균(평균에 든 운동)

| 표현 | val | fold_ec3d | fold_fms | fold_mendeley | fold_mohamad | fold_physiovision | fold_rehab | fold_zenodo |
|---|---|---|---|---|---|---|---|---|
| r1_2d_angles | 0.063 | 0.031 | 0.858 | 0.328 | 0.023 | 0.875 | 0.146 | 0.227 |
| r2_3d_angles | 0.051 | 0.420 | 0.756 | 0.343 | 0.000 | 1.000 | 0.325 | 0.037 |
| r3_motionbert | 0.064 | 0.003 | 0.134 | 0.544 | 0.000 | 0.250 | 0.483 | 0.000 |
| r4_norm3d | 0.075 | 0.330 | 0.807 | 0.672 | 0.000 | 0.000 | 0.528 | 0.442 |

## 기준선(모델 선정 후보, 읽기만)

| 설정 | 후보 | 후보 AUC | 우리(같은 운동 평균) 표현별 | 공통 운동 평균: 후보 / 우리 표현별 | 행 |
|---|---|---|---|---|---|
| val | 09_motionbert_probe | 0.699 | r1 -, r2 -, r3 -, r4 - | 0.721 / r1 0.639, r2 0.642, r3 0.468, r4 0.617 (15개) | 같은 행, 우리 점수 없는 운동 ['fms_rotary'] → 공통 운동 평균으로 비교 |
| val | 10_motionbert_full | 0.741 | r1 -, r2 -, r3 -, r4 - | 0.763 / r1 0.639, r2 0.642, r3 0.468, r4 0.617 (15개) | 같은 행, 우리 점수 없는 운동 ['fms_rotary'] → 공통 운동 평균으로 비교 |
| val | 11_motionagformer | 0.723 | r1 -, r2 -, r3 -, r4 - | 0.750 / r1 0.639, r2 0.642, r3 0.468, r4 0.617 (15개) | 같은 행, 우리 점수 없는 운동 ['fms_rotary'] → 공통 운동 평균으로 비교 |
| val | 15_videomae_s | 0.738 | r1 0.618, r2 0.617, r3 0.457, r4 0.606 | 0.738 / r1 0.618, r2 0.617, r3 0.457, r4 0.606 (12개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_ec3d | 09_motionbert_probe | 0.576 | r1 0.492, r2 0.428, r3 0.372, r4 0.406 | 0.576 / r1 0.492, r2 0.428, r3 0.372, r4 0.406 (2개) | 같은 행 |
| fold_ec3d | 10_motionbert_full | 0.693 | r1 0.492, r2 0.428, r3 0.372, r4 0.406 | 0.693 / r1 0.492, r2 0.428, r3 0.372, r4 0.406 (2개) | 같은 행 |
| fold_ec3d | 11_motionagformer | 0.712 | r1 0.492, r2 0.428, r3 0.372, r4 0.406 | 0.712 / r1 0.492, r2 0.428, r3 0.372, r4 0.406 (2개) | 같은 행 |
| fold_fms | 09_motionbert_probe | 0.457 | r1 0.459, r2 0.504, r3 0.455, r4 0.475 | 0.457 / r1 0.459, r2 0.504, r3 0.455, r4 0.475 (3개) | 같은 행 |
| fold_fms | 10_motionbert_full | 0.485 | r1 0.459, r2 0.504, r3 0.455, r4 0.475 | 0.485 / r1 0.459, r2 0.504, r3 0.455, r4 0.475 (3개) | 같은 행 |
| fold_fms | 11_motionagformer | 0.484 | r1 0.459, r2 0.504, r3 0.455, r4 0.475 | 0.484 / r1 0.459, r2 0.504, r3 0.455, r4 0.475 (3개) | 같은 행 |
| fold_mendeley | 09_motionbert_probe | 0.554 | r1 -, r2 -, r3 -, r4 - | 0.569 / r1 0.543, r2 0.527, r3 0.509, r4 0.505 (2개) | 같은 행, 우리 점수 없는 운동 ['curl'] → 공통 운동 평균으로 비교 |
| fold_mendeley | 10_motionbert_full | 0.519 | r1 -, r2 -, r3 -, r4 - | 0.533 / r1 0.543, r2 0.527, r3 0.509, r4 0.505 (2개) | 같은 행, 우리 점수 없는 운동 ['curl'] → 공통 운동 평균으로 비교 |
| fold_mendeley | 11_motionagformer | 0.567 | r1 -, r2 -, r3 -, r4 - | 0.585 / r1 0.543, r2 0.527, r3 0.509, r4 0.505 (2개) | 같은 행, 우리 점수 없는 운동 ['curl'] → 공통 운동 평균으로 비교 |
| fold_mendeley | 15_videomae_s | 0.592 | r1 0.543, r2 0.527, r3 0.509, r4 0.505 | 0.592 / r1 0.543, r2 0.527, r3 0.509, r4 0.505 (2개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_mohamad | 09_motionbert_probe | 0.572 | r1 0.697, r2 0.698, r3 0.655, r4 0.572 | 0.572 / r1 0.697, r2 0.698, r3 0.655, r4 0.572 (1개) | 같은 행 |
| fold_mohamad | 10_motionbert_full | 0.754 | r1 0.697, r2 0.698, r3 0.655, r4 0.572 | 0.754 / r1 0.697, r2 0.698, r3 0.655, r4 0.572 (1개) | 같은 행 |
| fold_mohamad | 11_motionagformer | 0.578 | r1 0.697, r2 0.698, r3 0.655, r4 0.572 | 0.578 / r1 0.697, r2 0.698, r3 0.655, r4 0.572 (1개) | 같은 행 |
| fold_mohamad | 15_videomae_s | 0.869 | r1 0.697, r2 0.698, r3 0.655, r4 0.572 | 0.869 / r1 0.697, r2 0.698, r3 0.655, r4 0.572 (1개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_physiovision | 09_motionbert_probe | 0.806 | r1 0.574, r2 0.569, r3 0.426, r4 0.887 | 0.806 / r1 0.574, r2 0.569, r3 0.426, r4 0.887 (1개) | 같은 행 |
| fold_physiovision | 10_motionbert_full | 0.514 | r1 0.574, r2 0.569, r3 0.426, r4 0.887 | 0.514 / r1 0.574, r2 0.569, r3 0.426, r4 0.887 (1개) | 같은 행 |
| fold_physiovision | 11_motionagformer | 0.905 | r1 0.574, r2 0.569, r3 0.426, r4 0.887 | 0.905 / r1 0.574, r2 0.569, r3 0.426, r4 0.887 (1개) | 같은 행 |
| fold_rehab | 09_motionbert_probe | 0.511 | r1 0.456, r2 0.440, r3 0.553, r4 0.502 | 0.511 / r1 0.456, r2 0.440, r3 0.553, r4 0.502 (2개) | 같은 행 |
| fold_rehab | 10_motionbert_full | 0.438 | r1 0.456, r2 0.440, r3 0.553, r4 0.502 | 0.438 / r1 0.456, r2 0.440, r3 0.553, r4 0.502 (2개) | 같은 행 |
| fold_rehab | 11_motionagformer | 0.482 | r1 0.456, r2 0.440, r3 0.553, r4 0.502 | 0.482 / r1 0.456, r2 0.440, r3 0.553, r4 0.502 (2개) | 같은 행 |
| fold_rehab | 15_videomae_s | 0.503 | r1 0.387, r2 0.399, r3 0.641, r4 0.477 | 0.503 / r1 0.387, r2 0.399, r3 0.641, r4 0.477 (1개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_zenodo | 09_motionbert_probe | 0.318 | r1 0.806, r2 0.367, r3 0.870, r4 0.667 | 0.318 / r1 0.806, r2 0.367, r3 0.870, r4 0.667 (1개) | 같은 행 |
| fold_zenodo | 10_motionbert_full | 0.520 | r1 0.806, r2 0.367, r3 0.870, r4 0.667 | 0.520 / r1 0.806, r2 0.367, r3 0.870, r4 0.667 (1개) | 같은 행 |
| fold_zenodo | 11_motionagformer | 0.145 | r1 0.806, r2 0.367, r3 0.870, r4 0.667 | 0.145 / r1 0.806, r2 0.367, r3 0.870, r4 0.667 (1개) | 같은 행 |

## 규칙(0번)과 같은 기준점(스쿼트)

| 표현 | 설정 | 행 | 규칙 잡음/오경보 | (a) 오경보 같게 → 잡음 | (b) 잡음 같게 → 오경보 |
|---|---|---|---|---|---|
| r1_2d_angles | val | 같은 행 (171) | 0.648/0.613 | 0.593 | 0.738 |
| r1_2d_angles | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.476 | 0.683 |
| r1_2d_angles | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.660 | 0.830 |
| r2_3d_angles | val | 같은 행 (171) | 0.648/0.613 | 0.824 | 0.412 |
| r2_3d_angles | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.597 | 0.590 |
| r2_3d_angles | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.702 | 0.782 |
| r3_motionbert | val | 같은 행 (171) | 0.648/0.613 | 0.231 | 0.950 |
| r3_motionbert | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.557 | 0.625 |
| r3_motionbert | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.904 | 0.631 |
| r4_norm3d | val | 같은 행 (171) | 0.648/0.613 | 0.670 | 0.588 |
| r4_norm3d | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.509 | 0.693 |
| r4_norm3d | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.883 | 0.694 |

## r4 val 이탈 상위 특징(오류 평균 |z| - 바른 평균 |z|)

- abs: l_knee@phase09 1.33, l_knee@phase10 1.32, l_knee@phase08 1.31, l_knee@phase13 1.31, l_knee@phase12 1.28
- curl: r_shoulder@phase09 0.19, r_shoulder@phase08 0.18, r_shoulder@phase07 0.18, r_shoulder@phase10 0.18, r_shoulder@phase11 0.17
- deadlift: l_knee@phase18 1.46, l_knee@phase19 1.31, l_knee@phase17 1.27, l_knee@phase00 1.14, trunk@phase18 1.13
- fms_aslr: r_knee@phase13 0.52, ankle_hip_ratio@phase00 0.51, r_elbow@phase07 0.50, ankle_hip_ratio@phase03 0.46, r_elbow@phase06 0.44
- fms_hurdleStep: r_hip@phase14 0.53, r_hip@phase15 0.52, r_hip@phase10 0.37, knee_hip_ratio@phase14 0.36, r_hip@phase12 0.35
- lunge: knee_fwd_ratio@phase07 0.64, knee_fwd_ratio@phase06 0.63, knee_fwd_ratio@phase08 0.63, knee_fwd_ratio@phase09 0.58, knee_fwd_ratio@phase13 0.58
- plank: knee_fwd_ratio@phase10 3.13, knee_fwd_ratio@phase11 3.12, knee_fwd_ratio@phase09 3.10, knee_fwd_ratio@phase12 3.07, knee_fwd_ratio@phase08 3.04
- pushup: l_elbow@phase10 0.80, l_elbow@phase11 0.77, l_elbow@phase09 0.76, l_elbow@phase12 0.74, l_elbow@phase13 0.72
- rehab_armAbduction: r_shoulder@phase10 0.59, r_shoulder@phase00 0.59, r_shoulder@phase09 0.57, r_shoulder@phase19 0.49, r_shoulder@phase08 0.49
- rehab_armVW: r_shoulder@phase19 1.73, l_shoulder@phase19 1.53, l_shoulder@phase18 0.89, r_shoulder@phase18 0.75, l_shoulder@phase17 0.20
- rehab_legAbduction: r_knee@phase09 0.70, r_knee@phase08 0.56, r_knee@phase10 0.51, r_hip@phase09 0.50, knee_hip_ratio@phase09 0.45
- row: l_shoulder@phase10 0.26, l_shoulder@phase11 0.25, l_shoulder@phase09 0.24, r_hip@phase00 0.23, knee_hip_ratio@phase19 0.20
- shoulderPress: r_shoulder@phase07 1.02, r_shoulder@phase10 1.01, r_shoulder@phase06 0.99, r_shoulder@phase09 0.98, r_shoulder@phase08 0.95
- squat: r_hip@phase10 0.42, r_hip@phase09 0.42, r_hip@phase11 0.40, r_hip@phase08 0.38, r_hip@phase12 0.33
- triceps: l_elbow@phase11 0.53, l_elbow@phase12 0.53, l_elbow@phase10 0.52, l_elbow@phase09 0.50, l_elbow@phase13 0.48

## 뺀 운동(val)

- r1_2d_angles: fms_rotary(표본 부족(학습 바른 자세 실제 14 < 30)), fms_shoulderMobility(표본 부족(학습 바른 자세 실제 26 < 30)), rehab_tablePushup(한 부류만 있음(AUC 없음))
- r2_3d_angles: fms_rotary(표본 부족(학습 바른 자세 실제 14 < 30)), fms_shoulderMobility(표본 부족(학습 바른 자세 실제 26 < 30)), rehab_tablePushup(한 부류만 있음(AUC 없음))
- r3_motionbert: fms_rotary(표본 부족(학습 바른 자세 실제 14 < 30)), fms_shoulderMobility(표본 부족(학습 바른 자세 실제 26 < 30)), rehab_tablePushup(한 부류만 있음(AUC 없음))
- r4_norm3d: fms_rotary(표본 부족(학습 바른 자세 실제 14 < 30)), fms_shoulderMobility(표본 부족(학습 바른 자세 실제 26 < 30)), rehab_tablePushup(한 부류만 있음(AUC 없음))
