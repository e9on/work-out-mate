import { EXERCISES, type ExerciseId } from '../exercises/definitions';
import { specFor } from '../form/spec';
import { registerBuiltinSpecs } from '../form/specs';
import { evidenceSentences } from './evidence';
import { coachExerciseLabel } from './names';
import { coachUserMessage } from './prompt';
import { coachTargets, targetKey, type CoachTarget, type InputRow } from './synth';

export type RecheckReason = 'system' | 'user' | 'label' | 'evidence' | 'item' | 'hold' | 'weightDownWorse';

/** 항목이 아닌 요약 칸 이름. '판정 못 한 반복'은 옛 줄, '판정 못 한 세트'는 버티기 운동의 지금 문구다. */
const NON_ITEM_KEYS = new Set(['날짜', '무게', '세트', '판정 못 한 반복', '판정 못 한 세트']);

const isExercise = (id: string): id is ExerciseId => id in EXERCISES;

/** 그 운동 설정(모든 도구·방식·촬영 방향)의 항목 label 전부. */
function itemLabels(exercise: ExerciseId): Set<string> {
  registerBuiltinSpecs();
  const out = new Set<string>();
  for (const t of coachTargets('all')) {
    if (t.exercise !== exercise) continue;
    for (const c of specFor(t.exercise, t.equipment, t.variant)?.checks ?? []) out.add(c.label);
  }
  return out;
}

/**
 * 지난 학습 줄을 지금 core 기준으로 다시 써야 하는 사유. 빈 배열이면 남긴다.
 * 지난 입력에 요약 쌍이 저장돼 있지 않아서, 저장된 사실만으로 지금 core와 다를 수 있는 곳을 모두 본다.
 * @param systemText 지금 지시문(COACH_SYSTEM)  @param sftSystem 학습 줄에 들어 있던 지시문
 */
export function recheckRow(row: InputRow, systemText: string, sftSystem: string): RecheckReason[] {
  const out: RecheckReason[] = [];
  if (sftSystem !== systemText) out.push('system');
  if (coachUserMessage(row.facts) !== row.user) out.push('user');
  const ex = row.exercise;
  if (!isExercise(ex)) {
    // 지금 없는 운동: 이름·근거·항목을 맞춰 볼 기준이 없으니 모두 걸린다.
    return [...out, 'label', 'evidence', 'item'];
  }
  const labels = coachTargets('trained').filter((t) => t.exercise === ex).map((t) => coachExerciseLabel(t.exercise, t.equipment, t.variant));
  if (!labels.includes(row.facts.운동)) out.push('label');
  const known = new Set(evidenceSentences(ex));
  if (row.facts.근거.some((s) => !known.has(s))) out.push('evidence');
  const allowed = itemLabels(ex);
  const keys = [...Object.keys(row.facts.오늘), ...Object.keys(row.facts.지난번 ?? {})];
  if (keys.some((k) => !NON_ITEM_KEYS.has(k) && !allowed.has(k))) out.push('item');
  registerBuiltinSpecs();
  if (specFor(ex)?.kind === 'hold') out.push('hold');
  if (row.kind === 'weightDownBetter' && row.facts['나빠진 점'].length > 0) out.push('weightDownWorse');
  return out;
}

/**
 * 다시 쓸 줄이 속한 학습 대상. 스쿼트는 오늘에 '무게'가 있으면 바벨, 없으면 맨몸이다.
 * 그 밖의 운동은 trained 대상 하나이고, 둘 이상이면 facts.운동 이름이 맞는 것(그래도 못 고르면 null).
 */
export function recheckTarget(row: InputRow): CoachTarget | null {
  if (!isExercise(row.exercise)) return null;
  const all = coachTargets('trained').filter((t) => t.exercise === row.exercise);
  if (row.exercise === 'squat') {
    const eq = '무게' in row.facts.오늘 ? 'barbell' : 'bodyweight';
    return all.find((t) => t.equipment === eq && t.variant === 'standard') ?? null;
  }
  if (all.length === 1) return all[0]!;
  const byLabel = all.filter((t) => coachExerciseLabel(t.exercise, t.equipment, t.variant) === row.facts.운동);
  return byLabel.length === 1 ? byLabel[0]! : null;
}

export type RecheckResult = {
  keepTrain: string[];
  keepVal: string[];
  redo: { counts: Record<string, number>; reasons: Record<string, number>; unmatched: number };
  /** 대상을 못 고른 다시 쓸 줄 수 */
  noTarget: number;
  skipped: number;
};

type SftLine = { messages: { role: string; content: string }[] };

/** 학습 줄(JSONL 텍스트)들을 입력 줄에 맞춰 남길 것과 다시 쓸 것으로 가른다. 파일 읽기·쓰기는 부르는 쪽 몫. */
export function recheckLines(
  sft: { train: string; val: string }, inputs: string[], systemText: string,
): RecheckResult {
  const byUser = new Map<string, InputRow>();
  let skipped = 0;
  const parse = <T>(text: string): T[] => {
    const rows: T[] = [];
    for (const l of text.split('\n')) {
      if (!l.trim()) continue;
      try { rows.push(JSON.parse(l) as T); } catch { skipped++; }
    }
    return rows;
  };
  for (const text of inputs) for (const r of parse<InputRow>(text)) if (!byUser.has(r.user)) byUser.set(r.user, r);
  const res: RecheckResult = { keepTrain: [], keepVal: [], redo: { counts: {}, reasons: {}, unmatched: 0 }, noTarget: 0, skipped: 0 };
  for (const [name, text] of [['train', sft.train], ['val', sft.val]] as const) {
    for (const line of parse<SftLine>(text)) {
      const sys = line.messages?.find((m) => m.role === 'system')?.content ?? '';
      const user = line.messages?.find((m) => m.role === 'user')?.content ?? '';
      const row = byUser.get(user);
      if (!row) { res.redo.unmatched++; continue; }
      const reasons = recheckRow(row, systemText, sys);
      if (reasons.length === 0) {
        (name === 'train' ? res.keepTrain : res.keepVal).push(JSON.stringify(line));
        continue;
      }
      for (const r of reasons) res.redo.reasons[r] = (res.redo.reasons[r] ?? 0) + 1;
      const t = recheckTarget(row);
      if (t) res.redo.counts[targetKey(t)] = (res.redo.counts[targetKey(t)] ?? 0) + 1;
      else res.noTarget++;
    }
  }
  res.skipped = skipped;
  return res;
}
