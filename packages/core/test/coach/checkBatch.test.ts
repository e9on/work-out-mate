import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { EXERCISE_VOCAB } from '../../src/coach/vocab';
import type { ExerciseId } from '../../src/exercises/definitions';
import { inV2CoachScope, equipmentsOf } from '../../src/exercises/equipment';
import { answerKey } from '../../scripts/answerKey';
import { checkBatch, expandAnswerArgs } from '../../src/coach/train/checkBatch';
import { coachUserMessage } from '../../src/coach/prompt';
import { factsKey } from '../../src/coach/train/synth';
import { renderTemplate } from '../../src/coach/template';
import type { CoachFacts } from '../../src/coach/types';

const facts: CoachFacts = {
  운동: '푸시업',
  오늘: { 날짜: '12/03', 세트: '3세트 15·12·10회', '덜 내려간 반복': '37회 중 11회' },
  지난번: { 날짜: '11/27', 세트: '3세트 12·12·10회', '덜 내려간 반복': '34회 중 2회' },
  '좋아진 점': ['반복이 34회에서 37회로 늘었습니다'],
  '나빠진 점': ['덜 내려간 반복이 2회에서 11회로 늘었습니다'],
  결론: '횟수보다 깊이가 먼저입니다. 다음 운동은 가슴이 바닥 가까이 갈 때까지 내려가시길 바랍니다. 어려우면 무릎을 대고 하시길 바랍니다',
  근거: ['가슴을 바닥 가까이까지 내린 푸시업은 실패 가까이 하면 대흉근을 키웠습니다'],
  kind: 'judgeWorse', mustTerms: ['깊이'], forbidden: [],
};
const inputLine = (id: string) => JSON.stringify({ id, exercise: 'pushup', kind: 'x', user: coachUserMessage(facts), facts, mustTerms: [], forbidden: [], source: 'synthetic' });

describe('checkBatch', () => {
  test('통과·실패 답에 결과를 붙이고, 깨진 줄·모르는 id·빈 줄은 사유별로 센다', () => {
    const good = renderTemplate(facts);
    const answers = [
      JSON.stringify({ id: 'a', answer: good }),
      JSON.stringify({ id: 'a', answer: '짧습니다.' }),
      '',
      '{"id": "a", "answer": "잘린',
      JSON.stringify({ id: 'zzz', answer: good }),
      JSON.stringify({ id: 'a' }),
    ];
    const r = checkBatch([inputLine('a'), '', 'not json'], answers, answerKey);
    expect(r.rows.map((x) => [x.id, x.ok])).toEqual([['a', true], ['a', false]]);
    expect(r.rows[1]!.reasons).toContain('length');
    expect(r.skipped).toEqual({ blank: 1, badJson: 1, unknownId: 1, badShape: 1 });
    expect(r.rows[0]!.key).toBe(answerKey(good));
    expect(r.rows[0]!.key).toMatch(/^[0-9a-f]{12}$/);
    expect(r.inputSkipped).toEqual({ blank: 1, badJson: 1, badShape: 0 });
  });

  test('answer 앞뒤의 <think>와 끝 토큰은 text에서 지워진다', () => {
    const r = checkBatch([inputLine('a')], [JSON.stringify({ id: 'a', answer: `<think>x</think>${renderTemplate(facts)}<|im_end|>` })], answerKey);
    expect(r.rows[0]!.ok).toBe(true);
    expect(r.rows[0]!.text).not.toContain('think');
  });
});

describe('expandAnswerArgs', () => {
  test('와일드카드가 없으면 그대로, 있으면 폴더에서 이름으로 찾는다', () => {
    const files = ['a/x1.jsonl', 'a/x2.jsonl', 'a/y.txt'];
    expect(expandAnswerArgs(['a/x*.jsonl', 'b/c.jsonl'], (d) => (d === 'a' ? files.map((f) => f.slice(2)) : []))).toEqual(['a/x1.jsonl', 'a/x2.jsonl', 'b/c.jsonl']);
  });
});

describe('BOM·객체가 아닌 줄', () => {
  test('BOM은 지우고, 객체가 아닌 JSON 줄은 badShape으로 센다(파이썬과 같은 사유)', () => {
    const good = renderTemplate(facts);
    const r = checkBatch(['\uFEFF' + inputLine('a'), '[1,2]'], ['\uFEFF' + JSON.stringify({ id: 'a', answer: good }), '123', '"문자열"'], answerKey);
    expect(r.rows).toHaveLength(1);
    expect(r.skipped).toEqual({ blank: 0, badJson: 0, unknownId: 0, badShape: 2 });
    expect(r.inputSkipped).toEqual({ blank: 0, badJson: 0, badShape: 1 });
  });
});

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = resolve(here, '..', '..');
const tsxCli = join(dirname(createRequire(import.meta.url).resolve('tsx/package.json')), 'dist', 'cli.mjs');

describe('coach-check CLI', () => {
  test('검사한 답이 0개이면 0이 아닌 종료 코드, 있으면 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cc-'));
    const inp = join(dir, 'in.jsonl'), ans = join(dir, 'ans.jsonl'), out = join(dir, 'out.jsonl');
    writeFileSync(inp, inputLine('a') + '\n');
    const run = () => spawnSync(process.execPath, [tsxCli, join(pkgDir, 'scripts', 'coach-check.ts'), '--inputs', inp, '--answers', ans, '--out', out], { cwd: pkgDir, encoding: 'utf8' });
    writeFileSync(ans, JSON.stringify({ id: 'nope', answer: 'x' }) + '\n');
    expect(run().status).not.toBe(0);
    writeFileSync(ans, JSON.stringify({ id: 'a', answer: renderTemplate(facts) }) + '\n');
    expect(run().status).toBe(0);
    expect(JSON.parse(readFileSync(out, 'utf-8').trim()).key).toBe(answerKey(renderTemplate(facts)));
  });
});

describe('교사 지시서의 다른 운동 말 목록', () => {
  // 학습 범위 밖 운동(2026-12-11에 더한 숄더 프레스 등)도 줄을 둔다: 학습 운동의 답에 그 운동 말이 나오면 답 검사(otherExercise)에 걸리기 때문이다
  const md = readFileSync(resolve(pkgDir, '..', '..', 'ml', 'llm_coach', 'teacher_prompt.md'), 'utf-8');
  test('teacher_prompt.md의 운동별 줄이 vocab.ts와 같다(31개 운동 모두)', () => {
    expect(Object.keys(EXERCISE_VOCAB)).toHaveLength(31);
    for (const [id, words] of Object.entries(EXERCISE_VOCAB)) {
      const m = new RegExp('^- `' + id + '`: (.*)$', 'm').exec(md);
      expect(m, `${id} 줄 없음`).not.toBeNull();
      expect(m![1]!.trim()).toBe(words.join(', '));
    }
  });
  test("'앉' 안내 문장이 vocab.ts와 같다(쓸 수 있는 운동·쓰면 안 되는 운동)", () => {
    const m = /^'앉'\(앉다, 앉은, 앉지 …\)은 (.*) 답에서만 쓸 수 있습니다\. (.*) 답에서는 입력에 '앉'이 없으면 쓰지 마십시오\./m.exec(md);
    expect(m).not.toBeNull();
    const ids = Object.keys(EXERCISE_VOCAB) as ExerciseId[];
    expect(m![1]!.split(', ')).toEqual(ids.filter((id) => EXERCISE_VOCAB[id].includes('앉')));
    expect(m![2]!.split(', ')).toEqual(ids.filter((id) => !EXERCISE_VOCAB[id].includes('앉')));
  });
  test('학습 범위 밖 운동도 교사 지시서에 줄이 있다', () => {
    const llm = (id: string) => equipmentsOf(id as ExerciseId).some((eq) => inV2CoachScope(id as ExerciseId, eq));
    const outside = Object.keys(EXERCISE_VOCAB).filter((id) => !llm(id));
    expect(outside).toHaveLength(14);
    for (const id of outside) expect(md).toContain('- `' + id + '`: ');
  });
});

describe('공식 평가 세트 두 개(A, B)', () => {
  const dir = resolve(pkgDir, '..', '..', 'ml', 'llm_coach');
  const read = (name: string) => readFileSync(resolve(dir, name), 'utf-8').split('\n').filter((l) => l.trim());
  const A = read('eval_cases.jsonl'), B = read('eval_cases_b.jsonl');

  test('input·must·forbidden 모양 줄도 coach-check 입력으로 받는다(badShape 0, 20줄 전부 검사)', () => {
    for (const lines of [A, B]) {
      expect(lines).toHaveLength(20);
      const answers = lines.map((l) => {
        const c = JSON.parse(l);
        return JSON.stringify({ id: c.id, answer: renderTemplate({ ...c.input, mustTerms: c.must, forbidden: c.forbidden, kind: c.kind ?? 'keepGoing' }) });
      });
      const r = checkBatch(lines, answers, answerKey);
      expect(r.inputSkipped).toEqual({ blank: 0, badJson: 0, badShape: 0 });
      expect(r.skipped).toEqual({ blank: 0, badJson: 0, unknownId: 0, badShape: 0 });
      expect(r.rows).toHaveLength(20);
    }
  });

  test('facts도 input도 없는 입력 줄은 badShape', () => {
    const r = checkBatch([JSON.stringify({ id: 'x' })], [], answerKey);
    expect(r.inputSkipped.badShape).toBe(1);
  });

  test('A와 B는 서로 다르고 id·factsKey가 겹치지 않는다', () => {
    const a = A.map((l) => JSON.parse(l)), b = B.map((l) => JSON.parse(l));
    const ids = new Set(a.map((c) => c.id));
    expect(b.filter((c) => ids.has(c.id))).toEqual([]);
    const keys = new Set(a.map((c) => factsKey(c.input)));
    expect(new Set(b.map((c) => factsKey(c.input))).size).toBe(20);
    expect(b.filter((c) => keys.has(factsKey(c.input)))).toEqual([]);
    expect(new Set(b.map((c) => c.exercise)).size).toBeGreaterThanOrEqual(15);
    expect(new Set(b.map((c) => c.kind)).size).toBe(10);
  });
});
