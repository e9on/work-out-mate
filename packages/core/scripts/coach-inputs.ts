// 코치 LLM 학습·평가 입력을 만든다(앱과 같은 buildCoachFacts → coachUserMessage).
// 실행: npm run coach-inputs -w packages/core -- --review D:/work-out-mate-data/ml-data/review --out C:/llmtrain/data --seed 7
//   --review  데이터셋 검토 결과 폴더(아래 모든 review-*.json을 재귀로 읽는다). 없으면 전부 합성.
//   --out     출력 폴더(기본 C:/llmtrain/data, 없으면 만든다): train_inputs.jsonl, eval_inputs.jsonl, counts.json
//   --seed    학습 시드(기본 7). 평가 시드는 seed + 1000.
//   --train   학습 개수(기본 1400), --eval-per 평가 운동당 개수(기본 10)
//   --eval-cases <파일>  평가 세트 20개(ml/llm_coach/eval_cases.jsonl 형식)도 쓴다.
// 데이터 파일은 git에 넣지 않는다(eval_cases.jsonl만 커밋한다).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { KINDS, makeInputs, parseReview, pickEvalCases, toEvalCase, type ExerciseDist, type InputRow } from '../src/coach/synth';

function arg(name: string, def?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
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
const seed = Number(arg('seed', '7'));
const trainN = Number(arg('train', '1400'));
const evalPer = Number(arg('eval-per', '10'));
mkdirSync(outDir, { recursive: true });

const train = makeInputs({ specs, dists, seed, total: trainN, split: 'train' });
const evalRows = makeInputs({
  specs, dists, seed: seed + 1000, perExercise: evalPer, split: 'eval', exclude: new Set(train.map((r) => r.user)),
});
writeJsonl(join(outDir, 'train_inputs.jsonl'), train);
writeJsonl(join(outDir, 'eval_inputs.jsonl'), evalRows);
const counts = { seed, train: { n: train.length, byExerciseKind: table(train) }, eval: { n: evalRows.length, byExerciseKind: table(evalRows) } };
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

/** 파이썬 json.dumps(obj, ensure_ascii=False) 기본 모양(", "·": " 구분자). 값은 문자열·배열·객체·null뿐이다. */
function pyJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(pyJson).join(', ')}]`;
  return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${pyJson(x)}`).join(', ')}}`;
}
