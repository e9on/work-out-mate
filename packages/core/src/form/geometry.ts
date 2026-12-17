import { HALPE } from './halpe';
import type { Kp2, KpFrame } from './halpe';
import type { Joint, RefKind, Segment } from './spec';
import { median } from './stats';

/** 0 왼쪽, 1 오른쪽 */
export type Side = 0 | 1;
/** p는 선 위의 한 점, dir은 단위 방향 벡터. 화면 픽셀 좌표(y는 아래가 +) */
export type Line = { p: { x: number; y: number }; dir: { x: number; y: number } };

/** SQUAT_RULES의 minScore, footMinScore와 같은 값 */
export const MIN_SCORE = 0.3;
export const FOOT_MIN_SCORE = 0.15;
/** 반복 값·중앙값을 잡는 시간 창(±ms). SQUAT_RULES.medianWindowMs와 같다 */
export const MEDIAN_WINDOW_MS = 150;

/** b를 꼭짓점으로 하는 2D 각도(도, 0~180). 길이 0이면 NaN */
export function angle2d(a: Kp2, b: Kp2, c: Kp2): number {
  const ux = a.x - b.x;
  const uy = a.y - b.y;
  const vx = c.x - b.x;
  const vy = c.y - b.y;
  const nu = Math.hypot(ux, uy);
  const nv = Math.hypot(vx, vy);
  if (nu === 0 || nv === 0) return NaN;
  const cos = (ux * vx + uy * vy) / (nu * nv);
  return (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
}

const MIN_FRAMES = 5;
const MIN_FLOOR_POINTS = 10;
const MIN_TOE_HEEL_POINTS = 6;
const BENCH_MAX_TILT_DEG = 30;
/** 직선 맞춤에 쓰는 점 수의 상한(쌍 기울기 약 4만 개) */
const MAX_FIT_POINTS = 300;

const JOINT_NAMES: Record<Joint, [number, number]> = {
  // 코는 쪽이 없는 점이라 양쪽이 같은 번호다
  nose: [HALPE.NOSE, HALPE.NOSE],
  ear: [HALPE.L_EAR, HALPE.R_EAR],
  shoulder: [HALPE.L_SHOULDER, HALPE.R_SHOULDER],
  // 반대편 어깨: 왼쪽(0)이면 오른쪽 어깨, 오른쪽(1)이면 왼쪽 어깨
  oppShoulder: [HALPE.R_SHOULDER, HALPE.L_SHOULDER],
  elbow: [HALPE.L_ELBOW, HALPE.R_ELBOW],
  wrist: [HALPE.L_WRIST, HALPE.R_WRIST],
  hip: [HALPE.L_HIP, HALPE.R_HIP],
  knee: [HALPE.L_KNEE, HALPE.R_KNEE],
  ankle: [HALPE.L_ANKLE, HALPE.R_ANKLE],
  bigToe: [HALPE.L_BIG_TOE, HALPE.R_BIG_TOE],
  heel: [HALPE.L_HEEL, HALPE.R_HEEL],
};

const SEGMENT_ENDS: Record<Segment, [Joint, Joint]> = {
  forearm: ['elbow', 'wrist'],
  upperArm: ['shoulder', 'elbow'],
  shin: ['knee', 'ankle'],
  thigh: ['hip', 'knee'],
};

export function jointIndex(j: Joint, side: Side): number {
  return JOINT_NAMES[j][side];
}

/** 점수가 minScore 이상이면 그 점, 아니면 null */
function pt(kps: Kp2[], j: Joint, side: Side, minScore = MIN_SCORE): Kp2 | null {
  const k = kps[jointIndex(j, side)];
  return k && k.score >= minScore ? k : null;
}

/** 세트 전체에서 그 관절들 점수 평균의 중앙값이 큰 쪽. 같으면 0 */
export function nearSide(frames: KpFrame[], joints: Joint[]): Side {
  const withPerson = frames.flatMap((f) => (f.kps ? [f.kps] : []));
  const sideScore = (side: Side) =>
    median(
      withPerson.map((k) => joints.reduce((s, j) => s + (k[jointIndex(j, side)]?.score ?? 0), 0) / (joints.length || 1)),
    ) ?? 0;
  return sideScore(1) > sideScore(0) ? 1 : 0;
}

/** 두 끝점 점수가 MIN_SCORE 이상인 프레임의 길이 중앙값. 그런 프레임이 5개 미만이면 null */
export function segmentLength(frames: KpFrame[], seg: Segment, side: Side): number | null {
  const [a, b] = SEGMENT_ENDS[seg];
  const lens: number[] = [];
  for (const f of frames) {
    if (!f.kps) continue;
    const pa = pt(f.kps, a, side);
    const pb = pt(f.kps, b, side);
    if (pa && pb) lens.push(Math.hypot(pa.x - pb.x, pa.y - pb.y));
  }
  return lens.length < MIN_FRAMES ? null : median(lens);
}

/** Theil–Sen 직선 맞춤(난수 없음). 기울기는 모든 쌍 기울기의 중앙값, 절편은 잔차의 중앙값 */
function theilSen(all: { x: number; y: number }[]): Line | null {
  // 쌍 수가 n^2로 늘지 않도록 점이 많으면 균등 간격으로 결정적으로 솎는다
  const points =
    all.length > MAX_FIT_POINTS
      ? Array.from({ length: MAX_FIT_POINTS }, (_, i) => all[Math.floor((i * all.length) / MAX_FIT_POINTS)]!)
      : all;
  const slopes: number[] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const dx = points[j]!.x - points[i]!.x;
      if (Math.abs(dx) < 1e-9) continue;
      slopes.push((points[j]!.y - points[i]!.y) / dx);
    }
  }
  const m = median(slopes);
  if (m === null) return null;
  const b = median(points.map((p) => p.y - m * p.x));
  if (b === null) return null;
  const n = Math.hypot(1, m);
  return { p: { x: 0, y: b }, dir: { x: 1 / n, y: m / n } };
}

function lineThrough(a: { x: number; y: number }, b: { x: number; y: number }): Line | null {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len < 1e-9) return null;
  return { p: { x: a.x, y: a.y }, dir: { x: (b.x - a.x) / len, y: (b.y - a.y) / len } };
}

function medianPoint(ps: { x: number; y: number }[]): { x: number; y: number } | null {
  const x = median(ps.map((p) => p.x));
  const y = median(ps.map((p) => p.y));
  return x === null || y === null ? null : { x, y };
}

export function estimateReference(frames: KpFrame[], ref: RefKind, side: Side): Line | null {
  const withPerson = frames.flatMap((f) => (f.kps ? [f.kps] : []));
  switch (ref) {
    case 'floorStanding': {
      const toeHeel: { x: number; y: number }[] = [];
      const ankle: { x: number; y: number }[] = [];
      for (const k of withPerson) {
        for (const s of [0, 1] as Side[]) {
          for (const j of ['bigToe', 'heel'] as Joint[]) {
            const p = pt(k, j, s, FOOT_MIN_SCORE);
            if (p) toeHeel.push({ x: p.x, y: p.y });
          }
          const a = pt(k, 'ankle', s, FOOT_MIN_SCORE);
          if (a) ankle.push({ x: a.x, y: a.y });
        }
      }
      if (toeHeel.length + ankle.length < MIN_FLOOR_POINTS) return null;
      // 발목은 바닥보다 위라서, 발끝·뒤꿈치가 충분하면 그것만 쓴다
      return theilSen(toeHeel.length >= MIN_TOE_HEEL_POINTS ? toeHeel : [...toeHeel, ...ankle]);
    }
    case 'floorProne': {
      const wrists: { x: number; y: number }[] = [];
      const toes: { x: number; y: number }[] = [];
      for (const k of withPerson) {
        const w = pt(k, 'wrist', side);
        if (w) wrists.push({ x: w.x, y: w.y });
        const t = pt(k, 'bigToe', side, FOOT_MIN_SCORE);
        if (t) toes.push({ x: t.x, y: t.y });
      }
      if (wrists.length < MIN_FRAMES || toes.length < MIN_FRAMES) return null;
      const a = medianPoint(wrists);
      const b = medianPoint(toes);
      return a && b ? lineThrough(a, b) : null;
    }
    case 'bar': {
      const ys: number[] = [];
      const xs: number[] = [];
      for (const k of withPerson) {
        const w = pt(k, 'wrist', side);
        const s = pt(k, 'shoulder', side);
        if (w && s && w.y < s.y) {
          ys.push(w.y);
          xs.push(w.x);
        }
      }
      if (ys.length < MIN_FRAMES) return null;
      return { p: { x: median(xs)!, y: median(ys)! }, dir: { x: 1, y: 0 } };
    }
    case 'bench': {
      const sh: { x: number; y: number }[] = [];
      const hp: { x: number; y: number }[] = [];
      const tan = Math.tan((BENCH_MAX_TILT_DEG * Math.PI) / 180);
      for (const k of withPerson) {
        const s = pt(k, 'shoulder', side);
        const h = pt(k, 'hip', side);
        if (!s || !h) continue;
        const dx = Math.abs(h.x - s.x);
        const dy = Math.abs(h.y - s.y);
        if (dx > 0 && dy <= tan * dx) {
          sh.push({ x: s.x, y: s.y });
          hp.push({ x: h.x, y: h.y });
        }
      }
      if (sh.length < MIN_FRAMES) return null;
      const a = medianPoint(sh);
      const b = medianPoint(hp);
      return a && b ? lineThrough(a, b) : null;
    }
  }
}

/** 선에 수직인 거리. 화면 위쪽(−y 쪽)이 +. 방향 벡터의 부호와 무관하다 */
export function signedDistance(point: { x: number; y: number }, line: Line): number {
  let nx = -line.dir.y;
  let ny = line.dir.x;
  if (ny > 0 || (ny === 0 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  return nx * (point.x - line.p.x) + ny * (point.y - line.p.y);
}
