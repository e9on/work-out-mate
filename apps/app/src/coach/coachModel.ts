/**
 * 코치 말은 문장 틀(renderTemplate)로만 만든다(2026-12-29 LLM을 뺌: 엄격 검사를 통과한 LLM 답이 문장 틀과 거의 같았다).
 *
 * 코치 문장 틀 규칙 판 번호. renderTemplate(그리고 저장된 말을 가르는 다른 규칙)를 고칠 때 손으로 1 올린다.
 * 저장된 말의 열쇠(noteKey)에 들어가, 바뀌면 저장된 말을 다시 만든다.
 * 3: LLM을 빼서 옛 LLM 말을 문장 틀로 다시 만든다.
 */
export const COACH_RULES_VERSION = 3;

/**
 * 분석이 쉬는데도 분석이 없는(null) 영상이 남은 세션을 기다리는 한도(ms). 실측은 영상 하나에 70~85초.
 * 넘기면 그 영상 없이 말을 만들고, 나중에 분석이 저장되면 말을 다시 만든다.
 */
export const COACH_ANALYSIS_WAIT_MS = 3 * 60_000;
