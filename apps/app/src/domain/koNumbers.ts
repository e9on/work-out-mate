const KO = ['하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const SINO = ['일', '이', '삼', '사', '오', '육', '칠', '팔', '구', '십'];

/** 반복 횟수 세기용. 1~10은 고유어(하나 둘 셋), 그 밖은 숫자 문자열 */
export function koCount(n: number): string {
  return Number.isInteger(n) && n >= 1 && n <= 10 ? (KO[n - 1] ?? String(n)) : String(n);
}

/** 카운트다운(초 세기)용. 1~10은 한자어(오 사 삼 이 일), 그 밖은 숫자 문자열 */
export function koSeconds(n: number): string {
  return Number.isInteger(n) && n >= 1 && n <= 10 ? (SINO[n - 1] ?? String(n)) : String(n);
}
