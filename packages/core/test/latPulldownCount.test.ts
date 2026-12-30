import { describe, expect, it } from 'vitest';
import { LM, type Landmark, type PoseFrame } from '../src/types';
import { armImageAngle } from '../src/exercises/signals';
import { EXERCISES, replay } from '../src/exercises/runner';
import { seatedArmImageAngle, standingUp } from '../src/exercises/catalog/latPulldown';
import { buildPose } from './helpers/poseBuilder';

const P = (x: number, y: number, visibility = 1): Landmark => ({ x, y, z: 0, visibility });
const ARM_LEN = 0.13;

/**
 * 옆에서 찍은 랫풀다운 한 장면(오른쪽이 카메라 쪽, 왼쪽은 잘 안 보임). 팔꿈치를 어깨 위에 두고 사진 위 팔꿈치 각을 elbowDeg로 만든다.
 * 앉음: 엉덩이와 무릎 높이가 같다(허벅지 가로). 일어섬: 엉덩이가 무릎보다 몸통 길이만큼 가깝게 위로 올라간다.
 */
function frame(t: number, elbowDeg: number, pose: 'seated' | 'standing', kneeVisibility = 1): PoseFrame {
  const sh = pose === 'seated' ? P(0.5, 0.45) : P(0.5, 0.15);
  const hip = pose === 'seated' ? P(0.5, 0.72) : P(0.5, 0.45);
  const knee = pose === 'seated' ? P(0.62, 0.72, kneeVisibility) : P(0.5, 0.7, kneeVisibility);
  const el = P(sh.x, sh.y - ARM_LEN);
  const r = (elbowDeg * Math.PI) / 180;
  const wr = P(el.x + ARM_LEN * Math.sin(r), el.y + ARM_LEN * Math.cos(r));
  const image = Array.from({ length: 33 }, () => P(0.5, 0.5, 0.1));
  image[LM.R_SHOULDER] = sh; image[LM.R_ELBOW] = el; image[LM.R_WRIST] = wr;
  image[LM.R_HIP] = hip; image[LM.R_KNEE] = knee;
  return { t, image, world: image.map((p) => ({ ...p })), aspect: 1 };
}

/** 30fps로 각도를 a→b로 ms 동안 바꾸는 장면들 */
function ramp(t0: number, a: number, b: number, ms: number, pose: 'seated' | 'standing'): PoseFrame[] {
  const n = Math.round(ms / 33);
  return Array.from({ length: n }, (_, i) => frame(t0 + i * 33, a + ((b - a) * i) / n, pose));
}

describe('랫풀다운: 세트 끝에 손잡이를 잡은 채 일어서는 것은 반복이 아니다', () => {
  it('장면 만들기 확인: 앉음/일어섬 판정과 팔 각도', () => {
    expect(standingUp(frame(0, 180, 'seated'))).toBe(false);
    expect(standingUp(frame(0, 45, 'standing'))).toBe(true);
    expect(armImageAngle(frame(0, 45, 'standing'))).toBeCloseTo(45, 3);
    expect(seatedArmImageAngle(frame(0, 30, 'seated'))).toBeCloseTo(30, 3);
  });

  it('일어선 동안은 신호가 없다(팔이 굽어 보여도)', () => {
    expect(seatedArmImageAngle(frame(0, 45, 'standing'))).toBeNull();
  });

  it('엉덩이·무릎이 안 보이면 예전처럼 팔 각도를 본다', () => {
    const f = frame(0, 45, 'standing', 0.1);
    expect(standingUp(f)).toBeNull();
    expect(seatedArmImageAngle(f)).toBeCloseTo(45, 3);
  });

  it('앉아서 3번 당긴 뒤 일어서며 팔이 굽어도 3번으로 센다', () => {
    const frames: PoseFrame[] = [];
    let t = 0;
    const add = (fs: PoseFrame[]) => { frames.push(...fs); t = fs[fs.length - 1]!.t + 33; };
    add(ramp(t, 175, 175, 1000, 'seated'));
    for (let i = 0; i < 3; i++) { add(ramp(t, 175, 30, 1000, 'seated')); add(ramp(t, 30, 175, 1000, 'seated')); }
    add(ramp(t, 175, 175, 500, 'seated'));
    // 일어서면서 어깨가 손잡이 쪽으로 올라가 팔꿈치가 45°까지 굽었다가, 손잡이를 놓으며 다시 펴진다
    add(ramp(t, 175, 45, 500, 'standing'));
    add(ramp(t, 45, 175, 800, 'standing'));
    add(ramp(t, 175, 175, 1000, 'standing'));
    expect(replay('latPulldown', frames).reps).toHaveLength(3);
    expect(replay('oneArmLatPulldown', frames).reps).toHaveLength(3);
  });

  it('무릎이 가려진 선 몸 그림(buildPose)에서는 팔 각도만으로 3번 센다', () => {
    // buildPose는 늘 선 몸(허벅지가 세로)을 그린다. 무릎을 가리면 앉음을 모르므로 예전처럼 팔 각도로 센다.
    const one = [...Array(15).fill(170), ...Array(15).fill(70)];
    const vals = [...one, ...one, ...one, ...Array(15).fill(170)];
    const frames = vals.map((elbow, i) => buildPose({ t: i * 33, elbow, hidden: [LM.L_KNEE, LM.R_KNEE] }));
    expect(replay('latPulldown', frames).count).toBe(3);
    expect(replay('oneArmLatPulldown', frames).count).toBe(3);
    // 무릎이 보이면 선 몸이라 세지 않는다
    expect(replay('latPulldown', vals.map((elbow, i) => buildPose({ t: i * 33, elbow }))).count).toBe(0);
  });

  it('랫풀다운·원암 랫풀다운의 신호는 앉음을 보는 2D 팔 각도다', () => {
    expect(EXERCISES.latPulldown.signal).toBe(seatedArmImageAngle);
    expect(EXERCISES.oneArmLatPulldown.signal).toBe(seatedArmImageAngle);
  });
});
