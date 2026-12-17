# SDD ledger — plan: docs/superpowers/plans/2026-12-10-llm-coach-2-train.md

Spec: docs/specs/2026-12-04-llm-coach-design.md(5~7절, 9절 계획 2 진행 방식). 읽기용 요약: docs/reports/LLM 코치 학습 계획 요약.md
Branch: feat/llm-coach-train (origin/main 0588dfc 기반, 계획 31f6ebe)

## Pre-flight 표
| 쌍/작업 | 생산 ↔ 소비 | 발견 |
|---|---|---|
| T1↔app | ExerciseSummary 모양 변경 ↔ apps/app/src/coach/summarize.ts | T1 뒤 앱 tsc 깨짐 → Ruling 1 |
| T1↔T2 | buildFacts가 evidenceFor(kind, exercise) 호출 ↔ T2가 시그니처를 (kind, exercise, checkIds)로 바꿈 | T2가 buildFacts 호출도 맞춤 |
| T2↔Python | system_prompt.txt·VOCAB ↔ checks.py·prompt.py | 바이트 동일·vocab.json 동기화 테스트로 묶음 |
| T1/T2↔T4 | buildCoachFacts·coachUserMessage·renderTemplate·checkAnswer ↔ 입력 생성기 | 일치 |
| T4↔T5 | train_inputs.jsonl{id,user,facts,...} ↔ build_sft·coach-check | 일치 |
| T5↔T6 | sft_train.jsonl messages 형식 ↔ train_lora | 일치 |
| T6↔T7 | 어댑터 ↔ export_gguf | 일치 |
| T7↔T8 | gguf 파일들 ↔ run_eval·rescore | 일치 |
| T4 | 기존 eval_cases.jsonl(20)·cases.py를 새 형식으로 | 계획 1 남은 일 반영 |

## Rulings
- Ruling 1: T1은 core만 맞추고 앱 tsc가 깨진 채로 둘 수 있다(보고 필수). T3가 복구한다. 최종 검토 전 core·app 모두 초록이어야 함 — 타입 변경이 두 패키지에 걸침 — 틀리면 T1·T3 사이 커밋이 빌드 안 됨(병합 단위는 브랜치라 영향 작음)
- Task 1: BASE 31f6ebe
- Ruling 2: 무게를 올렸어도 비교할 judge·guide 공통 항목이 없으면 weightUpOk 대신 keepGoing(구현자 판단 수용) — Review Focus 1 — 틀리면 무게 올림 칭찬이 빠짐
- Ruling 3: judge 항목이 없는 운동(9개)은 무게 결론(weightUpWorse·weightDownBetter)에 guide 항목을 대신 씀 — 그렇지 않으면 그 운동들은 "무게 올려서 나빠졌다"를 말할 수 없음(사용자가 원한 핵심 기능) — 틀리면 약한 근거 항목으로 무게 조언
- Task 1 review round 1: Important 3(R3 미반영, weightDownBetter 나빠짐 확인, mustTerms 한 글자) + Minor 1·3·4 함께 고침
- Ruling 4: 무게 올림에서 judge 나빠짐 없고 guide 나빠짐 있으면 weightUpOk 대신 guideWorse — 결론과 '나빠진 점' 모순 방지 — 틀리면 무게 칭찬이 줄어듦
- Ruling 5: heldSec가 있으면 info 버틴 시간 항목은 기록에서 뺌 — 같은 값 두 번·다른 숫자 혼란 방지
- Task 1: complete (commits 31f6ebe..83b61f6, review clean, Minor 2 남김: weightDownBetter가 target 외 guide 나빠짐 무시 / '·' 낱말 활용형 → keyTerms '·' 분리는 Task 2에 넘김)
- Task 2: BASE 83b61f6
- Ruling 6: 판정 항목이 없는 운동 9개는 근거 테스트를 'guide 항목 중 하나 이상'으로 완화(구현자 판단 수용)
- Task 2 review round 1: Important 1(VOCAB 오탐: 발 중앙·위팔·버티·앉) + Minor 1·2·3·4·5·7 함께 고침, Minor 6 남김
- Task 2: complete (commits 83b61f6..72414c7, review clean, Minor 3 남김: 푸시다운·티바로우 '앉' 걸림 테스트 없음 / templateAllSpecs kind 분포 미확인 / 근거 [] 가능)
- Task 3: BASE 72414c7
- Ruling 7: unjudged = 세트마다 (항목 total 최댓값 − judged 최댓값) 합, 어느 항목으로도 못 잰 반복만 미판정(구현자 판단 수용)
- Task 3: complete (commits 72414c7..016be97, review clean, Minor 남김: 한쪽만 기록된 세트 '오 0회' / 판정 없는 세트는 unjudged 분모 밖)
- Task 4: BASE 016be97
- Ruling 8: 학습 입력의 '데이터셋 실제 값'은 영상별 재계산 대신 기존 검토 결과 JSON(D:/work-out-mate-data/ml-data/review/**/review-*.json: 항목별 hitRate·judgedRate·values p10/p50/p90)의 분포에서 뽑음. 검토 결과가 없는 운동은 문턱 근처 합성. CLI는 --review <폴더> — 영상 포즈 재처리가 무겁고, 코치 입력엔 세트 요약 값만 필요 — 틀리면 값 분포가 실제보다 매끈함
- Task 4 review round 1: Important 3(판정 수 모순 / 결론과 볼륨·버틴 시간 어긋남 / 무릎 대고 함 단위 없는 값) + Minor 일부
- Ruling 9: 버티기 운동은 core buildFacts가 heldSec을 비교(±10% 이상 변화 → 좋아짐/나빠짐, guide 단계와 같게 취급). 반복 수 비교는 core에 넣지 않고(무게·세트 선택에 좌우됨) 생성기가 keepGoing·allBetter·fatigue에서 총 반복을 ±15% 안으로 둠 — 플랭크의 핵심 지표가 버틴 시간 — 틀리면 앱 결론이 조금 바뀜
- Ruling 10: 기록(오늘·지난번)에는 info 항목 중 단위가 '초'·'배'인 것만 넣음. 각도·단위 없는 info(스쿼트 유형, 무릎 대고 함 등)는 뺌 — 해석 없는 숫자가 사실 왜곡을 부름 — 틀리면 정보가 조금 줄어듦
- Task 5: BASE 15a25e1 (Task 4 다듬기 재검토와 병행)
- Task 4: complete (commits 016be97..15a25e1, review clean, Minor 남김: 근거 빈 줄 64개 / 결론 틀 겹침 91.8%(설계상) / 반복 수가 무게와 무관 / 버티기 weightUpWorse 문구 어색(학습 데이터 0건))
- Task 5 review round 1: Important 4(판정 id만 결합 / 예시 짧음 / judge 예시 이유 / 자가점검 facts·경로) + Minor 1~7 함께, Minor 8 유지(사용자 판정)
- Task 5: complete (commits 15a25e1..d328386, review clean, Minor 남김: vocab→md 단방향 동기화 테스트 / 지시서 예시 checkAnswer 자동 테스트 없음)
- Task 6: BASE d328386
- Ruling 11: 전체 학습은 --max-len 1280(컬 질문이 길어 1024면 대량 탈락). 기본값도 1280으로 바꿀지는 검토에서 판단
- 판정 기준 불일치: '몸이 화면에 잡히지 않아' 원인 단정을 판정 2·6은 false, 7은 true로 봄 → 조립 때 일괄 규칙으로 맞출 것
- Ruling 12: '몸이 화면에 잡히지 않아' 원인 단정은 일괄 왜곡(true)으로 처리(판정 1·3·7 다수, 학생이 원인을 지어내지 않게) — 조립 전 judge 결과를 이 규칙으로 덮어씀
- Task 6 review round 1: Important 2(손실 테스트 허용치가 시프트 오류 통과 / 학습·평가(Jinja, 빈 system 블록 포함)와 앱 JNI(llama_chat_apply_template → LLAMA_3, 빈 블록 없음) 형식 불일치)
- Ruling 13: 기준은 Kanana 공식 Jinja 템플릿(학습·평가와 같음). 앱 JNI는 계획 3(앱 연결)에서 Jinja 결과와 같은 문자열을 직접 조립하고 토큰 동일 테스트를 붙임 — 공식 템플릿이 모델이 원래 학습된 형식 — 틀리면 앱 쪽 수정 범위가 커짐. 최종 보고서와 계획 3 메모에 반드시 적기
- 학습 데이터: 통과 1199(train 1140, val 59). 제외: 판정 4 묶음 200(no_judge, 안전장치 중단), 재판정 왜곡 1
- Task 6 fix a5000e0, 재검토 중. 전체 학습 lora_v1 백그라운드 시작(--max-len 1280, base=C:/llmtrain/base, out C:/llmtrain/runs/lora_v1) — 재검토에서 학습 코드 문제 나오면 다시 돌림
- Task 6: complete (commits d328386..a5000e0, review clean). Parked Minor: bf16 CPU 손실 비교 환경 의존, 운동명 정규식 추출, 줄번호는 빈 줄 제외, load_model 단독 호출 시 allow_explicit_head_dim 직접 불러야 함(Task 7 브리프에 전달)
- Task 7 review round 1: Important 1(llama-perplexity 실패해도 종료 0 → 기준 실패 감지·원인 로그), Minor 6 — 구현자에게 수정 요청
- Task 7: complete (commits a5000e0..325b56f, review clean). Parked Minor: 오래된 kld 파일 재사용 위험(실행 때 새 경로 쓰기로 회피), main 예외 출력, out 부모 폴더, 형식별 실패 테스트 빈틈, 테스트 sys.path
- Task 8 review round 1: Important 4(facts 통째 입력으로 영어 검사 느슨 / answer_ok가 TS보다 느슨 / 7기준 ceil 비례 / --limit 뒤 skip)
- Ruling 14: 답 통과는 TS coach-check 결과(형식별 checked 파일)를 기준으로 씀. Python 검사는 보조(markdown·citation 추가). — 학습 데이터·앱과 같은 기준 — 틀리면 평가 점수 재계산만 필요
- Ruling 15: 7기준 합격(criteria_pass)은 20개 세트(ml/llm_coach/eval_cases.jsonl)로만 판정. 170개는 참고(비례 floor, 합격 판정 아님) — 계획 1 CRITERIA "20개 기준, 결과 뒤 변경 금지" 준수
- Task 8: complete (commits 325b56f..b21b77c, review clean). Parked Minor: run_eval 자동 요약은 Python 기준(최종은 TS 후 rescore 재실행), --limit가 결과 파일 덮어씀, 테스트 빈틈
- Final review: Important 3(20개 세트 TS 검사 불가 / Ruling 12가 judge_prompt에 없음 / 설계 7절 두 세트 vs 한 세트), Minor 8
- Ruling 16: 설계 7절대로 두 세트 모두 7기준 통과 필요 — 공식 세트 A=eval_cases.jsonl(20), 세트 B=eval_inputs 170개 중 A와 겹치지 않는 20개를 고정(eval_cases_b.jsonl). 기준선 base도 새 세트로 다시 잼 — 설계 준수 — 틀리면 평가 한 번 더
- Ruling 17: Final Minor 1(weightDownBetter 모순)·2(앱 분모)·6·7·8은 계획 3으로 미룸 — 이미 만든 학습 데이터를 바꾸면 재생성 필요 — 학습 모델이 해당 드문 경우에서 약간 어색할 수 있음
- Final review fix f032656: re-review 승인. Parked Minor: judge/teacher '알려져 있습니다' 경계 모호, --combine 세트 라벨 미검증(실행 때 A·B 폴더 직접 확인), 교사 예시 2 길이 218자. 계획 Task 1~8 + 최종 검토 완료. 남은 것: Task 9(컨트롤러 실행)
- 사용자 결정(2026-12-10): 판정 4 묶음 200개는 학습에서 뺌 — 현재 1,199개 데이터 그대로
- Task 9 진행: lora_v1 학습(val 0.134, 52분), 양자화 손실(Q8 KL 0.0007 / Q5 0.006 / Q4KM 0.020 / Q4_0 0.046), 평가 170: 학습 99.4~100% vs base 63%(TS). 블라인드 왜곡(세트 A/B, 20개씩): base 18/19, f16 1/2, q8 2/0, q5 0/3, q4km 3/1, q4_0 3/2 → 7기준 1번(왜곡 0) 때문에 두 세트 모두 통과한 형식 없음. 왜곡은 같은 어려운 사례에 몰림(카메라 결론에서 '판정된 반복 N회' 계산, 지난번 값 옮겨 적기 실수, 플랭크 'N회 중'을 수행 횟수로, 런지 근거 '기준' 바꿈) — 양자화 탓 아님. 사용자 결정 필요: 보강 학습(v2) 여부
- v2 데이터: 지시서 수정(cf71746), 약점 답 57개 재작성, 새 입력 350개(카메라80·플랭크60·매달리기60·런지60·무게90) → 통과 1546(train 1469, val 77), 왜곡 판정 407 중 3. lora_v2 학습 시작
- v2 결과: 블라인드 왜곡 A/B — f16 0/0, q8_0 0/0, q5_k_m 1/1, q4_k_m 1/1, q4_0 0/1. 합격: F16·Q8_0(두 세트 모두). Q4·Q5 왜곡은 2사례(티바로우 '덜 폄'을 '다 편'으로, 플랭크 0→1을 '오늘도 1회')에 몰림. 다음: S23 속도(폰 필요), PDF
- 보고서 66e6abe(폰 없이, 사용자 결정). 남은 것: S23 속도, finishing(푸시·PR은 사용자 승인)
