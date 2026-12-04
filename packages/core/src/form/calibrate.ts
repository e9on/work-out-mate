import type { CheckSpec, Op } from './spec';

/** 앱 내보내기 행 중 눈금 맞춤에 필요한 필드만(core는 app 타입을 import하지 않는다). */
export type CalibRow = {
  exercise: string;
  view: string;
  index: number;
  items: { values: Record<string, number | null> } | null;
  label: { normal: boolean; manual: string[]; verdicts: { kind: string; agree: boolean }[] } | null;
};

export type Rates = { detect: number; falseAlarm: number };

export type CalibResult = {
  id: string;
  nError: number;
  nOk: number;
  current: Rates | null;
  best: { threshold: number; rates: Rates } | null;
  verdict: 'pass' | 'demote' | 'noData';
  reason: string;
};

/** 기존 수동 라벨 이름 -> 항목 id. 여기 없는 이름(trunkLean 등)은 무시한다. */
const MANUAL_TO_CHECK: Record<string, string> = { depth: 'depth', heel: 'heel' };

const PASS_DETECT = 0.8;
const PASS_FALSE_ALARM = 0.1;

/** 눈금 맞춤 대상 항목인가(반복별 + 비교 조건이 있는 것). */
export function isCalibratable(c: CheckSpec): boolean {
  switch (c.kind) {
    case 'angle':
    case 'contact':
      return true;
    case 'tempo':
      return c.aggregate === 'perRep';
    case 'custom':
      return c.aggregate === 'perRep' && c.op !== null;
    default:
      return false;
  }
}

function opOf(c: CheckSpec): Op | null {
  return 'op' in c ? c.op : null;
}

function thresholdOf(c: CheckSpec): number | null {
  if (c.kind === 'tempo') return c.thresholdMs;
  if (c.kind === 'angle' || c.kind === 'contact' || c.kind === 'custom') return c.threshold;
  return null;
}

function hits(op: Op, value: number, t: number): boolean {
  switch (op) {
    case 'lt': return value < t;
    case 'lte': return value <= t;
    case 'gt': return value > t;
    case 'gte': return value >= t;
  }
}

/** 반복 한 건의 항목 c 정답: 'error' | 'ok' | null(정답 없음). 틀림이 우선한다. */
function truth(label: CalibRow['label'], c: string): 'error' | 'ok' | null {
  if (!label) return null;
  if ((label.manual ?? []).some((m) => MANUAL_TO_CHECK[m] === c)) return 'error';
  if ((label.verdicts ?? []).some((v) => v.kind === c && v.agree)) return 'error';
  if (label.normal) return 'ok';
  if ((label.verdicts ?? []).some((v) => v.kind === c && !v.agree)) return 'ok';
  return null;
}

function ratesAt(op: Op, t: number, errs: number[], oks: number[]): Rates {
  return {
    detect: errs.filter((v) => hits(op, v, t)).length / errs.length,
    falseAlarm: oks.filter((v) => hits(op, v, t)).length / oks.length,
  };
}

/** 라벨 붙은 반복들로 한 항목의 문턱값을 찾는다. rows는 같은 운동만 넣는다. view를 주면 그 보기 방향 행만 쓴다. */
export function calibrateCheck(allRows: CalibRow[], check: CheckSpec, view?: string): CalibResult {
  const rows = view === undefined ? allRows : allRows.filter((r) => r.view === view);
  const errs: number[] = [];
  const oks: number[] = [];
  for (const r of rows) {
    const v = r.items?.values[check.id];
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    const t = truth(r.label, check.id);
    if (t === 'error') errs.push(v);
    else if (t === 'ok') oks.push(v);
  }
  const op = opOf(check);
  const cur = thresholdOf(check);
  const base = { id: check.id, nError: errs.length, nOk: oks.length };
  if (errs.length === 0) return { ...base, current: null, best: null, verdict: 'noData', reason: '틀린 반복이 없습니다' };
  if (oks.length === 0) return { ...base, current: null, best: null, verdict: 'noData', reason: '바른 반복이 없습니다' };
  if (op === null) return { ...base, current: null, best: null, verdict: 'noData', reason: '비교 조건이 없는 항목입니다' };

  const current = cur === null ? null : ratesAt(op, cur, errs, oks);
  // 후보: 라벨된 모든 값. 경계 쪽 값이 문턱이 되면 op에 따라 어느 쪽 값이든 가를 수 있다.
  const candidates = [...new Set([...errs, ...oks])].sort((a, b) => a - b);
  let best: { threshold: number; rates: Rates } | null = null;
  let bestScore = Infinity;
  let bestDist = Infinity;
  for (const t of candidates) {
    const rates = ratesAt(op, t, errs, oks);
    const score = 1 - rates.detect + rates.falseAlarm;
    const dist = cur === null ? 0 : Math.abs(t - cur);
    if (score < bestScore - 1e-12 || (Math.abs(score - bestScore) <= 1e-12 && dist < bestDist)) {
      best = { threshold: t, rates };
      bestScore = score;
      bestDist = dist;
    }
  }
  const b = best!;
  const pass = b.rates.detect >= PASS_DETECT && b.rates.falseAlarm <= PASS_FALSE_ALARM;
  return {
    ...base,
    current,
    best: b,
    verdict: pass ? 'pass' : 'demote',
    reason: pass
      ? '기준을 만족합니다'
      : `검출 ${(b.rates.detect * 100).toFixed(0)}%, 오경보 ${(b.rates.falseAlarm * 100).toFixed(0)}%로 기준(검출 80% 이상, 오경보 10% 이하)에 못 미칩니다`,
  };
}
