import { weeklyVolumeKg, type WorkoutSession } from '@wom/core';

/** 모든 날짜 계산은 기기 시간대 기준이다. */
const dayKey = (d: Date) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

/** `endedAt`이 `now`와 같은 달인 세션 수. */
export function monthCount(sessions: WorkoutSession[], now: number): number {
  const n = new Date(now);
  return sessions.filter((s) => {
    const d = new Date(s.endedAt);
    return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
  }).length;
}

/** 운동한 날(미완료 포함)이 오늘부터 하루씩 거꾸로 이어진 수. 오늘 운동이 없으면 어제부터 센다. */
export function streakDays(sessions: WorkoutSession[], now: number): number {
  const days = new Set(sessions.map((s) => dayKey(new Date(s.endedAt))));
  const n = new Date(now);
  let cursor = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  if (!days.has(dayKey(cursor))) cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  let count = 0;
  while (days.has(dayKey(cursor))) {
    count += 1;
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
  }
  return count;
}

/** "오후 7:12". toLocale 계열은 환경마다 달라서 쓰지 않는다. */
export function clockText(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h < 12 ? '오전' : '오후'} ${h12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 걸린 시간: 분 반올림, 최소 1분. 1시간 이상이면 "1시간 5분". */
export function durationText(startedAt: number, endedAt: number): string {
  const min = Math.max(1, Math.round((endedAt - startedAt) / 60000));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

/** 월 묶음 제목: "12월", 올해가 아니면 "2025년 12월". */
export function monthTitle(ms: number, now: number): string {
  const d = new Date(ms);
  const m = `${d.getMonth() + 1}월`;
  return d.getFullYear() === new Date(now).getFullYear() ? m : `${d.getFullYear()}년 ${m}`;
}

/** `now`가 든 주의 [월요일 0시, 다음 월요일 0시) 로컬 시각 */
export function weekRange(now: number): [number, number] {
  const n = new Date(now);
  const back = (n.getDay() + 6) % 7; // 월 0 … 일 6
  const start = new Date(n.getFullYear(), n.getMonth(), n.getDate() - back);
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  return [start.getTime(), end.getTime()];
}

/** `now`가 든 달의 [1일 0시, 다음 달 1일 0시) 로컬 시각 */
export function monthRange(now: number): [number, number] {
  const n = new Date(now);
  return [new Date(n.getFullYear(), n.getMonth(), 1).getTime(), new Date(n.getFullYear(), n.getMonth() + 1, 1).getTime()];
}

/** 운동한 해마다 든 무게(무게×횟수) 합. 최근 해부터. 해는 세션 startedAt의 로컬 연도 */
export function yearlyVolumes(sessions: WorkoutSession[]): { year: number; kg: number }[] {
  const years = [...new Set(sessions.map((s) => new Date(s.startedAt).getFullYear()))].sort((a, b) => b - a);
  return years.map((year) => ({ year, kg: weeklyVolumeKg(sessions, new Date(year, 0, 1).getTime(), new Date(year + 1, 0, 1).getTime()) }));
}

/** kg 숫자: 소수 한 자리까지(반올림), 정수부 천 단위 쉼표. toLocale 계열은 환경마다 달라서 쓰지 않는다. */
export function kgText(v: number): string {
  const [int, frac] = String(Math.round(v * 10) / 10).split('.');
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
}
