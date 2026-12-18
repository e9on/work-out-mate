import type { CoachFacts } from './types';

/** 겹침 판단 열쇠: 날짜를 뺀 오늘·지난번 기록. 같으면 같은 입력으로 본다(날짜만 다른 입력은 겹친다). */
export function factsKey(f: CoachFacts): string {
  const noDate = (r: Record<string, string> | null) => {
    if (!r) return null;
    const { 날짜: _d, ...rest } = r;
    return rest;
  };
  return JSON.stringify([f.운동, noDate(f.오늘), noDate(f.지난번)]);
}
