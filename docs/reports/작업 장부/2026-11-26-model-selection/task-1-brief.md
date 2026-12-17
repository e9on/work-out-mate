### Task 1: 운동 정의 한곳에 모으기

**Files:**
- 새로: `ml/wom_ml/exercises.py`
- 수정: `ml/wom_ml/sources/__init__.py`
- 테스트: `ml/tests/test_ms_exercises.py`

**Interfaces:**
- Produces:
  - `EXERCISES: dict[str, ExerciseDef]`
  - `ExerciseDef(key: str, kinds: list[str], hold: bool, signal: str | None)`
  - `HEAD_LABELS: dict[str, list[str]]`: 종류 칸 + 마지막 `"anyError"`

운동 키와 종류 칸(설계 4.1·4.7절). **v2의 세 운동은 칸 순서를 그대로 둔다.**

| 키 | 종류 칸 | hold | signal |
|---|---|---|---|
| squat | kneeIn, shallow, feetWide, trunkLean | F | pelvis_height |
| lunge | shallow, kneeOverToe | F | pelvis_height |
| plank | archedBack, hunchBack | **T** | None |
| pushup | (없음) | F | shoulder_height |
| deadlift | kneeForward, roundBack | F | hip_angle |
| curl | drag, half, heave, swing | F | elbow_angle |
| shoulderPress | — | F | wrist_height |
| row | — | F | elbow_angle |
| triceps | — | F | elbow_angle |
| abs | — | F | trunk_angle |
| rehab_armAbduction, rehab_armVW | — | F | wrist_height |
| rehab_tablePushup | — | F | shoulder_height |
| rehab_legAbduction | — | F | ankle_spread |
| fms_hurdleStep, fms_aslr | — | F | ankle_height |
| fms_shoulderMobility | — | F | None(에피소드 통째) |
| fms_rotary | — | F | None(에피소드 통째) |
| bench | — | F | None(AttentiveSkel 학습 전용, Task 8) |

- [ ] **Step 1: 실패하는 테스트 작성**

```python
def test_v2_heads_unchanged():
    assert HEAD_LABELS["squat"] == ["kneeIn", "shallow", "feetWide", "trunkLean", "anyError"]
    assert HEAD_LABELS["lunge"] == ["shallow", "kneeOverToe", "anyError"]
    assert HEAD_LABELS["plank"] == ["archedBack", "hunchBack", "anyError"]

def test_every_head_ends_with_any():
    assert all(v[-1] == "anyError" for v in HEAD_LABELS.values())

def test_binary_only_exercise():
    assert HEAD_LABELS["pushup"] == ["anyError"]
    assert binary_labels("pushup", 1) == {"anyError": 1}

def test_plank_is_hold():
    assert EXERCISES["plank"].hold and not EXERCISES["squat"].hold
```

- [ ] **Step 2:** `pytest tests/test_ms_exercises.py -v` → 실패(모듈 없음)
- [ ] **Step 3:** `exercises.py`를 구현한다. `sources/__init__.py`는 `HEAD_LABELS`를 거기서 가져오고, `Rep.source`·`Rep.exercise` 타입은 `str`로 바꾼다.
- [ ] **Step 4:** `pytest -q` → 새 테스트와 기존 v2 테스트 모두 통과
- [ ] **Step 5:** 커밋 `feat(ml): 운동 정의 한곳에(exercises.py), 새 운동 머리 칸`

