import { describe, expect, it } from 'vitest';
import { LM, type Landmark, type PoseFrame } from '../src/types';
import { EXERCISES, replay } from '../src/exercises/runner';

const P = (x: number, y: number, visibility = 1): Landmark => ({ x, y, z: 0, visibility });
const FOOT = 0.08;

/**
 * 선 자세 카프 레이즈 한 장면(사진 위). 어깨가 엉덩이 위(선 몸), 무릎은 발목 바로 위.
 * 발끝은 발목에서 무릎-발목-발끝 각도가 ankleDeg가 되는 쪽에 둔다(90°면 발이 가로, 클수록 발끝이 아래로).
 * ankleY로 발목 높이를 옮긴다(계단에서 내려오며 발이 사진 아래로 나가는 장면).
 */
function frame(t: number, ankleDeg: number, ankleY = 0.8): PoseFrame {
  const image = Array.from({ length: 33 }, () => P(0.5, 0.5, 0.1));
  const r = (ankleDeg * Math.PI) / 180;
  for (const [sh, hip, knee, ankle, toe] of [
    [LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE, LM.L_ANKLE, LM.L_FOOT_INDEX],
    [LM.R_SHOULDER, LM.R_HIP, LM.R_KNEE, LM.R_ANKLE, LM.R_FOOT_INDEX],
  ] as const) {
    image[sh] = P(0.5, 0.2); image[hip] = P(0.5, 0.45);
    image[knee] = P(0.5, ankleY - 0.2); image[ankle] = P(0.5, ankleY);
    image[toe] = P(0.5 + FOOT * Math.sin(r), ankleY - FOOT * Math.cos(r));
  }
  return { t, image, world: image.map((p) => ({ ...p })), aspect: 1 };
}

/** 30fps로 발목 각도를 a→b로 ms 동안 바꾸는 장면들 */
function ramp(t0: number, a: number, b: number, ms: number, ankleY = 0.8): PoseFrame[] {
  const n = Math.round(ms / 33);
  return Array.from({ length: n }, (_, i) => frame(t0 + i * 33, a + ((b - a) * i) / n, ankleY));
}

describe('카프 레이즈: 발 점이 사진 밖이면 세지 않는다', () => {
  it('장면 만들기 확인: 사진 안이면 2D 발목 각도', () => {
    expect(EXERCISES.calfRaise.signal(frame(0, 90))).toBeCloseTo(90, 3);
    expect(EXERCISES.calfRaise.signal(frame(0, 120))).toBeCloseTo(120, 3);
  });

  it('발끝이 사진 아래로 나가면 신호가 없다', () => {
    // 발목 0.99, 각도 170°면 발끝 y ≈ 0.99 + 0.079 = 1.07(봐주는 여유 0.03 밖)
    expect(EXERCISES.calfRaise.signal(frame(0, 170, 0.99))).toBeNull();
  });

  it('발이 화면 아래 끝에 걸쳐 발끝이 사진 바로 밖(y ≈ 1.02)이면 그대로 센다', () => {
    // 발목 0.98, 각도 120°면 발끝 y ≈ 0.98 + 0.04 = 1.02
    expect(EXERCISES.calfRaise.signal(frame(0, 120, 0.98))).toBeCloseTo(120, 3);
  });

  it('사진 위 밖(y < 0)으로 짐작된 점도 버린다', () => {
    expect(EXERCISES.calfRaise.signal(frame(0, 120, -0.3))).toBeNull();
  });

  it('3번 들고 내린 뒤 계단에서 내려오며 발이 사진 밖으로 나가도 3번으로 센다', () => {
    const frames: PoseFrame[] = [];
    let t = 0;
    const add = (fs: PoseFrame[]) => { frames.push(...fs); t = fs[fs.length - 1]!.t + 33; };
    add(ramp(t, 92, 92, 1500));
    for (let i = 0; i < 3; i++) { add(ramp(t, 92, 120, 1000)); add(ramp(t, 120, 92, 1000)); }
    add(ramp(t, 92, 92, 500));
    // 내려오며 발이 화면 아래로 빠진다: 발목이 내려가고 발끝이 사진 밖으로 짐작돼 각도가 크게 뛴다
    add(ramp(t, 110, 175, 600, 0.99));
    add(ramp(t, 175, 150, 600, 1.0));
    add(ramp(t, 150, 150, 2000, 1.0));
    expect(replay('calfRaise', frames).reps).toHaveLength(3);
  });
});
