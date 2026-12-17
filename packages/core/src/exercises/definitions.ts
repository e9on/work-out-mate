import type { PoseFrame } from '../types';
import { LM } from '../types';
import { jointAngle } from '../pose/angles';
import { visibleEnough } from '../pose/signal';
import type { RepConfig } from '../counter/repCounter';
import type { AdaptiveConfig } from '../counter/adaptiveRepCounter';
import type { HoldConfig } from '../counter/holdTimer';
import type { Variant } from './variant';
import type { SetSide } from '../session/model';

export type ExerciseId =
  | 'squat' | 'pushup' | 'dumbbellBench' | 'pullup' | 'negative' | 'deadHang'
  | 'plank' | 'lunge' | 'dumbbellFly' | 'lateralRaise' | 'dumbbellCurl' | 'hammerCurl'
  | 'ropePushdown' | 'latPulldown' | 'tbarRow' | 'romanianDeadlift' | 'deadlift'
  | 'shoulderPress' | 'overheadPress' | 'overheadTricepsExtension'
  | 'oneArmRow' | 'bulgarianSplitSquat' | 'hipThrust'
  | 'invertedRow' | 'inclineDumbbellPress' | 'preacherCurl'
  | 'hangingKneeRaise' | 'sidePlank' | 'calfRaise' | 'nordicCurl' | 'gluteBridge';

/** 어느 도구로든 한쪽씩 할 수 있는 운동(왼쪽 세트 뒤 오른쪽 세트). 도구별 판단은 isUnilateral. 엔진의 가까운 쪽이 곧 일하는 쪽이다. */
export const UNILATERAL_EXERCISES: ReadonlySet<ExerciseId> = new Set<ExerciseId>([
  'lunge', 'dumbbellCurl', 'hammerCurl', 'oneArmRow', 'bulgarianSplitSquat', 'preacherCurl', 'sidePlank',
]);

/** 시작 방식: 'calibrate' 준비 자세 보정 / 'pose' 시작 자세를 잡으면 시작 / 'visible' 몸이 보이면 바로 시작 */
export type StartMode = 'calibrate' | 'pose' | 'visible';

type ExerciseCommon = {
  start: StartMode;
  /** 시작한 뒤 이 시간(ms) 동안 아무 진행이 없으면 세션을 끝낸다 */
  idleEndMs: number;
  /** start === 'pose'일 때 시작 자세인지. 판단할 관절이 안 보이면 null */
  startPose?(f: PoseFrame): boolean | null;
};

type RepExerciseBase = ExerciseCommon & {
  id: Exclude<ExerciseId, 'deadHang' | 'plank' | 'sidePlank'>;
  kind: 'reps';
  signal(f: PoseFrame): number | null;
};
/** 고정 임계값 카운터(RepCounter)를 쓰는 운동 */
export type FixedRepExerciseDef = RepExerciseBase & { mode: 'fixed'; rep: RepConfig };
/** 준비 자세 기준 카운터(AdaptiveRepCounter)를 쓰는 운동 */
export type AdaptiveRepExerciseDef = RepExerciseBase & {
  mode: 'adaptive';
  adaptive: AdaptiveConfig;
  /** 이 프레임이 준비 자세인지(보정 중에만 쓴다). 판단할 관절이 안 보이면 null */
  ready(f: PoseFrame): boolean | null;
};
/** `mode`가 'adaptive'면 준비 자세 기준, 'fixed'면 `rep` 고정 임계값. */
export type RepExerciseDef = FixedRepExerciseDef | AdaptiveRepExerciseDef;
export type HoldExerciseDef = ExerciseCommon & {
  id: 'deadHang' | 'plank' | 'sidePlank';
  kind: 'hold';
  holding(f: PoseFrame): boolean | null;
  hold: HoldConfig;
};
export type ExerciseDef = RepExerciseDef | HoldExerciseDef;

/** 신호에 거는 EMA 계수. */
export const EMA_ALPHA = 0.5;

// 임계값은 출발점이다. Task 10에서 녹화 데이터로 조정한다. 모아 두는 곳은 이 파일.
const COMMON = { minRepMs: 500, pauseAfterMs: 1500 } as const;
const REP_CFG = {
  pullup: { restSide: 'high', enter: 140, turn: 80, exit: 155, ...COMMON },
  negative: { restSide: 'low', enter: 100, turn: 140, exit: 95, countAt: 'turn', ...COMMON, minRepMs: 250 },
  // 임시, 촬영으로 맞춤: 로프 푸시다운(위에서 굽힌 자세 ~60~100° → 아래 편 ~165°, 윗자세가 90~100°여도 복귀를 잡도록 exit 105)
  ropePushdown: { restSide: 'low', enter: 115, turn: 150, exit: 105, ...COMMON },
  // 임시, 촬영으로 맞춤: 랫풀다운(위에서 편 ~165° → 가슴까지 당김 ~70~90°). 턱걸이와 같은 방식
  latPulldown: { restSide: 'high', enter: 140, turn: 95, exit: 155, ...COMMON },
  // 임시, 촬영으로 맞춤: 티바로우(아래 편 ~165° → 당김 ~80~100°)
  tbarRow: { restSide: 'high', enter: 140, turn: 105, exit: 155, ...COMMON },
  // 임시, 촬영으로 맞춤: 행잉 니 레이즈(엉덩이 각, 편 매달림 ~175° → 무릎 든 ~80~100°)
  hangingKneeRaise: { restSide: 'high', enter: 150, turn: 120, exit: 160, ...COMMON },
} satisfies Record<string, RepConfig>;
// 준비 자세 기준(Task 6b). 실측(S23): 푸시업 준비 166~169, 반복 사이 맨 위 155~157, 바닥 90~114.
// 바닥 = 준비 자세 - depth, 시작 = 직전 최고점 - startDrop, 복귀 = 이번 최저점 + rebound.
const CALIBRATE = { calibrateMs: 700, calibrateTol: 8, calibrateTimeoutMs: 3000 } as const;
const ADAPTIVE_CFG = {
  squat: { restSide: 'high', depth: 60, rebound: 35, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  pushup: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  dumbbellBench: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // 아래 값은 모두 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
  // 런지: 앞무릎 ~170° → ~95°
  lunge: { restSide: 'high', depth: 55, rebound: 30, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  // 플라이: 반대쪽 어깨-어깨-팔꿈치 각도. 위에서 모은 ~90° → 벌린 ~165°
  dumbbellFly: { restSide: 'low', depth: 45, rebound: 25, startDrop: 10, defaultBaseline: 90, minBaseline: 120, ...CALIBRATE, ...COMMON },
  // 레터럴 레이즈: 엉덩이-어깨-팔꿈치 각도. 내린 ~15° → 든 ~90°
  lateralRaise: { restSide: 'low', depth: 40, rebound: 25, startDrop: 10, defaultBaseline: 15, minBaseline: 40, ...CALIBRATE, ...COMMON },
  // 컬: 팔꿈치 ~170° → ~50°
  dumbbellCurl: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  hammerCurl: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // RDL: 어깨-엉덩이-무릎(엉덩이 각) 선 ~175° → 숙인 ~90~110°
  romanianDeadlift: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 172, minBaseline: 150, ...CALIBRATE, ...COMMON },
  // 데드리프트: 매 반복 바닥에서 시작해 바닥으로 돌아오므로 쉬는 자세는 바닥(엉덩이 각 ~80°) → 선 ~178°.
  // 'low'라 minBaseline은 상한이다(130°보다 편 자세, 즉 선 자세는 준비 자세로 잡지 않음).
  // 선 자세로 기다리는 동안은 보정 시계를 멈춘다(서서 3초 넘게 기다리면 기본값 80으로 잡혀
  // 바닥 엉덩이 각 110~120°인 사람이 0회가 되던 문제). 바닥에 내려온 뒤의 시간만 타임아웃에 센다.
  deadlift: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 80, minBaseline: 130, pauseClockOutsideLimit: true, ...CALIBRATE, ...COMMON },
  // 새 운동(2026-12-11), 모두 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
  // 덤벨 숄더 프레스: 어깨 높이로 내린 ~90° → 머리 위 ~170°. 'low'라 minBaseline은 상한(130°보다 편 자세는 준비 자세 아님)
  shoulderPress: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 90, minBaseline: 130, ...CALIBRATE, ...COMMON },
  // 바벨 오버헤드 프레스: 바를 쇄골 앞에 둔 ~70° → 머리 위 ~170°
  overheadPress: { restSide: 'low', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 75, minBaseline: 120, ...CALIBRATE, ...COMMON },
  // 오버헤드 트라이셉스 익스텐션: 머리 위로 편 ~170° → 머리 뒤로 내린 ~80°
  overheadTricepsExtension: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // 원암 덤벨 로우: 팔꿈치, 아래로 편 ~165° → 당긴 ~80°(티바로우와 같은 범위)
  oneArmRow: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // 불가리안 스플릿 스쿼트: 앞무릎 ~170° → ~100°(런지와 같은 값)
  bulgarianSplitSquat: { restSide: 'high', depth: 55, rebound: 30, startDrop: 10, defaultBaseline: 170, minBaseline: 150, ...CALIBRATE, ...COMMON },
  // 힙 쓰러스트: 엉덩이 각(어깨-엉덩이-무릎), 내린 ~100° → 올린 ~175°. 'low'라 minBaseline은 상한(140°보다 편 자세는 준비 자세 아님)
  hipThrust: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 100, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // 맨몸 작업 새 운동(2026-12-12), 모두 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
  // 인버티드 로우: 편 ~165° → 당긴 ~80°(원암 로우와 같은 값)
  invertedRow: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // 인클라인 덤벨 프레스: 덤벨 벤치프레스와 같은 값
  inclineDumbbellPress: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // 프리처 컬: 덤벨 컬과 같은 값(편 ~170° → ~50°)
  preacherCurl: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  // 카프 레이즈: 발목 각(무릎-발목-발끝), 내린 ~110°(계단 턱 끝 ~90°) → 든 ~140°. 'low'라 minBaseline은 상한
  calfRaise: { restSide: 'low', depth: 20, rebound: 10, startDrop: 5, defaultBaseline: 110, minBaseline: 130, ...CALIBRATE, ...COMMON },
  // 노르딕 햄스트링 컬: 허벅지가 수직과 이루는 각, 무릎 꿇고 선 ~5° → 내려간 ~70°. 처음엔 짧은 범위라 depth를 작게. 'low'라 minBaseline은 상한
  nordicCurl: { restSide: 'low', depth: 25, rebound: 12, startDrop: 6, defaultBaseline: 5, minBaseline: 30, ...CALIBRATE, ...COMMON },
  // 글루트 브리지: 엉덩이 각, 내린 ~135° → 올린 ~175°. 'low'라 minBaseline은 상한
  gluteBridge: { restSide: 'low', depth: 25, rebound: 15, startDrop: 8, defaultBaseline: 135, minBaseline: 155, ...CALIBRATE, ...COMMON },
} satisfies Record<string, AdaptiveConfig>;
const HOLD_CFG: HoldConfig = { startAfterMs: 300, graceMs: 500 };
const MIN_VISIBILITY = 0.5;
const DEAD_HANG_MIN_ELBOW = 150;
/** 사이드 플랭크: 어깨–엉덩이–발목(무릎 짚은 단계는 어깨–엉덩이–무릎)이 일직선(180°)에서 이 각도까지 벗어나도 버티는 중으로 본다. 임시, 촬영으로 맞춤 */
const SIDE_PLANK_MAX_SAG_DEG = 30;
/** 준비 자세 확인: 몸통이 수평(푸시업·벤치) 또는 수직(스쿼트)에서 이 각도 이내 */
const READY_TORSO_TOL_DEG = 35;

type Triple = readonly [number, number, number];
const L_ARM: Triple = [LM.L_SHOULDER, LM.L_ELBOW, LM.L_WRIST];
const R_ARM: Triple = [LM.R_SHOULDER, LM.R_ELBOW, LM.R_WRIST];
const L_LEG: Triple = [LM.L_HIP, LM.L_KNEE, LM.L_ANKLE];
const R_LEG: Triple = [LM.R_HIP, LM.R_KNEE, LM.R_ANKLE];

/** world 좌표 각도. NaN/Infinity는 null로 바꿔 Ema 오염을 막는다. */
function angleOf(f: PoseFrame, [a, b, c]: Triple): number | null {
  const pa = f.world[a], pb = f.world[b], pc = f.world[c];
  if (!pa || !pb || !pc) return null;
  const v = jointAngle(pa, pb, pc);
  return Number.isFinite(v) ? v : null;
}

function meanVisibility(f: PoseFrame, t: Triple): number {
  return t.reduce((s, i) => s + (f.image[i]?.visibility ?? 0), 0) / t.length;
}

/** 좌우 중 평균 visibility가 높은 쪽의 각도. 그쪽이 안 보이면 null. */
function betterSideAngle(f: PoseFrame, left: Triple, right: Triple): number | null {
  const side = meanVisibility(f, right) > meanVisibility(f, left) ? right : left;
  if (!visibleEnough(f, side, MIN_VISIBILITY)) return null;
  return angleOf(f, side);
}

const armAngle = (f: PoseFrame) => betterSideAngle(f, L_ARM, R_ARM);

/** 팔 하나의 world 각도. 그 팔이 안 보이면 null(번갈아 컬이 팔마다 따로 본다). */
export function armAngleOf(f: PoseFrame, side: SetSide): number | null {
  const arm = side === 'left' ? L_ARM : R_ARM;
  return visibleEnough(f, arm, MIN_VISIBILITY) ? angleOf(f, arm) : null;
}

// 엉덩이 각(어깨-엉덩이-무릎), 팔 벌림(엉덩이-어깨-팔꿈치), 플라이 벌림(반대쪽 어깨-어깨-팔꿈치)
const L_HIPANGLE: Triple = [LM.L_SHOULDER, LM.L_HIP, LM.L_KNEE];
const R_HIPANGLE: Triple = [LM.R_SHOULDER, LM.R_HIP, LM.R_KNEE];
const L_RAISE: Triple = [LM.L_HIP, LM.L_SHOULDER, LM.L_ELBOW];
const R_RAISE: Triple = [LM.R_HIP, LM.R_SHOULDER, LM.R_ELBOW];
const L_FLY: Triple = [LM.R_SHOULDER, LM.L_SHOULDER, LM.L_ELBOW];
const R_FLY: Triple = [LM.L_SHOULDER, LM.R_SHOULDER, LM.R_ELBOW];
// 발목 각(무릎-발목-발끝, 카프 레이즈), 몸 일직선(어깨-엉덩이-발목, 사이드 플랭크)
const L_CALF: Triple = [LM.L_KNEE, LM.L_ANKLE, LM.L_FOOT_INDEX];
const R_CALF: Triple = [LM.R_KNEE, LM.R_ANKLE, LM.R_FOOT_INDEX];
const L_BODY: Triple = [LM.L_SHOULDER, LM.L_HIP, LM.L_ANKLE];
const R_BODY: Triple = [LM.R_SHOULDER, LM.R_HIP, LM.R_ANKLE];

/** 양팔 평균. 한쪽만 보이면 그쪽, 둘 다 안 보이면 null. */
function meanVisibleArms(f: PoseFrame): number | null {
  const l = visibleEnough(f, L_ARM, MIN_VISIBILITY) ? angleOf(f, L_ARM) : null;
  const r = visibleEnough(f, R_ARM, MIN_VISIBILITY) ? angleOf(f, R_ARM) : null;
  if (l !== null && r !== null) return (l + r) / 2;
  return l ?? r;
}

/** 좌우 두 각도의 평균. 한쪽만 보이면 그쪽, 둘 다 안 보이면 null. */
function meanVisible(f: PoseFrame, left: Triple, right: Triple): number | null {
  const l = visibleEnough(f, left, MIN_VISIBILITY) ? angleOf(f, left) : null;
  const r = visibleEnough(f, right, MIN_VISIBILITY) ? angleOf(f, right) : null;
  if (l !== null && r !== null) return (l + r) / 2;
  return l ?? r;
}

const vis = (f: PoseFrame, i: number) => f.image[i]?.visibility ?? 0;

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
function torsoTiltFromHorizontal(f: PoseFrame): number | null {
  const e = torsoEndsWorld(f);
  if (!e) return null;
  const dy = Math.abs(e.hip.y - e.sh.y), dh = Math.hypot(e.hip.x - e.sh.x, e.hip.z - e.sh.z);
  if (dy === 0 && dh === 0) return null;
  const a = (Math.atan2(dy, dh) * 180) / Math.PI;
  return Number.isFinite(a) ? a : null;
}

/** 엎드림·누움(푸시업·벤치): 몸통이 수평에서 35° 이내 */
function lyingReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a <= READY_TORSO_TOL_DEG;
}

/** 서 있음(스쿼트): 몸통이 수직에서 35° 이내 */
function uprightReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a >= 90 - READY_TORSO_TOL_DEG;
}

/**
 * 측면 매달림(행잉 니 레이즈 시작 자세): 보이는 쪽(가시성 높은 쪽) 어깨·팔꿈치·손목과 코가 보이고,
 * 그쪽 손목이 코보다 위(image y가 작음)이고 그쪽 팔꿈치가 150° 이상. 측면에서는 먼 팔이 가려지므로 한쪽만 본다.
 */
function sideHangHolding(f: PoseFrame): boolean | null {
  const arm = meanVisibility(f, R_ARM) > meanVisibility(f, L_ARM) ? R_ARM : L_ARM;
  if (!visibleEnough(f, [LM.NOSE, ...arm], MIN_VISIBILITY)) return null;
  const a = angleOf(f, arm);
  if (a === null) return null;
  return f.image[arm[2]]!.y < f.image[LM.NOSE]!.y && a >= DEAD_HANG_MIN_ELBOW;
}

function deadHangHolding(f: PoseFrame): boolean | null {
  const needed = [LM.NOSE, ...L_ARM, ...R_ARM];
  if (!visibleEnough(f, needed, MIN_VISIBILITY)) return null;
  const l = angleOf(f, L_ARM), r = angleOf(f, R_ARM);
  if (l === null || r === null) return null;
  const noseY = f.image[LM.NOSE]!.y;
  const wristsUp = f.image[LM.L_WRIST]!.y < noseY && f.image[LM.R_WRIST]!.y < noseY;
  return wristsUp && l >= DEAD_HANG_MIN_ELBOW && r >= DEAD_HANG_MIN_ELBOW;
}

/** 몸이 숙여 있어도 됨(티바로우): 몸통이 수평에서 20° 넘게 일어나 있음(엎드려 눕지 않음) */
function bentReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a >= 20;
}

/** 서 있지 않으면 준비 자세로 보는 상한(몸통이 수평에서 이 각도 이하). 임시, 촬영으로 확인할 값 */
const NOT_UPRIGHT_MAX_DEG = 70;

/**
 * 서 있지만 않음(원암 로우·힙 쓰러스트): 몸통이 수평에서 70° 이하.
 * 원암 로우는 벤치에 손·무릎을 짚어 몸통이 거의 가로(0~10°)이고, 힙 쓰러스트는 등 윗부분을 벤치에 기대고
 * 엉덩이를 내려 몸통이 낮다(대략 20~45°, 맨 위에서는 거의 가로). 똑바로 선 자세(~90°)만 거른다. 임시, 촬영으로 확인할 값.
 */
function notUprightReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a <= NOT_UPRIGHT_MAX_DEG;
}

/**
 * 플랭크 버티기: 몸통이 수평에서 35° 이내이고, 보이는 쪽 팔꿈치 또는 손목이 어깨보다 아래(world y가 큼)에 있다.
 * 팔이 안 보이면 null. 임시, 촬영으로 맞춤.
 */
function plankHolding(f: PoseFrame): boolean | null {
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
function sidePlankHolding(f: PoseFrame): boolean | null {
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
function thighTiltWorld(f: PoseFrame): number | null {
  const [, hip, knee] = meanVisibility(f, R_HIPANGLE) > meanVisibility(f, L_HIPANGLE) ? R_HIPANGLE : L_HIPANGLE;
  if (!visibleEnough(f, [hip, knee], MIN_VISIBILITY)) return null;
  const h = f.world[hip], k = f.world[knee];
  if (!h || !k) return null;
  const dy = Math.abs(h.y - k.y), dh = Math.hypot(h.x - k.x, h.z - k.z);
  if (dy === 0 && dh === 0) return null;
  const a = (Math.atan2(dh, dy) * 180) / Math.PI;
  return Number.isFinite(a) ? a : null;
}

const IDLE_END_MS = 5000;

export const EXERCISES = {
  squat: {
    id: 'squat', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady, adaptive: ADAPTIVE_CFG.squat,
  },
  pushup: {
    id: 'pushup', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: lyingReady, adaptive: ADAPTIVE_CFG.pushup,
  },
  dumbbellBench: {
    id: 'dumbbellBench', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, ready: lyingReady, adaptive: ADAPTIVE_CFG.dumbbellBench,
  },
  // 사용자 결정: 턱걸이는 팔꿈치 각도로만 판별한다(코·손목·철봉 위치는 보지 않음).
  pullup: {
    id: 'pullup', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, startPose: deadHangHolding, rep: REP_CFG.pullup,
  },
  negative: {
    id: 'negative', kind: 'reps', mode: 'fixed', start: 'visible', idleEndMs: 8000,
    signal: meanVisibleArms, rep: REP_CFG.negative,
  },
  deadHang: {
    id: 'deadHang', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: deadHangHolding, hold: HOLD_CFG,
  },
  // 플랭크: 버티기(임시, 촬영으로 맞춤). 매달리기와 같은 방식(버티기는 holding만 보므로 startPose를 두지 않는다)
  plank: {
    id: 'plank', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: plankHolding, hold: HOLD_CFG,
  },
  // 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
  lunge: {
    id: 'lunge', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady, adaptive: ADAPTIVE_CFG.lunge,
  },
  dumbbellFly: {
    id: 'dumbbellFly', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => meanVisible(f, L_FLY, R_FLY), ready: lyingReady, adaptive: ADAPTIVE_CFG.dumbbellFly,
  },
  lateralRaise: {
    id: 'lateralRaise', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => meanVisible(f, L_RAISE, R_RAISE), ready: uprightReady, adaptive: ADAPTIVE_CFG.lateralRaise,
  },
  dumbbellCurl: {
    id: 'dumbbellCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady, adaptive: ADAPTIVE_CFG.dumbbellCurl,
  },
  hammerCurl: {
    id: 'hammerCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady, adaptive: ADAPTIVE_CFG.hammerCurl,
  },
  romanianDeadlift: {
    id: 'romanianDeadlift', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: uprightReady, adaptive: ADAPTIVE_CFG.romanianDeadlift,
  },
  deadlift: {
    id: 'deadlift', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    // 준비 자세는 바닥에서 바를 잡고 숙인 자세: 몸통이 수평에서 20° 넘게 일어나 있음(티바로우와 같음)
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: bentReady, adaptive: ADAPTIVE_CFG.deadlift,
  },
  // 케이블·티바: 턱걸이와 같은 고정 임계값 방식. 시작 자세는 몸통이 서 있음(티바로우는 숙여도 됨).
  ropePushdown: {
    id: 'ropePushdown', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: uprightReady, rep: REP_CFG.ropePushdown,
  },
  latPulldown: {
    id: 'latPulldown', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: uprightReady, rep: REP_CFG.latPulldown,
  },
  tbarRow: {
    id: 'tbarRow', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: armAngle, startPose: bentReady, rep: REP_CFG.tbarRow,
  },
  // 새 운동(2026-12-11): 준비 자세 보정 방식. 숄더 프레스는 정면이라 두 팔 평균, 나머지는 측면이라 잘 보이는 쪽.
  // 숄더 프레스는 앉아서, 오버헤드 프레스·트라이셉스는 서서(또는 앉아서) 하므로 몸통이 서 있으면 준비 자세다.
  shoulderPress: {
    id: 'shoulderPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, ready: uprightReady, adaptive: ADAPTIVE_CFG.shoulderPress,
  },
  overheadPress: {
    id: 'overheadPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady, adaptive: ADAPTIVE_CFG.overheadPress,
  },
  overheadTricepsExtension: {
    id: 'overheadTricepsExtension', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady, adaptive: ADAPTIVE_CFG.overheadTricepsExtension,
  },
  // 원암 로우는 벤치에 손·무릎을 짚어 몸통이 거의 가로라 서 있지만 않으면 준비 자세(notUprightReady). 측면이라 잘 보이는 쪽 팔
  oneArmRow: {
    id: 'oneArmRow', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady, adaptive: ADAPTIVE_CFG.oneArmRow,
  },
  bulgarianSplitSquat: {
    id: 'bulgarianSplitSquat', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_LEG, R_LEG), ready: uprightReady, adaptive: ADAPTIVE_CFG.bulgarianSplitSquat,
  },
  // 힙 쓰러스트는 등 윗부분을 벤치에 기대고 엉덩이를 내린 자세에서 시작한다. 몸통이 낮아(가로에 가까울 수 있음)
  // 20° 하한(bentReady)은 바른 자세를 거를 수 있어, 서 있지만 않으면 준비 자세로 본다(임시, 촬영으로 확인할 값)
  hipThrust: {
    id: 'hipThrust', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: notUprightReady, adaptive: ADAPTIVE_CFG.hipThrust,
  },
  // 인버티드 로우는 비스듬히 누워, 인클라인 덤벨 프레스는 기운 벤치에 기대어 하므로 서 있지만 않으면 준비 자세(측면이라 잘 보이는 쪽 팔)
  invertedRow: {
    id: 'invertedRow', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady, adaptive: ADAPTIVE_CFG.invertedRow,
  },
  inclineDumbbellPress: {
    id: 'inclineDumbbellPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady, adaptive: ADAPTIVE_CFG.inclineDumbbellPress,
  },
  // 프리처 컬은 받침대에 몸을 숙이므로 누워 있지만 않으면 준비 자세(bentReady). 카메라 쪽 팔
  preacherCurl: {
    id: 'preacherCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: bentReady, adaptive: ADAPTIVE_CFG.preacherCurl,
  },
  // 행잉 니 레이즈: 턱걸이처럼 시작 자세(매달림)를 잡으면 시작하는 고정 임계값 방식. 측면이라 한쪽 팔만 보고 매달림을 판단한다
  hangingKneeRaise: {
    id: 'hangingKneeRaise', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), startPose: sideHangHolding, rep: REP_CFG.hangingKneeRaise,
  },
  // 사이드 플랭크: 버티기(플랭크와 같은 방식, 한쪽씩). 정면 촬영
  sidePlank: {
    id: 'sidePlank', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: sidePlankHolding, hold: HOLD_CFG,
  },
  // 카프 레이즈: 선 자세에서 발목 각도(MediaPipe 발끝 점)
  calfRaise: {
    id: 'calfRaise', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_CALF, R_CALF), ready: uprightReady, adaptive: ADAPTIVE_CFG.calfRaise,
  },
  // 노르딕 햄스트링 컬: 무릎 꿇고 몸통을 세운 자세가 준비 자세. 신호는 허벅지 기울기(world)
  nordicCurl: {
    id: 'nordicCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: thighTiltWorld, ready: uprightReady, adaptive: ADAPTIVE_CFG.nordicCurl,
  },
  // 글루트 브리지: 바닥에 누운 자세가 준비 자세. 신호는 힙 쓰러스트와 같은 엉덩이 각
  gluteBridge: {
    id: 'gluteBridge', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: lyingReady, adaptive: ADAPTIVE_CFG.gluteBridge,
  },
} satisfies Record<ExerciseId, ExerciseDef>;

/** 문자열이 운동 id인가. 객체 기본 속성 이름(toString 등)은 거짓이다. */
export function isExerciseId(x: string): x is ExerciseId {
  return Object.prototype.hasOwnProperty.call(EXERCISES, x);
}

/** 방식별 정의 덮어쓰기. 없는 운동·방식은 EXERCISES 그대로 */
const VARIANT_DEFS: Partial<Record<ExerciseId, Partial<Record<Variant, { ready?: AdaptiveRepExerciseDef['ready'] }>>>> = {
  // 인클라인 푸시업은 손을 높은 곳에 짚어 몸통이 기울므로(lyingReady의 35°를 넘을 수 있음) 서 있지만 않으면,
  // 곧 몸통이 수평에서 70° 이하(notUprightReady, NOT_UPRIGHT_MAX_DEG)면 준비 자세다.
  // 반복 설정(ADAPTIVE_CFG.pushup)은 팔꿈치 각도 범위가 같아 그대로 쓴다(임시, 촬영으로 확인할 값)
  pushup: { incline: { ready: notUprightReady } },
};

/** 운동 정의에 방식별 덮어쓰기를 얹은 것. 덮어쓰기가 없으면 EXERCISES[ex] 그 객체를 낸다. */
export function exerciseDefFor(ex: ExerciseId, variant?: Variant): ExerciseDef {
  const base: ExerciseDef = EXERCISES[ex];
  const over = variant ? VARIANT_DEFS[ex]?.[variant] : undefined;
  if (!over) return base;
  return { ...base, ...over } as ExerciseDef;
}
