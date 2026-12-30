import { describe, expect, it } from 'vitest';
import { replay } from '../src/exercises/runner';
import { exerciseDefFor } from '../src/exercises/definitions';
import { moreBentArmImageAngle } from '../src/exercises/catalog/dumbbellCurl';
import type { PoseFrame } from '../src/types';
import { armFrames, cycle, frame, DT, still } from './helpers/armFrames';
import { buildPose } from './helpers/poseBuilder';

describe('덤벨 컬 반복 세기(일반 방식)', () => {
  it('일반 방식으로 골라 놓고 두 팔을 번갈아 하면 팔마다 1회씩 센다', () => {
    // 2026-12-30 정면 촬영: 두 팔이 똑같이 잘 보여 '더 잘 보이는 팔'만 보던 신호가 한쪽 팔 반복을 놓쳤다
    expect(replay('dumbbellCurl', armFrames(['R', 'L', 'R', 'L', 'R', 'L'])).count).toBe(6);
  });

  it('두 팔을 같이 들면 한 번에 1회', () => {
    const rows = [...still(170, 40), ...cycle(), ...cycle(), ...cycle(), ...still(170, 10)];
    expect(replay('dumbbellCurl', rows.map((v, i) => frame(i * DT, v, v))).count).toBe(3);
  });

  it('한 팔만 들어도 그 팔을 본다', () => {
    expect(replay('dumbbellCurl', armFrames(['L', 'L', 'L'])).count).toBe(3);
    expect(replay('dumbbellCurl', armFrames(['R', 'R', 'R'])).count).toBe(3);
  });

  it('신호는 두 팔 중 더 굽힌 팔의 사진 위 각도, 한 팔이 안 보이면 다른 팔', () => {
    // 합성 몸은 화면 비율을 주지 않아 기본 비율로 펴지므로 각도 값 대신 좌우 대칭과 크기만 본다
    const bent = moreBentArmImageAngle(frame(0, 160, 60))!;
    expect(bent).toBeLessThan(90);
    expect(moreBentArmImageAngle(frame(0, 60, 160))).toBeCloseTo(bent, 5);
    expect(moreBentArmImageAngle(frame(0, 60, 160, true))!).toBeGreaterThan(140);
  });

  it('정면에서 world 팔꿈치 각도가 좁게 읽혀도(145°→95°) 사진 위 각도로 센다', () => {
    // 사진 위 팔은 170°→50°, world 팔은 깊이 추정 때문에 150°→96°로만 움직이는 경우(2026-12-30 정면 컬에서 본 폭)
    const rows = [...still(170, 40), ...cycle(), ...cycle(), ...cycle(), ...still(170, 10)];
    const frames: PoseFrame[] = rows.map((v, i) => {
      const img = buildPose({ t: i * DT, elbow: v });
      const w = buildPose({ t: i * DT, elbow: 150 - (170 - v) * 0.45 });
      return { ...img, world: w.world };
    });
    expect(replay('dumbbellCurl', frames).count).toBe(3);
  });
});

/** 서서 두 팔을 옆으로 든 몸. abd는 위팔을 아래로 내린 자리에서 바깥으로 돌린 각도(도). image·world 같은 좌표. */
function raisePose(t: number, abdL: number, abdR: number): PoseFrame {
  const f = buildPose({ t, elbow: 175 });
  const rot = (pts: PoseFrame['image'], sh: number, idx: number[], deg: number, side: number) => {
    const s = pts[sh]!; const a = (deg * Math.PI) / 180 * side;
    for (const i of idx) {
      const p = pts[i]!; const dx = p.x - s.x, dy = p.y - s.y;
      pts[i] = { ...p, x: s.x + dx * Math.cos(a) + dy * Math.sin(a), y: s.y - dx * Math.sin(a) + dy * Math.cos(a) };
    }
  };
  for (const pts of [f.image, f.world]) {
    rot(pts, 11, [13, 15, 17, 19, 21], abdL, -1);
    rot(pts, 12, [14, 16, 18, 20, 22], abdR, 1);
  }
  return f;
}
const ramp = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 1)) / n);
/** 내린 자리 5° → top까지 들고 내린다. 한 번 약 1.3초 */
const raise = (top: number): number[] => [...ramp(5, top, 12), ...still(top, 3), ...ramp(top, 5, 12), ...still(5, 12)];
const raiseFrames = (rows: [number, number][]) => rows.map(([l, r], i) => raisePose(i * DT, l, r));
const both = (vs: number[]): [number, number][] => vs.map((v) => [v, v]);

describe('사이드 레터럴 레이즈 반복 세기', () => {
  it('설정: depth 30, rebound 30', () => {
    const def = exerciseDefFor('lateralRaise');
    expect(def.kind === 'reps' && def.mode === 'adaptive' && def.adaptive.depth).toBe(30);
    expect(def.kind === 'reps' && def.mode === 'adaptive' && def.adaptive.rebound).toBe(30);
  });

  it('빠르게 들어 준비 자세보다 35° 남짓만 오른 반복도 센다', () => {
    // 2026-12-30 정면 촬영: 빠른 반복은 두 팔 평균이 준비 자세보다 36°만 올라 depth 40에서 놓쳤다
    const rows = both([...still(5, 40), ...raise(42), ...raise(42), ...raise(42), ...still(5, 10)]);
    expect(replay('lateralRaise', raiseFrames(rows)).count).toBe(3);
  });

  it('팔을 20°쯤 흔든 것은 세지 않는다', () => {
    const rows = both([...still(5, 40), ...raise(25), ...raise(25), ...still(5, 10)]);
    expect(replay('lateralRaise', raiseFrames(rows)).count).toBe(0);
  });

  it('든 채로 한 팔 관절점이 두 프레임 내린 자리로 튀어도 반복을 버리지 않는다', () => {
    // 2026-12-30: 빠르게 들 때 한 팔 점이 한두 프레임 엉덩이 쪽으로 튀어 평균이 25° 넘게 꺼졌고, 복귀폭 25면 일찍 끝난 0.5초 미만 반복으로 버렸다
    const one = (): [number, number][] => {
      const up = ramp(5, 80, 8).map((v): [number, number] => [v, v]);
      const top: [number, number][] = [[80, 80], [80, 80], [5, 80], [5, 80], [80, 80], [80, 80]];
      const down = ramp(80, 5, 12).map((v): [number, number] => [v, v]);
      return [...up, ...top, ...down, ...both(still(5, 12))];
    };
    const rows = [...both(still(5, 40)), ...one(), ...one(), ...one(), ...both(still(5, 10))];
    expect(replay('lateralRaise', raiseFrames(rows)).count).toBe(3);
  });
});
