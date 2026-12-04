import { describe, expect, it } from 'vitest';
import type { WorkoutSession } from '@wom/core';
import { clockText, durationText, kgText, monthCount, monthTitle, streakDays, weekRange } from '../src/domain/historyStats';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const mk = (endedAt: number, completed = true): WorkoutSession => ({
  id: String(endedAt), routineId: 'r', routineName: 'n', startedAt: endedAt - 1000, endedAt, completed, sets: [],
});

describe('streakDays', () => {
  const now = at(2026, 12, 3, 20);
  it('오늘·어제·그제 운동하면 3, 같은 날 두 번은 하루로 센다', () => {
    const s = [mk(at(2026, 12, 3, 8)), mk(at(2026, 12, 3, 19)), mk(at(2026, 12, 2)), mk(at(2026, 12, 1))];
    expect(streakDays(s, now)).toBe(3);
  });
  it('오늘은 안 하고 어제까지 이틀 했으면 2', () => {
    expect(streakDays([mk(at(2026, 12, 2)), mk(at(2026, 12, 1))], now)).toBe(2);
  });
  it('그제가 마지막이면 0', () => {
    expect(streakDays([mk(at(2026, 12, 1))], now)).toBe(0);
  });
  it('미완료도 센다', () => {
    expect(streakDays([mk(at(2026, 12, 3), false), mk(at(2026, 12, 2), false)], now)).toBe(2);
  });
  it('23:59와 다음 날 00:01은 서로 다른 날', () => {
    const n = at(2026, 12, 3, 0, 30);
    expect(streakDays([mk(at(2026, 12, 2, 23, 59)), mk(at(2026, 12, 3, 0, 1))], n)).toBe(2);
  });
  it('달이 바뀌어도 이어진다', () => {
    expect(streakDays([mk(at(2026, 12, 1)), mk(at(2026, 11, 30))], at(2026, 12, 1, 20))).toBe(2);
  });
});

describe('monthCount', () => {
  it('endedAt이 같은 달인 세션만 센다', () => {
    const s = [mk(at(2026, 12, 1, 0, 5)), mk(at(2026, 12, 31, 23, 50)), mk(at(2026, 11, 30, 23, 59)), mk(at(2025, 12, 3))];
    expect(monthCount(s, at(2026, 12, 15))).toBe(2);
  });
  it('기록 0개면 monthCount 0, streakDays 0', () => {
    expect(monthCount([], Date.now())).toBe(0);
    expect(streakDays([], Date.now())).toBe(0);
  });
});

describe('표기', () => {
  it('시각', () => {
    expect(clockText(at(2026, 12, 3, 19, 12))).toBe('오후 7:12');
    expect(clockText(at(2026, 12, 3, 0, 5))).toBe('오전 12:05');
    expect(clockText(at(2026, 12, 3, 12, 0))).toBe('오후 12:00');
    expect(clockText(at(2026, 12, 3, 9, 30))).toBe('오전 9:30');
  });
  it('걸린 시간: 분 반올림, 최소 1분, 1시간 이상은 시간+분', () => {
    expect(durationText(0, 18 * 60000)).toBe('18분');
    expect(durationText(0, 1000)).toBe('1분');
    expect(durationText(0, 89 * 1000)).toBe('1분');
    expect(durationText(0, 65 * 60000)).toBe('1시간 5분');
    expect(durationText(0, 120 * 60000)).toBe('2시간');
  });
  it('월 제목', () => {
    const now = at(2026, 12, 3);
    expect(monthTitle(at(2026, 12, 1), now)).toBe('12월');
    expect(monthTitle(at(2025, 12, 1), now)).toBe('2025년 12월');
  });
});

describe('weekRange', () => {
  it('이번 주 월요일 0시부터 다음 월요일 0시까지(로컬 시각)', () => {
    // 2026-12-03은 목요일
    expect(weekRange(at(2026, 12, 3, 20))).toEqual([at(2026, 11, 30, 0), at(2026, 12, 7, 0)]);
  });
  it('일요일 밤은 그 주(앞 월요일)에 들어가고, 월요일 0시는 새 주다', () => {
    expect(weekRange(at(2026, 12, 6, 23, 59))).toEqual([at(2026, 11, 30, 0), at(2026, 12, 7, 0)]);
    expect(weekRange(at(2026, 12, 7, 0))).toEqual([at(2026, 12, 7, 0), at(2026, 12, 14, 0)]);
  });
});

describe('kgText', () => {
  it('천 단위 쉼표, 소수는 한 자리까지', () => {
    expect(kgText(0)).toBe('0');
    expect(kgText(1240)).toBe('1,240');
    expect(kgText(1234567.5)).toBe('1,234,567.5');
    expect(kgText(42.25)).toBe('42.3');
  });
});
