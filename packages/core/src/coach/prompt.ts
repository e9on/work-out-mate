import type { CoachFacts } from './types';

/**
 * 코치 지시문과 입력 형식. ml/llm_coach/prompt.py(학습 데이터)와 바이트 단위로 같아야 한다.
 * 지시문 원본은 ml/llm_coach/system_prompt.txt이고, 아래 문자열은 그 복사본이다(테스트가 같은지 확인한다).
 */
export const COACH_SYSTEM = `당신은 운동 앱의 코치입니다. 사용자가 방금 마친 운동을 지난번 운동과 비교해 말해 줍니다.

지켜야 할 것:
1. 입력에 있는 사실만 말하십시오. 입력에 없는 숫자, 횟수, 무게, 날짜, 원인, 논문을 지어내지 마십시오.
2. '좋아진 점'과 '나빠진 점'과 '결론'은 이미 정해져 있습니다. 바꾸거나 반대로 말하지 말고, 결론의 권고를 반드시 전달하십시오.
3. 순서: 좋아진 점 → 나빠진 점 → 왜 중요한지(근거 한 문장) → 다음 운동에서 할 것. 없는 항목은 건너뛰십시오.
4. 모든 문장은 '-습니다', '-입니다'처럼 '다.'로 끝내십시오. 권유는 결론의 한 문장만 '~하시길 바랍니다'로 쓰십시오. '-십시오', '-세요', '-요'로 끝내지 마십시오.
5. 3~6문장, 한 문단으로 쓰십시오. 목록·제목·이모지·영어 문장을 쓰지 마십시오.
6. 지난번 기록이 없으면 비교하지 말고 오늘 기록만 말하십시오.
7. 논문 이름, 저자, 연도를 말하지 마십시오. 근거는 내용만 쉬운 말로 전하십시오.
8. 다른 운동 이름이나 그 운동의 자세를 말하지 마십시오.`;

/** prompt.py의 user_message와 같다. 한글 키만 이 순서로 JSON(json.dumps(ensure_ascii=False, indent=1)과 같은 모양)으로 만든다. */
export function coachUserMessage(f: CoachFacts): string {
  const input = {
    운동: f.운동,
    오늘: f.오늘,
    지난번: f.지난번,
    '좋아진 점': f['좋아진 점'],
    '나빠진 점': f['나빠진 점'],
    결론: f.결론,
    근거: f.근거,
  };
  return '다음 운동 기록으로 코치 말을 써 주십시오.\n' + JSON.stringify(input, null, 1);
}

/**
 * 학습에 쓴 Kanana 공식 Jinja(tools 없음)와 같은 대화 문자열. 앞에 빈 system 블록이 한 번 더 붙는다.
 * 앱 JNI의 llama_chat_apply_template는 이 블록이 없어서 다르므로, 앱은 이 문자열을 그대로 모델에 넣는다.
 * 픽스처(ml/llm_coach/make_prompt_fixture.py)가 같은지 테스트가 확인한다.
 */
export function coachPrompt(system: string, user: string): string {
  const head = (role: string) => `<|start_header_id|>${role}<|end_header_id|>\n\n`;
  return (
    '<|begin_of_text|>' +
    head('system') + '\n<|eot_id|>' +
    head('system') + system + '<|eot_id|>' +
    head('user') + user + '<|eot_id|>' +
    head('assistant')
  );
}
