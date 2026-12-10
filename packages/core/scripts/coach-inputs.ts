// 코치 LLM 학습·평가 입력을 만든다(앱과 같은 buildCoachFacts → coachUserMessage).
// 실행: npm run coach-inputs -w packages/core -- --review D:/work-out-mate-data/ml-data/review --out C:/llmtrain/data --seed 7
//   --review  데이터셋 검토 결과 폴더(아래 모든 review-*.json을 재귀로 읽는다). 없으면 전부 합성.
//   --out     출력 폴더(기본 C:/llmtrain/data, 없으면 만든다): train_inputs.jsonl, eval_inputs.jsonl, counts.json
//   --seed    학습 시드(기본 7). 평가 시드는 seed + 1000.
//   --train   학습 개수(기본 1400), --eval-per 평가 운동당 개수(기본 10)
//   --eval-cases <파일>  평가 세트 A 20개(ml/llm_coach/eval_cases.jsonl 형식)도 쓴다.
//   --eval-cases-b <파일>  평가 세트 B 20개(ml/llm_coach/eval_cases_b.jsonl): 평가 입력에서 A와 id·factsKey가 겹치지 않게 고른다.
//   --eval-cases-a <파일>  B가 피할 세트 A(기본 ml/llm_coach/eval_cases.jsonl).
// 두 세트의 줄 모양 {id, input, must, forbidden, ...}은 coach-check --inputs에 그대로 쓸 수 있다.
// 데이터 파일은 git에 넣지 않는다(eval_cases.jsonl만 커밋한다).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { KINDS, factsKey, makeInputs, parseReview, pickEvalCases, pickEvalCasesB, toEvalCase, type ExerciseDist, type InputRow } from '../src/coach/synth';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
}

/** 숫자 인자. 숫자가 아니면 오류로 끝낸다. */
function numArg(name: string, def: string, min: number): number {
  const raw = arg(name, def) ?? '';
  const n = Number(raw);
  if (raw.trim() === '' || !Number.isInteger(n) || n < min) {
    console.error(`--${name} 값이 ${min} 이상의 정수가 아닙니다: ${raw}`);
    process.exit(1);
  }
  return n;
}

function loadDists(dir: string | undefined): Record<string, ExerciseDist[]> {
  const out: Record<string, ExerciseDist[]> = {};
  if (!dir || !existsSync(dir)) return out;
  const files = (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => /(^|[\\/])review-[^\\/]*\.json$/.test(f))
    .sort();
  for (const f of files) {
    const d = parseReview(JSON.parse(readFileSync(join(dir, f), 'utf-8')));
    console.log(d ? `검토 결과 ${f}: ${d.exercise} 항목 ${Object.keys(d.checks).length}개` : `검토 결과 ${f}: 쓸 값 없음`);
    if (d) (out[d.exercise] ??= []).push(d);
  }
  return out;
}

function table(rows: InputRow[]) {
  const t: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    t[r.exercise] ??= {};
    t[r.exercise]![r.kind] = (t[r.exercise]![r.kind] ?? 0) + 1;
  }
  return t;
}

const writeJsonl = (path: string, rows: unknown[]) =>
  writeFileSync(path, rows.map((r) => JSON.stringify(r)).join('\n') + '\n', 'utf-8');

registerBuiltinSpecs();
const specs = listSpecs();
const dists = loadDists(arg('review'));
const outDir = arg('out', 'C:/llmtrain/data')!;
const seed = numArg('seed', '7', 0);
const trainN = numArg('train', '1400', 1);
const evalPer = numArg('eval-per', '10', 1);
mkdirSync(outDir, { recursive: true });

const train = makeInputs({ specs, dists, seed, total: trainN, split: 'train' });
const evalRows = makeInputs({
  specs, dists, seed: seed + 1000, perExercise: evalPer, split: 'eval', exclude: new Set(train.map((r) => factsKey(r.facts))),
});
writeJsonl(join(outDir, 'train_inputs.jsonl'), train);
writeJsonl(join(outDir, 'eval_inputs.jsonl'), evalRows);
// 결론 틀 겹침: 평가 입력의 결론 문장이 학습에도 그대로 있는 비율(결론은 정해진 틀이라 겹치는 것이 정상이다).
const trainConcl = new Set(train.map((r) => r.facts.결론));
const conclOverlap = evalRows.filter((r) => trainConcl.has(r.facts.결론)).length / Math.max(1, evalRows.length);
console.log(`결론 틀 겹침: 평가 ${evalRows.length}개 중 ${(conclOverlap * 100).toFixed(1)}%`);
const counts = { seed, conclusionOverlap: conclOverlap, train: { n: train.length, byExerciseKind: table(train) }, eval: { n: evalRows.length, byExerciseKind: table(evalRows) } };
writeFileSync(join(outDir, 'counts.json'), JSON.stringify(counts, null, 1) + '\n', 'utf-8');
console.log(`학습 ${train.length}개, 평가 ${evalRows.length}개 → ${outDir}`);
for (const [name, rows] of [['학습', train], ['평가', evalRows]] as const) {
  const byKind = Object.fromEntries(KINDS.map((k) => [k, rows.filter((r) => r.kind === k).length]));
  const bySource = { dataset: rows.filter((r) => r.source === 'dataset').length, synthetic: rows.filter((r) => r.source === 'synthetic').length };
  console.log(name, JSON.stringify(byKind), JSON.stringify(bySource));
}

const evalCasesPath = arg('eval-cases');
if (evalCasesPath) {
  const cases = pickEvalCases(evalRows, 20).map(toEvalCase);
  // 파이썬 json.dumps(ensure_ascii=False)와 같은 한 줄 모양(키 뒤 공백)으로 쓴다.
  writeFileSync(evalCasesPath, cases.map((c) => pyJson(c)).join('\n') + '\n', 'utf-8');
  console.log(`평가 세트 ${cases.length}개 → ${evalCasesPath}`);
}

const evalCasesBPath = arg('eval-cases-b');
if (evalCasesBPath) {
  const aPath = arg('eval-cases-a', fileURLToPath(new URL('../../../ml/llm_coach/eval_cases.jsonl', import.meta.url)))!;
  const a = readFileSync(aPath, 'utf-8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const b = pickEvalCasesB(evalRows, 20, a).map(toEvalCase);
  writeFileSync(evalCasesBPath, b.map((c) => pyJson(c)).join('\n') + '\n', 'utf-8');
  console.log(`평가 세트 B ${b.length}개(A ${a.length}개와 겹치지 않음) → ${evalCasesBPath}`);
}

/** 파이썬 json.dumps(obj, ensure_ascii=False) 기본 모양(", "·": " 구분자). 값은 문자열·배열·객체·null뿐이다. */
function pyJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(pyJson).join(', ')}]`;
  return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${pyJson(x)}`).join(', ')}}`;
}
