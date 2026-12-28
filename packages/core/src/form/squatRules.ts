import type { RepTiming } from '../session/model';
import { angle2d, FOOT_MIN_SCORE, REP_WINDOW_MS, MIN_SCORE } from './geometry';
import { HALPE, type Kp2, type KpFrame } from './halpe';
import { median } from './stats';

export type FindingKind = 'depth' | 'kneeIn' | 'kneeInRelative' | 'heel';

/**
 * 정확도 기준(설계 8.1)을 못 넘는 항목은 false로 꺼서 내보내지 않는다.
 * depth: 깊이는 반복별 지적에서 세트 조언(notes의 shallow)으로 옮겼다. kind는 옛 분석 표시용으로만 남긴다.
 * kneeIn·kneeInRelative: 2026-12-03 스쿼트 촬영을 측면으로 고정하면서 껐다(사용자 결정). 측면에서는 두 무릎이 겹쳐
 * 무릎/발목 간격비가 정상 반복에서도 기준 아래로 나온다(Mendeley 25명 측면 정상 중앙값 0.88 < kneeInAbs 0.9, 헛경보 0.55).
 * 판정 코드는 남겨 둔다(정면 촬영을 다시 지원하면 켤 수 있게).
 */
export const SQUAT_ENABLED: Record<FindingKind, boolean> = { depth: false, kneeIn: false, kneeInRelative: false, heel: false };

export const SQUAT_RULES = {
  /** 3D 최저점이 없을 때만 쓰는 대체 기준: 2D 무릎 각도가 이보다 크면 무릎 모임 판정을 건너뛴다 */
  depthMaxKneeDeg: 100,
  /** 3D 반복 최저점이 이 값보다 크면(83 미포함) 덜 앉은 반복 */
  shallowKneeDeg3d: 83,
  kneeInAbs: 0.9,
  kneeInUncertainMax: 1.1,
  relativeDrop: 0.15,
  relativeMinPeers: 5,
  relativeDepthWindowDeg: 10,
  heelRise: 0.25,
  /**
   * 세트 평균 반복 시간(내림+올림)이 이보다 짧으면 빠른 반복(2026-12-23 사용자 결정).
   * Androulakis Korakakis 2023(근성장 수행 방법 리뷰)은 반복 한 번을 2~8초로 권하고, 내림 길이만 늘린다고 더 큰다는
   * 결론은 없다고 한다. 예전의 "내림만 2초" 기준(Plotkin 2023 실험 방법)은 보통 속도 세트(내림 약 1.1초+올림 약 1.0초)도
   * 모두 걸어 바꿨다. Myer 2014의 내림:올림 2:1도 같은 세트를 모두 건다.
   */
  fastRepMs: 2000,
  medianWindowMs: REP_WINDOW_MS,
  standingKneeDeg: 160,
  descentStartDropDeg: 15,
  /** 첫 반복은 카운터 startT보다 이만큼 앞에서부터 내림 시작을 찾는다 */
  descentLookbackMs: 3000,
  segmentOutlierRatio: 0.3,
  segmentNeighborMs: 200,
  oneLegStraightDeg: 150,
  oneLegBentDeg: 120,
  minScore: MIN_SCORE,
  footMinScore: FOOT_MIN_SCORE,
  /**
   * 상체-정강이 각도 유형 경계(도). Straub & Powers 2024(IJSPT 19(4), A Biomechanical Review of the Squat Exercise)가
   * Barrack et al. 2021을 근거로 +10° 초과 엉덩이 위주, -10° 미만 무릎 위주, 그 사이 균형으로 나눈다. 오류 기준이 아니다.
   */
  trunkTibiaBiasDeg: 10,
} as const;

export type SquatRepMetrics = {
  index: number;
  bottomT: number;
  kneeDeg: number | null;
  kneeAnkleRatio: number | null;
  heelRise: number | null;
  descentMs: number | null;
  /** 올림 시간(ms): 바닥부터 무릎이 다시 내림 시작선 위로 올라온 프레임까지. 2026-12-23 전에 저장한 분석에는 없다 */
  ascentMs?: number | null;
  /**
   * 바닥 상체-정강이 각도(도): 상체 앞 기울기 - 정강이 앞 기울기. +면 상체가 더 기울었다.
   * 2026-12-03 전에 저장한 분석에는 없다(undefined).
   */
  trunkTibiaDeg?: number | null;
  skipped: null | 'noPerson' | 'oneLeg';
  /** 반복 신호 최저점(3D 무릎 각도, 도). 2D로 skipped인 반복에도 채운다 */
  depth3d?: number | null;
};
export type FormFinding = { index: number; kind: FindingKind; value: number };
export type SetNote =
  /** 옛 기록(2026-12-23 전)에만 있다. 새 판정은 fastRep을 낸다 */
  | { kind: 'fastDescent'; avgDescentMs: number }
  /** 세트 평균 반복 시간(내림+올림, ms)이 fastRepMs보다 짧다 */
  | { kind: 'fastRep'; avgRepMs: number }
  | { kind: 'shallow'; count: number; total: number }
  /** 스쿼트 유형(오류 아님): 반복별 상체-정강이 각도 중앙값을 ±trunkTibiaBiasDeg로 나눈다 */
  | { kind: 'squatBias'; bias: 'hip' | 'neutral' | 'knee'; medianDeg: number; n: number };
export type SquatJudgement = { findings: FormFinding[]; notes: SetNote[]; uncertain: number[] };

const dist = (a: Kp2, b: Kp2) => Math.hypot(a.x - b.x, a.y - b.y);

/** 엉덩이–무릎–발목 각도(도). 퇴화(길이 0)이거나 결과가 NaN이면 null. Infinity는 따로 거르지 않는다 */
function angleDeg(hip: Kp2, knee: Kp2, ankle: Kp2): number | null {
  const d = angle2d(hip, knee, ankle);
  return Number.isNaN(d) ? null : d;
}

type Leg = { hip: number; knee: number; ankle: number; toe: number; heel: number };
const LEGS: Leg[] = [
  { hip: HALPE.L_HIP, knee: HALPE.L_KNEE, ankle: HALPE.L_ANKLE, toe: HALPE.L_BIG_TOE, heel: HALPE.L_HEEL },
  { hip: HALPE.R_HIP, knee: HALPE.R_KNEE, ankle: HALPE.R_ANKLE, toe: HALPE.R_BIG_TOE, heel: HALPE.R_HEEL },
];

type LegRaw = { thigh: number; shank: number; deg: number } | null;

/** 프레임 하나에서 다리별 원시 값(점수가 낮거나 퇴화면 null) */
function legRaw(kps: Kp2[], leg: Leg): LegRaw {
  const hip = kps[leg.hip];
  const knee = kps[leg.knee];
  const ankle = kps[leg.ankle];
  if (!hip || !knee || !ankle) return null;
  const min = SQUAT_RULES.minScore;
  if (hip.score < min || knee.score < min || ankle.score < min) return null;
  const deg = angleDeg(hip, knee, ankle);
  if (deg === null) return null;
  return { thigh: dist(hip, knee), shank: dist(knee, ankle), deg };
}

/**
 * 카메라에 가까운 다리(0 왼, 1 오른): 세트 전체에서 엉덩이·무릎·발목 점수 평균의 중앙값이 큰 쪽(같으면 왼쪽).
 * 측면 촬영에서는 먼 다리가 몸에 가려 무릎 각도 오차가 크다(관절 평가 측면 80프레임: 가까운 다리 1.5°, 평균 2.4°, 먼 다리 3.6°).
 */
function nearLeg(frames: KpFrame[]): 0 | 1 {
  const legScore = (kps: Kp2[], leg: Leg) => ((kps[leg.hip]?.score ?? 0) + (kps[leg.knee]?.score ?? 0) + (kps[leg.ankle]?.score ?? 0)) / 3;
  const withPerson = frames.flatMap((f) => (f.kps ? [f.kps] : []));
  const l = median(withPerson.map((k) => legScore(k, LEGS[0]!))) ?? 0;
  const r = median(withPerson.map((k) => legScore(k, LEGS[1]!))) ?? 0;
  return r > l ? 1 : 0;
}

/** 옆에서 본 벡터의 앞쪽 기울기(도). 수직 위가 0, 앞(fwd 쪽)으로 기울면 +. y는 아래가 + */
function inclinationDeg(v: { x: number; y: number }, fwd: 1 | -1): number {
  return (Math.atan2(fwd * v.x, -v.y) * 180) / Math.PI;
}

type FrameInfo = {
  t: number;
  /** 다리별 무릎 각도. 가까운 다리는 늘 있고, 먼 다리는 점수가 낮으면 null */
  legDeg: [number | null, number | null];
  /** 가까운 다리 무릎 각도 */
  kneeDeg: number;
  /** 두 다리가 모두 유효할 때만(무릎 모임 판정용. 측면 고정으로 꺼 둠) */
  kneeGap: number | null;
  ankleGap: number | null;
  /** 가까운 발 뒤꿈치 값. 엄지발가락·뒤꿈치 점수가 footMinScore 미만이면 null */
  heel: number | null;
  /** 엉덩이 중점→어깨 중점(어깨 점수가 minScore 미만이면 null), 가까운 다리 발목→무릎 */
  trunk: { x: number; y: number } | null;
  tibia: { x: number; y: number };
};

function analyzeFrames(frames: KpFrame[], near: 0 | 1): FrameInfo[] {
  const far = (1 - near) as 0 | 1;
  const raws = frames.map((f) => (f.kps ? [legRaw(f.kps, LEGS[0]!), legRaw(f.kps, LEGS[1]!)] : null));
  // 길이 이상치: 시간상 이웃 프레임(t ±segmentNeighborMs, 자기 제외)의 중앙값과 비교. 이웃이 없으면 버리지 않는다.
  const ratio = SQUAT_RULES.segmentOutlierRatio;
  const nb = SQUAT_RULES.segmentNeighborMs;
  const off = (v: number, m: number | null) => m !== null && m > 0 && Math.abs(v - m) / m > ratio;
  const outlier = (i: number, li: 0 | 1) => {
    const r = raws[i]![li]!;
    const th: number[] = [];
    const sh: number[] = [];
    for (let j = i - 1; j >= 0 && frames[i]!.t - frames[j]!.t <= nb; j--) {
      const q = raws[j]?.[li];
      if (q) { th.push(q.thigh); sh.push(q.shank); }
    }
    for (let j = i + 1; j < frames.length && frames[j]!.t - frames[i]!.t <= nb; j++) {
      const q = raws[j]?.[li];
      if (q) { th.push(q.thigh); sh.push(q.shank); }
    }
    return off(r.thigh, median(th)) || off(r.shank, median(sh));
  };
  const out: FrameInfo[] = [];
  frames.forEach((f, i) => {
    const r = raws[i];
    if (!f.kps || !r || !r[near] || outlier(i, near)) return;
    const k = f.kps;
    // 먼 다리는 있으면 쓰되(한쪽 다리 판정), 없거나 길이 이상치면 null
    const farOk = r[far] !== null && !outlier(i, far);
    const legDeg: [number | null, number | null] = [null, null];
    legDeg[near] = r[near]!.deg;
    legDeg[far] = farOk ? r[far]!.deg : null;
    const leg = LEGS[near]!;
    const toe = k[leg.toe];
    const heelPt = k[leg.heel];
    const fm = SQUAT_RULES.footMinScore;
    const heel = toe && heelPt && toe.score >= fm && heelPt.score >= fm && r[near]!.shank > 0 ? (toe.y - heelPt.y) / r[near]!.shank : null;
    const ls = k[HALPE.L_SHOULDER];
    const rs = k[HALPE.R_SHOULDER];
    const lh = k[HALPE.L_HIP]!;
    const rh = k[HALPE.R_HIP]!;
    const min = SQUAT_RULES.minScore;
    // 어깨는 두 점 모두 보이면 중점, 하나만 보이면 그 점. 엉덩이도 같은 방식(가까운 쪽 엉덩이는 이미 유효)
    const shoulders = [ls, rs].filter((p): p is Kp2 => !!p && p.score >= min);
    const hips = [lh, rh].filter((p) => p.score >= min);
    const mid = (ps: Kp2[]) => ({ x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length });
    const trunk = shoulders.length ? { x: mid(shoulders).x - mid(hips).x, y: mid(shoulders).y - mid(hips).y } : null;
    const kn = k[leg.knee]!;
    const an = k[leg.ankle]!;
    out.push({
      t: f.t,
      legDeg,
      kneeDeg: r[near]!.deg,
      kneeGap: farOk ? dist(k[HALPE.L_KNEE]!, k[HALPE.R_KNEE]!) : null,
      ankleGap: farOk ? dist(k[HALPE.L_ANKLE]!, k[HALPE.R_ANKLE]!) : null,
      heel,
      trunk,
      tibia: { x: kn.x - an.x, y: kn.y - an.y },
    });
  });
  return out;
}

export function computeSquatRepMetrics(frames: KpFrame[], reps: RepTiming[]): SquatRepMetrics[] {
  const infos = analyzeFrames(frames, nearLeg(frames));
  // 서 있을 때 기준: 무릎 각도 > 160도 프레임의 중앙값
  const standing = infos.filter((f) => f.kneeDeg > SQUAT_RULES.standingKneeDeg);
  const standKnee = median(standing.map((f) => f.kneeDeg));
  const standAnkleGap = median(standing.flatMap((f) => (f.ankleGap === null ? [] : [f.ankleGap])));
  const heelVals = (fs: FrameInfo[]) => fs.flatMap((f) => (f.heel === null ? [] : [f.heel]));
  const standHeel = median(heelVals(standing));

  return reps.map((rep, ri): SquatRepMetrics => {
    const base = { index: rep.index, bottomT: rep.bottomT, depth3d: rep.bottomSignal ?? null };
    const empty = { kneeDeg: null, kneeAnkleRatio: null, heelRise: null, descentMs: null, ascentMs: null, trunkTibiaDeg: null };
    const w = SQUAT_RULES.medianWindowMs;
    const win = infos.filter((f) => Math.abs(f.t - rep.bottomT) <= w);
    if (win.length === 0) return { ...base, ...empty, skipped: 'noPerson' };

    // 한쪽 다리만 굽힘: 두 다리 값이 모두 있을 때만 본다(측면에서 먼 다리가 안 보이면 건너뜀)
    const degL = median(win.flatMap((f) => (f.legDeg[0] === null ? [] : [f.legDeg[0]])));
    const degR = median(win.flatMap((f) => (f.legDeg[1] === null ? [] : [f.legDeg[1]])));
    const { oneLegStraightDeg: st, oneLegBentDeg: bent } = SQUAT_RULES;
    if (degL !== null && degR !== null && ((degL > st && degR < bent) || (degR > st && degL < bent))) {
      return { ...base, ...empty, skipped: 'oneLeg' };
    }
    const kneeDeg = median(win.map((f) => f.kneeDeg))!;

    const gap = median(win.flatMap((f) => (f.kneeGap === null ? [] : [f.kneeGap])));
    const kneeAnkleRatio = gap !== null && standAnkleGap !== null && standAnkleGap > 0 ? gap / standAnkleGap : null;

    const bh = median(heelVals(win));
    const heelRise = bh !== null && standHeel !== null ? bh - standHeel : null;

    // 상체-정강이 각도(Straub & Powers 2024의 trunk-tibia angle): 바닥에서 상체 앞 기울기 - 정강이 앞 기울기.
    // 앞쪽 = 바닥 구간에서 무릎이 발목보다 나간 쪽(스쿼트 바닥에서는 정강이가 앞으로 기운다).
    let trunkTibiaDeg: number | null = null;
    const fx = median(win.map((f) => f.tibia.x));
    if (fx !== null && fx !== 0) {
      const fwd = fx > 0 ? 1 : -1;
      const diffs = win.flatMap((f) => (f.trunk ? [inclinationDeg(f.trunk, fwd) - inclinationDeg(f.tibia, fwd)] : []));
      trunkTibiaDeg = median(diffs);
    }

    // 하강 시작: 바닥 직전에 무릎 각도가 서 있음 기준-15도 선 위에 마지막으로 있던 프레임.
    // 카운터의 startT는 신호가 시작선을 넘은 뒤에 찍혀 실제 움직임보다 늦다. startT 뒤에서만 찾으면
    // 실제 세트(2026-12-16, 측면 6세트)에서 내림이 0.2~0.3초 짧게 재어졌다. 그래서 직전 반복의 바닥
    // (첫 반복은 startT 3초 전)부터 바닥까지 보고, 그 사이 마지막으로 선 위였던 프레임부터 잰다
    let descentMs: number | null = null;
    if (standKnee !== null) {
      const thr = standKnee - SQUAT_RULES.descentStartDropDeg;
      const from = ri > 0 ? reps[ri - 1]!.bottomT : rep.startT - SQUAT_RULES.descentLookbackMs;
      let lastUp: number | null = null;
      for (const f of infos) {
        if (f.t <= from || f.t >= rep.bottomT) continue;
        if (f.kneeDeg >= thr) lastUp = f.t;
      }
      if (lastUp !== null) descentMs = rep.bottomT - lastUp;
    }
    // 올림: 바닥 뒤 처음으로 같은 선 위로 올라온 프레임까지(다음 반복의 바닥 전, 마지막 반복은 바닥 뒤 3초 안)
    let ascentMs: number | null = null;
    if (standKnee !== null) {
      const thr = standKnee - SQUAT_RULES.descentStartDropDeg;
      const to = ri + 1 < reps.length ? reps[ri + 1]!.bottomT : rep.bottomT + SQUAT_RULES.descentLookbackMs;
      const up = infos.find((f) => f.t > rep.bottomT && f.t < to && f.kneeDeg >= thr);
      if (up) ascentMs = up.t - rep.bottomT;
    }
    return { ...base, kneeDeg, kneeAnkleRatio, heelRise, descentMs, ascentMs, trunkTibiaDeg, skipped: null };
  });
}

/** 반복 시간(내림+올림, ms). 둘 중 하나라도 못 잰 반복과 옛 기록(ascentMs 없음)은 빈 배열 */
export function repMsOf(m: SquatRepMetrics): number[] {
  return !m.skipped && m.descentMs != null && m.ascentMs != null ? [m.descentMs + m.ascentMs] : [];
}

export function judgeSquat(
  metrics: SquatRepMetrics[],
  history: SquatRepMetrics[],
  enabled: Record<FindingKind, boolean> = SQUAT_ENABLED,
): SquatJudgement {
  const R = SQUAT_RULES;
  const findings: FormFinding[] = [];
  const uncertain: number[] = [];
  const pool = [...history, ...metrics];

  for (const m of metrics) {
    if (m.skipped) continue;
    // 깊이가 부족한 반복은 무릎 모임 판정을 하지 않는다. 3D 최저점이 있으면 그 기준, 없으면 2D 100도 기준.
    // (depth finding은 만들지 않는다. 깊이는 아래 notes의 shallow로 낸다)
    const shallow = m.depth3d != null ? m.depth3d > R.shallowKneeDeg3d : m.kneeDeg !== null && m.kneeDeg > R.depthMaxKneeDeg;

    if (!shallow && m.kneeAnkleRatio !== null) {
      const r = m.kneeAnkleRatio;
      if (r < R.kneeInAbs) {
        if (enabled.kneeIn) findings.push({ index: m.index, kind: 'kneeIn', value: r });
      } else if (r < R.kneeInUncertainMax) {
        if (enabled.kneeIn) uncertain.push(m.index);
      } else if (enabled.kneeInRelative && m.kneeDeg !== null) {
        const peers = pool
          .filter(
            (p) =>
              p !== m &&
              !p.skipped &&
              p.kneeDeg !== null &&
              p.kneeAnkleRatio !== null &&
              Math.abs(p.kneeDeg - m.kneeDeg!) <= R.relativeDepthWindowDeg,
          )
          .map((p) => p.kneeAnkleRatio!);
        if (peers.length >= R.relativeMinPeers) {
          const med = median(peers)!;
          if (r < med * (1 - R.relativeDrop)) findings.push({ index: m.index, kind: 'kneeInRelative', value: r });
        }
      }
    }

    if (enabled.heel && m.heelRise !== null && m.heelRise >= R.heelRise) {
      findings.push({ index: m.index, kind: 'heel', value: m.heelRise });
    }
  }

  const notes: SetNote[] = [];
  const ds = metrics.flatMap((m) => repMsOf(m));
  if (ds.length > 0) {
    const avg = ds.reduce((a, b) => a + b, 0) / ds.length;
    // M6: 화면은 0.1초로 반올림해 찍으므로 걸림도 찍히는 값으로 본다(1.97초가 "2.0초… 2초 이상"으로 나오지 않게)
    if (Math.round(avg / 100) * 100 < R.fastRepMs) notes.push({ kind: 'fastRep', avgRepMs: avg });
  }
  // 덜 앉은 반복 조언: 2D로 skipped인 반복도 depth3d가 있으면 센다
  const depths = metrics.flatMap((m) => (m.depth3d != null ? [m.depth3d] : []));
  const shallowCount = depths.filter((d) => d > R.shallowKneeDeg3d).length;
  if (shallowCount > 0) notes.push({ kind: 'shallow', count: shallowCount, total: depths.length });
  const tt = metrics.flatMap((m) => (!m.skipped && m.trunkTibiaDeg != null ? [m.trunkTibiaDeg] : []));
  const ttMed = median(tt);
  if (ttMed !== null) {
    const b = R.trunkTibiaBiasDeg;
    notes.push({ kind: 'squatBias', bias: ttMed > b ? 'hip' : ttMed < -b ? 'knee' : 'neutral', medianDeg: ttMed, n: tt.length });
  }
  return { findings, notes, uncertain };
}
