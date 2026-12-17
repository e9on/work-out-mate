# Task 2 보고: anyError 라벨과 v2 분할

커밋: ef8704e. 시험: `cd ml; python -m pytest -q` → 161 통과(기존 159 + 새 시험).

## 바꾼 것
- `sources/__init__.py`: HEAD_LABELS 각 운동 끝에 anyError. `make_labels`는 anyError를 종류 칸 OR로 채움. 새 `fill_any_error`(하나라도 1이면 1, 1이 없고 -1이 있으면 -1, 전부 0이면 0), `binary_labels(exercise, bad)`(종류 칸 -1, anyError만 값).
- `sources/mendeley.py`, `rehab24_6.py`: labels를 `binary_labels`로(Task 1의 `{"anyError":..}` 시험은 갱신).
- `dataset.py`: `SPLITS_V2`, `split_v2(reps, seed=0, save_to=paths.SPLIT_V2_JSON)`, `check_split_v2`, `label_counts`, `summary_v2`, CLI `--summary --version 2`. 1차 `split`·`SPLITS`는 그대로.
- `train.py`: `build_data(data_seed=0, version=2)`. version=1은 이전과 같은 경로. `train.main`과 `scripts/run_all.py load_data`는 version=1을 명시(1차 경로 유지).
- `paths.py`: DATA_INTERIM, SPLIT_V2_JSON.
- 시험: `tests/test_dataset_v2.py` 새로 13개 넘게(라벨, 분할 사람 수·겹침·시드·오염 검사, -1 보존, 메트릭 -1 가림). 칸 수 때문에 깨진 기존 시험(test_dataset 5곳, test_metrics 1곳)은 주석과 함께 갱신.

## 판단
- Mendeley 25명 → 17/4/4, REHAB24-6 9명 → **5/2/2**(설계 6/2/2 대신). seed 0 고정 무작위. `split_v2`는 사람 수가 17+4+4, 5+2+2와 다르면 ValueError. 배정은 `ml/data/interim/split_v2.json`(git 밖).
  - test_mendeley m005 m011 m012 m020 / val m003 m007 m024 m026
  - test_rehab r5 r7 / val r3 r6
- Zenodo anyError: Standard 0, Shallow·GM 1(OR 그대로). EC3D 1·2 train, 3 val, 4 test. Zenodo p03 val.
- `rules_baseline` RULE_COLUMNS는 그대로. 그래서 `columns_without_rules`에 anyError가 들어가고 test_metrics를 그에 맞춰 갱신.
- 1차 결과 파일 재생성 안 함. 모델 출력 칸 수는 늘어남(허용).
- 런지·플랭크는 이제 EC3D 피험자 3이 val이라 val이 생긴다. train.fit이 `fixed_epochs` 대신 val 조기 종료를 쓰게 됨(v2 학습 때 알아둘 점).

## 명령
- `python -m pytest -q` → 161 passed
- `python -m wom_ml.dataset --summary --version 2` → `ml/runs/v2/dataset_summary.json`(약 4초)

## 반복 수(소스·운동별)
| 분할 | 반복 |
|---|---|
| train | ec3d squat 69·lunge 63·plank 45, mendeley squat 1267, rehab squat 220·lunge 176, zenodo squat 199 |
| val | ec3d squat 32·lunge 32·plank 33, mendeley 346, rehab squat 82·lunge 82, zenodo 27 |
| test_ec3d | squat 31, lunge 32, plank 25 |
| test_own | squat 44 |
| test_own2 | squat 20 |
| test_mendeley | squat 289 |
| test_rehab | squat 80, lunge 90 |
전체: mendeley 1902, rehab squat 382·lunge 348, zenodo 226, ec3d 132/127/103, own 44, own2 20.

배열 샘플 수(증강·yaw 반영): train 5494(squat 4062, lunge 982, plank 450), val 1022, test_ec3d 440, 나머지는 반복 수와 같음.

## 칸별 양성/음성/모름
squat(칸: kneeIn, shallow, feetWide, trunkLean, anyError)
| 분할 | n | kneeIn | shallow | feetWide | trunkLean | anyError |
|---|---|---|---|---|---|---|
| train | 1755 | 13/255/1487 | 24/244/1487 | 13/255/1487 | 21/247/1487 | 736/1019/0 |
| val | 487 | 5/54/428 | 16/43/428 | 5/54/428 | 6/53/428 | 260/227/0 |
| test_ec3d | 31 | 5/26/0 | 4/27/0 | 5/26/0 | 7/24/0 | 21/10/0 |
| test_own | 44 | 12/32/0 | 4/40/0 | 0/44/0 | 0/44/0 | 16/28/0 |
| test_own2 | 20 | 0/20/0 | 10/10/0 | 0/20/0 | 0/20/0 | 10/10/0 |
| test_mendeley | 289 | 모름 289 | 모름 289 | 모름 289 | 모름 289 | 127/162/0 |
| test_rehab | 80 | 모름 80 | 모름 80 | 모름 80 | 모름 80 | 40/40/0 |

(양성/음성/모름)

lunge(shallow, kneeOverToe, anyError)
| 분할 | n | shallow | kneeOverToe | anyError |
|---|---|---|---|---|
| train | 239 | 20/43/176 | 20/43/176 | 126/113/0 |
| val | 114 | 10/22/82 | 11/21/82 | 83/31/0 |
| test_ec3d | 32 | 10/22/0 | 10/22/0 | 20/12/0 |
| test_rehab | 90 | 모름 90 | 모름 90 | 44/46/0 |

plank(archedBack, hunchBack, anyError)
| 분할 | n | archedBack | hunchBack | anyError |
|---|---|---|---|---|
| train | 45 | 10/35/0 | 20/25/0 | 30/15/0 |
| val | 33 | 11/22/0 | 11/22/0 | 22/11/0 |
| test_ec3d | 25 | 9/16/0 | 9/16/0 | 18/7/0 |

## 프레임률 차이(코드 변경 없음)
Mendeley 15fps, REHAB 30fps, 폰 녹화(own·own2) 약 30fps 수준, EC3D·Zenodo는 각자 촬영 속도. `build_arrays`가 반복을 T=64로 리샘플하므로 길이는 맞지만, 증강의 속도 변화(앞 절반 f배·뒤 절반 1/f배, 0.8~1.2)는 "반복 안 상대 속도"라 프레임률과 무관하게 동작한다. 다만 한 번의 반복이 실제로 몇 초인지는 입력에서 사라지므로, 15fps 소스는 프레임 간 움직임이 크고(보간 해상도가 거칠고) 30fps 소스는 부드럽다. 즉 모델이 소스를 프레임 간격 질감으로 구분할 수 있어 "소스 지름길" 위험이 있다. 이를 확인하려면 소스별 성능 분해를 평가에 넣어야 한다.

## 메트릭의 -1 처리 확인
- `metrics.per_error`: 칸별로 -1을 가린다(시험 추가). `train._masked_bce`도 y>=0만. `select`는 y>=0이 하나라도 있는 행을 고른다.
- 주의: `metrics.app_style`은 **행에 -1이 하나라도 있으면 그 행을 통째로 뺀다**(`valid = (yt>=0).all`). Mendeley·REHAB 행은 종류 칸이 모두 -1이라 전체 칸으로 app_style을 내면 0건이 된다. 이 소스들의 앱 방식 지표는 anyError 한 칸만 넘겨 계산해야 한다(다음 단계 평가 코드에서 처리 필요, 이번엔 손대지 않음).
- `train.evaluate`의 `_scores`는 `RULE_COLUMNS` 한정 지표를 그대로 둠(1차 용).

## 우려
- squat train에서 Mendeley가 1267/1755(72%)이고 종류 칸 양성은 13~24개뿐이라 종류 칸 학습은 약하다. anyError는 소스가 섞여 있어 소스 지름길 위험.
- Mendeley·REHAB 라벨은 영상 단위(bad 영상의 반복을 모두 나쁨으로 봄).
- test_mendeley는 4명, test_rehab은 2명뿐이라 분산이 크다.

## 수정 1회차 (리뷰 반영)
- Important 1(방법 B): 코드는 두고 문서화. train.py 모듈 docstring, build_data docstring, ml/README.md 단계별 실험 절에 "1차 결과는 a173727 이전 커밋 기준, 지금 코드로 다시 돌리면 anyError 때문에 값이 달라짐, 1차 재현은 해당 커밋 체크아웃"을 적음.
- Minor 3: train.assert_not_test가 source own·own2, split_v2.json의 test 사람(Mendeley·REHAB), EC3D 4를 막음(파일이 없으면 source 규칙만). 시험 추가(test_dataset_v2).
- Minor 2: metrics._div가 분모 0이면 None. f1은 precision·recall 중 하나라도 None이면 None. 쓰는 곳 보강: report.fmt_ms(None 제외, 전부 None이면 "—"), report의 f1 직접 포맷 3곳과 매크로·오탐률 평균, train._mean_std·_fmt, train 터미널 출력, run_all 출력. 시험 추가·갱신(test_metrics).
- Minor 1(app_style의 -1 행 처리)은 지시대로 손대지 않음. test_train 파일은 없어 학습 코드 시험은 test_models.py에 있음.

덮는 시험 출력:
```
........................................................................ [ 97%]
..                                                                       [100%]
74 passed in 14.80s
```
전체: ....................                                                     [100%]
164 passed in 19.59s
