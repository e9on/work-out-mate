// core의 운동별 VOCAB을 ml/llm_coach/vocab.json으로 내보낸다(파이썬 checks.py가 이 파일만 읽는다).
// 실행: npm run export-vocab -w packages/core
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { vocabExport } from '../src/coach/vocab';

const out = fileURLToPath(new URL('../../../ml/llm_coach/vocab.json', import.meta.url));
writeFileSync(out, JSON.stringify(vocabExport(), null, 1) + '\n', 'utf-8');
console.log('wrote', out);
