import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, test } from 'vitest';

// 학습 데이터 만들기용 코드(coach/train)가 앱이 쓰는 코드로 새지 않게 지키는 경계 시험.
const CORE_SRC = join(__dirname, '..', '..', 'src');
const APP_SRC = join(__dirname, '..', '..', '..', '..', 'apps', 'app', 'src');
const TRAIN_DIR = join(CORE_SRC, 'coach', 'train');

function filesUnder(dir: string, exts: string[]): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p, exts));
    else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}

describe('coach/train 경계', () => {
  test('index.ts 글자에 ./coach/train/ 이 없다', () => {
    expect(readFileSync(join(CORE_SRC, 'index.ts'), 'utf8')).not.toContain('./coach/train/');
  });

  test('train 밖 src 파일은 train을 import하지 않는다', () => {
    const bad: string[] = [];
    for (const f of filesUnder(CORE_SRC, ['.ts'])) {
      if (f.startsWith(TRAIN_DIR + sep)) continue;
      const text = readFileSync(f, 'utf8');
      if (/from\s+'[^']*\/train(\/[^']*)?'/.test(text) || /import\(\s*'[^']*\/train(\/[^']*)?'\s*\)/.test(text)) {
        bad.push(relative(CORE_SRC, f));
      }
    }
    expect(bad).toEqual([]);
  });

  test('앱 src에 coach/train 과 packages/core/src 글자가 없다', () => {
    const bad: string[] = [];
    for (const f of filesUnder(APP_SRC, ['.ts', '.tsx'])) {
      const text = readFileSync(f, 'utf8');
      if (text.includes('coach/train') || text.includes('packages/core/src')) bad.push(relative(APP_SRC, f));
    }
    expect(bad).toEqual([]);
  });

  test('공개 입구에 학습용 이름이 없다', async () => {
    const keys = Object.keys(await import('../../src/index'));
    for (const name of ['makeInputRows', 'checkBatch', 'makeEvalSetD']) {
      expect(keys).not.toContain(name);
    }
  });
});
