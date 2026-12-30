import type { Landmark, PoseFrame } from '../../src/types';

export type PoseOpts = {
  t: number;
  /** 양쪽 팔꿈치 각도(도). 기본 170. wristAboveNose는 90 이상에서만 보장. */
  elbow?: number;
  /** 양쪽 무릎 각도(도). 기본 175. */
  knee?: number;
  /** true면 팔을 머리 위로 든 기하(두 손목 y < 코 y). 아니면 손목은 코보다 아래. */
  wristAboveNose?: boolean;
  /** 모든 랜드마크의 visibility. 기본 1. */
  visibility?: number;
  /** visibility를 0으로 만들 랜드마크 인덱스. */
  hidden?: number[];
  /**
   * 몸통(어깨·엉덩이) 방향. 기본 'upright'(어깨 위, 엉덩이 아래로 수직).
   * 'flat'이면 어깨→엉덩이가 수평(엎드림·누움). image는 어깨·엉덩이를, world는 엉덩이만 옮긴다
   * (world 어깨는 그대로라 팔꿈치 각도 신호는 바뀌지 않는다).
   */
  torso?: 'upright' | 'flat';
};

type P = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];

const NOSE: P = [0.5, 0.2];
const UPPER = 0.15, FORE = 0.15, THIGH = 0.2, SHIN = 0.2;
const SHOULDER_Y = 0.3, HIP_Y = 0.6;
// 이미지 y는 아래로 커진다. side: 왼쪽 -1, 오른쪽 +1(바깥쪽 방향).
const SIDES = [-1, 1] as const;

function armPoints(side: number, elbow: number, above: boolean): [P, P, P] {
  const shoulder: P = [0.5 + 0.1 * side, SHOULDER_Y];
  const th = rad(elbow);
  if (above) {
    // 팔뚝을 곧게 위로. 위팔은 팔뚝과 elbow도를 이루도록 어깨 쪽으로 내린다.
    const e = add(shoulder, [-UPPER * Math.sin(th) * side, UPPER * Math.cos(th)]);
    return [shoulder, e, add(e, [0, -FORE])];
  }
  // 위팔은 곧게 아래, 팔뚝은 위팔 반대(위) 방향에서 elbow도만큼 벌어진다.
  const e = add(shoulder, [0, UPPER]);
  return [shoulder, e, add(e, [FORE * Math.sin(th) * side, -FORE * Math.cos(th)])];
}

function legPoints(side: number, knee: number): [P, P, P] {
  const hip: P = [0.5 + 0.06 * side, HIP_Y];
  const k = add(hip, [0, THIGH]);
  const th = rad(knee);
  return [hip, k, add(k, [SHIN * Math.sin(th) * side, -SHIN * Math.cos(th)])];
}

export function buildPose(opts: PoseOpts): PoseFrame {
  const { t, elbow = 170, knee = 175, wristAboveNose = false, visibility = 1, hidden = [], torso = 'upright' } = opts;
  const pts: P[] = Array.from({ length: 33 }, () => [...NOSE] as P);
  pts[0] = NOSE;
  // 얼굴: 눈(1~6), 귀(7,8), 입(9,10)
  const eyes: [number, number][] = [[1, -0.02], [2, -0.03], [3, -0.04], [4, 0.02], [5, 0.03], [6, 0.04]];
  for (const [i, dx] of eyes) pts[i] = [0.5 + dx, NOSE[1] - 0.02];
  pts[7] = [0.45, NOSE[1]]; pts[8] = [0.55, NOSE[1]];
  pts[9] = [0.48, NOSE[1] + 0.04]; pts[10] = [0.52, NOSE[1] + 0.04];

  SIDES.forEach((side, i) => {
    const [s, e, w] = armPoints(side, elbow, wristAboveNose);
    pts[11 + i] = s; pts[13 + i] = e; pts[15 + i] = w;
    // 손(17~22)은 손목 근처
    pts[17 + i] = add(w, [0, -0.01]); pts[19 + i] = add(w, [0.005 * side, -0.015]);
    pts[21 + i] = add(w, [-0.005 * side, -0.01]);
    const [h, k, a] = legPoints(side, knee);
    pts[23 + i] = h; pts[25 + i] = k; pts[27 + i] = a;
    // 발(29~32): 발뒤꿈치, 발끝
    pts[29 + i] = add(a, [0, 0.01]); pts[31 + i] = add(a, [0.03 * side, 0.02]);
  });

  const make = (src: P[]): Landmark[] =>
    src.map(([x, y], i) => ({ x, y, z: 0, visibility: hidden.includes(i) ? 0 : visibility }));
  const imagePts = pts.map((p) => [...p] as P);
  if (torso === 'flat') {
    // 어깨(11,12)는 왼쪽, 엉덩이(23,24)는 오른쪽에 같은 높이로.
    imagePts[11] = [0.3, 0.49]; imagePts[12] = [0.3, 0.51];
    imagePts[23] = [0.6, 0.49]; imagePts[24] = [0.6, 0.51];
    // 사진 위 팔은 누워서 미는 모양: 팔뚝은 곧게 위로, 위팔은 수직에서 (180 - elbow)°만큼 기운다.
    // 벤치 신호(pressLift, 손목 높이 / 팔 길이)가 elbow 170이면 약 99, 85면 약 46이 된다. world 팔은 그대로라 팔꿈치 각도 신호는 같다.
    for (const i of [0, 1]) {
      const sh = imagePts[11 + i]!, tilt = rad(180 - elbow);
      const e: P = [sh[0] + UPPER * Math.sin(tilt), sh[1] - UPPER * Math.cos(tilt)];
      const w: P = [e[0], e[1] - FORE];
      imagePts[13 + i] = e; imagePts[15 + i] = w;
      imagePts[17 + i] = add(w, [0, -0.01]); imagePts[19 + i] = add(w, [0.005, -0.015]); imagePts[21 + i] = add(w, [-0.005, -0.01]);
    }
  }
  const worldPts = pts.map((p) => [...p] as P);
  if (torso === 'flat') {
    // world 몸통도 수평: 엉덩이를 어깨(y≈0.3) 높이로 옆에 둔다. 어깨는 그대로 둬 팔 각도를 보존한다.
    // 주의: 엉덩이만 옮겼으므로 flat 프레임의 world 무릎 각도는 비현실적이다(팔 각도·몸통 방향 시험 전용).
    worldPts[23] = [0.9, 0.3]; worldPts[24] = [0.9, 0.31];
    // 무릎도 같은 높이로: 엎드림 판정(proneReady)은 어깨→무릎 선이 누워 있어야 한다
    worldPts[25] = [1.3, 0.3]; worldPts[26] = [1.3, 0.31];
  }
  // image 점을 world와 같은 정사각 좌표로 만들었으므로 화면 비율은 1이다(사진 위 2D 각도가 world x·y 각도와 같게)
  return { t, image: make(imagePts), world: make(worldPts), aspect: 1 };
}

/** 각도 값 배열을 프레임 열로. key 각도만 values로 바꾸고 나머지는 extra를 따른다. */
export function series(
  values: number[],
  key: 'elbow' | 'knee',
  dtMs = 33,
  extra: Partial<Omit<PoseOpts, 't' | 'elbow' | 'knee'>> = {},
): PoseFrame[] {
  return values.map((v, i) => buildPose({ ...extra, t: i * dtMs, [key]: v }));
}

/**
 * 사이드 플랭크 합성 몸(정면 촬영, 가슴이 카메라 쪽). 머리는 화면 왼쪽, 발은 오른쪽으로 몸이 가로로 눕는다.
 * 받치는 쪽(왼쪽) 어깨가 아래, 반대쪽(오른쪽)이 위로 겹친다. 왼팔은 어깨 아래로 바닥을 짚는다.
 * sagDeg만큼 엉덩이를 아래로 내려 어깨–엉덩이–발목 각도가 180 − sagDeg가 되게 한다(world·image 같은 좌표).
 * kneeDown이면 무릎 짚은 쉬운 단계: 무릎이 발목 자리(어깨–엉덩이–무릎 일직선)에 오고, 정강이는 뒤로(카메라에서 먼 쪽, world z +0.3)
 * 접혀 발목이 무릎 뒤에 있다. 이때 sagDeg는 어깨–엉덩이–무릎 각도가 180 − sagDeg가 되게 한다.
 */
export function buildSidePlank(t: number, sagDeg = 0, visibility = 1, opts: { kneeDown?: boolean } = {}): PoseFrame {
  const pts: P[] = Array.from({ length: 33 }, () => [0.2, 0.5] as P);
  const sag = 0.3 * Math.tan(rad(sagDeg / 2));
  // 좌(받치는 쪽, 아래) dy = +0.02, 우(위) dy = −0.02
  SIDES.forEach((side, i) => {
    const dy = side === -1 ? 0.02 : -0.02;
    const sh: P = [0.2, 0.5 + dy];
    const hip: P = [0.5, 0.5 + dy + sag];
    const ankle: P = [0.8, 0.5 + dy];
    pts[11 + i] = sh;
    pts[23 + i] = hip;
    pts[25 + i] = opts.kneeDown ? ankle : [0.65, 0.5 + dy + sag / 2];
    pts[27 + i] = ankle;
    pts[29 + i] = add(ankle, [0.01, 0]);
    pts[31 + i] = add(ankle, [0.02, -0.02]);
    if (side === -1) {
      // 받치는 팔: 팔꿈치가 어깨 바로 아래
      pts[13 + i] = [0.2, 0.65];
      pts[15 + i] = [0.3, 0.68];
    } else {
      // 위쪽 팔: 엉덩이 쪽으로 몸에 붙임
      pts[13 + i] = [0.32, 0.47];
      pts[15 + i] = [0.42, 0.47];
    }
  });
  pts[0] = [0.1, 0.48];
  const make = (): Landmark[] => pts.map(([x, y]) => ({ x, y, z: 0, visibility }));
  const world = make();
  if (opts.kneeDown) {
    // 정강이가 뒤로 접혀 발목·발이 무릎 뒤(world z)에 있다. 화면(image)에서는 무릎과 겹친다
    for (const j of [27, 28, 29, 30, 31, 32]) world[j] = { ...world[j]!, z: 0.3 };
  }
  return { t, image: make(), world, aspect: 1 };
}
