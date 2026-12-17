# Task 2 보고: 대상 단위 입력 생성과 평가 세트 C 고르기

## 구현한 것
- `synth.ts`: `CoachTarget`, `targetKey`, `coachTargets(which)`, `MakeInputsOptions.targets`, `InputRow.target`, `pickEvalCasesC`.
  - 쌍 만들기 내부에 `SynthCtx`(무게 범위·한쪽 여부·대상)를 넣어 옛 길과 대상 길이 같은 코드를 쓴다. 옛 길 설정은 `legacyCtx(spec)`.
  - 대상 길: `specFor(ex, eq, variant)`, 무게 `weightRange`(맨몸이면 없음, optional 무시), 한쪽 여부 `isUnilateral`, 요약에 `equipment`·`variant`·`coachExerciseLabel(ex, eq, variant)`.
  - 사이드 플랭크(한쪽 버티기): 세트마다 왼 1·오 1(repsPerSet 2), heldSec은 양쪽 합 -> 앱 summarize 모양, 세트 칸 '양쪽 버틴 시간 합 N초'.
  - `planSlots`를 칸(운동 또는 대상) 단위로 일반화. `specs`는 옵션이 됨.
- `coach-inputs.ts`: `--targets --per-target --counts --exclude-inputs --pairs --eval-per-target --eval-cases-c`. `--targets` 없으면 옛 동작(`runLegacy`로 감쌌을 뿐). `--pairs`는 `eval_pairs.jsonl`도 함께 씀(추가).
- `index.ts`: 변경 없음. synth는 원래 index에서 내보내지 않고 앱이 쓰지 않아 내보내기를 더하지 않았다.

## 테스트
- 새 `synthTargets.test.ts` 11개, core vitest 1301 통과(1 skipped), typecheck 통과, pytest 48 통과(1 skipped).
- `legacy_path_unchanged`: 기존 synth.test.ts는 고정 기대값이 아니라 성질·결정성만 확인한다. 그래서 변경 전(HEAD)과 후에 `makeInputs(전체 spec, seed 7, 600개)`와 전 spec `synthSummaries`의 JSON sha1을 비교했고 같았다(83dabe6c...). 임시 스크립트는 지움.
- `untrained_template_passes_check`: 고치지 않고 처음부터 통과. 대상 28개 모두 결론 3종류 이상, core 낱말·근거 수정 없음(export-vocab 안 돌림).

## TDD 증거
- RED: `git stash -- src/coach/synth.ts` 후 `npx vitest run test/coach/synthTargets.test.ts` -> `TypeError: coachTargets is not a function`, Tests no tests.
- GREEN: 같은 명령 -> `Tests 11 passed (11)`.
- (구현을 먼저 쓰고 테스트를 뒤에 써서 RED는 stash로 재현했다.)

## 시험 실행(Step 5)
`--targets untrained --per-target 5 --pairs --eval-per-target 2 --eval-cases-c`: train 140, pairs 140, eval 56, C 20(대상 20종 모두 다름). counts.json에 대상별 개수. 추가로 `--counts`(고블릿 3, 나머지 85 -> 2298)와 `--exclude-inputs` 동작 확인, 옛 `--train 100` 실행 정상.

## 바꾼 기존 테스트
없음.

## 자체 검토·우려
- 판정 못 한 세트 총수(사이드 플랭크): `unjudged.total = reps`(=세트 x 2)로 하위 세트 수와 같게 둠. 앱도 하위 세트마다 total을 더하므로 같은 뜻.
- 대상 80~85개 요구에서 중복 때문에 모자라는 대상이 있으면 스크립트가 `부족:` 경고를 낸다(전체 85개 시험에서는 경고 없음).
- 평가 세트 C 기본 A·B 경로: `ml/llm_coach/eval_cases.jsonl`, `eval_cases_b.jsonl`(없으면 건너뜀).

## 수정 보고 (검토 Important 2 + Minor)
- 1) `legacy_path_unchanged` 테스트 추가: `makeInputs({specs: listSpecs(), dists: {}, seed: 7, total: 600, split: 'train'})` 전체 JSON의 sha1 = `b5eca7e10d22a59dd8c06b2917e108906c120e0e`. 이 값은 커밋 79be8f8를 체크아웃해 같은 식으로 직접 잰 것이고(앞서 보고한 83dabe6c…는 synthSummaries도 합친 다른 해시), 현재 코드도 같다.
- 2) 순수 함수 `factsKeysOf(rows)`(synth.ts)가 `facts ?? input`의 factsKey 집합을 만든다. runTargets는 공식 세트 eval_cases{,_b,_c}.jsonl(있는 것만)과 `--exclude-inputs` 파일을 늘 학습·평가 exclude에 넣는다. `--exclude-inputs`는 facts·input 줄 모두 받는다(시험 실행으로 확인: 평가 입력 jsonl과 세트 C 파일을 함께 넘겨도 오류 없음). C 고르기는 이전처럼 평가 입력에서 A·B를 피해 고른다. 테스트: `factsKeysOf는 facts 줄과 input 줄을 모두 받는다`.
- Minor: `KINDS.length` 확인 삭제, 머리 주석에 eval_pairs.jsonl과 공식 세트 피하기 적음.
- 명령: `npx vitest run --maxWorkers=3 test/coach/synthTargets.test.ts` 13 통과, core 전체 통과, `npm run typecheck` 통과.

## 수정 보고 2 (재검토 Important + Minor)
- `--eval-cases-c`의 대상 파일이 이미 있으면 작업을 시작하기 전에 오류로 끝낸다(순수 함수 `overwriteEvalSetError(path, exists)`, synth.ts). 다른(없는) 경로는 지금처럼 만든다. 실제 실행으로 확인: 이미 있는 c.jsonl을 주면 "…가 이미 있습니다. 공식 평가 세트는 바꾸지 않습니다. 다른 경로를 주거나 직접 지우십시오."
- `factsKeysOf`가 facts도 input도 없는 줄이면 "(N번째 줄)"을 넣은 한국어 오류를 던진다.
- 테스트 2개 추가(`overwrite_refused`, factsKeysOf 오류). synthTargets 15 통과, typecheck 통과.
