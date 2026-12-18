// 교사 답 jsonl을 core checkAnswer로 검사해 결과 jsonl을 만든다.
// 실행: npm run coach-check -w packages/core -- --inputs C:/llmtrain/data/train_inputs.jsonl --answers "C:/llmtrain/data/answers/*.jsonl" --out C:/llmtrain/data/checked.jsonl
//   --inputs   학습 입력 jsonl(줄마다 id, facts 포함)
//   --answers  답 jsonl(줄마다 { id, answer }). 파일 여러 개 또는 이름에 * 가 든 패턴.
//   --out      출력 jsonl(줄마다 { id, key, ok, reasons, text }). 한 id에 답이 여러 개면 줄도 여러 개다(앞에서 뒤 순서).
//   key = text의 sha1 앞 12자. 왜곡 판정이 이 key를 되돌려 줘야 build_sft가 그 답에 맞는 판정으로 인정한다.
// 검사한 답이 0개이면 0이 아닌 종료 코드로 끝난다.
// 입력에 없는 id, 깨진 줄, 빈 줄은 건너뛰고 사유별 개수를 출력한다.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { answerKey } from './answerKey';
import { checkBatch, expandAnswerArgs } from '../src/coach/train/checkBatch';

const argv = process.argv.slice(2);
function values(name: string): string[] {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return [];
  const out: string[] = [];
  for (let j = i + 1; j < argv.length && !argv[j]!.startsWith('--'); j++) out.push(argv[j]!);
  return out;
}
const inputs = values('inputs')[0];
const answerArgs = values('answers');
const out = values('out')[0];
if (!inputs || answerArgs.length === 0 || !out) {
  console.error('사용법: --inputs <train_inputs.jsonl> --answers <파일 또는 패턴 ...> --out <checked.jsonl>');
  process.exit(1);
}

const files = expandAnswerArgs(answerArgs, (d) => readdirSync(d));
if (files.length === 0) { console.error('답 파일이 없습니다.'); process.exit(1); }
const lines = (p: string) => readFileSync(p, 'utf-8').split(/\r?\n/);
const answerLines = files.flatMap((f) => { const l = lines(f); if (l.at(-1) === '') l.pop(); return l; });
const inputLines = lines(inputs);
if (inputLines.at(-1) === '') inputLines.pop();

const r = checkBatch(inputLines, answerLines, answerKey);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, r.rows.map((x) => JSON.stringify(x)).join('\n') + (r.rows.length ? '\n' : ''), 'utf-8');

const okCount = r.rows.filter((x) => x.ok).length;
const byReason: Record<string, number> = {};
for (const x of r.rows) for (const q of x.reasons) byReason[q] = (byReason[q] ?? 0) + 1;
console.log(`답 파일 ${files.length}개, 검사한 답 ${r.rows.length}개: 통과 ${okCount}, 실패 ${r.rows.length - okCount}`);
console.log('실패 사유별:', JSON.stringify(byReason));
console.log('답 파일에서 건너뜀:', JSON.stringify(r.skipped));
console.log('입력 파일에서 건너뜀:', JSON.stringify(r.inputSkipped));
console.log(`결과 ${out}`);
if (r.rows.length === 0) {
  console.error('검사한 답이 0개입니다. --inputs, --answers 경로(절대 경로)와 파일 내용을 확인하십시오.');
  process.exit(2);
}
