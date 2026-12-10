import { jointIndex } from '../../src/form/geometry';
import type { Kp2, KpFrame } from '../../src/form/halpe';
import type { Joint } from '../../src/form/spec';
import type { Landmark, PoseFrame } from '../../src/types';
import { LM } from '../../src/types';

export type V = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k];
/** y가 아래로 커지는 평면에서 시계 방향(+) 회전 */
const rot = (a: V, deg: number): V => {
  const r = rad(deg);
  return [a[0] * Math.cos(r) - a[1] * Math.sin(r), a[0] * Math.sin(r) + a[1] * Math.cos(r)];
};

/** 몸 한쪽의 점(미터, y는 아래가 +) */
export type Body = Partial<Record<Exclude<Joint, 'oppShoulder'>, V>>;

/**
 * 측면(오른쪽 +x를 봄)에서 본 서 있는·숙인 몸. 발목 (0, 1.9) 고정.
 * shin: 정강이가 수직에서 앞으로 기운 각, knee: 무릎 내각, torso: 몸통이 수직에서 앞으로 기운 각,
 * flex: 위팔이 몸통 아래 방향에서 앞으로 든 각, elbow: 팔꿈치 내각
 */
export function sideBody(o: { shin?: number; knee?: number; torso?: number; flex?: number; elbow?: number }): Body {
  const { shin = 0, knee = 178, torso = 0, flex = 0, elbow = 172 } = o;
  const ankle: V = [0, 1.9];
  const up: V = [0, -1];
  const shinDir = rot(up, shin);
  const kneeP = add(ankle, mul(shinDir, 0.45));
  const hip = add(kneeP, mul(rot(shinDir, -(180 - knee)), 0.45));
  const tDir = rot(up, torso);
  const shoulder = add(hip, mul(tDir, 0.5));
  const fwd = rot(tDir, 90);
  const ear = add(add(shoulder, mul(tDir, 0.22)), mul(fwd, -0.02));
  const nose = add(ear, mul(fwd, 0.1));
  const aDir = rot(mul(tDir, -1), -flex);
  const elbowP = add(shoulder, mul(aDir, 0.3));
  const wrist = add(elbowP, mul(rot(aDir, -(180 - elbow)), 0.27));
  return { nose, ear, shoulder, elbow: elbowP, wrist, hip, knee: kneeP, ankle, heel: [-0.05, 1.95], bigToe: [0.17, 1.96] };
}

/** MediaPipe 번호(왼쪽, 오른쪽) */
const MP: Partial<Record<Joint, [number, number]>> = {
  // LM에 없는 점은 MediaPipe 번호를 그대로 쓴다(귀 7·8, 뒤꿈치 29·30, 발끝 31·32)
  ear: [7, 8],
  shoulder: [LM.L_SHOULDER, LM.R_SHOULDER],
  elbow: [LM.L_ELBOW, LM.R_ELBOW],
  wrist: [LM.L_WRIST, LM.R_WRIST],
  hip: [LM.L_HIP, LM.R_HIP],
  knee: [LM.L_KNEE, LM.R_KNEE],
  ankle: [LM.L_ANKLE, LM.R_ANKLE],
  heel: [29, 30],
  bigToe: [31, 32],
};

/**
 * 한 몸에서 실시간용 PoseFrame과 분석용 KpFrame을 함께 만든다.
 * 측면이면 가까운 쪽(near)과 먼 쪽이 같은 자세이고 z·가시성만 다르다. far를 주면 먼 쪽 점을 바꾼다.
 * frontal이면 두 쪽 모두 z 0, 가시성 0.9이고 far가 반대쪽 몸이다.
 */
export function bothFrames(
  t: number,
  near: Body,
  o: { nearSide?: 0 | 1; far?: Body; frontal?: boolean; world?: { near: Body; far?: Body } } = {},
): { pf: PoseFrame; kf: KpFrame } {
  const nearSide = o.nearSide ?? 0;
  const blank = (): Landmark => ({ x: 0, y: 0, z: 0, visibility: 0 });
  const image: Landmark[] = Array.from({ length: 33 }, blank);
  const world: Landmark[] = Array.from({ length: 33 }, blank);
  const kps: Kp2[] = Array.from({ length: 26 }, () => ({ x: 0, y: 0, score: 0 }));
  for (const s of [0, 1] as const) {
    const isNear = s === nearSide;
    const body = isNear ? near : { ...near, ...(o.far ?? {}) };
    const wBody = o.world ? (isNear ? o.world.near : { ...o.world.near, ...(o.world.far ?? {}) }) : body;
    const z = o.frontal ? 0 : isNear ? -0.1 : 0.1;
    const vis = o.frontal ? 0.9 : isNear ? 0.92 : 0.7;
    for (const [j, p] of Object.entries(body) as [Joint, V][]) {
      const wp = wBody[j as keyof Body] ?? p;
      if (j === 'nose') {
        image[LM.NOSE] = { x: p[0] / 3 + 0.5, y: p[1] / 2.2, z: 0, visibility: 0.9 };
        world[LM.NOSE] = { x: wp[0], y: wp[1] - 1, z: 0, visibility: 0.9 };
        kps[jointIndex('nose', 0)] = { x: 500 + p[0] * 400, y: p[1] * 400, score: 0.9 };
        continue;
      }
      const mi = MP[j]![s];
      image[mi] = { x: p[0] / 3 + 0.5, y: p[1] / 2.2, z: 0, visibility: vis };
      world[mi] = { x: wp[0], y: wp[1] - 1, z, visibility: vis };
      kps[jointIndex(j, s)] = { x: 500 + p[0] * 400, y: p[1] * 400, score: vis };
    }
  }
  return { pf: { t, image, world }, kf: { t, kps } };
}
