### Task 19: 후보 등록, 설정, 1·2단계 실행기

**Files:**
- 새로: `ml/wom_ml/candidates.py`, `ml/configs/model_selection.yaml`, `ml/scripts/run_selection.py`
- 테스트: `ml/tests/test_ms_runner.py`

**Interfaces:**
- `CANDIDATES: dict[int, CandidateDef(id, name, input: Literal["joint","feature","video","heatmap"], build: Callable, grid: list[dict])]`. 0번은 규칙이다(`rules_v2` 재사용, 스쿼트만).
- `model_selection.yaml`:
  - 후보별 `grid`(**최대 8개**, 설계 6.2), `seeds: [0,1,2]`, `max_epochs`, `patience`
  - `runs_dir: runs/ms`
  - 실행 전에 커밋한다.
- `run_selection.py --stage {stage1,stage2,aux,final,report} [--candidates 1,2,...] [--dry-run] [--smoke]`
  - **stage1:** 후보마다 grid × 시드 3개. 선택은 val 점수(Task 12)로 한다.
    - 결과: `runs/ms/stage1/<후보>/<설정>/seed<k>/{val.json, test.json, done.json}`
    - `stage1_rank.json`: val 평균으로 순위를 매긴다.
  - **stage2:** `stage1_rank.json`에서 관절 상위 4개(입력 joint·feature·heatmap)와 영상 상위 2개를 고른다. 16번(합치기)은 관절 1위와 영상 1위가 모두 있으면 추가한다(확률 평균).
    - 소스가 2개 이상인 운동(squat, lunge, pushup, curl)의 소스마다 `build_data_ms(sources_out={s})`로 학습하고, `loso_test`로 채점한다.
    - Mendeley는 시점별로 따로 채점한다.
    - 영상 있는 소스 부분집합에서는 관절 모델과 영상 모델을 같은 행으로 비교한다.
  - 터미널에는 val 점수만 찍는다. test·loso·final 점수는 파일에만 쓴다.
  - VRAM 상한과 OOM 시 배치 줄이기는 `run_all.py`의 함수를 재사용한다.
  - `--smoke`: 후보마다 설정 1개, 1 epoch, 운동 2개로 끝까지 도는지만 본다.

- [ ] **Step 1: 테스트 작성**

```python
def test_grid_max_8():
def test_rank_uses_val_only():           # test 점수를 바꿔도 순위 불변
def test_stage2_picks_4_joint_2_video():
def test_loso_excludes_final():          # loso_test에 final 사람 없음
def test_done_json_skips():
def test_terminal_prints_no_test_scores():   # capsys로 test/final 키워드 없음
```

- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** `--smoke`로 전체가 끝까지 도는지 확인한다.
- [ ] **Step 6:** 커밋 `feat(ml): 후보 등록·설정·1·2단계 실행기`
- [ ] **Step 7: AttentiveSkel 포함 여부 결정(설계 4.2)**
  - 후보 2와 4를 첫 설정·시드 0으로, AttentiveSkel 포함 데이터와 제외 데이터에서 각각 학습한다.
  - val 점수(스쿼트·데드리프트)가 두 후보 모두에서 포함 쪽이 낮으면 제외하고, 아니면 포함한다.
  - 결정과 수치를 `runs/ms/attn_decision.json`에 쓰고, 이후 모든 후보에 같은 결정을 적용한다.
- [ ] **Step 8: 1단계 본 실행(백그라운드, 며칠)**
  - 가벼운 후보(1~8)부터 돌린다.
  - 첫 후보가 끝나면 실제 걸린 시간으로 전체 예상 시간을 다시 계산해 사용자에게 알린다. 설계 7절의 2~3일을 크게 넘으면 먼저 알린다.
- [ ] **Step 9: 2단계 실행(백그라운드)**

