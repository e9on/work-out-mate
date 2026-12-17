# 최종 리뷰 수정 (한 번에)
브랜치 feat/finetune-experiment. 재학습 금지. GPU 금지(CPU 평가는 가능). ml/data/raw는 백그라운드 다운로드 중이라 건드리지 말 것(읽기만은 가능). ml/runs/v2 기존 결과 파일 덮지 말 것(새 파일만).

I1 (문서) docs/finetune-experiment-results.md:670·705, docs/specs/2026-11-25-finetune-v2-design.md 7.4 제목 — '결과를 보기 전 사전 등록' 표현이 사실보다 강함. 사실: 사전 등록 커밋 7561789(04:27:12) 시점에 runs/v2의 rules·small·raw_lr·mb2_probe 일부 test 지표 파일이 이미 생성돼 있었으나(04:20~04:22) 열지 않았고, 규칙 기준선의 test_rehab 결과(smoke, 'REHAB 규칙 기준선 이상')는 등록 전에 봤다. 규칙 선택 근거는 smoke val과 학습 val뿐. 이대로 사실대로 고쳐 쓰기(7.4 제목은 '사전 등록(모델 test 지표를 열기 전)' 정도로).
I2 (문서+CPU 평가) test_own의 '오류 없는 반복' 28회 중 16회(kneeForward 8, heel 4, fast 4)는 실제로 틀린 자세인데 머리에 칸이 없어 anyError=0. anyError '오지적 68~90%' 해석에 이 점을 연결. 가능하면 test_own의 group=normal 12회만 따로 anyError 오지적을 계산(저장된 모델로 CPU 평가, Youden 임계값; 새 파일 예: ml/runs/v2/<단계>/seed*/squat/own_normal_only.json, 1차 v1_anyerror도 같은 방식이면 좋음)해 해석 2·5절에 함께 적기. 숫자는 파일 그대로.
M1 ml/wom_ml/report.py:155-156,263,_table_ec3d — `python -m wom_ml.report --version 1`이 KeyError('anyError')로 죽음. 1차 렌더는 1차 칸 목록(anyError 제외)을 쓰게. 1차 절 출력이 지금 문서와 바이트 단위로 같아야 함(시험으로 확인).
M2 ml/wom_ml/models/motionbert.py:167 주석(캐시 키 = 읽은 몸통 지문) 정정, feature_cache.weights_sha16 → backbone_key16 이름 변경(호출부·시험 갱신).
M3 ml/wom_ml/train.py:111-117 _v2_test_people: meta에 mendeley·rehab 소스가 있는데 split_v2.json이 없으면 ValueError.
M4 train.py:509 결과 JSON 'threshold': 0.5 → 'legacy_threshold_v1'로 이름 변경(읽는 곳 갱신; 기존 결과 파일 읽기 호환 유지).
M5 dataset.py:241 check_split_v2에 val 구성 검사(EC3D는 피험자 3만, Zenodo는 p03만) 추가.
규칙: 한국어 주석·커밋·보고, push·서브에이전트 금지, `cd ml; CUDA_VISIBLE_DEVICES= python -m pytest -q` 통과, 커밋 끝 Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>. 보고 .superpowers/sdd/2026-11-26-finetune-v2/final-fix-report.md, 답은 상태·커밋·시험 한 줄·I2 결과 숫자·우려만 짧게 한국어로.
