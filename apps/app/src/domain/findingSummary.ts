import { parseSetKey, setKey as makeSetKey, type SetAnalysis, type SetKey } from '../form/types';
import { isExerciseId, registerBuiltinSpecs, specFor, type FindingKind, type SetLog } from '@wom/core';
import { setEquipment, setVariant } from '../form/setEquipment';
import { exerciseName } from './format';
import { FINDING_NAMES } from './formPhrases';

/** kinds: 이 줄에 묶인 지적 종류(shallow는 세트 조언). 보기에서 첫 반복을 찾는 데 쓴다 */
export type FindingSummaryRow = { label: string; kinds: (FindingKind | 'shallow')[]; count: number; topSet: number; topKey: SetKey; setsWithAny: number };

/** 깊이 부족은 지적이 아니라 세트 조언(shallow)으로 나오므로 같은 문구로 센다 */
export const SHALLOW_LABEL = '깊이 부족';

/** 요약 줄 아래 설명: 한 세트에만 있으면 "N세트에서 나왔습니다", 아니면 "N세트에 가장 많았습니다" */
export const summaryHint = (r: FindingSummaryRow): string => (r.setsWithAny === 1 ? `${r.topSet}세트에서 나왔습니다` : `${r.topSet}세트에 가장 많았습니다`);

/**
 * 세트별 분석을 종류별로 묶는다. 지적(findings)은 kind별 개수, shallow 조언은 count.
 * fastDescent·fastRep·squatBias는 넣지 않는다. 세트는 키(운동 순서+세트 순서)로 구분하고,
 * keyToSet은 보여 줄 세트 번호(1부터)만 정한다. topKey는 가장 많은 세트의 키다.
 */
export function summarizeFindings(analyses: SetAnalysis[], keyToSet: (key: SetKey) => number): FindingSummaryRow[] {
  const bySet = new Map<string, Map<SetKey, number>>();
  const kindsOf = new Map<string, Set<FindingKind | 'shallow'>>();
  const add = (label: string, kind: FindingKind | 'shallow', set: SetKey, n: number) => {
    if (n <= 0) return;
    kindsOf.set(label, (kindsOf.get(label) ?? new Set()).add(kind));
    const m = bySet.get(label) ?? new Map<SetKey, number>();
    m.set(set, (m.get(set) ?? 0) + n);
    bySet.set(label, m);
  };
  for (const a of analyses) {
    const set = a.key;
    for (const f of a.findings) add(FINDING_NAMES[f.kind], f.kind, set, 1);
    for (const n of a.notes) if (n.kind === 'shallow') add(SHALLOW_LABEL, 'shallow', set, n.count);
  }
  const rows: FindingSummaryRow[] = [];
  for (const [label, m] of bySet) {
    let topKey: SetKey | null = null;
    let top = 0;
    let count = 0;
    // 같은 수면 앞 세트를 쓴다(세트 번호 순, 같으면 키 순)
    for (const [key, n] of [...m].sort((x, y) => keyToSet(x[0]) - keyToSet(y[0]) || (x[0] < y[0] ? -1 : 1))) {
      count += n;
      if (n > top) {
        top = n;
        topKey = key;
      }
    }
    rows.push({ label, kinds: [...kindsOf.get(label)!], count, topSet: keyToSet(topKey!), topKey: topKey!, setsWithAny: m.size });
  }
  return rows.sort((x, y) => y.count - x.count || x.label.localeCompare(y.label, 'ko'));
}

/** 요약 줄. judgeId가 있으면 스쿼트 외 운동의 판정 항목 줄이다 */
export type SummaryRow = FindingSummaryRow & { judgeId?: string };

/** 스쿼트가 아니고 공통 판정 결과가 있는 분석이면 그 운동 id */
export const judgedExercise = (a: SetAnalysis | undefined, log: SetLog | undefined): string | null => {
  const ex = log?.exercise ?? a?.judgement?.exercise;
  return a?.judgement && ex && ex !== 'squat' ? ex : null;
};

/** 판정 줄의 운동 이름(도구 붙은 이름). 알 수 없는 운동 id면 undefined(설정 이름이나 id로 대신한다) */
function exerciseNameOf(exercise: string, log: SetLog | undefined): string | undefined {
  if (!isExerciseId(exercise)) return undefined;
  return exerciseName({ exercise, equipment: setEquipment(log, exercise), variant: setVariant(log, exercise) });
}

/** 스쿼트 외 운동의 판정(judge) 항목을 "운동 이름 + 항목 이름" 줄로 묶는다. 세트 번호는 세트 키의 뒤 숫자 */
export function summarizeJudgements(analyses: SetAnalysis[], logOf: (key: SetKey) => SetLog | undefined): SummaryRow[] {
  registerBuiltinSpecs(); // 멱등
  const byLabel = new Map<string, { id: string; sets: Map<SetKey, number> }>();
  for (const a of analyses) {
    const j = a.judgement;
    if (!j) continue;
    const spec = specFor(j.exercise, setEquipment(logOf(a.key), j.exercise), setVariant(logOf(a.key), j.exercise));
    for (const c of j.checks) {
      if (c.tier !== 'judge' || !c.hit) continue;
      const n = Math.max(1, c.hitIndexes.length);
      const label = `${exerciseNameOf(j.exercise, logOf(a.key)) ?? spec?.label ?? j.exercise} ${spec?.checks.find((x) => x.id === c.id)?.label ?? c.id}`;
      const row = byLabel.get(label) ?? { id: c.id, sets: new Map<SetKey, number>() };
      row.sets.set(a.key, (row.sets.get(a.key) ?? 0) + n);
      byLabel.set(label, row);
    }
  }
  const setNo = (k: SetKey) => parseSetKey(k)[1] + 1;
  return [...byLabel].map(([label, { id, sets }]) => {
    let topKey = '' as SetKey;
    let top = 0;
    let count = 0;
    for (const [key, n] of [...sets].sort((x, y) => setNo(x[0]) - setNo(y[0]) || (x[0] < y[0] ? -1 : 1))) {
      count += n;
      if (n > top) {
        top = n;
        topKey = key;
      }
    }
    return { label, kinds: [], count, topSet: setNo(topKey), topKey, setsWithAny: sets.size, judgeId: id };
  });
}

/** 판정(judge) 항목을 모두 판정했고 하나도 안 걸린 반복 수. 판정 항목이 없는 운동(매달리기)은 0 */
export function goodJudgedReps(a: SetAnalysis): number {
  const judges = (a.judgement?.checks ?? []).filter((c) => c.tier === 'judge');
  if (judges.length === 0) return 0;
  const flagged = new Set(judges.flatMap((c) => c.hitIndexes));
  return (a.items ?? []).filter((it) => !flagged.has(it.index) && judges.every((c) => it.values[c.id] !== null && it.values[c.id] !== undefined)).length;
}

/**
 * 그릴 세트 키를 운동 순서, 세트 순서로 모은다: 분석·영상이 있는 세트와, 기록에서 녹화 대상
 * (판정 설정이 있는 운동)인 세트(녹화가 실패한 세트에 "영상 없음"을 보이려고).
 */
export function collectSetKeys(sessionId: string, analyses: SetAnalysis[], videoKeys: ReadonlySet<SetKey>, sets: SetLog[]): SetKey[] {
  const keys = new Set<SetKey>([...new Map(analyses.map((a) => [a.key, a])).keys(), ...videoKeys]);
  registerBuiltinSpecs(); // 멱등
  for (const l of sets) {
    if (specFor(l.exercise, setEquipment(l), setVariant(l)) && (l.count >= 1 || l.heldMs > 0)) keys.add(makeSetKey(sessionId, l.exerciseIndex, l.setIndex));
  }
  return [...keys].sort((x, y) => {
    const [xe, xs] = parseSetKey(x);
    const [ye, ys] = parseSetKey(y);
    return xe - ye || xs - ys;
  });
}

/**
 * 요약 판: 끝난 분석을 스쿼트(옛 지적·조언)와 스쿼트 외(공통 판정)로 나눠 줄을 합치고,
 * 지적 없는 반복 수(goodReps)를 센다. 깊이 부족은 findings가 아니라 notes.shallow(count)로만 나오므로 세트마다 그 수를 뺀다.
 */
export function buildFormSummary(analyses: SetAnalysis[], logOf: (key: SetKey) => SetLog | undefined) {
  const doneAll = analyses.filter((a) => a.status === 'done');
  const doneAnalyses = doneAll.filter((a) => judgedExercise(a, logOf(a.key)) === null);
  const judgedAnalyses = doneAll.filter((a) => judgedExercise(a, logOf(a.key)) !== null);
  const rows: SummaryRow[] = [...summarizeFindings(doneAnalyses, (k) => parseSetKey(k)[1] + 1), ...summarizeJudgements(judgedAnalyses, logOf)].sort(
    (x, y) => y.count - x.count || x.label.localeCompare(y.label, 'ko'),
  );
  const goodReps =
    doneAnalyses.reduce((n, a) => {
      const flagged = new Set(a.findings.map((f) => f.index));
      const clean = a.metrics.filter((m) => m.skipped === null && !flagged.has(m.index)).length;
      const shallow = a.notes.reduce((c, note) => (note.kind === 'shallow' ? c + note.count : c), 0);
      return n + Math.max(0, clean - shallow);
    }, 0) + judgedAnalyses.reduce((n, a) => n + goodJudgedReps(a), 0);
  return { rows, goodReps, doneAnalyses, judgedAnalyses };
}

/** 세트 기록의 가장 작은 반복 번호. 기록이 없으면 1 */
export function firstRepOf(sets: SetLog[], key: SetKey): number {
  const [e, i] = parseSetKey(key);
  const reps = sets.find((s) => s.exerciseIndex === e && s.setIndex === i)?.reps;
  return reps && reps.length > 0 ? Math.min(...reps.map((r) => r.index)) : 1;
}

/** 요약 줄의 보기 대상: topKey 세트에서 그 줄의 종류가 있고 영상이 있는 분석 */
export function findSummaryTarget(r: SummaryRow, doneAnalyses: SetAnalysis[], judgedAnalyses: SetAnalysis[]): SetAnalysis | undefined {
  return r.judgeId !== undefined
    ? judgedAnalyses.find((x) => x.reason !== 'noVideo' && x.key === r.topKey)
    : doneAnalyses.find(
        (x) =>
          x.reason !== 'noVideo' &&
          x.key === r.topKey &&
          (x.findings.some((f) => r.kinds.includes(f.kind)) || (r.kinds.includes('shallow') && x.notes.some((n) => n.kind === 'shallow'))),
      );
}

/** 요약 줄의 보기를 누르면 열 반복: 그 줄의 지적(판정이면 걸린) 반복 중 가장 앞, 없으면 세트의 첫 반복 */
export function openingRep(r: SummaryRow, a: SetAnalysis, sets: SetLog[]): number {
  if (r.judgeId !== undefined) {
    const hits = a.judgement?.checks.find((c) => c.id === r.judgeId)?.hitIndexes ?? [];
    return hits.length > 0 ? Math.min(...hits) : firstRepOf(sets, a.key);
  }
  const idx = a.findings.filter((f) => r.kinds.includes(f.kind)).map((f) => f.index);
  return idx.length > 0 ? Math.min(...idx) : firstRepOf(sets, a.key);
}
