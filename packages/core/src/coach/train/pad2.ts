/** 한 자리 수를 두 자리 문자로(날짜 "MM/DD" 만들 때). train 안에서만 쓴다. */
export const pad2 = (n: number) => String(n).padStart(2, '0');
