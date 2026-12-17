# Task 1 보고

## 구현한 것
- buildFacts.ts: 무게 내림 결론에 나빠진 항목이 있으면 `이 무게에서 {b} ... {fix(w)}고, 같은 자세를 두 번 더 지키면 ...`로 바꿈(없으면 기존 문장). 버틴 시간이 w이면 `버틴 시간을 지난번만큼 지키`.
- 버티기(heldSec !== null) 요약만 세트 단위: 기록 칸 `N세트 중 M세트`, 키 `판정 못 한 세트`, 바뀐 문장 `X이 나온 세트가 A세트에서 B세트로 늘었습니다/줄었습니다`(어긋나면 비율 문장), fixPhrase `X을/를 줄이`, 나빠짐 줄 `X이 나온 세트가 늘었습니다`. 같은 단위를 첫 기록·judgeWorse·weightUpWorse 결론에도 적용.
- 사이드 플랭크(heldSec + sides): 세트 칸 `양쪽 버틴 시간 합 N초`.
- `eul` 도우미(받침 기준).
- teacher_prompt.md 규칙 10, judge_prompt.md 28행 수정. checkAnswer.ts는 고칠 필요 없었음(세트 단위 방향 문장이 이미 통과/뒤집힘 검출).

## 모호한 점 처리
무게 내림 테스트는 나빠진 항목을 target이 아닌 guide 항목(무릎 모임)으로 골랐다. 기대 문자열: `이 무게에서 덜 앉음 반복이 줄었습니다. 무릎 모임 반복을 줄이고, 같은 자세를 두 번 더 지키면 무게를 다시 올려 보십시오`.

## TDD 증거
- RED: `cd packages/core && npx vitest run --maxWorkers=3 test/coach/buildFactsV3.test.ts` → 10개 중 7 실패. 예: `expected '2회 중 1회' to be '2세트 중 1세트'`, weightDown은 기존 문장이 나옴. (reps_unchanged, weightDown_noWorse_unchanged, hold_judgedZero_omitted는 통과)
- 구현 중 hold_judgeWorse_fixPhrase가 `엉덩이 처짐 반복을 줄이는`으로 실패해 judgeWorse 호출에 hold 전달 추가.
- GREEN: 같은 명령 + checkAnswer.test.ts → 128 passed. 전체: core vitest `53 files passed, 1286 passed | 1 skipped`, typecheck 통과, `python -m pytest ml/llm_coach/tests -q` → `48 passed, 1 skipped`.

## 바꾼 파일
packages/core/src/coach/buildFacts.ts, test/coach/buildFactsV3.test.ts(새로), test/coach/checkAnswer.test.ts(추가 2개), test/coach/buildFactsGeneric.test.ts, ml/llm_coach/teacher_prompt.md, ml/llm_coach/judge_prompt.md

## 기대값을 바꾼 기존 테스트
buildFactsGeneric.test.ts의 `버티기: "버틴 시간 35초"와 info 값`(`3회 중 0회` → `3세트 중 0세트`).

## 자체 검토
- 요구 모두 반영. 추가로 테스트 두 개(hold_worse_sentence_fix, hold_judgeWorse_fixPhrase, hold_weightDown_worseHeld_usesHeldPhrase) 더함.
- 버티기의 weightDown `b`가 perRep이면 세트 문구를 씀(지시서는 perRep 문구만 적었으나 '반복' 금지 취지에 맞춤).

## 우려
- 학습 데이터 재생성 전이라 ml 쪽 기존 생성물은 옛 문구. 번들 시스템 프롬프트/user_message 일치 테스트는 통과.

## 수정 보고 (검토 지적: 버티기 camera 결론 단위)
- 바꾼 것: buildFacts.ts camera 결론을 버티기면 `N세트를 판정하지 못했습니다`로(반복 운동은 `N회` 그대로). judge_prompt.md 26행 허용 문구에 버티기는 "N세트" 병기. 테스트 추가: hold_camera_usesSets(JSON에 '반복'·'회를 판정' 없음), reps_camera_unchanged, weightDown_betterIsSet(b가 set), hold_weightDown_betterPerRep(b가 버티기 perRep).
- 명령/출력: `npx vitest run --maxWorkers=3 test/coach` → 13 files, 459 passed; typecheck 통과; `python -m pytest ml/llm_coach/tests -q` → 48 passed, 1 skipped.
