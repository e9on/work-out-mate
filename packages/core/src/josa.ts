// 한글 조사 고르기. 마지막 글자가 한글 음절이 아니면 받침이 없는 것으로 본다(ro의 숫자만 예외).

/** 마지막 글자의 받침 번호(0 = 받침 없음, 8 = ㄹ). 한글 음절이 아니면 0. */
function finalOf(word: string): number {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 ? code % 28 : 0;
}

const hasFinal = (word: string) => finalOf(word) !== 0;

export const iga = (word: string) => (hasFinal(word) ? '이' : '가');
export const eul = (word: string) => (hasFinal(word) ? '을' : '를');
export const eunneun = (word: string) => (hasFinal(word) ? '은' : '는');

/** 받침이 없거나 ㄹ이면 '로', 아니면 '으로'. 숫자로 끝나면 읽는 소리(영·삼·육은 '으로')를 따른다. */
export function ro(word: string): string {
  if (/[036]$/.test(word)) return '으로';
  const jong = finalOf(word);
  return jong === 0 || jong === 8 ? '로' : '으로';
}
