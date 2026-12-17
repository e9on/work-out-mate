### Task 1: 사실 만들기 고칠 것 두 개와 한쪽 버티기 문구

**Files:**
- Modify: `packages/core/src/coach/buildFacts.ts`
- Modify (필요할 때): `packages/core/src/coach/checkAnswer.ts`
- Modify: `ml/llm_coach/teacher_prompt.md`(규칙 10), `ml/llm_coach/judge_prompt.md`(같은 뜻 줄이 있으면)
- Test: `packages/core/test/coach/buildFactsV3.test.ts`(새로), `packages/core/test/coach/checkAnswer.test.ts`

**Interfaces**
- Produces: `buildCoachFacts`의 문구 변경(아래). 시그니처는 그대로다.
- 버티기(`heldSec !== null`) 요약의 perRep 항목은 세트마다 가짜 반복 1개라서 `judged`는 판정한 세트 수다(`ExerciseSpec.kind` 주석).

**정해진 문구**
- **고칠 것 A: 무게 내림인데 다른 항목이 나빠짐.** `weightDownBetter` 결론의 지금 문장은 그대로 두고, 나빠진 항목(`change === 'worse'`)이 하나라도 있을 때만 아래로 바꾼다. `b`는 좋아진 대상 항목의 첫째, `w`는 나빠진 항목의 첫째다.
  - perRep `b`: `이 무게에서 {b.label} 반복이 줄었습니다. {fix(w)}고, 같은 자세를 두 번 더 지키면 무게를 다시 올려 보십시오`
  - set `b`: `이 무게에서 {b.label} 기준을 지켰습니다. {fix(w)}고, 같은 자세를 두 번 더 지키면 무게를 다시 올려 보십시오`
  - `fix(w)`는 지금 `fixPhrase(w)`다("X 반복을 줄이" / "X 기준을 지키"). 버티기면 아래 B의 문구다.
  - 버틴 시간 항목(`heldSec`)이 `w`면 `fix(w)` = `버틴 시간을 지난번만큼 지키`.
- **고칠 것 B: 버티기 운동에서 '반복'을 쓰지 않음.** `heldSec !== null`인 요약의 perRep 항목만 바꾼다.
  - 기록 칸: `{judged}세트 중 {hit}세트` (지금은 "N회 중 M회")
  - 판정 못 함 칸: 키를 `판정 못 한 세트`로, 값을 `{total}세트 중 {count}세트`로
  - 바뀐 문장: `{label}{이/가} 나온 세트가 {l.hit}세트에서 {t.hit}세트로 {늘었습니다|줄었습니다}`. 횟수와 비율 방향이 어긋나면 `{label}{이/가} 나온 세트 비율이 {l.judged}세트 중 {l.hit}세트에서 {t.judged}세트 중 {t.hit}세트로 {…}`
  - `fixPhrase`: `{label}{을/를} 줄이`. "X 반복이 늘었습니다"(나빠짐 결론 줄)는 `{label}{이/가} 나온 세트가 늘었습니다`
  - `을/를` 도우미는 `iga`처럼 받침으로 고른다.
- **한쪽 버티기(사이드 플랭크):** `heldSec !== null`이고 `sides`가 있으면 세트 칸을 `양쪽 버틴 시간 합 {N}초`로 쓴다. 앱 summarize가 두 쪽 시간을 더하기 때문이다.
- **교사 지시서 규칙 10:** "N회 중 M회" 설명을 "N세트 중 M세트는 자세 기준에 걸린 세트 수"로 바꾼다. "N세트 했습니다"처럼 수행 세트 수로 말하지 말라는 뜻은 그대로 둔다. 사이드 플랭크 시간은 양쪽 합이며 한쪽 시간으로 나누지 말라는 한 줄을 더한다.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`buildFactsV3.test.ts`)
  - `weightDown_withWorse_mentionsFix`: 무게 60→55, 덜 앉음 hit 6/10→1/10, 뒤꿈치 들림 0/10→4/10. `kind === 'weightDownBetter'`. 결론이 `'이 무게에서 덜 앉음 반복이 줄었습니다. 뒤꿈치 들림 반복을 줄이고, 같은 자세를 두 번 더 지키면 무게를 다시 올려 보십시오'`와 같다. `'자세를 지키고 있습니다'`를 담지 않는다.
  - `weightDown_noWorse_unchanged`: 나빠진 항목이 없으면 결론이 지금 문장 그대로다.
  - `hold_record_usesSets`: 플랭크, 엉덩이 처짐 hit 1/2. `오늘['엉덩이 처짐'] === '2세트 중 1세트'`. 사실 전체를 JSON으로 바꾼 글에 `'반복'`이 없다.
  - `hold_change_sentence`: 1/2→0/2. 좋아진 점에 `'엉덩이 처짐이 나온 세트가 1세트에서 0세트로 줄었습니다'`가 있다.
  - `hold_unjudged_sets`: unjudged 1/2. `오늘['판정 못 한 세트'] === '2세트 중 1세트'`. `'판정 못 한 반복'` 키가 없다.
  - `hold_judgedZero_omitted`: judged 0이면 그 항목 칸이 없다(Review Focus 4).
  - `sidePlank_sumLabel`: 사이드 플랭크, sides 있음, heldSec 75. `오늘.세트 === '양쪽 버틴 시간 합 75초'`.
  - `reps_unchanged`: 스쿼트(반복 운동) 기록 칸은 지금처럼 `'10회 중 3회'`다.
  - 사실 값을 만들 때 쓰는 요약 도우미는 `test/coach/buildFactsGeneric.test.ts`에 있는 것을 쓴다.
- [ ] **Step 2: 테스트 실행해 실패 확인**
  - Run: `cd packages/core && npx vitest run test/coach/buildFactsV3.test.ts`
  - Expected: 위 테스트 중 `reps_unchanged`, `weightDown_noWorse_unchanged`, `hold_judgedZero_omitted` 말고 모두 FAIL
- [ ] **Step 3: `buildFacts.ts` 고치기.** 위 문구를 그대로 쓴다.
- [ ] **Step 4: 답 검사 확인 테스트 쓰기** (`checkAnswer.test.ts`에 추가)
  - `hold_sets_correct_passes`: 위 `hold_change_sentence` 사실에 대해 "엉덩이 처짐이 나온 세트가 1세트에서 0세트로 줄었습니다"를 담은 다나까체 답이 `ok: true`다.
  - `hold_sets_reversed_fails`: 같은 사실에 "…0세트에서 1세트로 늘었습니다"를 담은 답이 `ok: false`다.
  - 실패하면 `checkAnswer.ts`의 방향·숫자 판단이 "세트" 단위를 읽게 고친다.
- [ ] **Step 5: 지시서 고치기.** 교사 지시서 규칙 10을 위처럼 고친다. 판정 지시서에 "N회 중 M회" 버티기 설명이 있으면 같게 고친다.
- [ ] **Step 6: 전체 확인**
  - Run: core vitest·typecheck, `python -m pytest ml/llm_coach/tests -q`
  - Expected: 모두 통과. 기존 테스트 기대값이 이번 문구 때문에 바뀐 곳만 새 문구로 고친다. 고친 테스트 이름은 보고서에 적는다.
- [ ] **Step 7: 커밋** `fix(coach): 무게 내림 결론의 나빠진 점 반영과 버티기 운동의 세트 단위 문구`

---

