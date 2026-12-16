/**
 * 코치 답 문장 나누기. checkAnswer·fabrication이 같이 쓰고, ml/llm_coach/checks.py sentences()와 같다.
 * 공백은 두 언어가 같도록 글자를 못박는다(JS \s와 파이썬 \s는 U+0085·U+FEFF에서 다르다).
 */
export const WS_CHARS = '\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff';
/** 정규식 조각: 공백 한 글자. */
export const WS = `[${WS_CHARS}]`;
const WS_RE = new RegExp(`^${WS}+|${WS}+$`, 'gu');
const SPLIT_RE = new RegExp(`(?<=[.!?])${WS}+|\\n+`, 'u');

export function trimWs(s: string): string {
  return s.replace(WS_RE, '');
}

export function rstrip(s: string, chars: string): string {
  let end = s.length;
  while (end > 0 && chars.includes(s[end - 1]!)) end--;
  return s.slice(0, end);
}

/** 마침표·물음표·느낌표 뒤 공백이나 줄바꿈에서 나눈다. 4글자 미만 조각은 버린다. */
export function splitSentences(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(SPLIT_RE)) {
    const p = rstrip(trimWs(part), '"\'”’)」』 ');
    if ([...p].length >= 4) out.push(p);
  }
  return out;
}
