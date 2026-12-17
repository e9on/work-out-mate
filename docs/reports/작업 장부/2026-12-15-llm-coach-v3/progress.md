# SDD ledger — plan: docs/superpowers/plans/2026-12-15-llm-coach-v3.md
Spec: docs/superpowers/specs/2026-12-15-llm-coach-retrain-design.md
Branch: feat/llm-coach-v3 (계획 커밋 7a221aa)
실행 기록(데이터·학습 수치): D:/work-out-mate-data/llm/plan_v3_ledger.md

## Pre-flight
| 짝/작업 | 내놓는 것 ↔ 쓰는 것 | 결과 |
|---|---|---|
| T1↔T2 | T1 버티기 문구 ↔ T2 renderTemplate·checkAnswer 통과 테스트 | 일치(T1이 먼저) |
| T1↔T3 | T1 '판정 못 한 세트' 키 ↔ T3 item 규칙 예외 | 일치 |
| T1↔T4 | 둘 다 teacher_prompt 규칙 10 | T1이 고치고 T4는 테스트·추가만. 충돌 없음 |
| T2↔T3 | coachTargets·targetKey ↔ recheck label·counts | 일치 |
| T2↔T9 | 개수 테스트 18/28 ↔ T9가 46/0으로 바꿈 | 계획에 명시 |
| T1 자체 | weightDown_withWorse: 나빠진 항목이 비교 대상(target)이면 kind가 weightDownBetter가 안 될 수 있음 | Ruling 1 |
| T2 자체 | legacy_path_unchanged는 T1 문구 변경 뒤 기대값 | 일치(T1 뒤 실행) |
| T3 자체 | 일치 | - |
| T4 자체 | 일치 | - |
| T9 자체 | 합격 뒤에만 | - |

- Ruling 1: T1 weightDown_withWorse 테스트의 나빠진 항목은 결론 비교 대상(target)이 아닌 항목이어야 한다. 구현자가 buildFacts의 target 정의를 읽고 값을 고른다(예: guide 항목). 결론 문장 문구는 그대로 — 계획 수치 예시가 안 맞을 뿐 뜻은 같음 — 틀리면 테스트 값만 바꿈
- Task 1: dispatched (BASE 7a221aa, implementer aceaf05cbcf2a8950, sonnet)
- Task 1: review 1 — Important 1(버티기 camera 결론 '회'), Minor 3. ⚠️ 앱 summarize의 사이드 플랭크 heldSec 합·sides: 컨트롤러가 summarize.ts:93-107로 확인(heldMs를 모든 하위 세트에서 더하고 side 있으면 sides 채움) — 실제 빈틈 아님
- Task 1: minor (deferred): buildFacts.ts 무게 내림 결론 즉시실행 함수를 작은 함수로 빼면 읽기 좋음
- Task 1: minor (deferred): weightDown 테스트 예시 항목이 지시서와 다름(Ruling 1 허용, 주석에만 설명)
- Task 1: fix round 1/5 (2 addressed, 0 open; commits 43516ac..79be8f8)
- Task 1: minor (deferred): teacher_prompt.md:91 판정 못 함 예시가 반복 운동뿐(버티기 'N세트' 예시 없음) → Task 4에 넘김
- Task 1: complete (commits 7a221aa..79be8f8, review clean)
- Task 2: BASE 79be8f8
- Task 2: dispatched (implementer ad8532a314c08671f, sonnet)
- Task 2: review 1 — Important 2(옛 길 고정 테스트 없음, 공식 세트 자동 제외 없음), Minor 5
- Ruling 2: index.ts 내보내기는 더하지 않음 — synth는 원래 index에서 내보내지 않고 앱이 쓰지 않음 — 틀리면 한 줄 추가
- Task 2: minor (deferred): targetKey가 const 화살표, short 계산 중복 호출
- Task 2: fix round 1/5 (3 addressed, 1 new open — 기존 C 파일이 있으면 C 재생성이 달라짐; commits d8f0072..0fb5421)
- Ruling 3: --eval-cases-c 대상 파일이 이미 있으면 오류로 끝냄 — 공식 세트는 바꾸지 않는다(설계) — 틀리면 시험 때 다른 경로를 주면 됨
- Task 2: minor (deferred): 스크립트 수준(공식 세트 자동 회피) 테스트 없음, 순수 함수만 시험
- Task 2: fix round 2/5 (2 addressed, 0 open; commits 0fb5421..c1fb45c)
- Task 2: complete (commits 79be8f8..c1fb45c, review clean)
- Task 3: BASE c1fb45c
- Task 3: dispatched (implementer aeae3b8c38f18918d, sonnet)
- Task 3: review 1 — Important 3(evidence·item 합집합 느슨[계획이 시킴], 고정 근거 문장 누락 못 잡음, 세트 칸 모양 미검사), Minor 6
- Ruling 4: evidence·item을 줄의 대상에 묶어 좁힘(계획 문구는 합집합이었으나 설계의 '지금 core와 글자 비교' 목적이 우선) — 틀리면 다시 쓰는 줄이 조금 늘 뿐
- Task 3: minor (deferred): listArg 인자 해석 테스트 없음
- Task 3: fix round 1/5 (4 addressed, 0 open; commits d2ee369..8a55b9c)
- Task 3: minor (deferred): target_narrows_item 테스트가 좁히기 자체를 단언하지 않음; noTarget 줄은 sets 검사 건너뜀; setsOk가 사이드 플랭크 '양쪽 버틴 시간 합'을 버티기 모양으로 못 받음(지금은 trained 밖이라 영향 없음, 다음 재학습 때 고칠 것)
- Task 3: complete (commits c1fb45c..8a55b9c, review clean)
- Task 4: BASE 8a55b9c
- Task 4: dispatched (implementer a6d475d3701b56483, sonnet)
- Task 4: review 1 — 승인, Minor 3. ⚠️ export_check_fixture가 지시서를 읽는지: 컨트롤러 grep 확인(아래)
- Ruling 5: Task 4 Minor 3개를 지금 고침(판정 지시서 무게 항목 오탐은 Task 5 판정 품질에 걸림) — 틀리면 문서 몇 줄
- Task 5 Step 1~2 (컨트롤러, Task 4와 파일 안 겹침): recheck 남김 1236(학습1174·검증62)/다시씀 310(hold 283, weightDownWorse 27)/unmatched 0. 새 입력 2380(28대상×85, seed 31)+평가 280, 세트 C 20(대상 20종). 다시 쓸 입력 310(seed 37, --counts 0 포함 전체 파일 — --per-target 0 불가). 합침 C:/llmtrain/data/v3/train_inputs.jsonl 2690줄(id v3n-/v3r-), 겹침 0, 공식 세트 겹침 0
- Task 4: Minor 수정 beff7f3(Ruling 5) — Minor만이라 검토 루프 밖, 컨트롤러가 diff 확인(괄호 삭제·무게 문구 좁힘)
- Task 4: complete (commits 8a55b9c..beff7f3, review clean)
- Task 5 Step 3: 교사 묶음 27개(C:/llmtrain/data/v3/batches/batch_NN.jsonl 100줄씩, inputs_NN.jsonl은 coach-check용 전체 줄)
- 참고: eval_cases_c.jsonl은 Task 4 수정 커밋 beff7f3에 함께 들어감(구현자가 작업 트리의 새 파일을 같이 커밋). 내용은 Task 5 Step 2 생성물 그대로 — 별도 커밋 안 함
- Task 5: complete (데이터: train 3797, val 199, 기록 D:/work-out-mate-data/llm/plan_v3_ledger.md)
- Task 6: 학습 완료 lora_v3 — val 0.1392→0.1234→0.1222(끝까지 줄어듦, best epoch 3), 714걸음 7074초, 최대 메모리 5.22GB, 길이 초과 0. lora_v2 best 0.1378
- Task 7~8 (lora_v3): 가린 판정 불합격 → 보강 1(지시서 2da4faa·cb3288e, 데이터 다시 씀) → lora_v3b 불합격(왜곡 19) → 보강 2(eba3d16) → lora_v3c 불합격(왜곡 20, 모든 형식 세트 A에서 걸림). 자세한 수치·Ruling v3-1~7은 D:/work-out-mate-data/llm/plan_v3_ledger.md
- 보강 3(마지막, fd911f5): 채움 문장 297개 지움(다시 쓰지 않음), 뺀 예시 12, 학습 3886/검증 204 → lora_v3d
- lora_v3d 학습: val 0.1457→0.1325→0.1332, best epoch 2, 7271초, 최대 메모리 5.12GB (검증 세트는 v3c 그대로라 채움 문장이 남아 있어 v3c와 손실 직접 비교 안 됨)
- 보강 3 결과: 불합격(4형식 모두 세트 A나 B에서 ≥1, F16만 0/0/0) — Ruling v3-8(ledger). 설계 5-1대로 멈춤, Task 9 안 함. 보고서 docs/reports/LLM 코치 재학습 결과.md·pdf
- 보강 4(lora_v3e, 사용자 지시로 상한 넘김): val best 0.1207, 자동 기준 만점, 가린 판정 불합격(모든 형식이 세트 C 카프 레이즈 첫 기록 1문제에서 '지난번과 견주어 말씀드리지 않겠습니다'). 원인 분석은 ledger
