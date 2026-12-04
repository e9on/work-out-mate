import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { calibrateCheck, type CalibRow } from '../src/form/calibrate';
import type { CheckSpec } from '../src/form/spec';

const depth: CheckSpec = {
  id: 'depth', label: '덜 앉음', tier: 'judge', source: 'calibrated',
  kind: 'custom', op: 'gt', threshold: 83, aggregate: 'perRep',
};

function row(i: number, value: number | null, label: CalibRow['label']): CalibRow {
  return { exercise: 'squat', view: 'side', index: i, items: { values: { depth: value } }, label };
}
const wrong = (i: number, v: number) =>
  row(i, v, { normal: false, manual: ['depth'], verdicts: [] });
const ok = (i: number, v: number) => row(i, v, { normal: true, manual: [], verdicts: [] });

describe('calibrateCheck', () => {
  it('깨끗이 갈리면 문턱값을 찾고 pass', () => {
    const rows = [90, 95, 100].map((v, i) => wrong(i, v)).concat([70, 75, 80].map((v, i) => ok(i + 3, v)));
    const r = calibrateCheck(rows, depth);
    expect(r.nError).toBe(3);
    expect(r.nOk).toBe(3);
    expect(r.best!.threshold).toBeGreaterThanOrEqual(80);
    expect(r.best!.threshold).toBeLessThan(90);
    expect(r.best!.rates).toEqual({ detect: 1, falseAlarm: 0 });
    expect(r.verdict).toBe('pass');
    expect(r.current).toEqual({ detect: 1, falseAlarm: 0 });
  });

  it('view를 주면 그 보기 방향 행만 쓴다', () => {
    const front = (r: CalibRow): CalibRow => ({ ...r, view: 'front' });
    // front 행은 값이 반대로 섞여 있어, 거르지 않으면 겹쳐서 demote가 된다
    const rows = [90, 95, 100].map((v, i) => wrong(i, v)).concat([70, 75, 80].map((v, i) => ok(i + 3, v)));
    const mixed = [...rows, front(wrong(10, 60)), front(ok(11, 99))];
    expect(calibrateCheck(mixed, depth).verdict).toBe('demote');
    const r = calibrateCheck(mixed, depth, 'side');
    expect(r.nError).toBe(3);
    expect(r.nOk).toBe(3);
    expect(r.verdict).toBe('pass');
    expect(calibrateCheck(mixed, depth, 'front').nError).toBe(1);
  });

  it('틀림 라벨이 없으면 noData', () => {
    const r = calibrateCheck([70, 75].map((v, i) => ok(i, v)), depth);
    expect(r.verdict).toBe('noData');
    expect(r.best).toBeNull();
    expect(r.reason).toBe('틀린 반복이 없습니다');
  });

  it('바른 반복이 없으면 noData', () => {
    const r = calibrateCheck([90].map((v, i) => wrong(i, v)), depth);
    expect(r.verdict).toBe('noData');
    expect(r.reason).toBe('바른 반복이 없습니다');
  });

  it('값이 겹치면 demote', () => {
    const rows = [80, 85, 90].map((v, i) => wrong(i, v)).concat([82, 84, 86].map((v, i) => ok(i + 3, v)));
    expect(calibrateCheck(rows, depth).verdict).toBe('demote');
  });

  it('verdict agree:false만 있는 반복은 heel에서 바름, depth에서는 정답 없음', () => {
    const heel: CheckSpec = { ...depth, id: 'heel', op: 'gte', threshold: 0.25 } as CheckSpec;
    const r0: CalibRow = {
      exercise: 'squat', view: 'side', index: 0,
      items: { values: { depth: 90, heel: 0.1 } },
      label: { normal: false, manual: [], verdicts: [{ kind: 'heel', agree: false }] },
    };
    expect(calibrateCheck([r0], heel).nOk).toBe(1);
    const d = calibrateCheck([r0], depth);
    expect(d.nOk + d.nError).toBe(0);
  });

  it('현재 문턱값이 없으면 current는 null, 무시되는 수동 라벨 이름은 정답이 아님', () => {
    const info: CheckSpec = { ...depth, threshold: null } as CheckSpec;
    const other = row(0, 95, { normal: false, manual: ['trunkLean'], verdicts: [] });
    const r = calibrateCheck([wrong(1, 95), ok(2, 70), other], info);
    expect(r.current).toBeNull();
    expect(r.nError).toBe(1);
  });

  it('동점이면 현재 문턱값에 가까운 쪽, 현재 값이 없으면 가장 작은 후보를 고른다(기존 동작 고정)', () => {
    // 틀림 90,100 / 바름 85,95: gt 85와 gt 95가 점수 0.5로 동점
    const rows = [90, 100].map((v, i) => wrong(i, v)).concat([85, 95].map((v, i) => ok(i + 2, v)));
    expect(calibrateCheck(rows, { ...depth, threshold: 94 } as CheckSpec).best!.threshold).toBe(95);
    expect(calibrateCheck(rows, { ...depth, threshold: 86 } as CheckSpec).best!.threshold).toBe(85);
    // 현재 문턱값이 없으면 후보를 오름차순으로 훑어 처음 나온(가장 작은) 동점 후보가 남는다
    expect(calibrateCheck(rows, { ...depth, threshold: null } as CheckSpec).best!.threshold).toBe(85);
  });

  it('lt·lte 방향과 경계 값 처리', () => {
    const lt: CheckSpec = { ...depth, op: 'lt', threshold: 30 } as CheckSpec;
    const lte: CheckSpec = { ...depth, op: 'lte', threshold: 30 } as CheckSpec;
    const rows = [10, 20].map((v, i) => wrong(i, v)).concat([50, 60].map((v, i) => ok(i + 2, v)));
    const a = calibrateCheck(rows, lt);
    expect(a.best!.rates).toEqual({ detect: 1, falseAlarm: 0 });
    expect(a.best!.threshold).toBe(50); // lt 50: 50 미만만 걸림
    const b = calibrateCheck(rows, lte);
    expect(b.best!.rates).toEqual({ detect: 1, falseAlarm: 0 });
    expect(b.best!.threshold).toBe(20); // lte 20: 20 이하 걸림
    // 경계 일치: value === threshold
    const edge = [wrong(0, 30), ok(1, 50)];
    expect(calibrateCheck(edge, lte).current).toEqual({ detect: 1, falseAlarm: 0 });
    expect(calibrateCheck(edge, lt).current).toEqual({ detect: 0, falseAlarm: 0 });
    const hi = [wrong(0, 90), ok(1, 70)];
    expect(calibrateCheck(hi, { ...depth, op: 'gte', threshold: 90 } as CheckSpec).current!.detect).toBe(1);
    expect(calibrateCheck(hi, { ...depth, op: 'gt', threshold: 90 } as CheckSpec).current!.detect).toBe(0);
  });
});

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = resolve(here, '..');
const script = join(pkgDir, 'scripts', 'calibrate.ts');
const tsxCli = join(dirname(createRequire(import.meta.url).resolve('tsx/package.json')), 'dist', 'cli.mjs');
const tmp = mkdtempSync(join(tmpdir(), 'wom-calib-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('calibrate CLI', () => {
  it('합성 jsonl로 실행하면 종료 코드 0, 출력에 depth', () => {
    const file = join(tmp, 'rows.jsonl');
    writeFileSync(file, [wrong(0, 95), ok(1, 70), ok(2, 72)].map((r) => JSON.stringify(r)).join('\n') + '\n');
    const r = spawnSync(process.execPath, [tsxCli, script, file, '--exercise', 'squat'], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('depth');
    const j = spawnSync(process.execPath, [tsxCli, script, file, '--json'], { cwd: pkgDir, encoding: 'utf8' });
    expect(j.status).toBe(0);
    expect(JSON.parse(j.stdout)[0].results[0].id).toBe('depth');
  });

  it('등록 안 된 운동 행은 건너뛰고 경고만, --exercise로 지정하면 오류', () => {
    const file = join(tmp, 'mixed.jsonl');
    const alien = { ...wrong(0, 95), exercise: 'zumba' };
    writeFileSync(file, [wrong(0, 95), ok(1, 70), alien].map((r) => JSON.stringify(r)).join('\n') + '\n');
    const r = spawnSync(process.execPath, [tsxCli, script, file], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('depth');
    expect(r.stderr).toContain('zumba');
    expect(r.stderr).toContain('건너뜁니다');
    const e = spawnSync(process.execPath, [tsxCli, script, file, '--exercise', 'zumba'], { cwd: pkgDir, encoding: 'utf8' });
    expect(e.status).toBe(1);
    expect(e.stderr).toContain('알 수 없는 운동입니다');
  });
});
