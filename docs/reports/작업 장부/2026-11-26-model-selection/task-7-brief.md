### Task 7: FMS

**Files:**
- 새로: `ml/wom_ml/sources/fms.py`
- 테스트: `ml/tests/test_ms_fms.py`

**Interfaces:**
- Produces: `load_fms(root: Path) -> tuple[list[Rep], list[dict]]`
  - 파일 `Skeleton data/{Front,Side}/{front|side}_sNN_mMM_<ts>_eK.json`. 점수는 `Experts_score.json[sNN][mMM][eK]`의 3개 값 중앙값이다.
  - 동작 대응:

    | 번호 | 운동 키 |
    |---|---|
    | m01·m02 | squat |
    | m03·m04 | fms_hurdleStep |
    | m05·m06 | lunge |
    | m07·m08 | fms_shoulderMobility |
    | m09·m10 | fms_aslr |
    | m11 | pushup |
    | m12~m15 | fms_rotary |

  - 정상 = 만점: m02는 2점, 나머지는 3점. 만점 미만이면 anyError = 1이다. 종류 칸(스쿼트·런지)은 -1이다.
  - **0점은 제외**하고, 이유 `"pain_score_0"`을 남긴다.
  - 관절: `bodies[0].joint_position_2d_color`(Azure Kinect 32점) → H36M 17점. 몸이 없는 프레임은 conf 0이다.
  - 정면·측면은 같은 에피소드의 두 Rep이다. meta에 `view`, `movement`(m번호), `episode`를 둔다.
  - subject는 `sNN`이다.
  - 에피소드 하나 = Rep 하나다. 자르지 않는다.

- [ ] **Step 1: 테스트 작성** (작은 가짜 JSON으로)

```python
def test_fms_m02_two_is_normal():      # m02 [2,2,1] → 중앙값 2 → anyError 0
def test_fms_m01_two_is_error():       # m01 [2,2,2] → anyError 1
def test_fms_zero_excluded():          # [0,0,1] → 중앙값 0 → 제외 목록
def test_front_side_two_reps_same_subject():
def test_kinect32_to_h36m_no_nan():
```

- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 실제 데이터 요약을 쓴다. 동작별 정상·오류·제외 수를 기록한다.
- [ ] **Step 6:** 커밋

