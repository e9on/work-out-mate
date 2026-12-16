import { beforeAll, describe, expect, it } from 'vitest';
import { resolveVariant, variantsOf, type Variant } from '../src/exercises/variant';
import { inV2CoachScope, exerciseLabel } from '../src/exercises/equipment';
import { exerciseDefFor } from '../src/exercises/definitions';
import { replay } from '../src/exercises/runner';
import { SetRunner } from '../src/session/setRunner';
import { RoutineRunner } from '../src/session/routineRunner';
import type { RoutineExercise } from '../src/session/model';
import { __resetSpecsForTest, specFor } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { computeRepItems, judgeSet } from '../src/form/engine';
import type { KpFrame } from '../src/form/halpe';
import type { PoseFrame } from '../src/types';
import type { RepTiming } from '../src/session/model';
import { bothFrames, type Body, type V } from './helpers/sideBody';

const rad = (d: number) => (d * Math.PI) / 180;
const rot = (a: V, deg: number): V => {
  const r = rad(deg);
  return [a[0] * Math.cos(r) - a[1] * Math.sin(r), a[0] * Math.sin(r) + a[1] * Math.cos(r)];
};
const along = (p: V, d: V, k: number): V => [p[0] + d[0] * k, p[1] + d[1] * k];

/**
 * 측면(앞 = +x)에서 본 기운 푸시업 몸. 발목 (0, 1.9)에서 몸이 수평 위로 tilt도 기울어 곧게 뻗고,
 * 위팔은 몸에 수직인 아래쪽에서 시작해 팔꿈치 각도 elbow로 손목을 놓는다.
 */
function inclineBody(tilt: number, elbow: number): Body {
  const ankle: V = [0, 1.9];
  const dir: V = [Math.cos(rad(tilt)), -Math.sin(rad(tilt))];
  const shoulder = along(ankle, dir, 1.4);
  const down = rot(dir, 90);
  const upper = rot(down, (180 - elbow) / 2);
  const elbowP = along(shoulder, upper, 0.3);
  const wrist = along(elbowP, rot(upper, -(180 - elbow)), 0.27);
  return { ankle, knee: along(ankle, dir, 0.45), hip: along(ankle, dir, 0.9), shoulder, elbow: elbowP, wrist };
}

/** 준비 자세 1초(팔꿈치 170) 뒤, 반복마다 170 → 85 → 170을 2초에 걸쳐 n번. 33ms 간격 */
function elbowSeries(n: number): { t: number; e: number }[] {
  const out: { t: number; e: number }[] = [];
  let t = 0;
  for (let i = 0; i < 30; i++, t += 33) out.push({ t, e: 170 });
  for (let r = 0; r < n; r++) {
    for (let i = 0; i < 60; i++, t += 33) out.push({ t, e: 170 - 85 * Math.sin((Math.PI * i) / 60) });
  }
  for (let i = 0; i < 30; i++, t += 33) out.push({ t, e: 170 });
  return out;
}

const poseFrames = (tilt: number, n: number): PoseFrame[] =>
  elbowSeries(n).map(({ t, e }) => bothFrames(t, inclineBody(tilt, e)).pf);

describe('방식 모델', () => {
  it('방식 목록과 해석', () => {
    expect(variantsOf('pushup')).toEqual(['standard', 'incline']);
    expect(variantsOf('pullup')).toEqual(['overhand', 'chinup']);
    expect(variantsOf('preacherCurl')).toEqual(['standard']);
    expect(resolveVariant('pushup', undefined)).toBe('standard');
    expect(resolveVariant('pushup', 'incline')).toBe('incline');
    expect(resolveVariant('pullup', undefined)).toBe('overhand');
    expect(resolveVariant('pullup', 'wide')).toBe('overhand');
    expect(resolveVariant('squat', 'incline')).toBe('standard');
  });

  it('이름: 기본 방식이거나 없으면 지금과 같다', () => {
    expect(exerciseLabel('pushup', 'bodyweight', 'incline')).toBe('인클라인 푸시업');
    expect(exerciseLabel('pushup', 'bodyweight', 'standard')).toBe('푸시업');
    // 번갈아는 덤벨 전용이라 도구가 바벨이면 저장돼 있어도 이름에 쓰지 않는다
    expect(exerciseLabel('dumbbellCurl', 'barbell', 'alternating')).toBe('바벨 컬');
    expect(exerciseLabel('dumbbellCurl', 'dumbbell', 'alternating')).toBe('얼터네이트 덤벨 컬');
    expect(exerciseLabel('pushup', 'bodyweight')).toBe('푸시업');
    expect(exerciseLabel('pullup', 'bodyweight', 'chinup')).toBe('친업');
    expect(exerciseLabel('pullup', 'bodyweight', 'overhand')).toBe('턱걸이');
    expect(exerciseLabel('pullup', 'bodyweight')).toBe('턱걸이');
    expect(exerciseLabel('squat', 'dumbbell', 'standard')).toBe('고블릿 스쿼트');
  });

  it('계획 2 학습 범위: 기본 아닌 방식은 밖', () => {
    expect(inV2CoachScope('pushup', 'bodyweight', 'incline')).toBe(false);
    expect(inV2CoachScope('pushup', 'bodyweight', 'standard')).toBe(true);
    expect(inV2CoachScope('pushup', 'bodyweight')).toBe(true);
    expect(inV2CoachScope('pullup', 'bodyweight', 'chinup')).toBe(false);
    expect(inV2CoachScope('pullup', 'bodyweight', 'overhand')).toBe(true);
  });
});

describe('방식별 판정 설정', () => {
  beforeAll(() => {
    __resetSpecsForTest();
    registerBuiltinSpecs();
  });

  it('인클라인 푸시업은 바닥 기준 항목을 빼고 depth를 안내·임시로 낮춘다', () => {
    const s = specFor('pushup', undefined, 'incline')!;
    expect(s.checks.some((c) => c.id === 'chestFloor')).toBe(false);
    expect(s.checks.map((c) => c.id)).toEqual(['depth', 'lockout', 'bodyLine', 'descent', 'fatigue']);
    expect(s.views[0]!.checks).toEqual(['depth', 'lockout', 'bodyLine', 'descent', 'fatigue']);
    const depth = s.checks.find((c) => c.id === 'depth')!;
    expect(depth.tier).toBe('guide');
    expect(depth.source).toBe('provisional');
    expect(s.checks.some((c) => c.tier === 'judge')).toBe(false);
  });

  it('기본 푸시업과 등록 원본은 그대로', () => {
    const base = specFor('pushup')!;
    expect(base.checks.some((c) => c.id === 'chestFloor')).toBe(true);
    expect(base.checks.find((c) => c.id === 'depth')!.tier).toBe('judge');
    expect(specFor('pushup', 'bodyweight', 'standard')).toEqual(base);
    specFor('pushup', 'bodyweight', 'incline');
    expect(specFor('pushup')!.checks.find((c) => c.id === 'depth')!.source).toBe('paper');
  });

  it('친업은 판정이 같다', () => {
    expect(specFor('pullup', 'bodyweight', 'chinup')).toEqual(specFor('pullup', 'bodyweight'));
  });

  it('인클라인 푸시업 바른 반복은 judge 항목에 걸리지 않는다', () => {
    const spec = specFor('pushup', 'bodyweight', 'incline')!;
    const ser = elbowSeries(3);
    const frames: KpFrame[] = ser.map(({ t, e }) => bothFrames(t, inclineBody(40, e)).kf);
    const reps: RepTiming[] = [0, 1, 2].map((r) => {
      const startT = ser[30 + r * 60]!.t;
      return { index: r + 1, startT, bottomT: ser[30 + r * 60 + 30]!.t, endT: ser[30 + r * 60 + 59]!.t };
    });
    const items = computeRepItems(spec, 'side', frames, reps);
    const j = judgeSet(spec, 'side', items, frames, reps);
    expect(items[0]!.values.depth).toBeCloseTo(85, 0);
    expect(items[0]!.values.bodyLine).toBeCloseTo(0, 0);
    const hit = j.checks.filter((c) => c.hitIndexes.length > 0).map((c) => c.id);
    expect(j.checks.filter((c) => c.tier === 'judge')).toEqual([]);
    expect(hit).toEqual([]);
  });
});

describe('방식별 반복 세기', () => {
  it('인클라인 푸시업은 몸통이 기운 준비 자세에서 반복을 센다', () => {
    const frames = poseFrames(42, 5);
    const incline = exerciseDefFor('pushup', 'incline');
    const base = exerciseDefFor('pushup');
    if (incline.kind !== 'reps' || incline.mode !== 'adaptive') throw new Error('adaptive가 아님');
    if (base.kind !== 'reps' || base.mode !== 'adaptive') throw new Error('adaptive가 아님');
    expect(incline.ready(frames[0]!)).toBe(true);
    expect(base.ready(frames[0]!)).toBe(false);

    const r = replay('pushup', frames, 'incline');
    expect(r.count).toBe(5);
    const b = replay('pushup', frames);
    expect(b.kind === 'reps' && b.baseline).toBe(null);
    expect(b.count).toBe(0);
  });

  it('인클라인도 똑바로 선 자세는 준비 자세가 아니다', () => {
    const incline = exerciseDefFor('pushup', 'incline');
    if (incline.kind !== 'reps' || incline.mode !== 'adaptive') throw new Error('adaptive가 아님');
    expect(incline.ready(bothFrames(0, inclineBody(88, 170)).pf)).toBe(false);
  });

  it('방식 덮어쓰기가 없는 운동·방식은 원래 정의 그대로', () => {
    expect(exerciseDefFor('pushup')).toBe(exerciseDefFor('pushup', 'standard'));
    expect(exerciseDefFor('pullup', 'chinup')).toBe(exerciseDefFor('pullup'));
  });

  it('SetRunner는 설정의 방식으로 센다', () => {
    const frames = poseFrames(42, 5);
    const run = (variant?: Variant) => {
      const sr = new SetRunner({ exercise: 'pushup', target: { kind: 'reps', reps: 20 }, countdownMs: 0, ...(variant ? { variant } : {}) });
      let reps = 0;
      for (const f of frames) for (const ev of sr.push(f)) if (ev.type === 'rep') reps = ev.count;
      return reps;
    };
    expect(run('incline')).toBe(5);
    expect(run()).toBe(0);
  });
});

describe('루틴의 방식', () => {
  it('루틴 운동의 variant로 세트를 센다(인클라인 준비 자세)', () => {
    const frames = poseFrames(42, 5);
    const run = (variant?: RoutineExercise['variant']) => {
      const ex: RoutineExercise = { exercise: 'pushup', sets: 1, target: { kind: 'reps', reps: 20 }, restSec: 0, ...(variant ? { variant } : {}) };
      const rr = new RoutineRunner({ id: 'r', name: 'r', order: 0, createdAt: 0, updatedAt: 0, exercises: [ex] }, { startT: 0, sessionId: 's', set: { countdownMs: 0 } });
      let reps = 0;
      for (const f of frames) for (const ev of rr.push(f)) if (ev.type === 'set' && ev.event.type === 'rep') reps = ev.event.count;
      return reps;
    };
    expect(run('incline')).toBe(5);
    expect(run()).toBe(0);
  });
  it('덤벨 컬·해머 컬은 기본과 번갈아 방식을 가진다', () => {
    expect(variantsOf('dumbbellCurl')).toEqual(['standard', 'alternating']);
    expect(variantsOf('hammerCurl')).toEqual(['standard', 'alternating']);
    expect(variantsOf('preacherCurl')).toEqual(['standard']);
    expect(resolveVariant('dumbbellCurl', undefined)).toBe('standard');
    expect(resolveVariant('preacherCurl', 'alternating')).toBe('standard');
    expect(variantsOf('dumbbellCurl', 'barbell')).toEqual(['standard']);
    expect(variantsOf('dumbbellCurl', 'dumbbell')).toEqual(['standard', 'alternating']);
    expect(resolveVariant('dumbbellCurl', 'alternating', 'barbell')).toBe('standard');
  });
  it('번갈아 방식 이름', () => {
    expect(exerciseLabel('dumbbellCurl', 'dumbbell', 'alternating')).toBe('얼터네이트 덤벨 컬');
    expect(exerciseLabel('hammerCurl', 'dumbbell', 'alternating')).toBe('얼터네이트 해머 컬');
    expect(exerciseLabel('dumbbellCurl', 'dumbbell')).toBe('덤벨 컬');
    expect(inV2CoachScope('dumbbellCurl', 'dumbbell', 'alternating')).toBe(false);
    expect(inV2CoachScope('dumbbellCurl', 'dumbbell')).toBe(true);
  });
});
