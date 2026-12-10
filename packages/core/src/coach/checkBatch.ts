import { checkAnswer } from './checkAnswer';
import type { CoachFacts } from './types';

/** 교사 답 jsonl 한 묶음을 학습 입력과 맞춰 checkAnswer로 검사한다(scripts/coach-check.ts가 쓴다). */
export type CheckedRow = { id: string; key: string; ok: boolean; reasons: string[]; text: string };
export type SkipCounts = { blank: number; badJson: number; badShape: number };
export type BatchResult = {
  rows: CheckedRow[];
  skipped: SkipCounts & { unknownId: number }; // 답 파일에서 건너뛴 줄
  inputSkipped: SkipCounts; // 입력 파일에서 건너뛴 줄
};

/**
 * 입력 한 줄 → CoachFacts. 두 줄 모양을 받는다.
 * - train_inputs·eval_inputs 모양: { id, facts, ... }
 * - 공식 평가 세트(eval_cases.jsonl, eval_cases_b.jsonl) 모양: { id, input, must, forbidden, kind? } (test/coach/evalCases.ts evalCaseToFacts와 같다;
 *   kind가 없는 옛 사례는 'keepGoing'. 검사는 kind를 쓰지 않는다)
 */
export function inputToFacts(o: Record<string, unknown>): CoachFacts | null {
  if (o.facts && typeof o.facts === 'object') return o.facts as CoachFacts;
  if (o.input && typeof o.input === 'object' && !Array.isArray(o.input)) {
    const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
    return { ...(o.input as object), mustTerms: strs(o.must), forbidden: strs(o.forbidden), kind: (o.kind as CoachFacts['kind']) ?? 'keepGoing' } as CoachFacts;
  }
  return null;
}

const zero = (): SkipCounts => ({ blank: 0, badJson: 0, badShape: 0 });

function parse(line: string, counts: SkipCounts): Record<string, unknown> | null {
  line = line.replace(/^\uFEFF/, ''); // UTF-8 BOM
  if (line.trim() === '') { counts.blank++; return null; }
  try {
    const v: unknown = JSON.parse(line);
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    counts.badShape++; // JSON이지만 객체가 아님
    return null;
  } catch { /* 아래에서 깨진 줄로 센다 */ }
  counts.badJson++;
  return null;
}

/** keyOf = 답 내용의 열쇠 함수(scripts/answerKey.ts; src는 node 타입을 쓰지 않으므로 밖에서 받는다). */
export function checkBatch(inputLines: string[], answerLines: string[], keyOf: (text: string) => string): BatchResult {
  const inputSkipped = zero();
  const facts = new Map<string, CoachFacts>();
  for (const line of inputLines) {
    const o = parse(line, inputSkipped);
    if (!o) continue;
    const f = typeof o.id === 'string' ? inputToFacts(o) : null;
    if (!f) { inputSkipped.badShape++; continue; }
    facts.set(o.id as string, f);
  }
  const skipped = { ...zero(), unknownId: 0 };
  const rows: CheckedRow[] = [];
  for (const line of answerLines) {
    const o = parse(line, skipped);
    if (!o) continue;
    if (typeof o.id !== 'string' || typeof o.answer !== 'string') { skipped.badShape++; continue; }
    const f = facts.get(o.id);
    if (!f) { skipped.unknownId++; continue; }
    const r = checkAnswer(f, o.answer);
    rows.push({ id: o.id, key: keyOf(r.text), ok: r.ok, reasons: r.reasons, text: r.text });
  }
  return { rows, skipped, inputSkipped };
}

/**
 * 답 파일 인자를 파일 목록으로 푼다. 파일 이름 부분에만 `*`를 쓸 수 있다(셸이 이미 풀었으면 그대로).
 * listDir(폴더) = 그 폴더의 파일 이름 목록.
 */
export function expandAnswerArgs(args: string[], listDir: (dir: string) => string[]): string[] {
  const out: string[] = [];
  for (const a of args) {
    const norm = a.replaceAll('\\', '/');
    const slash = norm.lastIndexOf('/');
    const base = norm.slice(slash + 1);
    if (!base.includes('*')) { out.push(a); continue; }
    const dir = slash >= 0 ? norm.slice(0, slash) : '.';
    const re = new RegExp('^' + base.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    for (const name of listDir(dir).filter((n) => re.test(n)).sort()) out.push(slash >= 0 ? `${dir}/${name}` : name);
  }
  return out;
}
