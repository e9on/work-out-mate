# 바른 자세 이상 탐지 — 표현 비교

- 지표: 운동별 anyError(마지막 칸) AUC, scorable 행만, 운동 균등 평균(select_train.mean_over_exercises)
- 행: 풀 = build_data_ms(전 소스 loso, include_final=False)의 비증강 행. val 설정: train 분할 바른 자세로 학습, val 분할 평가. LOSO s: train 분할 중 s 아닌 바른 자세로 학습, s의 train·val·test 사람 평가(2단계와 같은 운동 ['squat', 'lunge', 'pushup', 'curl']만)
- 오경보: 평가 바른 자세 중 점수 > 학습 바른 자세 점수 95분위(threshold95) 비율
- 학습 바른 자세 30개 미만 운동은 None(평균에서 뺌)

- PCA 분산 유지 var_keep = 0.99, 기준점: 학습 바른 자세 행 5겹(seed 0) 겹 밖 점수의 95분위. 최종 탐지기는 전체 학습 행으로 fit
- 소스 안: 운동마다 바름·오류가 둘 다 있는 소스별 AUC의 평균(소스 식별 효과를 뺀 값). LOSO는 한 소스라 합친 값과 같다

## 운동 평균 AUC (괄호: 스쿼트)

| 표현 | val 합침 | val 소스 안 | fold_ec3d | fold_fms | fold_mendeley | fold_mohamad | fold_physiovision | fold_rehab | fold_zenodo | LOSO 평균 |
|---|---|---|---|---|---|---|---|---|---|---|
| r1_2d_angles | 0.628 (0.600) | 0.614 (0.548) | 0.422 (0.488) | 0.459 (0.431) | 0.542 (0.453) | 0.590 (-) | 0.576 (-) | 0.468 (0.452) | 0.731 (0.731) | 0.541 |
| r2_3d_angles | 0.632 (0.617) | 0.623 (0.548) | 0.376 (0.486) | 0.507 (0.525) | 0.501 (0.476) | 0.697 (-) | 0.560 (-) | 0.519 (0.483) | 0.569 (0.569) | 0.533 |
| r3_motionbert | 0.513 (0.397) | 0.521 (0.472) | 0.369 (0.302) | 0.462 (0.424) | 0.519 (0.494) | 0.547 (-) | 0.308 (-) | 0.528 (0.603) | 0.933 (0.933) | 0.524 |
| r4_norm3d | 0.636 (0.562) | 0.646 (0.589) | 0.350 (0.440) | 0.503 (0.505) | 0.523 (0.488) | 0.673 (-) | 0.792 (-) | 0.527 (0.546) | 0.654 (0.654) | 0.574 |

## val 운동별 AUC: 합침 / 소스 안(소스별)

- r1_2d_angles: abs 0.49/0.49 [mendeley 0.49]; curl 0.77/0.89 [mendeley 0.77, physiovision 1.00]; deadlift 0.88/0.88 [mydeadlift 0.88]; fms_aslr 0.76/0.76 [fms 0.76]; fms_hurdleStep 0.47/0.47 [fms 0.47]; lunge 0.50/0.45 [ec3d 0.55, fms 0.42, rehab 0.38]; plank 0.88/0.88 [ec3d 0.88]; pushup 0.70/0.48 [fms 0.17, mendeley 0.69, mohamad 0.57]; rehab_armAbduction 0.63/0.63 [rehab 0.63]; rehab_armVW 0.65/0.65 [rehab 0.65]; rehab_legAbduction 0.61/0.61 [rehab 0.61]; row 0.49/0.49 [mendeley 0.49]; shoulderPress 0.54/0.54 [mendeley 0.54]; squat 0.60/0.55 [ec3d 0.80, fms 0.40, mendeley 0.56, rehab 0.19, zenodo 0.79]; triceps 0.44/0.44 [mendeley 0.44]
- r2_3d_angles: abs 0.73/0.73 [mendeley 0.73]; curl 0.48/0.68 [mendeley 0.48, physiovision 0.89]; deadlift 0.62/0.62 [mydeadlift 0.62]; fms_aslr 0.67/0.67 [fms 0.67]; fms_hurdleStep 0.65/0.65 [fms 0.65]; lunge 0.53/0.55 [ec3d 0.55, fms 0.41, rehab 0.69]; plank 0.90/0.90 [ec3d 0.90]; pushup 0.87/0.59 [fms 0.23, mendeley 0.88, mohamad 0.65]; rehab_armAbduction 0.66/0.66 [rehab 0.66]; rehab_armVW 0.51/0.51 [rehab 0.51]; rehab_legAbduction 0.70/0.70 [rehab 0.70]; row 0.43/0.43 [mendeley 0.43]; shoulderPress 0.53/0.53 [mendeley 0.53]; squat 0.62/0.55 [ec3d 0.73, fms 0.58, mendeley 0.70, rehab 0.53, zenodo 0.21]; triceps 0.58/0.58 [mendeley 0.58]
- r3_motionbert: abs 0.56/0.56 [mendeley 0.56]; curl 0.36/0.57 [mendeley 0.36, physiovision 0.78]; deadlift 0.74/0.74 [mydeadlift 0.74]; fms_aslr 0.69/0.69 [fms 0.69]; fms_hurdleStep 0.42/0.42 [fms 0.42]; lunge 0.47/0.49 [ec3d 0.41, fms 0.66, rehab 0.40]; plank 0.96/0.96 [ec3d 0.96]; pushup 0.53/0.35 [fms 0.30, mendeley 0.42, mohamad 0.33]; rehab_armAbduction 0.46/0.46 [rehab 0.46]; rehab_armVW 0.50/0.50 [rehab 0.50]; rehab_legAbduction 0.05/0.05 [rehab 0.05]; row 0.36/0.36 [mendeley 0.36]; shoulderPress 0.60/0.60 [mendeley 0.60]; squat 0.40/0.47 [ec3d 0.25, fms 0.41, mendeley 0.20, rehab 0.49, zenodo 1.00]; triceps 0.58/0.58 [mendeley 0.58]
- r4_norm3d: abs 0.70/0.70 [mendeley 0.70]; curl 0.50/0.64 [mendeley 0.50, physiovision 0.78]; deadlift 0.80/0.80 [mydeadlift 0.80]; fms_aslr 0.55/0.55 [fms 0.55]; fms_hurdleStep 0.59/0.59 [fms 0.59]; lunge 0.55/0.59 [ec3d 0.58, fms 0.60, rehab 0.60]; plank 0.97/0.97 [ec3d 0.97]; pushup 0.60/0.54 [fms 0.73, mendeley 0.46, mohamad 0.42]; rehab_armAbduction 0.67/0.67 [rehab 0.67]; rehab_armVW 0.48/0.48 [rehab 0.48]; rehab_legAbduction 0.90/0.90 [rehab 0.90]; row 0.49/0.49 [mendeley 0.49]; shoulderPress 0.59/0.59 [mendeley 0.59]; squat 0.56/0.59 [ec3d 0.69, fms 0.41, mendeley 0.45, rehab 0.53, zenodo 0.87]; triceps 0.59/0.59 [mendeley 0.59]

## 오경보율 평균(평균에 든 운동)

| 표현 | val | fold_ec3d | fold_fms | fold_mendeley | fold_mohamad | fold_physiovision | fold_rehab | fold_zenodo |
|---|---|---|---|---|---|---|---|---|
| r1_2d_angles | 0.096 | 0.071 | 0.868 | 0.425 | 0.023 | 0.875 | 0.346 | 0.264 |
| r2_3d_angles | 0.073 | 0.501 | 0.863 | 0.607 | 0.000 | 1.000 | 0.533 | 0.031 |
| r3_motionbert | 0.095 | 0.235 | 0.164 | 0.641 | 0.465 | 0.812 | 0.500 | 0.055 |
| r4_norm3d | 0.094 | 0.679 | 0.821 | 0.638 | 0.000 | 0.062 | 0.564 | 0.202 |

## 기준선(모델 선정 후보, 읽기만)

| 설정 | 후보 | 후보 AUC | 우리(같은 운동 평균) 표현별 | 공통 운동 평균: 후보 / 우리 표현별 | 행 |
|---|---|---|---|---|---|
| val | 09_motionbert_probe | 0.699 | r1 -, r2 -, r3 -, r4 - | 0.721 / r1 0.628, r2 0.632, r3 0.513, r4 0.636 (15개) | 같은 행, 우리 점수 없는 운동 ['fms_rotary'] → 공통 운동 평균으로 비교 |
| val | 10_motionbert_full | 0.741 | r1 -, r2 -, r3 -, r4 - | 0.763 / r1 0.628, r2 0.632, r3 0.513, r4 0.636 (15개) | 같은 행, 우리 점수 없는 운동 ['fms_rotary'] → 공통 운동 평균으로 비교 |
| val | 11_motionagformer | 0.723 | r1 -, r2 -, r3 -, r4 - | 0.750 / r1 0.628, r2 0.632, r3 0.513, r4 0.636 (15개) | 같은 행, 우리 점수 없는 운동 ['fms_rotary'] → 공통 운동 평균으로 비교 |
| val | 15_videomae_s | 0.738 | r1 0.609, r2 0.604, r3 0.468, r4 0.619 | 0.738 / r1 0.609, r2 0.604, r3 0.468, r4 0.619 (12개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_ec3d | 09_motionbert_probe | 0.576 | r1 0.422, r2 0.376, r3 0.369, r4 0.350 | 0.576 / r1 0.422, r2 0.376, r3 0.369, r4 0.350 (2개) | 같은 행 |
| fold_ec3d | 10_motionbert_full | 0.693 | r1 0.422, r2 0.376, r3 0.369, r4 0.350 | 0.693 / r1 0.422, r2 0.376, r3 0.369, r4 0.350 (2개) | 같은 행 |
| fold_ec3d | 11_motionagformer | 0.712 | r1 0.422, r2 0.376, r3 0.369, r4 0.350 | 0.712 / r1 0.422, r2 0.376, r3 0.369, r4 0.350 (2개) | 같은 행 |
| fold_fms | 09_motionbert_probe | 0.457 | r1 0.459, r2 0.507, r3 0.462, r4 0.503 | 0.457 / r1 0.459, r2 0.507, r3 0.462, r4 0.503 (3개) | 같은 행 |
| fold_fms | 10_motionbert_full | 0.485 | r1 0.459, r2 0.507, r3 0.462, r4 0.503 | 0.485 / r1 0.459, r2 0.507, r3 0.462, r4 0.503 (3개) | 같은 행 |
| fold_fms | 11_motionagformer | 0.484 | r1 0.459, r2 0.507, r3 0.462, r4 0.503 | 0.484 / r1 0.459, r2 0.507, r3 0.462, r4 0.503 (3개) | 같은 행 |
| fold_mendeley | 09_motionbert_probe | 0.554 | r1 -, r2 -, r3 -, r4 - | 0.569 / r1 0.542, r2 0.501, r3 0.519, r4 0.523 (2개) | 같은 행, 우리 점수 없는 운동 ['curl'] → 공통 운동 평균으로 비교 |
| fold_mendeley | 10_motionbert_full | 0.519 | r1 -, r2 -, r3 -, r4 - | 0.533 / r1 0.542, r2 0.501, r3 0.519, r4 0.523 (2개) | 같은 행, 우리 점수 없는 운동 ['curl'] → 공통 운동 평균으로 비교 |
| fold_mendeley | 11_motionagformer | 0.567 | r1 -, r2 -, r3 -, r4 - | 0.585 / r1 0.542, r2 0.501, r3 0.519, r4 0.523 (2개) | 같은 행, 우리 점수 없는 운동 ['curl'] → 공통 운동 평균으로 비교 |
| fold_mendeley | 15_videomae_s | 0.592 | r1 0.542, r2 0.501, r3 0.519, r4 0.523 | 0.592 / r1 0.542, r2 0.501, r3 0.519, r4 0.523 (2개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_mohamad | 09_motionbert_probe | 0.572 | r1 0.590, r2 0.697, r3 0.547, r4 0.673 | 0.572 / r1 0.590, r2 0.697, r3 0.547, r4 0.673 (1개) | 같은 행 |
| fold_mohamad | 10_motionbert_full | 0.754 | r1 0.590, r2 0.697, r3 0.547, r4 0.673 | 0.754 / r1 0.590, r2 0.697, r3 0.547, r4 0.673 (1개) | 같은 행 |
| fold_mohamad | 11_motionagformer | 0.578 | r1 0.590, r2 0.697, r3 0.547, r4 0.673 | 0.578 / r1 0.590, r2 0.697, r3 0.547, r4 0.673 (1개) | 같은 행 |
| fold_mohamad | 15_videomae_s | 0.869 | r1 0.590, r2 0.697, r3 0.547, r4 0.673 | 0.869 / r1 0.590, r2 0.697, r3 0.547, r4 0.673 (1개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_physiovision | 09_motionbert_probe | 0.806 | r1 0.576, r2 0.560, r3 0.308, r4 0.792 | 0.806 / r1 0.576, r2 0.560, r3 0.308, r4 0.792 (1개) | 같은 행 |
| fold_physiovision | 10_motionbert_full | 0.514 | r1 0.576, r2 0.560, r3 0.308, r4 0.792 | 0.514 / r1 0.576, r2 0.560, r3 0.308, r4 0.792 (1개) | 같은 행 |
| fold_physiovision | 11_motionagformer | 0.905 | r1 0.576, r2 0.560, r3 0.308, r4 0.792 | 0.905 / r1 0.576, r2 0.560, r3 0.308, r4 0.792 (1개) | 같은 행 |
| fold_rehab | 09_motionbert_probe | 0.511 | r1 0.468, r2 0.519, r3 0.528, r4 0.527 | 0.511 / r1 0.468, r2 0.519, r3 0.528, r4 0.527 (2개) | 같은 행 |
| fold_rehab | 10_motionbert_full | 0.438 | r1 0.468, r2 0.519, r3 0.528, r4 0.527 | 0.438 / r1 0.468, r2 0.519, r3 0.528, r4 0.527 (2개) | 같은 행 |
| fold_rehab | 11_motionagformer | 0.482 | r1 0.468, r2 0.519, r3 0.528, r4 0.527 | 0.482 / r1 0.468, r2 0.519, r3 0.528, r4 0.527 (2개) | 같은 행 |
| fold_rehab | 15_videomae_s | 0.503 | r1 0.452, r2 0.483, r3 0.603, r4 0.546 | 0.503 / r1 0.452, r2 0.483, r3 0.603, r4 0.546 (1개) | 행 집합 다름(영상 클립이 있는 행만 채점한 후보) |
| fold_zenodo | 09_motionbert_probe | 0.318 | r1 0.731, r2 0.569, r3 0.933, r4 0.654 | 0.318 / r1 0.731, r2 0.569, r3 0.933, r4 0.654 (1개) | 같은 행 |
| fold_zenodo | 10_motionbert_full | 0.520 | r1 0.731, r2 0.569, r3 0.933, r4 0.654 | 0.520 / r1 0.731, r2 0.569, r3 0.933, r4 0.654 (1개) | 같은 행 |
| fold_zenodo | 11_motionagformer | 0.145 | r1 0.731, r2 0.569, r3 0.933, r4 0.654 | 0.145 / r1 0.731, r2 0.569, r3 0.933, r4 0.654 (1개) | 같은 행 |

## 규칙(0번)과 같은 기준점(스쿼트)

| 표현 | 설정 | 행 | 규칙 잡음/오경보 | (a) 오경보 같게 → 잡음 | (b) 잡음 같게 → 오경보 |
|---|---|---|---|---|---|
| r1_2d_angles | val | 같은 행 (171) | 0.648/0.613 | 0.626 | 0.637 |
| r1_2d_angles | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.477 | 0.663 |
| r1_2d_angles | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.787 | 0.757 |
| r2_3d_angles | val | 같은 행 (171) | 0.648/0.613 | 0.824 | 0.388 |
| r2_3d_angles | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.544 | 0.615 |
| r2_3d_angles | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.840 | 0.714 |
| r3_motionbert | val | 같은 행 (171) | 0.648/0.613 | 0.374 | 0.925 |
| r3_motionbert | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.557 | 0.625 |
| r3_motionbert | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.872 | 0.646 |
| r4_norm3d | val | 같은 행 (171) | 0.648/0.613 | 0.582 | 0.675 |
| r4_norm3d | fold_mendeley | 같은 행 (1613) | 0.614/0.567 | 0.518 | 0.673 |
| r4_norm3d | fold_rehab | 같은 행 (300) | 0.755/0.777 | 0.915 | 0.660 |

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
