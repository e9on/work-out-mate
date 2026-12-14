import type { PoseFrame } from '../../src/types';
import { buildPose } from './poseBuilder';

export const DT = 33;
export const lin = (a: number, b: number, n: number): number[] => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / n);
export const still = (v: number, n: number): number[] => Array<number>(n).fill(v);
/** 한 번 굽혔다 펴는 각도 열 */
export const cycle = (leg = 15): number[] => [...lin(170, 50, leg), ...still(50, 3), ...lin(50, 170, leg), ...still(170, 5)];

/** 왼팔(11·13·15)은 왼 각도 프레임에서, 나머지는 오른 각도 프레임에서 가져온다. 몸은 똑바로 선다. */
export function frame(t: number, left: number, right: number, hideLeft = false): PoseFrame {
  const l = buildPose({ t, elbow: left });
  const r = buildPose({ t, elbow: right });
  const image = r.image.map((p) => ({ ...p }));
  const world = r.world.map((p) => ({ ...p }));
  for (const i of [11, 13, 15]) {
    image[i] = { ...l.image[i]!, visibility: hideLeft ? 0 : 1 };
    world[i] = { ...l.world[i]! };
  }
  return { t, image, world };
}

/** 준비 자세 보정 시간 뒤 각 단계(오른팔 'R', 왼팔 'L', 1초 쉼 'P')를 차례로 하고 가만히 선다. t0부터 시작. leg는 올림·내림 각 프레임 수(기본 15, 한 번 약 1.2초; 45면 약 3초). */
export function armFrames(steps: ('R' | 'L' | 'P')[], opts: { hideLeft?: boolean; t0?: number; calibN?: number; tailN?: number; leg?: number } = {}): PoseFrame[] {
  const { hideLeft = false, t0 = 0, calibN = 40, tailN = 10, leg = 15 } = opts;
  const rows: [number, number][] = still(170, calibN).map(() => [170, 170]);
  for (const s of steps) {
    if (s === 'P') rows.push(...still(170, 30).map((): [number, number] => [170, 170])); // 1초 가만히
    else for (const v of cycle(leg)) rows.push(s === 'R' ? [170, v] : [v, 170]);
  }
  rows.push(...still(170, tailN).map((): [number, number] => [170, 170]));
  return rows.map(([l, r], i) => frame(t0 + i * DT, l, r, hideLeft));
}
