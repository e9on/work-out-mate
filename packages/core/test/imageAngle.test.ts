import { describe, expect, it } from 'vitest';
import { DEFAULT_IMAGE_ASPECT, LM, type Landmark, type PoseFrame } from '../src/types';
import { imageAngleOf, sideReachHolding } from '../src/exercises/signals';
import { EXERCISES } from '../src/exercises/runner';

const P = (x: number, y: number, visibility = 1): Landmark => ({ x, y, z: 0, visibility });
/** 33점 모두 (0.5, 0.5)에 두고 필요한 점만 바꾼 프레임. world는 일부러 엉뚱하게(깊이로 굽은 팔) 둔다 */
function frame(points: Record<number, Landmark>, aspect?: number): PoseFrame {
  const image = Array.from({ length: 33 }, (_, i) => points[i] ?? P(0.5, 0.5));
  const world = Array.from({ length: 33 }, (_, i) => ({ x: 0, y: 0, z: i === LM.R_ELBOW ? 0.3 : 0, visibility: 1 }));
  return { t: 0, image, world, ...(aspect !== undefined && { aspect }) };
}
const ARM = [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST] as const;

describe('사진 위 2D 각도', () => {
  it('일자로 편 팔은 180°, 깊이(world z)는 보지 않는다', () => {
    const f = frame({ [LM.R_SHOULDER]: P(0.5, 0.6), [LM.R_ELBOW]: P(0.5, 0.45), [LM.R_WRIST]: P(0.5, 0.3) });
    expect(imageAngleOf(f, ARM)).toBeCloseTo(180, 5);
  });
  it('가로 좌표에 화면 비율을 곱한다: 비율이 없으면 3:4로 본다', () => {
    // 가로 0.1, 세로 0.1만큼 꺾인 팔: 비율 1이면 45°짜리 꺾임, 3:4면 가로가 줄어 각도가 달라진다
    const pts = { [LM.R_SHOULDER]: P(0.4, 0.5), [LM.R_ELBOW]: P(0.5, 0.5), [LM.R_WRIST]: P(0.6, 0.4) };
    const square = imageAngleOf(frame(pts, 1), ARM)!;
    expect(square).toBeCloseTo(135, 5);
    const k = DEFAULT_IMAGE_ASPECT;
    const expected = 180 - (Math.atan2(0.1, 0.1 * k) * 180) / Math.PI;
    expect(imageAngleOf(frame(pts), ARM)).toBeCloseTo(expected, 5);
    expect(imageAngleOf(frame(pts, k), ARM)).toBeCloseTo(expected, 5);
  });
});

describe('랫풀다운 시작 자세(sideReachHolding)', () => {
  const reach = (wristY: number) =>
    frame({
      [LM.NOSE]: P(0.5, 0.35),
      [LM.R_SHOULDER]: P(0.5, 0.45), [LM.R_ELBOW]: P(0.51, 0.3), [LM.R_WRIST]: P(0.52, wristY),
      [LM.L_SHOULDER]: P(0.5, 0.45, 0.1), [LM.L_ELBOW]: P(0.5, 0.3, 0.1), [LM.L_WRIST]: P(0.5, 0.15, 0.1),
    });
  it('손목이 코 위이고 2D로 거의 편 팔이면 시작 자세다(world로는 굽어 보여도)', () => {
    expect(sideReachHolding(reach(0.15))).toBe(true);
  });
  it('팔을 굽혀 손목이 코 아래면 아니다', () => {
    expect(sideReachHolding(reach(0.4))).toBe(false);
  });
});

describe('옆에서 찍는 운동은 world 대신 사진 위 2D 각도로 센다', () => {
  // 사진 위로는 일자로 편 팔·다리, world로는 팔꿈치·발목을 깊이로 크게 굽힌 프레임
  const straightImageBentWorld = (): PoseFrame => {
    const image = Array.from({ length: 33 }, () => P(0.5, 0.5));
    for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]] as const) { image[s] = P(0.5, 0.2); image[e] = P(0.5, 0.35); image[w] = P(0.5, 0.5); }
    for (const [k, a, t] of [[25, 27, 31], [26, 28, 32]] as const) { image[k] = P(0.5, 0.6); image[a] = P(0.5, 0.8); image[t] = P(0.6, 0.8); }
    const world = image.map((p) => ({ ...p, z: 0 }));
    for (const i of [13, 14, 27, 28]) world[i] = { ...world[i]!, z: 0.4 };
    return { t: 0, image, world, aspect: 1 };
  };
  it.each(['tbarRow', 'latPulldown', 'oneArmLatPulldown', 'ropePushdown'] as const)('%s 신호는 2D 팔꿈치 각도(180°)다', (id) => {
    expect(EXERCISES[id].signal(straightImageBentWorld())).toBeCloseTo(180, 5);
  });
  it('calfRaise 신호는 2D 발목 각도(90°)다', () => {
    expect(EXERCISES.calfRaise.signal(straightImageBentWorld())).toBeCloseTo(90, 5);
  });
  it.each(['latPulldown', 'oneArmLatPulldown'] as const)('%s 시작 자세는 2D로 편 팔을 본다', (id) => {
    const f = straightImageBentWorld();
    // 손목이 코 위로: 팔을 위로 뻗은 자세(어깨 아래, 손목 위)
    for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]] as const) { f.image[s] = P(0.5, 0.5); f.image[e] = P(0.5, 0.35); f.image[w] = P(0.5, 0.2); }
    f.image[LM.NOSE] = P(0.5, 0.4);
    const def = EXERCISES[id];
    if (def.kind !== 'reps' || def.start !== 'pose') throw new Error(id);
    expect(def.startPose!(f)).toBe(true);
  });
});
