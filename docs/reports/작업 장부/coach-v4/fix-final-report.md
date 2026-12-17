# coach-v4 최종 검토 수정 보고 (2026-12-17, 브랜치 feat/coach-v4)

고친 것: I1·M6, I2, I3, M1, M2, M3, M4, M8, M11, M12. 고치지 않은 것: M5·M7·M9·M10, P1~P4(지시대로). C:/llmtrain과 GPU는 건드리지 않았다. push는 하지 않았다.

## 시험 결과(마지막 실행)

| 무엇 | 결과 |
|---|---|
| packages/core `npx vitest run --maxWorkers=3` | 1695 통과, 1 건너뜀(검토 때 1677 → 새 시험 18개) |
| packages/core `npm run typecheck` | 오류 없음 |
| apps/app `npx vitest run --maxWorkers=3` | 716 통과(검토 때 705 → 새 시험 11개) |
| apps/app `npm run typecheck` | 오류 없음 |
| `python -m pytest ml/llm_coach/tests -q` | 321 통과, 1 건너뜀(검토 때 318 → 새 시험 3개) |

## 커밋

| 커밋 | 내용 |
|---|---|
| 5e79e0a | I1·M6 |
| 158acd6 | I2·I3·M1·M2·M3·M12(코치 대기열) |
| 3ab6bb7 | M4 |
| d41c2c2 | M8 |
| 6cbdcc6 | M11 |

---

## I1 + M6: 저장된 세트 평균 판정을 지금 문턱과 찍히는 값으로 다시 계산 (5e79e0a)

- **고친 방식**
  - `packages/core/src/coach/buildFacts.ts` `toSummaryCheck`: custom·tempo 세트 평균 항목(문턱이 있는 것)은 저장된 `r.hit`를 버리고 **지금 설정의 op·문턱으로 다시 판정**한다. fatigue가 이미 하던 방식과 같다. 문턱이 없는(op null) 항목과 참고(info) 항목은 걸리지 않는다(엔진과 같다).
  - 비교는 **찍히는 값**으로 한다: `Number(fmtValue(value, unit))`(ms는 0.1초로 반올림한 뒤), 문턱은 ms면 1000으로 나눈다.
  - 화면 쪽도 같게: `squatRules.ts`의 빠른 내림 조언(fastDescent note)은 0.1초로 반올림한 평균으로 걸림을 본다. `apps/app/src/domain/formPhrases.ts`의 값 서식은 `(ms/1000).toFixed(1)` 대신 `(Math.round(ms/100)/10).toFixed(1)`로 바꿨다(옛 서식은 1450ms를 부동소수 때문에 "1.4초"로 찍었다. 걸림 판정 반올림과 어긋날 수 있는 곳이었다).
- **고른 쪽과 이유: "걸림을 찍히는 값으로 판정"**
  1. 사용자가 보는 기준 문구가 "2초 이상"이고 값은 0.1초 단위로 찍힌다. 찍힌 값으로 판정하면 "2.0초 만에 내려갔습니다. 2초 이상…"이나 "2초로 기준에 걸렸습니다" 같은 서로 어긋나는 말이 구조적으로 나올 수 없다.
  2. 경계에서 바뀌는 폭은 50ms 이하다. 폰의 자세 모델은 초당 7~14장(한 장 70~140ms)이라 이보다 작은 차이는 측정으로 가릴 수 없다. 소수 둘째 자리("1.97초")를 찍으면 없는 정밀도를 보여 주게 된다.
  3. 소수 자리를 더 찍는 쪽은 문턱 근처에서만 자릿수가 바뀌어 기록 칸 값의 꼴이 들쭉날쭉해지고, 학습 데이터의 값 꼴(소수 한 자리)과도 달라진다.
- **시험(먼저 써서 고치기 전에 실패하는 것을 확인함)**
  - `packages/core/test/coach/toSummaryCheck.test.ts`(새 파일 6개): 옛 기준으로 저장된 1.6초(hit false) → 지금 걸림, 옛 기준 걸림 2.4초 → 안 걸림, 1.97·1.95초 → 2.0초·안 걸림, 1.94초 → 1.9초·걸림, info는 안 걸림, 값 없음은 안 걸림.
  - `apps/app/test/coachSummarize.test.ts`: 검토의 재현 그대로(지난번 1.6초 hit false, 오늘 1.5초 hit true) → 나빠진 점에 "기준에 걸렸습니다"가 없고 결론은 stillHit, 결론에 "1.5초". 1.97초 → "기준에 걸렸습니다"가 없고 stillHit 아님.
  - `packages/core/test/squatRules.test.ts`: 1970ms → 조언 없음, 1940ms → 조언 있음.
  - `apps/app/test/formPhrases.test.ts`: 1450ms → "1.5초".
- **남는 것**: 반복별 항목은 반복마다의 값이 저장돼 있지 않아 이 방법을 쓸 수 없다(검토와 같음, 지금은 해당 없음). fatigue는 이번에 찍히는 값 판정으로 바꾸지 않았다(원래 값으로 다시 계산하는 그대로). 1.2배 문턱 바로 위(1.204배 → "1.2배"인데 걸림) 같은 어긋남이 이론상 남는다. 지시 범위가 세트 평균 항목이라 손대지 않았다.

## I2: noteKey에 모델 파일과 검사 규칙 판 번호 (158acd6)

- **고친 방식**: `apps/app/src/coach/coachModel.ts`에 `COACH_RULES_VERSION = 1`을 새로 두었다(checkAnswer·renderTemplate 같은 규칙을 고칠 때 손으로 올린다). `noteKey(f, ver = {})`가 날짜 뺀 facts에 `모델: COACH_MODEL_FILE`, `규칙판: COACH_RULES_VERSION`을 더해 만든다(`ver`는 시험용 덮어쓰기). 그래서 모델 파일이나 규칙 판이 바뀌면 facts가 같아도 저장된 말을 다시 만든다. `COACH_MODEL_FILE` 값('lora_v3e-Q4_K_M.gguf')은 바꾸지 않았다.
- 이번 병합으로 저장된 말이 전부 한 번 다시 만들어진다(열쇠 꼴이 바뀌었으므로). 검토가 말한 대로 넣는 때는 지금이 가장 싸다.
- **시험**: `coachQueue.test.ts` "I2 note_key_has_model_and_rules"(기본값 = 지금 상수, 모델·판이 다르면 열쇠가 다름, 옛 모델 열쇠로 저장된 템플릿은 다시 만들어 llm 말이 됨).

## I3: 내리기(unload) 시간 상한 (158acd6)

- **고친 방식**: `unload()`가 `engine.unload()`를 `COACH_UNLOAD_TIMEOUT_MS`(= 불러오기 상한 30초, 새 상수)와 경주시킨다. 넘기면 경고를 남기고 그 약속을 `stalledLoad`로 지켜본 뒤(`watchStalledUnload`) 잠금을 푼다. 불러오기와 똑같이, 그 약속이 끝나기 전에는 load를 다시 부르지 않고 불러오기 기회를 하나씩 쓴다(`loadRetry` → 1분 뒤 재시도, 기회를 다 쓰면 loadTimeout 템플릿). dispose 뒤의 내리기는 기다리지 않고 바로 잠금을 풀며, 기다리던 내리기 타이머는 dispose가 지운다(타이머를 남기지 않는다).
- **시험(가짜 시계, 불러오기 시험과 같은 방식)**
  - "I3 unload_timeout_releases_hold": 29.999초까지 잠금 유지, 30초에 풀림, 멈춘 내리기가 끝나기 전에는 다음 세션이 load를 부르지 않음, 40초에 늦게 끝난 뒤 재시도 때(90초) 다시 불러 llm 말 저장, 마지막에 잠금 0.
  - "I3 dispose_with_stuck_unload_releases_hold": 생성과 내리기가 모두 멈춘 채 dispose해도 잠금이 풀리고 타이머가 늘지 않음.
- **하지 않은 것**: 검토의 "생성 시간 초과 뒤 남은 블록을 모델로 더 보내지 않기"는 지시 범위 밖이라 넣지 않았다. 생성이 정말 멈추면 남은 블록은 60초씩 기다린 뒤 timeout 템플릿이 되고, M2로 다음 실행에서 한 번 다시 시도한다.

## M1: loadTimeout 템플릿을 지우지 않고 대기열에만, 시도 횟수 한도 (158acd6)

- **고친 방식**: `ensure`에서 facts가 같고 다시 시도할 사유의 템플릿이면 지우지 않고 대기열에만 넣는다. 새 말이 저장될 때 같은 열쇠로 덮어쓴다. `CoachNote`에 `retries?: number`(다음 실행에서 다시 시도한 횟수)를 더했다. 한도는 `COACH_NOTE_RETRIES.loadTimeout = 2`(처음 실행까지 세 번 실행한 뒤 그만둔다). 한 실행에서 블록마다 한 번만 다시 시도한다(`retriedThisRun`. 이번 실행에서 만든 템플릿도 여기에 넣어, 같은 실행 안에서는 다시 넣지 않는다). 불러오기 기회를 다 쓴 실행 안에서는 loadTimeout을 다시 넣지 않는 기존 규칙은 그대로다.
- facts가 달라진 말은 예전처럼 지우고 다시 만든다(틀린 말을 보이지 않게).
- **시험**: "M1 load_timeout_note_kept_while_retrying"(다시 불러오는 동안에도 옛 템플릿이 있고 deleteCoachNote를 부르지 않음, 끝나면 llm), "M1 load_timeout_note_retry_limit"(retries 2면 파일 확인·load를 부르지 않음). 기존 "load_timeout_note_retried_next_run"·"…_not_retried_when_exhausted"도 통과.

## M2: 생성 timeout·error 템플릿도 다음 실행에서 한 번 (158acd6)

- **고친 방식**: `COACH_NOTE_RETRIES`에 `timeout: 1`, `error: 1`. M1과 같은 길(지우지 않고 대기열에만, 실행 한 번에 한 번, 저장할 때 `retries`를 적음). 다른 사유(검사에 걸림·noModel·loadFailed·checkError)는 다시 시도하지 않는다.
- **시험**: "M2 gen_timeout_note_retried_once"(같은 실행에서는 다시 부르지 않음, 다음 실행에서 한 번 다시 시도해 retries 1, 그다음 실행에서는 부르지 않음), "M2 gen_error_note_retried_next_run"(다음 실행에서 llm 말이 됨).

## M3: checkAnswer 예외 → template(['checkError']) (158acd6)

- **고친 방식**: `speak`에서 `checkAnswer`를 `try`로 감싸, 예외면 경고를 남기고 `template(['checkError'])`.
- **시험**: "M3 check_error_saves_template"(`vi.mock('@wom/core')`로 checkAnswer가 예외를 던지게 하는 스위치를 두었다. 다른 시험에서는 원래 함수를 그대로 부른다).

## M12: 타이머로 끝난 기다림은 waiters에서 자기를 뺀다 (158acd6)

- **고친 방식**: `nap`과 `waitLoadRetry`가 같은 `sleep(ms)`를 쓴다. 타이머로 끝나든 wake로 끝나든 `waiters`에서 자기를 뺀다.
- **시험**: waiters는 밖에서 보이지 않아 직접 시험은 없다. 기다림을 쓰는 기존 시험(분석 대기 3분, 재시도 1·2·4분, dispose 뒤 타이머 0개)이 모두 통과한다.

## M4: 무게 핵심어·금지어 숫자 앞 경계 (3ab6bb7)

- **고친 방식**: TS `checkAnswer.ts`에 `hasTerm(text, w)`, Python `checks.py`에 `has_term(text, w)`. 숫자로 시작하는 낱말은 바로 앞 글자가 `[0-9.]`가 아닐 때만 맞는다(두 언어 모두 ASCII 숫자만 본다). 글자로 시작하는 낱말은 예전처럼 포함만 본다. mustTerms(`missingMust`/`must_ok`)와 forbidden(`forbidden`/`forbidden_hits`) 둘 다 이것을 쓴다.
- **예문 fixture**: 두 언어가 함께 읽는 `packages/core/test/fixtures/coach_fabrication_cases.json`에 `termCases` 10개를 더했다(20kg/120kg, 5kg/2.5kg, 두 번째 자리에서 맞음, 글 첫머리, 괄호 뒤, "60kg을 유지"/"160kg을 유지", 글자 낱말 두 개). `_doc`에 설명을 붙였다. 기존 `bases`·`cases`는 그대로다.
- **시험**: TS `checkAnswer.test.ts`(termCases 10개 + checkAnswer 통합), Python `tests/test_checks.py`(termCases + check 통합). 실제 답 60개의 TS·Python 일치 시험도 그대로 통과한다.

## M8: Python answer_ok에 지어낸 말 검사 (d41c2c2)

- **고친 방식**: `ml/llm_coach/rescore.py` `answer_ok`에 `and not c.get("fabrication")`. 머리 설명도 고쳤다(방향·판정 뒤집힘 2가지는 여전히 TS에만 있으므로 최종 숫자는 TS 결과로 본다).
- **시험**: `tests/test_rescore.py`의 통과 예시 답(GOOD)이 입력에 없는 권유를 여러 개 담고 있어 extraAdvice에 걸렸다. 입력에 있는 사실만 말하는 답으로 바꿨다. "test_fabrication_fails_answer_ok"(지어낸 권유가 든 답은 통과가 아님)를 더했다.

## M11: LlmProbe 예시 결론 (6cbdcc6)

- **고친 방식**: `apps/app/src/screens/LlmProbe.tsx`의 결론을 "아직 무게를 올릴 때가 아닙니다. 다음 운동은 55kg으로 더 깊이 앉는 데 집중하시길 바랍니다"로 바꿨다(지금 buildFacts의 weightUpWorse 꼴, 끝이 "다").
- **시험**: `apps/app/test/llm.test.tsx`는 PROBE_USER가 동결한 옛 평가 세트 픽스처(`coach_user_msg_0.txt`)와 같아야 했다. 픽스처는 core의 prompt 시험도 쓰는 동결 자료라 그대로 두고, 시험을 "결론 한 줄만 바꾼 픽스처와 같다"로 고쳤다.

---

## 걱정되는 점

1. **I2로 모든 저장된 말이 한 번 다시 만들어진다.** 병합한 뒤 처음 켤 때 coachSince 뒤 세션의 블록마다 모델을 다시 돌린다(검토가 예상한 것과 같다. 원래 이번 병합에서 결론 끝말이 바뀌어 어차피 다시 만든다).
2. **v4 모델 파일이 폰에 없을 때**: `COACH_MODEL_FILE`은 v3e 그대로다. v3e 답은 새 끝말 검사에 걸려 대부분 템플릿이 된다. 이제 상수를 v4로 바꾸면 열쇠가 바뀌어 다시 만들어지므로 "템플릿이 영영 남는" 문제는 없어졌다. 다만 상수를 바꾸는 커밋은 따로 해야 한다.
3. **I3에서 잠금을 푼 뒤**: 내리기가 30초 넘게 안 끝나면 코치 모델이 아직 메모리에 있는데 자세 모델이 오를 수 있다(검토가 고칠 방향으로 고른 것과 같은 거래다). 불러오기 시간 초과 때와 같은 위험이다.
4. **M6 판정 바꿈**: 세트 평균 1.95~1.99초는 이제 빠른 내림으로 보지 않는다(코치 말과 화면 조언 모두). 문턱이 실제로 50ms 이하 느슨해진다.
5. fatigue 항목에는 "찍히는 값으로 판정"을 넣지 않았다(위 I1·M6의 남는 것).
6. CoachNote에 `retries`를 더했다. 저장소(IndexedDB·메모리)는 객체를 그대로 저장하므로 옮기기 작업은 필요 없다. 칸이 없는 옛 말은 0으로 본다.

---

## 재검토 Minor: 모델·규칙 판만 바뀐 말은 지우지 않는다

- **문제**: I2로 열쇠에 모델·규칙 판이 들어가자, 열쇠가 다른 말이 모두 지우는 갈래로 갔다. 그래서 병합 뒤 처음 켤 때와 모델 상수를 v4로 바꿀 때, coachSince 뒤 모든 세션이 "살펴보는 중"으로 돌아갔다.
- **고친 방식**: `coachQueue.ts`에 `factsPartOf(key)`를 두었다. 열쇠 JSON에서 `모델`·`규칙판`을 뺀 부분이고, 판 번호가 없던 옛 열쇠도 같은 꼴이 된다. 이 부분이 지금 facts와 같으면 저장된 말을 지우지 않고 대기열에만 넣는다. 그러면 다시 만드는 동안에도 보이던 말이 그대로 보이고, 새 말이 저장될 때 덮어쓴다. facts가 바뀐 말과 읽을 수 없는 열쇠(factsError의 빈 열쇠 등)는 예전처럼 지운다.
- **시험(먼저 써서 실패를 확인함)**: `coachQueue.test.ts`에 세 개를 더했다.
  - "I2 version_change_keeps_note_while_regenerating": 불러오는 동안에도 옛 말이 있고, 지우기를 부르지 않는다.
  - "I2 old_key_without_version_kept": 판 번호가 없던 옛 열쇠도 지우지 않는다.
  - "facts가 바뀐 말은 지금처럼 지우고 다시 만든다".
- **결과**: app vitest 719 통과, app typecheck 오류 없음.
