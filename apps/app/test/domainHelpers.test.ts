import { describe, expect, it } from 'vitest';
import type { MediaStore } from '../src/ports/mediaStore';
import { parseSetKey, sessionIdOfKey, setKey } from '../src/form/types';
import { deleteVideosOf } from '../src/form/deleteVideos';
import { clockText, dateText, formatDateTime, pad2 } from '../src/domain/dateText';
import { showsWeightField } from '../src/domain/weightField';
import { setEquipment, setVariant } from '../src/form/setEquipment';
import { isUnilateralItem, itemEquipment, itemVariant } from '../src/domain/format';

describe('세트 키', () => {
  it('parseSetKey·sessionIdOfKey·setKey 왕복', () => {
    expect(parseSetKey('s1/2/3')).toEqual([2, 3]);
    expect(sessionIdOfKey('s1/2/3')).toBe('s1');
    expect(setKey('s1', 2, 3)).toBe('s1/2/3');
    expect(parseSetKey(setKey('abc', 0, 7))).toEqual([0, 7]);
    expect(sessionIdOfKey(setKey('abc', 0, 7))).toBe('abc');
  });
});

describe('날짜 서식', () => {
  const t = new Date(2026, 11, 3, 19, 5).getTime(); // 2026-12-03 19:05 (목)
  it('pad2', () => {
    expect(pad2(3)).toBe('03');
    expect(pad2(12)).toBe('12');
  });
  it('formatDateTime·clockText·dateText', () => {
    expect(formatDateTime(t)).toBe('2026. 12. 3. 19:05');
    expect(clockText(t)).toBe('오후 7:05');
    expect(dateText(new Date(t))).toBe('12월 3일 목요일');
  });
});

describe('showsWeightField', () => {
  it('매달리기는 없다', () => {
    expect(showsWeightField({ hold: true, exercise: 'pullup', equipment: 'bodyweight', keepsLegacy: false })).toBe(false);
  });
  it('도구를 고를 수 있는 운동에서 맨몸을 고르면 없고, 옛 값이면 있다', () => {
    expect(showsWeightField({ hold: false, exercise: 'squat', equipment: 'bodyweight', keepsLegacy: false })).toBe(false);
    expect(showsWeightField({ hold: false, exercise: 'squat', equipment: 'bodyweight', keepsLegacy: true })).toBe(true);
    expect(showsWeightField({ hold: false, exercise: 'squat', equipment: 'barbell', keepsLegacy: false })).toBe(true);
  });
  it('맨몸 하나뿐인 운동은 있다', () => {
    expect(showsWeightField({ hold: false, exercise: 'pushup', equipment: 'bodyweight', keepsLegacy: false })).toBe(true);
  });
});

describe('setEquipment·setVariant 둘째 인자', () => {
  const log = { exercise: 'squat', weightKg: 60 } as never;
  it('판정한 운동이 기록과 다르면 undefined, 같거나 없으면 해석', () => {
    expect(setEquipment(undefined)).toBeUndefined();
    expect(setEquipment(log, 'pushup')).toBeUndefined();
    expect(setVariant(log, 'pushup')).toBeUndefined();
    expect(setEquipment(log, 'squat')).toBe(setEquipment(log));
    expect(setEquipment(log)).toBe('barbell');
  });
});

describe('도구·방식 해석(itemEquipment·itemVariant·setEquipment·setVariant)', () => {
  it('옛 스쿼트 기록: 무게 60이면 barbell, 무게가 없으면 bodyweight', () => {
    expect(itemEquipment({ exercise: 'squat', weightKg: 60 })).toBe('barbell');
    expect(itemEquipment({ exercise: 'squat' })).toBe('bodyweight');
    expect(setEquipment({ exercise: 'squat', weightKg: 60 })).toBe('barbell');
    expect(setEquipment({ exercise: 'squat' })).toBe('bodyweight');
  });
  it('알 수 없는 방식 값은 기본 방식', () => {
    expect(itemVariant({ exercise: 'pushup', variant: 'nope' as never })).toBe('standard');
    expect(setVariant({ exercise: 'pushup', variant: 'nope' as never })).toBe('standard');
  });
  it('번갈아 컬은 한쪽 운동이 아니다', () => {
    expect(isUnilateralItem({ exercise: 'dumbbellCurl', equipment: 'dumbbell', variant: 'alternating' })).toBe(false);
    expect(isUnilateralItem({ exercise: 'dumbbellCurl', equipment: 'dumbbell' })).toBe(true);
  });
});

describe('deleteVideosOf', () => {
  it('키마다 영상 → 클립 순서로 지운다', async () => {
    const calls: string[] = [];
    const store = {
      deleteVideo: async (k: string) => void calls.push(`v:${k}`),
      deleteClipsOfSet: async (k: string) => void calls.push(`c:${k}`),
    } as unknown as MediaStore;
    await deleteVideosOf(store, ['a/0/0', 'a/0/1']);
    expect(calls).toEqual(['v:a/0/0', 'c:a/0/0', 'v:a/0/1', 'c:a/0/1']);
  });
});
