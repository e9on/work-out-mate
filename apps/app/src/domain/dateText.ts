const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 두 자리 숫자 문자열("03") */
export const pad2 = (n: number): string => String(n).padStart(2, '0');

/** 로컬 시각 기준 "YYYY. M. D. HH:mm". toLocale 계열은 환경마다 달라서 쓰지 않는다. */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** 기기 시간대 기준 "12월 3일 수요일" */
export const dateText = (d: Date): string => `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`;

/** "오후 7:12". toLocale 계열은 환경마다 달라서 쓰지 않는다. */
export function clockText(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h < 12 ? '오전' : '오후'} ${h12}:${pad2(d.getMinutes())}`;
}
