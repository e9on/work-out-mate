# 최종 리뷰 수정 보고 (2026-11-26)

브랜치 feat/finetune-experiment. 재학습·GPU 사용 없음(CPU 평가만). ml/data/raw는 건드리지 않음. ml/runs/v2 기존 결과 파일은 덮지 않음(새 파일만 씀).

## 항목별

- **I1 (문서)**
  - docs/finetune-experiment-results.md 2차 해석 5절·7절: '결과를 보기 전 사전 등록'을 사실대로 고침. 모델 test 지표를 열기 전에 등록한 것은 맞음. 다만 등록 커밋 7561789(04:27:12) 시점에 rules·small·raw_lr·mb2_probe 일부 test 지표 파일이 이미 생성돼 있었고(04:20~04:22, 열지 않음), 규칙 기준선 test_rehab 결과(smoke)는 등록 전에 봤음. 규칙 선택 근거는 smoke val과 학습 val뿐.
  - 설계 7.4 제목을 '사전 등록(모델 test 지표를 열기 전)'으로 바꾸고, '등록 시점(사실대로)' 항목을 넣음.
  - 자동 생성 2-표 1 설명의 '결과를 보기 전 등록'도 같은 뜻으로 고침(report.py 문구). 2차 절을 다시 생성했고, 바뀐 곳은 이 한 줄뿐(다시 생성하기 전 출력이 문서와 같았음을 확인함).
- **I2 (문서 + CPU 평가)**
  - 새 스크립트 ml/scripts/own_normal_only.py: 저장된 모델(2차 model.pt / raw_lr _refit/model.npz, 1차 model.pt)로 test_own을 CPU에서 다시 평가함. anyError 정답 0인 반복을 group별(normal·kneeForward·heel·fast)로 나눠 지적 수를 셈.
  - 2차는 metrics_youden.json(주)·metrics_f1.json(보조)의 anyError 임계값을 씀. 1차는 0.5와 종류 칸 OR.
  - 결과 파일(새 파일): ml/runs/v2/<단계>/seed*/squat/own_normal_only.json, ml/runs/v2/v1_anyerror/<단계>/seed*_own_normal_only.json.
  - 검증: 전체 44회로 다시 센 지적 수(오지적·잡은 오류)가 기존 결과 파일과 22개 파일 모두 일치함.
  - 결과(주 지표 Youden, 정상 12회 오지적): ① 81%±4(10·9·10/12), ② 81%±8(11·9·9/12), 작은 GRU 94%±8(12·12·10/12), 로지스틱 회귀 67%(8/12).
    - 비교용 기존 28회 기준 오지적: ① 71%, ② 80%, 작은 GRU 90%, 로지스틱 회귀 68%.
    - **정상만 봐도 오지적은 줄지 않음.** 높은 오지적을 '머리에 칸이 없는 틀린 자세' 탓만으로 볼 수 없음.
  - 나머지 16회: 뒤꿈치 들기·빨리 내려가기 8회는 모든 2차 모델·시드가 지적(8/8). 무릎 앞으로는 ① 2·2·3/8, ② 7·4·3/8, 작은 GRU 8·8·2/8, 로지스틱 회귀 3/8.
  - 1차 정상 12회 지적: 방식 A 0/12 ×3, ① 머리만 12/12 ×3, ② 1·2·0/12, ③ 2·3·1/12.
  - 문서 2차 해석 2절(숫자)·5절(해석 연결)·7절(한계 한 줄)에 반영함.
- **M1** report.py: 1차 절은 V1_HEAD_LABELS(anyError를 뺀 1차 칸)로 그림. `--version 1`의 KeyError가 사라짐. 1차 절 출력이 지금 문서와 바이트 단위로 같음을 확인하는 시험 test_v1_render_matches_current_doc을 넣음(1차 결과가 없으면 건너뜀). 1차 모양 가짜 결과 시험도 넣음.
- **M2** motionbert.py: 캐시 키 주석을 '읽은 몸통 지문 + LITE_CFG + dtype'으로 정정함. feature_cache.weights_sha16의 이름을 backbone_key16으로 바꿈. 키 값은 그대로라 기존 캐시도 유효함. 시험에 키 앞부분 = backbone_key16 확인을 넣음.
- **M3** train.py `_v2_test_people(split_json, meta)`: meta에 mendeley·rehab 소스가 있는데 split_v2.json이 없으면 ValueError. assert_not_test가 meta를 넘김. 시험을 갱신함(예전에는 이 경우 통과를 기대했음).
- **M4** 결과 JSON의 'threshold' 키를 'legacy_threshold_v1'로 바꿈(train.train_model, raw_lr). 읽기 호환 함수 tr.legacy_threshold(새 키가 없으면 'threshold')를 넣음. retune_v2는 예전 결과의 'threshold'를 새 이름으로 옮겨 씀. 시험을 갱신함.
- **M5** dataset.check_split_v2: val에 EC3D는 피험자 3만, Zenodo는 p03만 있는지 검사함. 시험을 넣음.

## 시험
`cd ml; CUDA_VISIBLE_DEVICES= python -m pytest -q` → 259 passed (11분 29초). 커밋 9eb08cd.

## 우려
- I2 결과는 해석을 바꿈: 정상 12회만으로도 anyError 오지적이 67~94%임. '머리에 없는 오류 섞임'은 일부 설명일 뿐임. 정상이 12회뿐이라 한 반복이 8%p임.
- raw_lr은 retune 때 다시 맞춘 _refit/model.npz를 씀(lbfgs 결정적). 전체 지적 수가 파일과 같아 같은 모델로 봄.
- M4 이후 retune_v2를 다시 돌리면 새 metrics_youden.json에는 'threshold' 대신 'legacy_threshold_v1'이 들어감. 기존 파일은 그대로임.
