import { describe, expect, it } from 'vitest';
import { replay } from '../src/exercises/runner';
import { SetRunner } from '../src/session/setRunner';
import type { PoseFrame } from '../src/types';
import { buildPose } from './helpers/poseBuilder';

const DT = 33;
const squat = (i: number, knee = 175): PoseFrame => buildPose({ t: i * DT, knee });

function run() {
  const seen: PoseFrame[] = [];
  const r = new SetRunner({ exercise: 'squat', target: { kind: 'reps', reps: 3 }, onTrackerFrame: (f) => seen.push(f) });
  return { r, seen };
}

describe('SetConfig.onTrackerFrame', () => {
  it('준비·카운트다운·운동 중 트래커에 넣은 프레임을 같은 순서로 알린다', () => {
    const { r, seen } = run();
    const frames = Array.from({ length: 200 }, (_, i) => squat(i));
    const phases = new Set<string>();
    for (const f of frames) {
      phases.add(r.phase);
      r.push(f);
    }
    expect([...phases]).toEqual(['waitingReady', 'countdown', 'active']);
    expect(seen).toEqual(frames);
  });

  it('기다리다 준비로 돌아가 트래커를 새로 만들면 알리고, 그 뒤 프레임만 replay해도 횟수가 같다', () => {
    let seen: PoseFrame[] = [];
    let resets = 0;
    const r = new SetRunner({
      exercise: 'squat',
      target: { kind: 'reps', reps: 3 },
      noStartMs: 2000,
      onTrackerFrame: (f) => seen.push(f),
      onTrackerReset: () => {
        resets++;
        seen = [];
      },
    });
    const still = (n: number) => Array<number>(n).fill(175);
    const rep = [...Array.from({ length: 15 }, (_, i) => 175 - i * 6), ...Array<number>(3).fill(90), ...Array.from({ length: 15 }, (_, i) => 90 + i * 6), ...still(5)];
    // 시작한 뒤 2초 넘게 안 움직여 준비로 돌아가고, 한 번 앉았다 일어난 뒤(흐트러짐) 다시 시작해 2회
    const knees = [...still(200), ...Array<number>(30).fill(100), ...still(140), ...rep, ...rep, ...still(10)];
    const events = knees.flatMap((knee, i) => r.push(squat(i, knee)).map((e) => e.type));
    expect(events).toContain('backToReady');
    expect(resets).toBe(1);
    expect(r.count).toBe(2);
    expect(replay('squat', seen).reps).toHaveLength(r.count);
  });

  it('준비 중 일시정지를 풀면 트래커를 새로 만든 것을 알린다', () => {
    let resets = 0;
    const r = new SetRunner({ exercise: 'squat', target: { kind: 'reps', reps: 3 }, onTrackerReset: () => resets++ });
    r.push(squat(0));
    r.pause(DT);
    r.resume(2 * DT);
    expect(resets).toBe(1);
  });

  it('트래커에 넣지 않는 프레임(일시정지·시간 역행)은 알리지 않는다', () => {
    const { r, seen } = run();
    r.push(squat(1));
    r.push(squat(0));
    r.pause(2 * DT);
    r.push(squat(3));
    r.resume(4 * DT);
    r.push(squat(5));
    expect(seen.map((f) => f.t)).toEqual([DT, 5 * DT]);
  });
});
