import type { Landmark, PoseFrame } from '../types';
import { DEFAULT_IMAGE_ASPECT, LM } from '../types';
import { jointAngle } from '../pose/angles';
import { visibleEnough } from '../pose/signal';
import type { HoldConfig } from '../counter/holdTimer';
import type { SetSide } from '../session/model';

/**
 * 반복 세기 신호·준비 자세 판정 함수와 공용 설정 상수. 운동별 설정 값은 각 운동 파일(catalog/<id>.ts)의 tracker에 있다.
 */

/** 신호에 거는 EMA 계수. */
export const EMA_ALPHA = 0.5;

// 임계값은 출발점이다. Task 10에서 녹화 데이터로 조정한다. 운동별 값은 각 운동 파일(catalog/<id>.ts)에 둔다.
export const COMMON = { minRepMs: 500, pauseAfterMs: 1500 } as const;
// 준비 자세 기준(Task 6b). 실측(S23): 푸시업 준비 166~169, 반복 사이 맨 위 155~157, 바닥 90~114.
// 바닥 = 준비 자세 - depth, 시작 = 직전 최고점 - startDrop, 복귀 = 이번 최저점 + rebound.
export const CALIBRATE = { calibrateMs: 700, calibrateTol: 8, calibrateTimeoutMs: 3000 } as const;
export const HOLD_CFG: HoldConfig = { startAfterMs: 300, graceMs: 500 };
export const MIN_VISIBILITY = 0.5;
const DEAD_HANG_MIN_ELBOW = 150;
/** 사이드 플랭크: 어깨–엉덩이–발목(무릎 짚은 단계는 어깨–엉덩이–무릎)이 일직선(180°)에서 이 각도까지 벗어나도 버티는 중으로 본다. 임시, 촬영으로 맞춤 */
const SIDE_PLANK_MAX_SAG_DEG = 30;
/** 준비 자세 확인: 몸통이 수평(푸시업·벤치) 또는 수직(스쿼트)에서 이 각도 이내 */
const READY_TORSO_TOL_DEG = 35;
/** 티바로우 준비 자세: 몸통이 수평에서 이 각도 이상 일어나 있어야 한다(엎드려 눕지 않음) */
const BENT_READY_MIN_DEG = 20;

type Triple = readonly [number, number, number];
const L_ARM: Triple = [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST];
const R_ARM: Triple = [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST];
export const L_LEG: Triple = [LM.L_HIP, LM.L_KNEE, LM.L_ANKLE];
export const R_LEG: Triple = [LM.R_HIP, LM.R_KNEE, LM.R_ANKLE];

/** world 좌표 각도. NaN/Infinity는 null로 바꿔 Ema 오염을 막는다. */
export function angleOf(f: PoseFrame, [a, b, c]: Triple): number | null {
  const pa = f.world[a], pb = f.world[b], pc = f.world[c];
  if (!pa || !pb || !pc) return null;
  const v = jointAngle(pa, pb, pc);
  return Number.isFinite(v) ? v : null;
}

function meanVisibility(f: PoseFrame, t: Triple): number {
  return t.reduce((s, i) => s + (f.image[i]?.visibility ?? 0), 0) / t.length;
}

/** 좌우 중 평균 visibility가 높은 쪽의 각도. 그쪽이 안 보이면 null. */
export function betterSideAngle(f: PoseFrame, left: Triple, right: Triple): number | null {
  const side = meanVisibility(f, right) > meanVisibility(f, left) ? right : left;
  if (!visibleEnough(f, side, MIN_VISIBILITY)) return null;
  return angleOf(f, side);
}

export const armAngle = (f: PoseFrame) => betterSideAngle(f, L_ARM, R_ARM);

/**
 * 사진 위 2D 각도(image 좌표, 가로는 aspect를 곱해 세로와 같은 단위로 맞춘다).
 * 옆에서 찍는 운동은 이것이 실제에 가깝다: 2026-12-30 촬영에서 랫풀다운 다 편 팔을 world 각도는 146°,
 * 2D는 171°(영상에서 잰 값 약 179°)로 읽었고, 다 당긴 팔은 world 71°, 2D 29°(영상 약 29°)였다.
 * world 각도는 깊이(z) 추정 때문에 움직임 폭을 좁게 읽는다. 앞·비스듬히 찍는 운동(벤치·컬)은 2D가 크게 튀어 world를 쓴다.
 */
export function imageAngleOf(f: PoseFrame, [a, b, c]: Triple): number | null {
  const pa = f.image[a], pb = f.image[b], pc = f.image[c];
  if (!pa || !pb || !pc) return null;
  const k = f.aspect ?? DEFAULT_IMAGE_ASPECT;
  const flat = (p: Landmark): Landmark => ({ x: p.x * k, y: p.y, z: 0, visibility: p.visibility });
  const v = jointAngle(flat(pa), flat(pb), flat(pc));
  return Number.isFinite(v) ? v : null;
}

/** 좌우 중 평균 visibility가 높은 쪽의 사진 위 2D 각도. 그쪽이 안 보이면 null. */
export function betterSideImageAngle(f: PoseFrame, left: Triple, right: Triple): number | null {
  const side = meanVisibility(f, right) > meanVisibility(f, left) ? right : left;
  if (!visibleEnough(f, side, MIN_VISIBILITY)) return null;
  return imageAngleOf(f, side);
}

/** 옆에서 찍는 팔 운동(티바로우·랫풀다운·로프 푸시다운)의 반복 신호 */
export const armImageAngle = (f: PoseFrame) => betterSideImageAngle(f, L_ARM, R_ARM);

/** 팔 하나의 world 각도. 그 팔이 안 보이면 null(번갈아 컬이 팔마다 따로 본다). */
export function armAngleOf(f: PoseFrame, side: SetSide): number | null {
  const arm = side === 'left' ? L_ARM : R_ARM;
  return visibleEnough(f, arm, MIN_VISIBILITY) ? angleOf(f, arm) : null;
}

/**
 * 한쪽 팔꿈치의 사진 위 2D 각도(번갈아 추적기). 정면에서 찍는 컬은 팔이 화면과 나란히 움직여 2D가 3D보다 정확하다.
 * 그 팔이 안 보이면 null.
 */
export function armImageAngleOf(f: PoseFrame, side: SetSide): number | null {
  const arm = side === 'left' ? L_ARM : R_ARM;
  return visibleEnough(f, arm, MIN_VISIBILITY) ? imageAngleOf(f, arm) : null;
}

// 엉덩이 각(어깨-엉덩이-무릎), 팔 벌림(엉덩이-어깨-팔꿈치), 플라이 벌림(반대쪽 어깨-어깨-팔꿈치)
export const L_HIPANGLE: Triple = [LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE];
export const R_HIPANGLE: Triple = [LM.R_SHOULDER, LM.R_HIP, LM.R_KNEE];
export const L_RAISE: Triple = [LM.L_HIP, LM.L_SHOULDER, LM.L_ELBOW];
export const R_RAISE: Triple = [LM.R_HIP, LM.R_SHOULDER, LM.R_ELBOW];
export const L_FLY: Triple = [LM.R_SHOULDER, LM.L_SHOULDER, LM.L_ELBOW];
export const R_FLY: Triple = [LM.L_SHOULDER, LM.R_SHOULDER, LM.R_ELBOW];
// 발목 각(무릎-발목-발끝, 카프 레이즈), 몸 일직선(어깨-엉덩이-발목, 사이드 플랭크)
export const L_CALF: Triple = [LM.L_KNEE, LM.L_ANKLE, LM.L_FOOT_INDEX];
export const R_CALF: Triple = [LM.R_KNEE, LM.R_ANKLE, LM.R_FOOT_INDEX];
const L_BODY: Triple = [LM.L_SHOULDER, LM.L_HIP, LM.L_ANKLE];
const R_BODY: Triple = [LM.R_SHOULDER, LM.R_HIP, LM.R_ANKLE];

/**
 * 누워서 미는 운동(벤치프레스)의 팔 뻗음: 손목이 어깨보다 위로 올라간 높이를 팔 길이(어깨→팔꿈치→손목, 사진 위)로 나눈 값 ×100.
 * 팔을 위로 다 펴면 약 100, 덤벨이 가슴 옆에 오면 0 근처나 그 아래다. 어깨·손목이 더 잘 보이는 쪽 한 팔을 본다.
 * 팔꿈치 각도는 바닥에서 덤벨이 팔꿈치를 가려 점이 튀어(2026-12-30 촬영, 바닥에서 60°→148°→60°) 한 번을 두 번으로 세거나 놓쳤다.
 * 손목은 덤벨과 같이 움직여 잘 잡히고, 팔 길이로 나눠 카메라 거리와 상관없다.
 */
export function pressLift(f: PoseFrame): number | null {
  const arm = vis(f, LM.R_SHOULDER) + vis(f, LM.R_WRIST) > vis(f, LM.L_SHOULDER) + vis(f, LM.L_WRIST) ? R_ARM : L_ARM;
  const [s, e, w] = arm.map((i) => f.image[i]);
  if (!s || !e || !w || Math.min(s.visibility ?? 0, w.visibility ?? 0) < MIN_VISIBILITY) return null;
  const k = f.aspect ?? DEFAULT_IMAGE_ASPECT;
  const len = Math.hypot((s.x - e.x) * k, s.y - e.y) + Math.hypot((e.x - w.x) * k, e.y - w.y);
  if (!(len > 0)) return null;
  return ((s.y - w.y) / len) * 100;
}

/** 양팔 평균. 한쪽만 보이면 그쪽, 둘 다 안 보이면 null. */
export function meanVisibleArms(f: PoseFrame): number | null {
  const l = visibleEnough(f, L_ARM, MIN_VISIBILITY) ? angleOf(f, L_ARM) : null;
  const r = visibleEnough(f, R_ARM, MIN_VISIBILITY) ? angleOf(f, R_ARM) : null;
  if (l !== null && r !== null) return (l + r) / 2;
  return l ?? r;
}

/** 좌우 두 각도의 평균. 한쪽만 보이면 그쪽, 둘 다 안 보이면 null. */
export function meanVisible(f: PoseFrame, left: Triple, right: Triple): number | null {
  const l = visibleEnough(f, left, MIN_VISIBILITY) ? angleOf(f, left) : null;
  const r = visibleEnough(f, right, MIN_VISIBILITY) ? angleOf(f, right) : null;
  if (l !== null && r !== null) return (l + r) / 2;
  return l ?? r;
}

export const vis = (f: PoseFrame, i: number) => f.image[i]?.visibility ?? 0;

type P3 = { x: number; y: number; z: number };
const mid3 = (a: P3, b: P3): P3 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });

/**
 * 몸통의 world 좌표 양 끝점(어깨 중점·엉덩이 중점). 가시성 판단은 image visibility, 좌표는 world를 쓴다
 * (world에는 visibility 신뢰도가 없고, 화면 비율 왜곡은 image 좌표에만 있다).
 * 양쪽 어깨·엉덩이가 모두 보이면 중점. 아니면 같은 쪽 어깨·엉덩이가 둘 다 보이는 쪽(두 점 visibility의
 * 작은 값이 더 큰 쪽)을 쓴다. world에서 반대편끼리 짝지으면 z 차이가 섞여 기울기가 왜곡되기 때문이다.
 * 같은 쪽 짝이 없으면 null.
 */
function torsoEndsWorld(f: PoseFrame): { sh: P3; hip: P3 } | null {
  const ok = (i: number) => vis(f, i) >= MIN_VISIBILITY && f.world[i] !== undefined;
  if ([LM.L_SHOULDER, LM.R_SHOULDER, LM.L_HIP, LM.R_HIP].every(ok)) {
    return {
      sh: mid3(f.world[LM.L_SHOULDER]!, f.world[LM.R_SHOULDER]!),
      hip: mid3(f.world[LM.L_HIP]!, f.world[LM.R_HIP]!),
    };
  }
  const sides = [[LM.L_SHOULDER, LM.L_HIP], [LM.R_SHOULDER, LM.R_HIP]] as const;
  const usable = sides.filter(([s, h]) => ok(s) && ok(h));
  if (usable.length === 0) return null;
  const [s, h] = usable.reduce((best, c) =>
    Math.min(vis(f, c[0]), vis(f, c[1])) > Math.min(vis(f, best[0]), vis(f, best[1])) ? c : best,
  );
  return { sh: f.world[s]!, hip: f.world[h]! };
}

/**
 * 몸통(어깨→엉덩이, world 좌표)이 수평면에서 기운 각도(0 = 수평, 90 = 수직).
 * world는 미터 단위라 화면 비율에 영향받지 않는다. 기울기 = atan2(|dy|, hypot(dx, dz)).
 * 어깨나 엉덩이가 안 보이거나 값이 유한하지 않으면 null.
 */
/** 몸통(어깨→엉덩이, world)이 수평에서 기운 각도. 0 = 수평. 안 보이면 null. */
export function torsoTiltFromHorizontal(f: PoseFrame): number | null {
  const e = torsoEndsWorld(f);
  if (!e) return null;
  const dy = Math.abs(e.hip.y - e.sh.y), dh = Math.hypot(e.hip.x - e.sh.x, e.hip.z - e.sh.z);
  if (dy === 0 && dh === 0) return null;
  const a = (Math.atan2(dy, dh) * 180) / Math.PI;
  return Number.isFinite(a) ? a : null;
}

/** 엎드림·누움(푸시업·벤치): 몸통이 수평에서 35° 이내 */
export function lyingReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a <= READY_TORSO_TOL_DEG;
}

/**
 * 엎드림(푸시업)으로 볼 어깨→무릎 선의 수평 기울기 상한(world). 무릎 대고 하는 푸시업도 들어오게 넉넉히.
 * 영상으로 맞춤: 실제 푸시업은 90%가 37~55° 이하(앞·비스듬히 찍은 12/16·12/17은 최대 48~55°), 허리 숙임은 중앙값 54°.
 * 45°면 12/16 푸시업이 보정을 늦게 끝내 반복을 놓쳤고, 60°면 12/30 허리 숙임에서 세트가 다시 시작됐다.
 */
const PRONE_MAX_KNEE_LINE_DEG = 55;

/**
 * 엎드림(푸시업): 몸통이 수평에서 35° 이내이고, 어깨→무릎 선도 수평에서 45° 이내(world, 몸통 판정과 같은 방식).
 * 몸통만 보면 서서 허리를 숙인 자세도 들어온다(2026-12-30 촬영: 손잡이를 집으려 숙였을 때 세트가 시작되어
 * 걸어 다니는 팔 움직임을 반복으로 셌다). 숙인 자세는 무릎이 어깨 한참 아래에 있어 어깨→무릎 선이 서 있다.
 */
export function proneReady(f: PoseFrame): boolean | null {
  const lying = lyingReady(f);
  if (lying !== true) return lying;
  const side = vis(f, LM.R_SHOULDER) + vis(f, LM.R_KNEE) > vis(f, LM.L_SHOULDER) + vis(f, LM.L_KNEE)
    ? ([LM.R_SHOULDER, LM.R_KNEE] as const) : ([LM.L_SHOULDER, LM.L_KNEE] as const);
  if (!visibleEnough(f, side, MIN_VISIBILITY)) return null;
  const sh = f.world[side[0]], kn = f.world[side[1]];
  if (!sh || !kn) return null;
  const tilt = (Math.atan2(Math.abs(kn.y - sh.y), Math.hypot(kn.x - sh.x, kn.z - sh.z)) * 180) / Math.PI;
  return Number.isFinite(tilt) ? tilt <= PRONE_MAX_KNEE_LINE_DEG : null;
}

/** 서 있음(스쿼트): 몸통이 수직에서 35° 이내 */
export function uprightReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a >= 90 - READY_TORSO_TOL_DEG;
}

/**
 * 팔을 위로 뻗고 있음: 보이는 쪽(가시성 높은 쪽) 어깨·팔꿈치·손목과 코가 보이고, 그쪽 손목이 코보다 위(image y가 작음)이고
 * 그쪽 팔꿈치가 minElbow 이상. 측면에서는 먼 팔이 가려지므로 한쪽만 본다. angle은 world(angleOf)나 사진 위 2D(imageAngleOf).
 */
function armUpHolding(f: PoseFrame, angle: (f: PoseFrame, t: Triple) => number | null, minElbow: number): boolean | null {
  const arm = meanVisibility(f, R_ARM) > meanVisibility(f, L_ARM) ? R_ARM : L_ARM;
  if (!visibleEnough(f, [LM.NOSE, ...arm], MIN_VISIBILITY)) return null;
  const a = angle(f, arm);
  if (a === null) return null;
  return f.image[arm[2]]!.y < f.image[LM.NOSE]!.y && a >= minElbow;
}

/** 측면 매달림(행잉 니 레이즈 시작 자세): 팔을 위로 뻗고 world 팔꿈치 150° 이상 */
export const sideHangHolding = (f: PoseFrame) => armUpHolding(f, angleOf, DEAD_HANG_MIN_ELBOW);

/** 위로 뻗음(랫풀다운 시작 자세)으로 볼 사진 위 2D 팔꿈치 각도 하한. 2026-12-30 촬영: 다 뻗은 팔 2D 163~178° */
const REACH_MIN_IMAGE_ELBOW = 155;

/**
 * 앉아서 위로 뻗음(랫풀다운 시작 자세): sideHangHolding과 같지만 팔꿈치를 사진 위 2D로 155° 이상 본다.
 * world 각도로는 다 뻗은 팔도 138~148°로 읽혀 시작하지 못했다(2026-12-30).
 */
export const sideReachHolding = (f: PoseFrame) => armUpHolding(f, imageAngleOf, REACH_MIN_IMAGE_ELBOW);

export function deadHangHolding(f: PoseFrame): boolean | null {
  const needed = [LM.NOSE, ...L_ARM, ...R_ARM];
  if (!visibleEnough(f, needed, MIN_VISIBILITY)) return null;
  const l = angleOf(f, L_ARM), r = angleOf(f, R_ARM);
  if (l === null || r === null) return null;
  const noseY = f.image[LM.NOSE]!.y;
  const wristsUp = f.image[LM.L_WRIST]!.y < noseY && f.image[LM.R_WRIST]!.y < noseY;
  return wristsUp && l >= DEAD_HANG_MIN_ELBOW && r >= DEAD_HANG_MIN_ELBOW;
}

/** 몸이 숙여 있어도 됨(티바로우): 몸통이 수평에서 20° 넘게 일어나 있음(엎드려 눕지 않음) */
export function bentReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a >= BENT_READY_MIN_DEG;
}

/** 서 있지 않으면 준비 자세로 보는 상한(몸통이 수평에서 이 각도 이하). 임시, 촬영으로 확인할 값 */
export const NOT_UPRIGHT_MAX_DEG = 70;

/**
 * 서 있지만 않음(원암 로우·힙 쓰러스트): 몸통이 수평에서 70° 이하.
 * 원암 로우는 벤치에 손·무릎을 짚어 몸통이 거의 가로(0~10°)이고, 힙 쓰러스트는 등 윗부분을 벤치에 기대고
 * 엉덩이를 내려 몸통이 낮다(대략 20~45°, 맨 위에서는 거의 가로). 똑바로 선 자세(~90°)만 거른다. 임시, 촬영으로 확인할 값.
 */
export function notUprightReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a <= NOT_UPRIGHT_MAX_DEG;
}

/**
 * 플랭크 버티기: 몸통이 수평에서 35° 이내이고, 보이는 쪽 팔꿈치 또는 손목이 어깨보다 아래(world y가 큼)에 있다.
 * 팔이 안 보이면 null. 임시, 촬영으로 맞춤.
 */
export function plankHolding(f: PoseFrame): boolean | null {
  const lying = lyingReady(f);
  if (lying === null) return null;
  const side = vis(f, LM.R_SHOULDER) + vis(f, LM.R_ELBOW) > vis(f, LM.L_SHOULDER) + vis(f, LM.L_ELBOW)
    ? ([LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST] as const)
    : ([LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST] as const);
  if (!visibleEnough(f, [side[0], side[1]], MIN_VISIBILITY)) return null;
  const sh = f.world[side[0]], el = f.world[side[1]], wr = f.world[side[2]];
  if (!sh || !el) return null;
  const wristOk = visibleEnough(f, [side[2]], MIN_VISIBILITY) && wr !== undefined && wr.y > sh.y;
  return lying && (el.y > sh.y || wristOk);
}

/**
 * 사이드 플랭크 버티기(정면, 가슴이 카메라 쪽): 아래 셋을 모두 만족하면 true, 판단할 관절이 안 보이면 null.
 * 1. 몸통이 수평에서 35° 이내(lyingReady)
 * 2. 왼쪽 또는 오른쪽 중 하나에서 팔꿈치 또는 손목이 같은 쪽 어깨보다 아래(world y가 큼, 받치는 팔)
 * 3. 가시성 높은 쪽 어깨–엉덩이–발목 world 각도가 180°에서 30° 이내(정면에서 처짐은 화면 안 움직임이고, 일직선인지는 투영해도 유지된다).
 *    발목으로 실패하면 어깨–엉덩이–무릎이 30° 이내인지 본다(무릎 짚은 쉬운 단계는 정강이가 뒤로 접혀 발목이 일직선 밖에 있다)
 * 받치는 쪽(왼쪽·오른쪽)은 루틴이 정하고 이 판정은 쪽을 가리지 않는다. 임시, 촬영으로 맞춤.
 */
export function sidePlankHolding(f: PoseFrame): boolean | null {
  const lying = lyingReady(f);
  if (lying === null) return null;
  const below = (s: number, j: number) =>
    vis(f, s) >= MIN_VISIBILITY && vis(f, j) >= MIN_VISIBILITY && f.world[s] !== undefined && f.world[j] !== undefined
      ? f.world[j]!.y > f.world[s]!.y
      : null;
  const supports = [
    below(LM.L_SHOULDER, LM.L_ELBOW), below(LM.L_SHOULDER, LM.L_WRIST),
    below(LM.R_SHOULDER, LM.R_ELBOW), below(LM.R_SHOULDER, LM.R_WRIST),
  ];
  if (supports.every((v) => v === null)) return null;
  const straight = (a: number | null) => (a === null ? null : Math.abs(180 - a) <= SIDE_PLANK_MAX_SAG_DEG);
  const byAnkle = straight(betterSideAngle(f, L_BODY, R_BODY));
  const byKnee = byAnkle === true ? true : straight(betterSideAngle(f, L_HIPANGLE, R_HIPANGLE));
  // 둘 중 하나라도 일직선이면 true, 둘 다 못 보면 null(정강이가 몸 뒤로 가려 발목만 안 보여도 무릎으로 본다)
  const line = byAnkle === true || byKnee === true ? true : byAnkle === null && byKnee === null ? null : false;
  if (line === null) return null;
  return lying && supports.some((v) => v === true) && line;
}

/**
 * 노르딕 컬 신호: 보이는 쪽 world 허벅지(무릎→엉덩이)가 수직과 이루는 각도(도, 0~90).
 * 무릎 꿇고 선 자세 ~0~10°, 바닥 근처 ~70~80°. 발목은 쓰지 않는다(발을 걸면 가려짐). 안 보이면 null.
 */
export function thighTiltWorld(f: PoseFrame): number | null {
  const [, hip, knee] = meanVisibility(f, R_HIPANGLE) > meanVisibility(f, L_HIPANGLE) ? R_HIPANGLE : L_HIPANGLE;
  if (!visibleEnough(f, [hip, knee], MIN_VISIBILITY)) return null;
  const h = f.world[hip], k = f.world[knee];
  if (!h || !k) return null;
  const dy = Math.abs(h.y - k.y), dh = Math.hypot(h.x - k.x, h.z - k.z);
  if (dy === 0 && dh === 0) return null;
  const a = (Math.atan2(dh, dy) * 180) / Math.PI;
  return Number.isFinite(a) ? a : null;
}

export const IDLE_END_MS = 5000;
