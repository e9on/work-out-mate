# Task 3 보고: 지난 학습 줄 다시 확인

## 구현한 것
- `evidence.ts`: `evidenceSentences(exercise, equipment?, variant?)`. 도구·방식을 안 주면 모든 도구·방식의 문장 합집합, 주면 evidenceFor와 같은 덮어쓰기 규칙. 공통(COMMON_BY_CHECK)·KIND_COMMON·NO_CHECK 문장 포함.
- `recheck.ts`: `RecheckReason`, `recheckRow`, `recheckTarget`(counts 대상 키), `recheckLines`(파일 없이 텍스트로 가르는 순수 함수).
- `scripts/coach-recheck.ts`: 파일 읽기·쓰기만. `package.json`에 `coach-recheck`.
- item 예외 칸: 날짜, 무게, 세트, 판정 못 한 반복, 판정 못 한 세트. item의 허용 label은 그 운동의 모든 도구·방식 spec checks label 합집합.
- 모르는 운동 id 줄은 label·evidence·item이 걸린다.
- counts 대상: 스쿼트는 오늘에 '무게' 있으면 squat/barbell/standard, 없으면 squat/bodyweight/standard. 그 밖은 trained 대상이 하나면 그것(런지 포함), 둘 이상이면 facts.운동 이름 일치로 고르고 못 고르면 noTarget으로 센다(이번 데이터에서는 0건, 둘 이상인 운동도 쓰이지 않음).

## 테스트
- `packages/core/test/coach/recheck.test.ts` 11개(요구 7개 + system·label·예외 칸·evidenceSentences).
- 전체: 55 파일, 1316 통과 1 건너뜀. typecheck 통과.

## TDD 증거
- 구현을 먼저 쓰고 테스트를 뒤에 썼음(순서 어김). RED는 구현 파일을 잠시 치워 재현: `npx vitest run --maxWorkers=3 test/coach/recheck.test.ts` → `Cannot find module '../../src/coach/recheck'`, Tests no tests. 복원 후 GREEN: `Tests 11 passed (11)`.

## 실제 파일 시험(Step 5, 읽기만)
명령은 지시서 그대로, out=`<scratchpad>/recheck_try`.
- 출력: 남김 1236(학습 1174, 검증 62), 다시 씀 310, 짝 없음 0, 건너뜀 0 → 합계 1546.
- 사유별: hold 283, weightDownWorse 27(합 310, 겹침 없음). system·user·label·evidence·item은 0.
- counts: deadHang/bodyweight/standard 141, plank/bodyweight/standard 142, dumbbellCurl/dumbbell/standard 8, hammerCurl/dumbbell/standard 8, lateralRaise/dumbbell/standard 7, squat/barbell/standard 3, dumbbellBench/dumbbell/standard 1.

## 바꾼 파일
packages/core/src/coach/evidence.ts, src/coach/recheck.ts(새), scripts/coach-recheck.ts(새), package.json, test/coach/recheck.test.ts(새). 기대값을 바꾼 기존 테스트 없음.

## 자체 검토 / 우려
- 우려 없음. 순서(테스트 먼저)를 어긴 점만 위에 밝힘.
- `weightDownWorse` 27개는 weightDownBetter 줄 중 나빠진 점이 있는 것.

## 수정 보고 (검토 지적 반영)
- Important 1: `recheckTarget(row)`로 대상을 먼저 정하고, 정해지면 `evidenceSentences(ex, equipment, variant)`와 그 대상 spec의 항목 label만 쓴다. 못 정하면 합집합.
- Important 2: evidence.ts에 `kindCommonEvidence(kind)` 추가. 그 kind의 고정 문장이 근거에 모두 없으면 'evidence'.
- Important 3: 새 사유 'sets'. 대상이 정해지면 '세트' 칸을 오늘·지난번 모두 확인(버티기 '버틴 시간 ', 한쪽 운동 '왼 '·', 오 ', 그 밖 `^\d+세트 [\d·]+회$`).
- Minor: counts 테스트 고정 기대값(barbell), recheckTarget 직접 테스트(스쿼트 도구, 런지, 없는 운동·'constructor' → null), hold 테스트에 deadHang, keep 줄은 원문 줄 그대로, redo.json에 noTarget 필드, isExercise는 Object.hasOwn.
- 테스트: `npx vitest run --maxWorkers=3` 55 파일 1320 통과(1 건너뜀), typecheck 통과. recheck 테스트 15개.
- Step 5 재실행: 남김 1236(학습 1174, 검증 62) + 다시 씀 310 + unmatched 0 = 1546. 사유별 hold 283, weightDownWorse 27(나머지 0, sets 포함 0). noTarget 0. counts는 이전과 같음(deadHang 141, plank 142, dumbbellCurl 8, hammerCurl 8, lateralRaise 7, squat/barbell 3, dumbbellBench 1).
