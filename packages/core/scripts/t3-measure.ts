// T3 지어냄 검사 오탐률 측정. 이미 있는 답 모음에 fabricationReasons를 돌려 검사별로 걸린 줄을 센다.
// 실행: npx tsx scripts/t3-measure.ts --out <폴더> [--sft <sft_train.jsonl>] [--eval <v3e 평가 결과 폴더의 부모>] [--cases <eval_cases 폴더>] [--stillhit <eval_stillhit.jsonl>]
//   기본값은 2026-12-16 PC의 경로(C:/llmtrain/data/v3/v3e/sft_train.jsonl, D:/work-out-mate-data/llm, ml/llm_coach, C:/llmtrain/data/eval_stillhit.jsonl).
// 결과(데이터라 커밋하지 않는다):
//   <out>/flagged.jsonl  걸린 줄(src, id, reasons, text, input) — 사람이 읽고 진짜 문제인지 판정한다
//   <out>/all.jsonl      모든 줄의 입력·답·TS 판정 — 파이썬 fabrication()과 같은지 ml/llm_coach/t3_parity.py가 본다
//   표준 출력에 출처별·검사별 걸린 줄 수
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cleanAnswer } from '../src/coach/checkAnswer';
import { FABRICATION_REASONS, fabricationReasons, type FactsInput } from '../src/coach/fabrication';

const argv = process.argv.slice(2);
const arg = (name: string, def: string) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1]! : def;
};
const repo = fileURLToPath(new URL('../../../', import.meta.url));
const out = arg('out', '');
if (!out) {
  console.error('사용법: --out <결과 폴더>');
  process.exit(1);
}
const sftPath = arg('sft', 'C:/llmtrain/data/v3/v3e/sft_train.jsonl');
const evalRoot = arg('eval', 'D:/work-out-mate-data/llm');
const casesDir = arg('cases', `${repo}ml/llm_coach`);
const stillPath = arg('stillhit', 'C:/llmtrain/data/eval_stillhit.jsonl');

const jsonl = (p: string): Record<string, unknown>[] =>
  readFileSync(p, 'utf-8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
const pick = (x: Record<string, unknown>): FactsInput => {
  const i = x as unknown as FactsInput;
  return { 운동: i.운동, 오늘: i.오늘, 지난번: i.지난번 ?? null, '좋아진 점': i['좋아진 점'] ?? [], '나빠진 점': i['나빠진 점'] ?? [], 결론: i.결론, 근거: i.근거 ?? [] };
};

type Row = { src: string; id: string; input: FactsInput; text: string };
const rows: Row[] = [];

// 1) v3e 학습 답
if (existsSync(sftPath)) {
  jsonl(sftPath).forEach((r, n) => {
    const msgs = r.messages as { role: string; content: string }[];
    const user = msgs.find((m) => m.role === 'user')!.content;
    const input = pick(JSON.parse(user.slice(user.indexOf('{'))));
    const text = cleanAnswer(msgs.find((m) => m.role === 'assistant')!.content);
    rows.push({ src: 'sft', id: `sft#${n + 1}`, input, text });
  });
}

// 2) 평가 결과(A·B·C × 형식 5개, 새 결론 세트 q4_k_m)
const sets: [string, string][] = [['a', 'eval_cases.jsonl'], ['b', 'eval_cases_b.jsonl'], ['c', 'eval_cases_c.jsonl']];
for (const [s, file] of sets) {
  const cases = new Map(jsonl(`${casesDir}/${file}`).map((c) => [c.id as string, pick(c.input as Record<string, unknown>)]));
  for (const fmt of ['f16', 'q8_0', 'q5_k_m', 'q4_k_m', 'q4_0']) {
    const p = `${evalRoot}/v3e_eval_${s}/${fmt}.jsonl`;
    if (!existsSync(p)) continue;
    for (const r of jsonl(p)) rows.push({ src: `eval_${s}`, id: `${r.id}/${fmt}`, input: cases.get(r.id as string)!, text: cleanAnswer(r.raw as string) });
  }
}
if (existsSync(stillPath)) {
  const cases = new Map(jsonl(stillPath).map((c) => [c.id as string, pick(c.input as Record<string, unknown>)]));
  const p = `${evalRoot}/eval_stillhit/q4_k_m.jsonl`;
  if (existsSync(p)) for (const r of jsonl(p)) rows.push({ src: 'eval_still', id: `${r.id}/q4_k_m`, input: cases.get(r.id as string)!, text: cleanAnswer(r.raw as string) });
}

mkdirSync(out, { recursive: true });
const all: string[] = [];
const flagged: string[] = [];
const count: Record<string, Record<string, number>> = {};
const total: Record<string, number> = {};
for (const r of rows) {
  const reasons = fabricationReasons(r.input, r.text);
  all.push(JSON.stringify({ src: r.src, id: r.id, input: r.input, text: r.text, ts: reasons }));
  total[r.src] = (total[r.src] ?? 0) + 1;
  for (const q of reasons) {
    count[q] ??= {};
    count[q]![r.src] = (count[q]![r.src] ?? 0) + 1;
  }
  if (reasons.length > 0) flagged.push(JSON.stringify({ src: r.src, id: r.id, reasons, text: r.text, input: r.input }));
}
writeFileSync(`${out}/all.jsonl`, all.join('\n') + '\n', 'utf-8');
writeFileSync(`${out}/flagged.jsonl`, flagged.join('\n') + '\n', 'utf-8');
console.log('줄 수', JSON.stringify(total));
for (const q of FABRICATION_REASONS) console.log(q.padEnd(18), JSON.stringify(count[q] ?? {}));
console.log(`결과 ${out}`);
