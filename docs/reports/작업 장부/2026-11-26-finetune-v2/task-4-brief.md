### Task 4: v2 실행 설정, 단계 실행, 비교 대상, 보고서 절

**Files:**
- Create: `ml/configs/experiments_v2.yaml`. 단계는 다음과 같다.
  - `rules`: 앱 규칙. test_own, test_own2, test_mendeley, test_rehab의 스쿼트 anyError = kneeIn 또는 shallow
  - `small`: 1차 GRU를 v2 데이터로, select auc
  - `raw_lr`: 원본 좌표(T×17×3 평탄화)에 표준화 + 로지스틱 회귀(sklearn, class_weight balanced, C는 val AUC로 0.01/0.1/1 중 선택), 운동·칸마다
  - `mb2_probe`: joint_mlp, 몸통 고정, 특징 캐시, lr 1e-3, 최대 200 epoch, patience 20, select auc
  - `mb2_full`: mb2_probe에서 시작해 전체 학습, 머리 lr 1e-4, 몸통 lr 1e-5, 배치 12, 최대 60 epoch, patience 10, select auc
  - 운동은 squat·lunge·plank 모두(plank는 EC3D만이다)
- Modify: `ml/scripts/run_all.py`
  - `--config`로 v2 설정을 받는다. 출력은 `ml/runs/v2/<단계>/seed*/<운동>/`
  - 규칙 단계는 새 test 분할용 입력도 만든다. Mendeley 2D는 RTMPose Halpe26이라 run_rules의 halpe 경로를 쓴다. REHAB의 투영 2D는 Halpe 자리로 옮겨 넣는다. 발 점은 없으므로 뒤꿈치는 판정하지 않는다.
- Modify: `ml/wom_ml/metrics.py`
  - anyError 지표(AUC·F1·잡은 오류·오지적)를 소스·test 분할별로 낸다.
- Modify: `ml/wom_ml/report.py`
  - `docs/finetune-experiment-results.md`에 v2 자동 생성 절을 새 표식(report-v2:start~end)으로 넣는다. 1차 절은 건드리지 않는다.
- Test: `ml/tests/test_run_all_v2.py`, `ml/tests/test_report_v2.py`

- [ ] Step 1: 시험을 먼저 쓴다(dry-run 계획, test가 학습·선택에 안 들어가는지, 보고서 표식 사이만 바뀌는지)
- [ ] Step 2: 실패를 확인한다.
- [ ] Step 3: 구현한다.
- [ ] Step 4: 전체 시험을 실행하고 커밋한다.
- [ ] Step 5: `python ml/scripts/run_all.py --config ml/configs/experiments_v2.yaml`을 실행한다(백그라운드, GPU). OOM이 나면 R21처럼 full 배치를 8로 낮추고 기록한다.
- [ ] Step 6: `python -m wom_ml.report`로 v2 절을 생성하고 커밋한다.

