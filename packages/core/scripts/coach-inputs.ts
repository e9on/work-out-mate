// 코치 LLM 학습·평가 입력을 만든다(앱과 같은 buildCoachFacts → coachUserMessage).
// 실행: npm run coach-inputs -w packages/core -- --review D:/work-out-mate-data/ml-data/review --out C:/llmtrain/data --seed 7
//   --review  데이터셋 검토 결과 폴더(아래 모든 review-*.json을 재귀로 읽는다). 없으면 전부 합성.
//   --out     출력 폴더(기본 C:/llmtrain/data, 없으면 만든다): train_inputs.jsonl, eval_inputs.jsonl, counts.json
//   --seed    학습 시드(기본 7). 평가 시드는 seed + 1000.
//   --train   학습 개수(기본 1400), --eval-per 평가 운동당 개수(기본 10)
//   --eval-cases <파일>  평가 세트 A 20개(ml/llm_coach/eval_cases.jsonl 형식)도 쓴다.
//   --eval-cases-b <파일>  평가 세트 B 20개(ml/llm_coach/eval_cases_b.jsonl): 평가 입력에서 A와 id·factsKey가 겹치지 않게 고른다.
//   --eval-cases-a <파일>  B가 피할 세트 A(기본 ml/llm_coach/eval_cases.jsonl).
// 대상 모드(운동 × 도구 × 방식 단위, --targets가 없으면 위의 지금 동작 그대로):
//   --targets untrained|trained  그 대상들의 입력을 만든다(앞의 --train·--eval-per는 쓰지 않는다).
//   --per-target <n>  대상당 학습 개수(기본 85). --eval-per-target <n>  대상당 평가 개수(기본 10).
//   --counts <json 파일>  { "<targetKey>": n }이면 그 대상은 그 수를 쓴다(--per-target보다 앞선다).
//   --exclude-inputs <파일들…>  그 jsonl들의 facts로 factsKey 겹침을 막는다(다음 `--`로 시작하는 인자 앞까지).
//   --pairs  pairs.jsonl(학습)과 eval_pairs.jsonl(평가)에 { id, today, last }를 쓴다(다음 재확인을 정확히 하기 위해).
//   (대상 모드는 공식 평가 세트 ml/llm_coach/eval_cases{,_b,_c}.jsonl의 factsKey도 학습·평가 입력에서 늘 피한다. --exclude-inputs는 facts 또는 input 줄을 받는다.)
//   --eval-cases-c <파일>  평가 입력에서 pickEvalCasesC(…, 20, A·B의 factsKey)로 20개를 골라 toEvalCase 형식으로 쓴다.
// stillHit 평가 입력(학습 입력·KINDS와 따로, 다른 파일은 쓰지 않는다):
//   --stillhit-eval <파일> [--n 20] [--seed 7]  makeStillHitRows로 stillHit 입력 n개를 toEvalCase 형식으로 쓴다(공식 세트 A·B·C와 factsKey가 겹치지 않음).
// 두 세트의 줄 모양 {id, input, must, forbidden, ...}은 coach-check --inputs에 그대로 쓸 수 있다.
// 데이터 파일은 git에 넣지 않는다(eval_cases.jsonl만 커밋한다).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CoachFacts } from '../src/coach/types';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import {
  KINDS, coachTargets, factsKey, factsKeysOf, makeInputRows, makeStillHitRows, stillHitLead, overwriteEvalSetError, makeInputs, parseReview, pickEvalCases, pickEvalCasesB, pickEvalCasesC, targetKey, toEvalCase,
  type ExerciseDist, type InputRow,
} from '../src/coach/synth';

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

/** `--name` 뒤 `--`로 시작하지 않는 인자들(파일 목록). */
function listArg(name: string): string[] {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return [];
  const out: string[] = [];
  for (const a of process.argv.slice(i + 1)) {
    if (a.startsWith('--')) break;
    out.push(a);
  }
  return out;
}

const OFFICIAL_SETS = ['eval_cases.jsonl', 'eval_cases_b.jsonl', 'eval_cases_c.jsonl'].map((n) => fileURLToPath(new URL(`../../../ml/llm_coach/${n}`, import.meta.url)));

const readJsonl = (path: string): Record<string, unknown>[] =>
  readFileSync(path, 'utf-8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));

/** 대상 모드: 운동 × 도구 × 방식 단위로 학습·평가 입력을 만든다. */
function runTargets(which: string) {
  if (which !== 'untrained' && which !== 'trained') {
    console.error(`--targets 값은 untrained 또는 trained입니다: ${which}`);
    process.exit(1);
  }
  const targets = coachTargets(which);
  const casesCPath = arg('eval-cases-c');
  if (casesCPath) {
    const err = overwriteEvalSetError(casesCPath, existsSync(casesCPath));
    if (err) {
      console.error(err);
      process.exit(1);
    }
  }
  const perTarget = numArg('per-target', '85', 1);
  const evalPerTarget = numArg('eval-per-target', '10', 1);
  const countsPath = arg('counts');
  const custom: Record<string, number> = countsPath ? JSON.parse(readFileSync(countsPath, 'utf-8')) : {};
  for (const [k, n] of Object.entries(custom)) {
    if (!targets.some((t) => targetKey(t) === k) || !Number.isInteger(n) || n < 0) {
      console.error(`--counts의 ${k}: ${n} 는 ${which} 대상이 아니거나 0 이상의 정수가 아닙니다`);
      process.exit(1);
    }
  }
  // 학습·평가 입력은 공식 평가 세트 A·B·C(있는 것만)와 --exclude-inputs 파일들을 늘 피한다.
  const official = OFFICIAL_SETS.filter((f) => existsSync(f));
  const exclude = factsKeysOf([...official, ...listArg('exclude-inputs')].flatMap(readJsonl));
  const trainRows = makeInputRows({
    dists, seed, split: 'train', exclude,
    targets: targets.map((target) => ({ target, n: custom[targetKey(target)] ?? perTarget })),
  });
  const train = trainRows.map(({ pair: _p, ...r }) => r);
  const evalAll = makeInputRows({
    dists, seed: seed + 1000, split: 'eval', targets: targets.map((target) => ({ target, n: evalPerTarget })),
    exclude: new Set([...exclude, ...train.map((r) => factsKey(r.facts))]),
  });
  const evalRows = evalAll.map(({ pair: _p, ...r }) => r);
  writeJsonl(join(outDir, 'train_inputs.jsonl'), train);
  writeJsonl(join(outDir, 'eval_inputs.jsonl'), evalRows);
  if (process.argv.includes('--pairs')) {
    writeJsonl(join(outDir, 'pairs.jsonl'), trainRows.map((r) => ({ id: r.id, today: r.pair.today, last: r.pair.last })));
    writeJsonl(join(outDir, 'eval_pairs.jsonl'), evalAll.map((r) => ({ id: r.id, today: r.pair.today, last: r.pair.last })));
  }
  const byTarget = (rows: InputRow[]) => {
    const t: Record<string, Record<string, number>> = {};
    for (const r of rows) {
      t[r.target!] ??= {};
      t[r.target!]![r.kind] = (t[r.target!]![r.kind] ?? 0) + 1;
    }
    return t;
  };
  const count = (rows: InputRow[]) => Object.fromEntries(targets.map((t) => [targetKey(t), rows.filter((r) => r.target === targetKey(t)).length]));
  const counts = {
    seed, targets: which, train: { n: train.length, byTarget: count(train), byTargetKind: byTarget(train) },
    eval: { n: evalRows.length, byTarget: count(evalRows), byTargetKind: byTarget(evalRows) },
  };
  writeFileSync(join(outDir, 'counts.json'), JSON.stringify(counts, null, 1) + '\n', 'utf-8');
  console.log(`대상 ${targets.length}개: 학습 ${train.length}개, 평가 ${evalRows.length}개 → ${outDir}`);
  for (const [name, rows] of [['학습', train], ['평가', evalRows]] as const) {
    console.log(name, JSON.stringify(Object.fromEntries(KINDS.map((k) => [k, rows.filter((r) => r.kind === k).length]))));
  }
  const short = targets.filter((t) => count(train)[targetKey(t)]! < (custom[targetKey(t)] ?? perTarget));
  for (const t of short) console.warn(`부족: ${targetKey(t)} 학습 ${count(train)[targetKey(t)]}개 (원하는 ${custom[targetKey(t)] ?? perTarget}개)`);

  if (casesCPath) {
    // 세트 A·B와 factsKey가 겹치지 않게 고른다(B 파일이 없으면 A만).
    const avoid = new Set<string>();
    for (const f of [arg('eval-cases-a', OFFICIAL_SETS[0])!, arg('eval-cases-b', OFFICIAL_SETS[1])!]) {
      if (existsSync(f)) for (const k of factsKeysOf(readJsonl(f))) avoid.add(k);
    }
    const c = pickEvalCasesC(evalRows, 20, avoid).map(toEvalCase);
    writeFileSync(casesCPath, c.map((x) => pyJson(x)).join('\n') + '\n', 'utf-8');
    console.log(`평가 세트 C ${c.length}개(대상 ${new Set(c.map((x) => x.exercise + x.input.운동)).size}종, A·B와 겹치지 않음) → ${casesCPath}`);
  }
}

function runLegacy() {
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
}

/** stillHit 평가 입력만 쓴다. */
function runStillHit(path: string) {
  const n = numArg('n', '20', 1);
  const exclude = factsKeysOf(OFFICIAL_SETS.filter((f) => existsSync(f)).flatMap(readJsonl));
  const rows = makeStillHitRows({ dists, seed, n, exclude });
  const cases = rows.map(toEvalCase);
  writeFileSync(path, cases.map((c) => pyJson(c)).join('\n') + '\n', 'utf-8');
  const byLead: Record<string, number> = {};
  for (const r of rows) byLead[stillHitLead(r.facts)] = (byLead[stillHitLead(r.facts)] ?? 0) + 1;
  const leads = Object.entries(byLead).map(([k, v]) => `${k} ${v}`).join(', ');
  console.log(`stillHit 평가 입력 ${cases.length}개(원한 ${n}개, 대상 ${new Set(rows.map((r) => r.target)).size}종, 앞 문장 ${leads}) → ${path}`);
  if (cases.length < n) process.exit(1);
}

const stillHitPath = arg('stillhit-eval');
const targetsArg = arg('targets');
if (stillHitPath !== undefined) runStillHit(stillHitPath);
else if (targetsArg !== undefined) runTargets(targetsArg);
else runLegacy();

/** 파이썬 json.dumps(obj, ensure_ascii=False) 기본 모양(", "·": " 구분자). 값은 문자열·배열·객체·null뿐이다. */
function pyJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(pyJson).join(', ')}]`;
  return `{${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${pyJson(x)}`).join(', ')}}`;
}
