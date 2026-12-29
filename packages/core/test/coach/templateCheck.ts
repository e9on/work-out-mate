import { checkAnswer } from '../../src/coach/checkAnswer';
import { COACH_TEXT_MAX_LEN } from '../../src/coach/shared';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts } from '../../src/coach/types';

/** 첫 기록 문장 틀의 맨 끝 안내(template.ts FILLER_FIRST) */
export const NEXT_TIME = '다음 기록부터는 지난번 기록과 비교해 알려 드리겠습니다.';

/**
 * 첫 기록 안내를 뗀 글. checkAnswer·fabrication은 LLM 답 검사라 마지막 문장을 권유로 보는데,
 * 문장 틀은 2026-12-29부터 권유 뒤에 이 안내를 붙인다.
 */
function beforeNextTime(f: Pick<CoachFacts, '지난번'>, text: string): string {
  return f.지난번 === null && text.endsWith(` ${NEXT_TIME}`) ? text.slice(0, -NEXT_TIME.length - 1) : text;
}

/**
 * 묶은 문장("A는 …로, B는 …로 늘었습니다.")을 항목마다 한 문장으로 푼다. 답 검사는 "A에서 B로" 바로 뒤의
 * 첫 방향 동사를 보므로, 묶은 채로 두면 다음 항목 이름("너무 빨리 내린 횟수")의 '내린'을 앞 쌍의 동사로 읽는다.
 */
export function ungroup(text: string): string {
  return text.split(/(?<=니다\.) /).map((s) => {
    const m = / (줄었습니다|늘었습니다)\.$/.exec(s);
    if (!m) return s;
    return s.slice(0, m.index).split(/(?<=(?:회|세트)로), /).map((part) => `${part} ${m[1]}.`).join(' ');
  }).join(' ');
}

/** 답 검사에 넣는 글: 첫 기록 안내를 떼고 묶은 문장을 푼 것 */
export const forCheck = (f: Pick<CoachFacts, '지난번'>, text: string): string => ungroup(beforeNextTime(f, text));

/**
 * 문장 틀 글을 답 검사에 넣었을 때의 사유. 문장 틀은 길이를 채우지 않으므로(2026-12-29)
 * checkAnswer의 길이 하한(120자)은 보지 않고 상한(600자)만 본다.
 */
export function templateReasons(f: CoachFacts, text: string = renderTemplate(f)): string[] {
  const reasons = checkAnswer(f, forCheck(f, text)).reasons.filter((r) => r !== 'length');
  if ([...text].length > COACH_TEXT_MAX_LEN) reasons.push('length');
  return reasons;
}
