import { describe, expect, it } from 'vitest';
import type { Routine, RoutineExercise } from '@wom/core';
import { changeEquipment, changeExercise, isHold, moveRow, newRow, num, rowsToExercises, setRowWeight, showsWeight, stepRowWeight, toRows, weightLabel, withSets, type Row } from '../src/domain/routineRows';

const row = (over: Partial<Row> = {}): Row => ({ exercise: 'squat', equipment: 'barbell', variant: 'standard', sets: '3', value: '10', restSec: '60', weights: ['', '', ''], ...over });
const routine = (exercises: Routine['exercises']): Routine => ({ id: 'r', name: 'n', order: 0, createdAt: 1, updatedAt: 1, exercises });

describe('routineRows', () => {
  it('num: 빈칸은 NaN, 그 밖은 Number', () => {
    expect(num('')).toBeNaN();
    expect(num('  ')).toBeNaN();
    expect(num('12')).toBe(12);
    expect(num('7.5')).toBe(7.5);
  });

  it('newRow: 기본 도구·방식, 반복형은 10·매달리기는 30초', () => {
    expect(newRow('squat')).toEqual({ exercise: 'squat', equipment: 'barbell', variant: 'standard', sets: '3', value: '10', restSec: '60', weights: ['', '', ''] });
    expect(isHold('plank')).toBe(true);
    expect(newRow('plank').value).toBe('30');
    // 덤벨 컬은 번갈아로 시작한다
    expect(newRow('dumbbellCurl')).toMatchObject({ equipment: 'dumbbell', variant: 'alternating' });
    expect(changeExercise(newRow('squat'), 'dumbbellCurl').variant).toBe('alternating');
    expect(changeEquipment(newRow('dumbbellCurl'), 'barbell').variant).toBe('standard');
    expect(newRow('plank').equipment).toBe('bodyweight');
  });

  it('toRows: 없으면 빈 목록, 있으면 문자열 칸으로', () => {
    expect(toRows(undefined)).toEqual([]);
    const rows = toRows(routine([{ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 60, equipment: 'barbell' }]));
    expect(rows).toEqual([{ exercise: 'squat', equipment: 'barbell', variant: 'standard', sets: '3', value: '10', restSec: '60', weights: ['60', '60', '60'] }]);
  });

  it('toRows: 도구 칸 없는 옛 루틴이 맨몸으로 해석되고 무게가 있으면 legacyWeight', () => {
    const rows = toRows(routine([{ exercise: 'lunge', sets: 2, target: { kind: 'reps', reps: 8 }, restSec: 30, weightKg: 20 }]));
    expect(rows[0]).toMatchObject({ exercise: 'lunge', equipment: 'bodyweight', weights: ['20', '20'], legacyWeight: true });
    expect(showsWeight(rows[0]!)).toBe(true);
  });

  it('showsWeight·weightLabel', () => {
    expect(showsWeight(row())).toBe(true);
    expect(showsWeight(row({ equipment: 'bodyweight' }))).toBe(false);
    expect(showsWeight(row({ exercise: 'plank', equipment: 'bodyweight' }))).toBe(false);
    expect(weightLabel(row())).toBe('무게(kg)');
  });

  it('changeExercise: 기본 도구로 돌아가고 기본이 맨몸이면 무게를 지우며 legacyWeight를 내린다', () => {
    const next = changeExercise(row({ weights: ['50', '50', '50'], legacyWeight: true }), 'lunge');
    expect(next).toEqual({ exercise: 'lunge', equipment: 'bodyweight', variant: 'standard', sets: '3', value: '10', restSec: '60', weights: ['', '', ''], legacyWeight: false });
  });

  it('changeExercise: 맨몸 하나뿐인 운동(푸시업)은 더한 무게로 보고 무게를 남긴다', () => {
    expect(changeExercise(row({ weights: ['50', '50', '50'] }), 'pushup')).toMatchObject({ equipment: 'bodyweight', weights: ['50', '50', '50'], legacyWeight: false });
  });

  it('changeExercise: 반복형 ↔ 매달리기로 바뀌면 목표 값을 기본값으로, 같은 종류면 그대로', () => {
    expect(changeExercise(row({ value: '12' }), 'plank').value).toBe('30');
    expect(changeExercise(row({ exercise: 'plank', equipment: 'bodyweight', value: '45' }), 'squat').value).toBe('10');
    expect(changeExercise(row({ value: '12' }), 'deadlift').value).toBe('12');
  });

  it('changeEquipment: 같은 도구면 그대로(같은 객체), 바꾸면 무게를 지우고 legacyWeight를 내린다', () => {
    const r = row({ weights: ['60', '60', '60'] });
    expect(changeEquipment(r, 'barbell')).toBe(r);
    expect(changeEquipment(r, 'bodyweight')).toMatchObject({ equipment: 'bodyweight', weights: ['', '', ''], legacyWeight: false });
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
      row({ weights: ['60', '60', '60'] }),
      row({ exercise: 'squat', equipment: 'barbell', weights: ['0', '0', '0'] }),
      row({ exercise: 'plank', equipment: 'bodyweight', value: '45', weights: ['9', '9', '9'] }),
      row({ exercise: 'pullup', equipment: 'bodyweight', variant: 'chinup', weights: ['', '', ''] }),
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

  const sq = (over: Partial<RoutineExercise> = {}) => ({ sets: 4, target: { kind: 'reps', reps: 10 }, restSec: 60, exercise: 'squat', equipment: 'barbell', ...over }) as Routine['exercises'][number];

  it('옛 루틴은 세트 수만큼 같은 무게 칸이다', () => {
    expect(toRows(routine([{ exercise: 'squat', sets: 3, target: { kind: 'reps', reps: 10 }, restSec: 60, weightKg: 23, equipment: 'barbell' }]))[0]!.weights).toEqual(['23', '23', '23']);
  });

  it('목록이 있는 루틴은 그 값으로 칸을 채운다', () => {
    expect(toRows(routine([{ ...sq(), weightKg: 23, setWeightsKg: [23, 33, 33, 23] }]))[0]!.weights).toEqual(['23', '33', '33', '23']);
  });

  it('모두 같으면 weightKg만 저장한다', () => {
    const e = rowsToExercises([row({ sets: '2', weights: ['33', '33'] })])[0]!;
    expect(e.weightKg).toBe(33);
    expect(e).not.toHaveProperty('setWeightsKg');
  });

  it('다르면 목록과 첫 세트 weightKg를 저장한다', () => {
    const e = rowsToExercises([row({ sets: '4', weights: ['23', '33', '33', '23'] })])[0]!;
    expect(e).toMatchObject({ weightKg: 23, setWeightsKg: [23, 33, 33, 23] });
  });

  it('빈칸·0 칸은 목록에서 0이다', () => {
    const e = rowsToExercises([row({ sets: '2', weights: ['', '20'] })])[0]!;
    expect(e.setWeightsKg).toEqual([0, 20]);
    expect(e).not.toHaveProperty('weightKg');
  });

  it('숫자가 아닌 칸은 NaN으로 넘겨 검사에서 걸린다', () => {
    expect(rowsToExercises([row({ weights: ['abc', 'abc', 'abc'] })])[0]!.weightKg).toBeNaN();
  });

  it('세트를 줄였다 늘리면 마지막 무게로 채운다', () => {
    const r = row({ sets: '4', weights: ['23', '33', '33', '23'] });
    const two = withSets(r, '2');
    expect(two.weights).toEqual(['23', '33']);
    expect(withSets(two, '4').weights).toEqual(['23', '33', '33', '33']);
    expect(withSets(r, '').weights).toEqual(r.weights);
    expect(withSets(r, '11').weights).toEqual(r.weights);
  });

  it('도구를 바꾸면 세트 무게를 모두 지운다', () => {
    expect(changeEquipment(row({ weights: ['60', '70', '80'] }), 'dumbbell').weights).toEqual(['', '', '']);
  });

  it('stepRowWeight는 빈칸을 0으로 보고 0~500 안에서 5씩 바꾼다', () => {
    expect(stepRowWeight(row({ weights: ['', '', ''] }), 0, 1).weights[0]).toBe('5');
    expect(stepRowWeight(row({ weights: ['0', '', ''] }), 0, -1).weights[0]).toBe('0');
    expect(stepRowWeight(row({ weights: ['497', '', ''] }), 0, 1).weights[0]).toBe('500');
    expect(stepRowWeight(row({ weights: ['10', '10', '10'] }), 1, 1).weights).toEqual(['10', '15', '15']);
  });

  it('setRowWeight: 같거나 빈 뒤 칸을 함께 바꾸고 다른 값에서 멈추며 앞 칸은 두지 않는다', () => {
    const w = (ws: string[], i: number, v: string) => setRowWeight(row({ sets: String(ws.length), weights: ws }), i, v).weights;
    expect(w(['', '', ''], 0, '60')).toEqual(['60', '60', '60']);
    expect(w(['23', '23', '23', '23'], 1, '28')).toEqual(['23', '28', '28', '28']);
    expect(w(['23', '33', '33', '23'], 1, '38')).toEqual(['23', '38', '38', '23']);
    expect(w(['60', '60', '60'], 2, '55')).toEqual(['60', '60', '55']);
  });

  it('stepRowWeight도 같은 규칙을 따른다', () => {
    expect(stepRowWeight(row({ weights: ['23', '23', '23', '23'] }), 1, 1).weights).toEqual(['23', '28', '28', '28']);
    expect(stepRowWeight(row({ weights: ['60', '60', '60'] }), 2, -1).weights).toEqual(['60', '60', '55']);
  });
});
