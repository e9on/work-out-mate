import { readFileSync } from 'node:fs';
import { calibrateCheck, isCalibratable, registerBuiltinSpecs, specFor, type CalibResult, type CalibRow } from '../src/index';

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const exIdx = args.indexOf('--exercise');
const exercise = exIdx >= 0 ? args[exIdx + 1] : undefined;
if (exIdx >= 0 && !exercise) fail('--exercise 뒤에 운동 id가 필요합니다');
const viewIdx = args.indexOf('--view');
const view = viewIdx >= 0 ? args[viewIdx + 1] : undefined;
if (viewIdx >= 0 && !view) fail('--view 뒤에 보기 방향(side, front 등)이 필요합니다');
const file = args.find((a, i) => !a.startsWith('--') && !(exIdx >= 0 && i === exIdx + 1) && !(viewIdx >= 0 && i === viewIdx + 1));
if (!file) fail('사용법: npm run calibrate --workspace packages/core -- <rows.jsonl> [--exercise squat] [--view side] [--json]');

let raw: string;
try {
  raw = readFileSync(file, 'utf8');
} catch {
  fail(`파일을 찾을 수 없습니다: ${file}`);
}

const rows: CalibRow[] = [];
raw.split(/\r?\n/).forEach((line, i) => {
  if (!line.trim()) return;
  try {
    rows.push(JSON.parse(line) as CalibRow);
  } catch {
    fail(`${i + 1}번째 줄을 JSON으로 읽을 수 없습니다`);
  }
});

registerBuiltinSpecs();
const exercises = exercise ? [exercise] : [...new Set(rows.map((r) => r.exercise))];
const report: { exercise: string; results: CalibResult[] }[] = [];
for (const ex of exercises) {
  const spec = specFor(ex);
  if (!spec) {
    if (exercise) fail(`알 수 없는 운동입니다: ${ex}`);
    console.error(`경고: 등록되지 않은 운동 ${ex}의 행은 건너뜁니다`);
    continue;
  }
  const exRows = rows.filter((r) => r.exercise === ex);
  report.push({ exercise: ex, results: spec.checks.filter(isCalibratable).map((c) => calibrateCheck(exRows, c, view)) });
}

const pct = (n: number) => `${(n * 100).toFixed(0)}%`;
const rate = (r: { detect: number; falseAlarm: number } | null) => (r ? `검출 ${pct(r.detect)} / 오경보 ${pct(r.falseAlarm)}` : '-');
const VERDICT = { pass: '통과', demote: '강등', noData: '자료 없음' } as const;

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  for (const { exercise: ex, results } of report) {
    console.log(`## ${ex}\n`);
    console.log('| 항목 | 틀림 n | 바름 n | 현재 문턱값 성능 | 추천 문턱값 | 판정 |');
    console.log('|---|---|---|---|---|---|');
    for (const r of results) {
      const rec = r.best ? `${r.best.threshold} (${rate(r.best.rates)})` : '-';
      console.log(`| ${r.id} | ${r.nError} | ${r.nOk} | ${rate(r.current)} | ${rec} | ${VERDICT[r.verdict]}: ${r.reason} |`);
    }
    console.log('');
  }
}
