# 구현자 공통 지시 (보고·주석은 한국어, 코드 식별자·파일명만 원래 글자)

## 지킬 것
- 테스트: `cd packages/core && npx vitest run --maxWorkers=3`(기본 병렬은 이 PC에서 시간 초과), `npm run typecheck`. Python: 저장소 루트에서 `python -m pytest ml/llm_coach/tests -q`.
- 코치 문장은 다나까체, 논문 이름·저자·연도 금지.
- `system_prompt.txt` = core `COACH_SYSTEM`, `coachUserMessage` = `prompt.py user_message` 바이트 일치 테스트가 깨지면 안 됨.
- `apps/app/src/screens`, `styles`는 고치지 않음. 브랜치 feat/llm-coach-v3에서 로컬 커밋만, push 금지. 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- 데이터 파일(C:/llmtrain, D:/work-out-mate-data)은 읽기만, git에 넣지 않음. 새 패키지·데이터셋을 받지 않음.
- 작업 폴더: C:/Coding/work-out-mate

## 순서
질문이 있으면 시작 전에 물을 것. 지시서대로 TDD로 구현 → 테스트 → 확인 → 커밋 → 자체 검토 → 보고. 반복 중엔 해당 테스트만, 커밋 전에 전체 한 번.

## 서브에이전트 금지
모든 일을 직접. 도우미·검토자 서브에이전트를 만들지 말 것. 검토는 보고 뒤 컨트롤러가 함.

## 막히면
설계 판단이 여러 갈래이거나 확신이 없으면 BLOCKED 또는 NEEDS_CONTEXT로 구체적으로 보고. 파일이 계획 의도보다 커지면 DONE_WITH_CONCERNS.

## 보고 전 자체 검토
완전성, 품질(이름·깔끔함), 절제(요구만, 기존 패턴), 테스트(실제 동작 검증, 출력 깨끗함). 고칠 것은 고치고 보고.

## 검토 지적 뒤
다시 불리면 고치고, 해당 테스트를 다시 돌리고, 보고 파일 끝에 수정 보고(바꾼 것, 명령, 출력)를 붙이고 새 커밋.

## 보고 형식
전체 보고는 디스패치에 적힌 보고 파일에: 구현한 것, 테스트와 결과, TDD 증거(RED 명령·실패 출력·이유, GREEN 명령·통과 출력), 바꾼 파일, 기대값을 바꾼 기존 테스트, 자체 검토, 우려.
그다음 15줄 안으로만 답: 상태(DONE | DONE_WITH_CONCERNS | BLOCKED | NEEDS_CONTEXT), 커밋(짧은 SHA + 제목), 테스트 한 줄 요약, 우려, 보고 파일 경로. BLOCKED/NEEDS_CONTEXT면 구체 내용을 답에 직접.
