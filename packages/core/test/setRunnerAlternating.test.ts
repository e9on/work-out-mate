import { describe, expect, it } from 'vitest';
import { SetRunner, type SetEvent } from '../src/session/setRunner';
import { armFrames } from './helpers/armFrames';
import type { PoseFrame } from '../src/types';

function run(frames: PoseFrame[], variant: 'alternating' | undefined, reps = 3) {
  const r = new SetRunner({ exercise: 'dumbbellCurl', target: { kind: 'reps', reps }, variant, countdownMs: 0 });
  const evs: SetEvent[] = [];
  for (const f of frames) evs.push(...r.push(f));
  const last = frames[frames.length - 1]!.t;
  for (let t = last + 100; t < last + 12000 && r.phase !== 'finished'; t += 100) evs.push(...r.tick(t));
  return { r, evs };
}

describe('번갈아 세트 기록', () => {
  const steps: ('R' | 'L')[] = ['R', 'L', 'R', 'L', 'R', 'L'];

  it('count === reps.length, armReps.length === count * 2, 시각순이고 짝마다 팔이 다르다', () => {
    const { r } = run(armFrames(steps), 'alternating');
    const res = r.result!;
    expect(res.count).toBe(3);
    expect(res.reps).toHaveLength(3);
    expect(res.armReps).toHaveLength(6);
    const arm = res.armReps!;
    for (let i = 0; i < arm.length; i += 2) {
      expect(arm[i]!.side).not.toBe(arm[i + 1]!.side);
      expect(arm[i]!.index).toBe(i / 2 + 1);
      expect(arm[i + 1]!.index).toBe(i / 2 + 1);
      expect(arm[i]!.endT).toBeLessThanOrEqual(arm[i + 1]!.endT);
    }
    for (let i = 1; i < arm.length; i++) expect(arm[i]!.endT).toBeGreaterThanOrEqual(arm[i - 1]!.endT);
    expect(res.reps![0]!.startT).toBe(arm[0]!.startT);
    expect(res.reps![0]!.endT).toBe(arm[1]!.endT);
    expect(arm[0]!.bottomSignal).toBeDefined();
  });

  it('결과 복사본을 고쳐도 원본은 그대로(깊은 복사)', () => {
    const { r } = run(armFrames(steps), 'alternating');
    r.result!.armReps![0]!.index = 99;
    expect(r.result!.armReps![0]!.index).toBe(1);
  });

  it('그만하기 직전 반복을 되돌리면 armReps도 같이 되돌린다', () => {
    // 목표를 크게 잡아 세트가 끝나지 않게 하고, 마지막 짝이 확정된 직후 stop한다.
    const frames = armFrames(steps, { tailN: 3 });
    const r = new SetRunner({ exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 20 }, variant: 'alternating', countdownMs: 0 });
    for (const f of frames) r.push(f);
    const t = frames[frames.length - 1]!.t;
    expect(r.count).toBe(3);
    r.stop(t);
    const res = r.result!;
    expect(res.armReps!.length).toBe(res.count * 2);
    expect(res.reps!.length).toBe(res.count);
    expect(res.count).toBeLessThan(3);
  });

  it('기본 방식 세트에는 armReps가 없다', () => {
    const { r } = run(armFrames(['L', 'L', 'L']), undefined, 3);
    expect(r.result!.count).toBeGreaterThan(0);
    expect(r.result!.armReps).toBeUndefined();
  });

  it('첫 반복 없이 준비 자세로 돌아가도(backToReady) 이전 기록이 남지 않는다', () => {
    const r = new SetRunner({ exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 20 }, variant: 'alternating', countdownMs: 0, noStartMs: 1000 });
    const frames = armFrames([], { tailN: 60 });
    const evs: SetEvent[] = [];
    for (const f of frames) evs.push(...r.push(f));
    expect(evs.map((e) => e.type)).toContain('backToReady');
    r.stop(frames[frames.length - 1]!.t);
    expect(r.result).toBeNull();
  });

  it('팔 반복 3초 템포로 번갈아 3짝을 해도 쉼(idle)으로 일찍 끝나지 않는다', () => {
    const { r } = run(armFrames(['R', 'L', 'R', 'L', 'R', 'L'], { leg: 45 }), 'alternating');
    const res = r.result!;
    expect(res.count).toBe(3);
    expect(res.endReason).toBe('target');
    expect(res.armReps).toHaveLength(6);
  });

  it('같은 팔만 계속 들어도(짝 없음) 움직이는 동안은 쉼으로 끝나지 않는다', () => {
    const frames = armFrames(['R', 'R', 'R', 'R', 'R'], { leg: 45, tailN: 0 });
    const r = new SetRunner({ exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 20 }, variant: 'alternating', countdownMs: 0 });
    for (const f of frames) r.push(f);
    expect(r.phase).toBe('active');
    expect(r.count).toBe(0);
  });

  it('카운트다운 중 끝난 팔 반복은 첫 짝에 섞이지 않는다', () => {
    const r = new SetRunner({ exercise: 'dumbbellCurl', target: { kind: 'reps', reps: 9 }, variant: 'alternating', countdownMs: 3000 });
    const frames = armFrames(['R', 'P', 'P', 'L', 'R', 'L']);
    let startT = -1;
    for (const f of frames) for (const e of r.push(f)) if (e.type === 'start') startT = f.t;
    const last = frames[frames.length - 1]!.t;
    for (let t = last + 100; t < last + 12000 && r.phase !== 'finished'; t += 100) r.tick(t);
    const res = r.result!;
    expect(startT).toBeGreaterThan(0);
    expect(res.count).toBe(1);
    expect(res.armReps![0]!.side).toBe('left');
    expect(res.armReps![0]!.startT).toBeGreaterThanOrEqual(res.startT);
  });
});
