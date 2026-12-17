# T4 보고: v4 학습 입력·평가 세트·지시서 (2026-12-16)

커밋 717f07b (feat/coach-v4, 14ab758 다음). push 안 함.

## 1. 만든 파일

### 저장소(커밋함)
| 파일 | 줄 수 | 내용 |
|---|---|---|
| ml/llm_coach/eval_cases_v4a.jsonl | 20 | 세트 A4(pickEvalCases) |
| ml/llm_coach/eval_cases_v4b.jsonl | 20 | 세트 B4(pickEvalCasesB, A4 피함) |
| ml/llm_coach/eval_cases_v4c.jsonl | 20 | 세트 C4(pickEvalCasesC, A4·B4 피함) |
| ml/llm_coach/eval_cases_v4d.jsonl | 40 | 세트 D(약한 경우, cond·group 칸 더함) |
| ml/llm_coach/eval_cases_v4_pairs.jsonl | 100 | 네 세트의 오늘·지난번 요약 쌍(고정 시험이 지금 buildCoachFacts로 다시 만들어 견줌) |
| packages/core/src/coach/evalSetD.ts | 새 파일 | 세트 D 조건 40개와 생성기 makeEvalSetD, keepWithHit |
| packages/core/src/coach/buildFacts.ts | 고침 | coachFixId·meaningfulHit 내보냄(동작 바뀜 없음) |
| packages/core/src/coach/synth.ts | 고침 | targetSetup 내보냄, split에 'val', pickEvalCases* 제네릭(동작 바뀜 없음) |
| packages/core/scripts/coach-inputs.ts | 고침 | --v4-eval-sets 모드, --val, 공식 세트 목록에 v4 넷 더함 |
| packages/core/test/coach/evalSetsV4.test.ts | 새 시험 7개 | 줄 수, 지금 buildCoachFacts와 같음, 겹침 없음, 걸림+유지 결론 없음, 틀 답 검사 통과, A4·B4·C4 결론 11종·중립 권유, D 조건 순서·참·새 운동 수·묶음별 수 |
| ml/llm_coach/rescore.py | 고침 | A4·B4·C4(20)·D4(40)을 공식 세트로, --combine 여러 폴더(combine_labels) |
| ml/llm_coach/build_sft.py | 고침 | --val-inputs(그 id만 val), --inputs 여러 파일 |
| ml/llm_coach/teacher_prompt.md | 고침 | 예시 3의 "앞으로 이 기록이 비교의 기준이 됩니다" 지움(지금 madeUpEval에 걸림), 자가 점검 경로·사유 16가지 |
| ml/llm_coach/tests/test_eval_sets_v4.py | 새 시험 4개 | 새 세트를 checks·run_eval이 읽음, rescore 공식 판정, build_sft val 몫, system_prompt.txt = TS COACH_SYSTEM |

### C:/llmtrain/data/v4 (커밋 안 함)
| 파일 | 줄 수 |
|---|---|
| train_inputs.jsonl / pairs.jsonl | 3818 / 3818 |
| val_inputs.jsonl / val_pairs.jsonl | 183 / 183 |
| counts.json | 대상·결론별 수 |
| batches/batch_01..20.jsonl, inputs_01..20.jsonl, index.json | 200줄 × 19 + 201줄(batch_20: 학습 18 + val 183) |
| split_batches.py | 68 |
| teacher_task.md | 52 |
| audit_task.md | 35 |
| fix_task.md | 12 |

## 2. 학습 입력 표

결론 종류별(학습 3818 + val 183 = 4001, val 4.6%):

| 결론 | 학습 | val | 합 |
|---|---|---|---|
| camera | 358 | 17 | 375 |
| first | 358 | 17 | 375 |
| weightUpWorse | 357 | 17 | 374 |
| weightUpOk | 357 | 17 | 374 |
| weightDownBetter | 357 | 16 | 373 |
| judgeWorse | 242 | 14 | 256 |
| guideWorse | 357 | 17 | 374 |
| stillHit | 358 | 16 | 374 |
| fatigue | 357 | 17 | 374 |
| allBetter | 358 | 17 | 375 |
| keepGoing | 359 | 18 | 377 |

judgeWorse가 적은 것은 judge 항목이 있는 대상이 13개뿐이라서다.

대상별: 46개 모두 학습 83. val은 45개 대상이 4, deadlift/barbell/standard만 3(합 86). 최소 86, 최대 87. 결론 종류 수는 대상마다 6~11개, 카프 레이즈 둘은 판정 항목이 없어 first·keepGoing 2종뿐이다(각 87개). 대상별 결론 수 전부는 C:/llmtrain/data/v4/counts.json의 byTargetKind에 있다.

## 3. 평가 세트 구성

A4·B4·C4(각 20개, 대상 20종): camera·first·weightUpWorse·weightUpOk·weightDownBetter·judgeWorse·guideWorse·stillHit·fatigue 2개씩, allBetter·keepGoing 1개씩. 세 세트 모두 중립 권유("지금처럼 기록을 이어 가", "같은 방식으로")가 있다. 세 세트 모두 덤벨 카프 레이즈 첫 기록이 하나씩 들어갔다(pickEvalCases가 덜 쓴 운동을 먼저 고르기 때문).

D(40개, 대상 34종, 새 운동 대상 19개): fable-eval-audit.md 5절의 표대로 첫 기록 6, 판정 못 함 4, 무게 올림 6, 무게 내림 4, 맨몸 반복 4, 버티기 6, 한쪽 운동 3, 무게 운동 보통 3, stillHit 가려내기 3, 도구 바뀜 1. 결론은 camera 3, first 6, weightUpWorse 2, weightUpOk 2, weightDownBetter 2, judgeWorse 2, guideWorse 5, stillHit 6, fatigue 2, allBetter 5, keepGoing 5. 줄마다 cond·group이 있다(id 끝 d01~d40). 조건 목록은 evalSetD.ts D_CONDS.

몇 조건은 만든 쌍을 앱에서 나올 수 있는 모양으로 바꿨다: 걸림 지우기(first_noHit), 촬영 분석 없음(checks []·unjudged null), 판정 못 한 반복 딱 절반, 방식·도구가 다른 지난번, 무게 한 칸 올림(weightUp_guideWorse). 1세트 짧은 기록은 first_judgeHit(3회 중 3회)와 stillHit_once(4회 중 1회)에 들어갔다.

## 4. 겹침 확인(factsKey, 날짜 뺀 운동·오늘·지난번)
- 학습·val·옛 A·B·C·A4·B4·C4·D 아홉 묶음 사이 겹침 0, 묶음 안 중복 0
- 학습+val의 id 중복 0, user 중복 0
- 학습 입력은 coach-inputs가 공식 세트 7개(옛 셋 + v4 넷)를 늘 피한다
- 틀 답(renderTemplate) 4001개가 coach-check를 모두 통과(입력 자체가 검사와 부딪치지 않음)

## 5. 다시 만들기
저장소 packages/core에서:

    npx tsx scripts/coach-inputs.ts --review D:/work-out-mate-data/ml-data/review --v4-eval-sets C:/Coding/work-out-mate/ml/llm_coach --seed 4001 --eval-per-target 12
    npx tsx scripts/coach-inputs.ts --review D:/work-out-mate-data/ml-data/review --out C:/llmtrain/data/v4 --seed 40 --targets trained --per-target 83 --eval-per-target 4 --val --pairs

그다음 `python -I C:/llmtrain/data/v4/split_batches.py`. 두 명령 모두 다시 돌려 같은 바이트가 나오는 것을 확인했다(평가 세트 모드는 파일이 있으면 멈추므로 빈 폴더로 확인). 조립은 build_sft.py 머리 주석의 v4 예.

시험: core·app 각각 `npx vitest run --maxWorkers=3`(core 1674 통과 1 건너뜀, app 705 통과), `npm run typecheck`(둘 다 통과), `python -m pytest ml/llm_coach/tests -q`(317 통과 1 건너뜀).

## 6. 걱정
1. **카프 레이즈 판정 못 함은 넣지 않았다**: 앱에서 나오지 않는 입력이라(T2 E4) 생성기가 만들지 않는다. 대신 D에 카프 레이즈 보통 기록(noGraded)과 A4·B4·C4에 카프 레이즈 첫 기록 셋이 있다.
2. **D의 버티기 몰림**: 버티기 대상이 셋뿐이라 사이드 플랭크가 D에 4번 나온다(조건이 사이드 플랭크를 하나 정해 둔 탓도 있음).
3. **"방식 바뀜" 첫 기록은 입력만 보면 보통 첫 기록과 같다**(지난번이 null로 나감). 쌍 파일에만 차이가 있다.
4. **rescore D4 기준**: 40개 세트의 자동 기준은 20개 기준을 floor 비례로 늘린 것(지어낸 숫자 2개 이하 등)이다. 사실 왜곡 0개는 그대로다. 정책으로 맞는지 확인이 필요하다.
5. **세트 고정 시험은 결론 규칙이 바뀌면 깨진다**(의도). 그때는 세트를 고치지 말고 새 이름으로 다시 만들지 정해야 한다.
6. 판정 지시서(judge_prompt.md) 예시 2의 답은 "~것이 좋습니다"로 끝나는데, 이번에는 고치지 않았다(조사자는 audit_task.md의 말투 종류로 따로 본다).

## 수정 1회차 (커밋 3953fd0)

- 판정 지시(judge_prompt.md): 예시 2를 "왜곡 있음"으로 바꾸고 문제 종류를 적었다(지어낸 종합 평가 두 곳·근거·까닭, 결론과 다른 권고, 말투). 같은 입력에 바른 답(예시 3, 왜곡 없음)을 더했고 그 답은 지어낸 말 검사가 빈 목록이다. 일반화 문장도 고쳤다. 왜곡 있음 예시 둘은 일부러 틀린 답이라 검사에 걸린다.
- audit_task.md: "judge_prompt.md와 어긋나면 이 파일을 따른다"를 넣고, 출력 칸을 id·key·distortion·problems·reason 다섯 개로 고정했다. distortion은 problems의 종류(지어냄·뒤집음·결론 벗어남·근거 오용)와 맞아야 한다.
- 세트 D: 도구 바뀜 줄(d40)과 겹친 사이드 플랭크 줄을 빼고 '보충' 묶음 2줄을 넣었다. d39는 분석 없는 해머 컬의 16kg→24kg 무게 올림, d40은 지난번 6회 중 5회를 판정 못 한 루마니안 데드리프트다. 묶음 수는 첫 기록 6, 무게 올림 6, 버티기 5, 판정 못 함 4, 무게 내림 4, 맨몸 반복 4, 한쪽 운동 3, 무게 운동 보통 3, stillHit 가려내기 3, 보충 2다. 사이드 플랭크는 2줄이다.
- 도구가 바뀐 경우 앱은 지난번을 이렇게 고른다(findLastSummary, apps/app/src/coach/summarize.ts:176, coachQueue.ts:248에서 부름). 오늘 블록과 도구·방식이 같은 블록이 있는 가장 최근 이전 세션만 지난번으로 본다. 그런 세션이 없으면 null(첫 기록)이다. 그래서 바벨↔덤벨 기록이 서로의 지난번이 되는 입력은 앱에서 나오지 않는다.
- d36(stillHit_notFirstItem): 바벨 스쿼트에서 고칠 항목은 뒤꿈치 들림(18회 중 9회, 50%)이다. 첫 걸린 항목인 덜 앉음(19회 중 6회, 32%)보다 15%p 넘게 높아야 한다는 조건을 넣었다. d37(stillHit_once): 노르딕 햄스트링 컬 1세트 3회에서 엉덩이 꺾임 3회 중 1회다. 조건에 판정 6회 이하를 넣었다.
- 그 밖의 고침:
  - A4·B4·C4는 앞 세트에 나온 (운동, 결론) 짝을 뒤 세트에서 고르지 않는다. 덤벨 카프 레이즈 첫 기록은 A4에만 있다.
  - 대상마다 쓰는 횟수에 상한을 두었다.
  - 지난번 날짜는 오늘보다 3일 앞이며, 달을 넘겨 센다(daysBefore).
  - 옛 세트 동결은 파일 해시로 검사한다.
  - teacher_task.md 3장 3번을 "결론 마지막 문장의 낱말을 대부분 그대로 쓰고, 앞 문장들에서 표현을 바꾼다"로 고쳤다.
  - 짧은 입력 대상(카프 레이즈 둘, 플랭크·매달리기·사이드 플랭크)의 최소 길이를 150자로 두었다. 검사 기준 120~600자 안이다. 채울 때는 입력 값과 근거 단서만 쓴다. fix_task.md 길이도 같은 기준이다.
- 무게 범위(두 손 합 최대, kg):

  | 운동 | 고치기 전 | 고친 뒤 |
  |---|---|---|
  | 덤벨 컬(얼터네이트 포함) | 44 | 32 |
  | 해머 컬 | 44 | 36 |
  | 사이드 레터럴 | 28 | 20 |
  | 덤벨 플라이 | 40 | 32 |
  | 숄더 프레스 | 48 | 44 |
  | 오버헤드 익스텐션(덤벨 하나) | 36 | 30 |
  | 프리처 컬(덤벨 하나) | 24 | 20 |

  옛 길 고정 해시는 dbc12b7에서 a674cb6으로 바뀌었다. 학습 입력과 묶음을 다시 만들었고, 새 sha1 앞 12자는 train_inputs 7c5ec21fd185, val_inputs 1f9f572cefce, pairs 9ef9f9ef98ac다. 고치기 전 입력 해시는 기록해 두지 않았다. 줄 수는 그대로 학습 3818줄, 검증 183줄이다.
- 다시 확인한 것:
  - 학습·검증·옛 세트·v4 세트 사이 factsKey 겹침 0, user 중복 0이다.
  - 대상 46종이고 대상당 최소 86줄이다.
  - 묶음은 20개(batch_20 201줄)다.
- 새 스크립트(C:/llmtrain/data/v4):
  - make_audit_in.py: 통과한 마지막 답과 answer_key로 조사 묶음을 만든다.
  - merge_audit.py: key를 다시 구해 맞춰 보고, 줄 수·꼴·distortion과 problems가 맞는지 검사한 뒤 judge.jsonl을 만든다. 오류가 하나라도 있으면 쓰지 않는다.
  - make_fix.py: 왜곡이 있거나 문제가 적힌 답과 검사를 끝내 통과 못 한 답을 고침 묶음으로 만든다.
  - 작은 자료(5줄)로 세 스크립트와 build_sft를 차례로 돌려 확인했다. 틀린 key와 어긋난 distortion은 거부했고, 고친 뒤에는 build_sft 제외 사유가 check_fail 1, distortion 1이었다.
- 시험:
  - pytest 318 통과(1 건너뜀)
  - core vitest 1676 통과(1 건너뜀), typecheck 통과
  - app vitest 705 통과, typecheck 통과

## 수정 2회차 (커밋 5bae617)

규칙: 감사에서 problems가 하나라도 적힌 답(말투·어색함 포함)은 다시 쓰고 다시 감사한다. 학습에는 마지막 감사에서 problems가 0인 답만 넣는다.

- merge_audit.py: build_sft에 줄 판정은 distortion = bool(problems)이고, 조사자가 적은 값은 distortion_raw에 둔다. 회차마다 judge_rN.jsonl로 쓴다. 다시 쓴 답이 끝내 검사를 통과 못 하면 통과한 옛 답이 남는다. 그 옛 답의 판정에 problems가 있으면 distortion=true라 학습에서 빠진다.
- make_audit_in.py: `--skip-judged <judge_r*.jsonl …>`를 더했다. 이미 판정된 (id, key)는 빼고 새로 쓴 답만 묶는다.
- assemble_v4.py(새로 만듦): 교사 첫 검사 결과 뒤에 fix_r1, fix_r2 …의 checked_NN을 회차·번호 순서로 이어 checked_all.jsonl을 만든다. judge_r0, judge_r1 …은 (id, key)로 합쳐 judge_all.jsonl을 만들고, 나중 회차가 이긴다. 회차 수는 정해 두지 않았다.
- make_fix.py: 고칠 줄은 둘이다. 그 id의 마지막 checked 줄이 ok=false인 줄, 그리고 지금 답의 판정에 problems가 있는 줄이다. 출력 폴더 이름은 fix_rN 꼴만 받는다.
- fix_task.md: 회차 폴더 fix_r{R}·audit_in_r{R}·audit_out_r{R}로 고치고 조정자용 회차 순서를 더했다. 길이 표현은 teacher_task.md와 같다(220~380자 목표, 200자 아래 금지, 짧은 입력은 150자 아래 금지). teacher_task.md·batches·work*·answers는 건드리지 않았다.
- 작은 자료(5줄)로 처음부터 끝까지 돌렸다(첫 감사 → 1회차 고침·재감사 → 2회차 고침·재감사 → build_sft).
  - 말투만 걸린 답은 학습에서 빠졌다.
  - 1회차에 다시 쓴 답이 실패해 옛 답이 남은 id도 빠졌다. 이 id는 2회차에서 "check"와 "tone"으로 다시 나왔다.
  - 2회차 뒤 고칠 줄은 0줄이고, 학습에는 마지막 답 5줄이 들어갔다.
- 저장소:
  - synth.test REALISTIC_MAX에 숄더 프레스(44)와 오버헤드 익스텐션(30)을 넣고, 두 값을 WEIGHT_RANGES와 맞춰 보는 시험을 더했다.
  - test_eval_sets_v4.py의 빈 줄을 정리했다.
- 시험:
  - pytest 318 통과(1 건너뜀)
  - core vitest 1677 통과(1 건너뜀), typecheck 통과
  - app vitest 705 통과, typecheck 통과
