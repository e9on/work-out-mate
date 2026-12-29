import { describe, expect, it } from 'vitest';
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
