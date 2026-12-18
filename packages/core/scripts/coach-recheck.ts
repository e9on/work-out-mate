// 지난 학습 줄(sft jsonl)을 지금 core 기준으로 다시 확인한다. 데이터 파일은 읽기만 한다.
// 실행: npm run coach-recheck -w packages/core -- --sft <sft_train.jsonl> <sft_val.jsonl> --inputs <jsonl…> --out <폴더>
//   --sft     학습 줄 파일 둘(train, val 순서)
//   --inputs  입력 줄 파일들(coach-inputs가 만든 train_inputs.jsonl). 학습 줄의 사용자 메시지로 짝을 찾는다.
//   --out     keep_train.jsonl, keep_val.jsonl(남긴 줄 그대로), redo.json({ counts, reasons, unmatched })을 쓴다.
// 판단은 src/coach/train/recheck.ts의 순수 함수에 있다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { COACH_SYSTEM } from '../src/coach/prompt';
import { recheckLines } from '../src/coach/train/recheck';

/** `--name` 뒤 `--`로 시작하지 않는 인자들. */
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

const sft = listArg('sft');
const inputs = listArg('inputs');
const out = listArg('out')[0];
if (sft.length !== 2 || inputs.length === 0 || !out) {
  console.error('사용법: --sft <sft_train.jsonl> <sft_val.jsonl> --inputs <jsonl…> --out <폴더>');
  process.exit(1);
}
const read = (p: string) => readFileSync(p, 'utf-8');
const r = recheckLines({ train: read(sft[0]!), val: read(sft[1]!) }, inputs.map(read), COACH_SYSTEM);
mkdirSync(out, { recursive: true });
const lines = (a: string[]) => (a.length ? a.join('\n') + '\n' : '');
writeFileSync(join(out, 'keep_train.jsonl'), lines(r.keepTrain), 'utf-8');
writeFileSync(join(out, 'keep_val.jsonl'), lines(r.keepVal), 'utf-8');
writeFileSync(join(out, 'redo.json'), JSON.stringify(r.redo, null, 1) + '\n', 'utf-8');
const redoN = Object.values(r.redo.counts).reduce((a, b) => a + b, 0) + r.redo.noTarget;
console.log(`남김 ${r.keepTrain.length + r.keepVal.length}줄(학습 ${r.keepTrain.length}, 검증 ${r.keepVal.length}), 다시 씀 ${redoN}줄, 짝 없음 ${r.redo.unmatched}줄, 건너뜀(빈 줄·깨진 JSON) ${r.skipped}줄`);
console.log('사유별', JSON.stringify(r.redo.reasons));
if (r.redo.noTarget > 0) console.warn(`대상을 못 고른 줄 ${r.redo.noTarget}개(counts에 없음)`);
