### Task 3: 지난 학습 줄 다시 확인

**Files:**
- Create: `packages/core/src/coach/recheck.ts`, `packages/core/scripts/coach-recheck.ts`
- Modify: `packages/core/src/coach/evidence.ts`(`evidenceSentences` 추가), `packages/core/package.json`(스크립트 `coach-recheck`)
- Test: `packages/core/test/coach/recheck.test.ts`

**Interfaces**
- Produces:
  - `export function evidenceSentences(exercise: ExerciseId, equipment?: Equipment, variant?: Variant): string[]` (evidence.ts)
    - 그 운동에서 `evidenceFor`가 낼 수 있는 모든 문장
  - `export type RecheckReason = 'system' | 'user' | 'label' | 'evidence' | 'item' | 'hold' | 'weightDownWorse'`
  - `export function recheckRow(row: InputRow, systemText: string, sftSystem: string): RecheckReason[]` (recheck.ts)
    - 빈 배열이면 남긴다.
- **규칙(하나라도 걸리면 다시 씀)**
  - `system`: 학습 줄의 지시문 ≠ 지금 `COACH_SYSTEM`
  - `user`: `coachUserMessage(row.facts) !== row.user`
  - `label`: `facts.운동`이 `coachTargets('trained')` 중 그 운동 대상의 `coachExerciseLabel` 어느 것과도 다름
  - `evidence`: `facts.근거`의 문장 중 `evidenceSentences(exercise)`에 없는 것이 있음
  - `item`: 오늘·지난번의 항목 칸 이름(날짜·무게·세트·판정 못 한 반복/세트 말고) 중 그 운동 spec(모든 촬영 방향)의 항목 label에 없는 것이 있음
  - `hold`: 버티기 운동(`spec.kind === 'hold'`)이다(Task 1 고칠 것 B)
  - `weightDownWorse`: `kind === 'weightDownBetter'`이고 `나빠진 점`이 비어 있지 않다(Task 1 고칠 것 A)
  - 이 규칙은 지난 입력에 요약 쌍이 저장돼 있지 않아서 정한 것이다. 저장된 사실만으로 지금 core와 다를 수 있는 곳을 모두 본다(Ruling).
- **스크립트** `npm run coach-recheck -w packages/core -- --sft <sft_train.jsonl> <sft_val.jsonl> --inputs <jsonl…> --out <폴더>`
  - 학습 줄의 사용자 메시지로 입력 줄을 찾는다.
  - `keep_train.jsonl`, `keep_val.jsonl`: 남긴 학습 줄을 그대로 쓴다.
  - `redo.json`: `{ counts: { "<targetKey>": n }, reasons: { "<reason>": n }, unmatched: n }`
    - `counts`는 다시 쓸 줄을 그 운동의 학습 대상 키로 센다. 스쿼트는 무게가 있으면 바벨, 없으면 맨몸이다.
    - Task 2 `--counts`에 그대로 넣는다.
  - 짝이 없는 학습 줄은 남기지 않고 `unmatched`로 센다(Review Focus 5).
  - 빈 줄·깨진 JSON은 건너뛰고 개수를 출력한다.

- [ ] **Step 1: 실패하는 테스트 쓰기** (`recheck.test.ts`)
  - `fresh_row_keeps`: 지금 `makeInputs`(기존 길)로 만든 스쿼트 반복 운동 줄은 `[]`다.
  - `user_mismatch`: `user`에 글자 하나를 더하면 `['user']`가 들어 있다.
  - `evidence_unknown`: `근거[0]`을 없는 문장으로 바꾸면 `'evidence'`
  - `hold_redo`: 플랭크 줄은 `'hold'`
  - `weightDown_worse_redo`: `weightDownBetter`이고 나빠진 점이 있으면 `'weightDownWorse'`, 없으면 그 사유가 없다.
  - `item_unknown`: 오늘에 `'없는 항목': '1회 중 0회'`을 더하면 `'item'`
  - `script_unmatched`: 작은 임시 파일로 스크립트 본체 함수를 부르면, 입력에 없는 학습 줄 1개가 `unmatched: 1`이고 keep에 없다. `counts`는 `squat/barbell/standard` 같은 대상 키로 센다.
- [ ] **Step 2: 실패 확인** → FAIL
- [ ] **Step 3: 구현.** 스크립트는 파일 읽기·쓰기만 하고, 판단은 `recheck.ts`의 순수 함수에 둔다. 테스트는 순수 함수를 부른다.
- [ ] **Step 4: 통과 확인** → PASS
- [ ] **Step 5: 실제 파일로 시험(읽기만)**
  - Run: `npm run coach-recheck -w packages/core -- --sft C:/llmtrain/data/v2/sft_train.jsonl C:/llmtrain/data/v2/sft_val.jsonl --inputs C:/llmtrain/data/train_inputs.jsonl C:/llmtrain/data_v2gen/train_inputs.jsonl --out <scratchpad>/recheck_try`
  - Expected: 남긴 줄 + 다시 쓸 줄 + unmatched = 1,546. 사유별 개수를 보고서에 적는다(`hold`가 수백 개로 가장 많을 것이다).
- [ ] **Step 6: 전체 확인** core vitest·typecheck → 통과
- [ ] **Step 7: 커밋** `feat(coach): 지난 학습 줄을 지금 core 기준으로 다시 확인하는 스크립트`

---

