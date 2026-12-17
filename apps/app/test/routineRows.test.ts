import { describe, expect, it } from 'vitest';
import type { Routine } from '@wom/core';
import { changeEquipment, changeExercise, isHold, moveRow, newRow, num, rowsToExercises, showsWeight, toRows, weightLabel, type Row } from '../src/domain/routineRows';

const row = (over: Partial<Row> = {}): Row => ({ exercise: 'squat', equipment: 'barbell', variant: 'standard', sets: '3', value: '10', restSec: '60', weight: '', ...over });
const routine = (exercises: Routine['exercises']): Routine => ({ id: 'r', name: 'n', order: 0, createdAt: 1, updatedAt: 1, exercises });

describe('routineRows', () => {
  it('num: 빈칸은 NaN, 그 밖은 Number', () => {
    expect(num('')).toBeNaN();
    expect(num('  ')).toBeNaN();
    expect(num('12')).toBe(12);
    expect(num('7.5')).toBe(7.5);
  });

  it('newRow: 기본 도구·방식, 반복형은 10·매달리기는 30초', () => {
    expect(newRow('squat')).toEqual({ exercise: 'squat', equipment: 'barbell', variant: 'standard', sets: '3', value: '10', restSec: '60', weight: '' });
    expect(isHold('plank')).toBe(true);
    expect(newRow('plank').value).toBe('30');
    expect(newRow('plank').equipment).toBe('bodyweight');
  });

  it('toRows: 없으면 빈 목록, 있으면 문자열 칸으로', () => {
    expect(toRows(undefined)).toEqual([]);
    const rows = toRows(routine([{ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 60, equipment: 'barbell' }]));
    expect(rows).toEqual([{ exercise: 'squat', equipment: 'barbell', variant: 'standard', sets: '3', value: '10', restSec: '60', weight: '60' }]);
  });

  it('toRows: 도구 칸 없는 옛 루틴이 맨몸으로 해석되고 무게가 있으면 legacyWeight', () => {
    const rows = toRows(routine([{ exercise: 'lunge', sets: 2, target: { kind: 'reps', reps: 8 }, restSec: 30, weightKg: 20 }]));
    expect(rows[0]).toMatchObject({ exercise: 'lunge', equipment: 'bodyweight', weight: '20', legacyWeight: true });
    expect(showsWeight(rows[0]!)).toBe(true);
  });

  it('showsWeight·weightLabel', () => {
    expect(showsWeight(row())).toBe(true);
    expect(showsWeight(row({ equipment: 'bodyweight' }))).toBe(false);
    expect(showsWeight(row({ exercise: 'plank', equipment: 'bodyweight' }))).toBe(false);
    expect(weightLabel(row())).toBe('무게(kg)');
  });

  it('changeExercise: 기본 도구로 돌아가고 기본이 맨몸이면 무게를 지우며 legacyWeight를 내린다', () => {
    const next = changeExercise(row({ weight: '50', legacyWeight: true }), 'lunge');
    expect(next).toEqual({ exercise: 'lunge', equipment: 'bodyweight', variant: 'standard', sets: '3', value: '10', restSec: '60', weight: '', legacyWeight: false });
  });

  it('changeExercise: 맨몸 하나뿐인 운동(푸시업)은 더한 무게로 보고 무게를 남긴다', () => {
    expect(changeExercise(row({ weight: '50' }), 'pushup')).toMatchObject({ equipment: 'bodyweight', weight: '50', legacyWeight: false });
  });

  it('changeExercise: 반복형 ↔ 매달리기로 바뀌면 목표 값을 기본값으로, 같은 종류면 그대로', () => {
    expect(changeExercise(row({ value: '12' }), 'plank').value).toBe('30');
    expect(changeExercise(row({ exercise: 'plank', equipment: 'bodyweight', value: '45' }), 'squat').value).toBe('10');
    expect(changeExercise(row({ value: '12' }), 'deadlift').value).toBe('12');
  });

  it('changeEquipment: 같은 도구면 그대로(같은 객체), 바꾸면 무게를 지우고 legacyWeight를 내린다', () => {
    const r = row({ weight: '60' });
    expect(changeEquipment(r, 'barbell')).toBe(r);
    expect(changeEquipment(r, 'bodyweight')).toMatchObject({ equipment: 'bodyweight', weight: '', legacyWeight: false });
  });

  it('moveRow: 끝을 넘으면 그대로(같은 배열), 아니면 자리를 바꾼다', () => {
    const a = row({ exercise: 'squat' });
    const b = row({ exercise: 'pushup' });
    const rs = [a, b];
    expect(moveRow(rs, 0, -1)).toBe(rs);
    expect(moveRow(rs, 1, 1)).toBe(rs);
    expect(moveRow(rs, 0, 1)).toEqual([b, a]);
    expect(rs).toEqual([a, b]);
  });

  it('rowsToExercises: 반복형·버티기, 무게 0·빈칸은 저장 안 함, 도구는 늘 저장, 기본 아닌 방식만 저장', () => {
    const out = rowsToExercises([
      row({ weight: '60' }),
      row({ exercise: 'squat', equipment: 'barbell', weight: '0' }),
      row({ exercise: 'plank', equipment: 'bodyweight', value: '45', weight: '9' }),
      row({ exercise: 'pullup', equipment: 'bodyweight', variant: 'chinup', weight: '' }),
    ]);
    expect(out[0]).toEqual({ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 60, equipment: 'barbell' });
    expect(out[1]).toEqual({ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, equipment: 'barbell' });
    expect(out[2]).toEqual({ exercise: 'plank', sets: 3, target: { kind: 'seconds', seconds: 45 }, restSec: 60, equipment: 'bodyweight' });
    expect(out[3]).toMatchObject({ exercise: 'pullup', equipment: 'bodyweight', variant: 'chinup' });
  });

  it('rowsToExercises: 빈칸은 NaN으로 넘겨 검증에서 걸리게 한다', () => {
    const out = rowsToExercises([row({ sets: '' })]);
    expect(out[0]!.sets).toBeNaN();
  });
});
