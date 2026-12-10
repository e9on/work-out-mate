import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { reviewClips, type ReviewClip } from '../src/form/review';
import { PUSHUP_SPEC } from '../src/form/specs';
import { framesOf } from './helpers/elbowFrames';

const here = dirname(fileURLToPath(import.meta.url));
const pkgDir = resolve(here, '..');
const script = join(pkgDir, 'scripts', 'review-datasets.ts');
const tsxCli = join(dirname(createRequire(import.meta.url).resolve('tsx/package.json')), 'dist', 'cli.mjs');

const bump = (peak: number) => (t: number) => {
  const p = t % 2000;
  return 170 + (peak - 170) * 0.5 * (1 - Math.cos((2 * Math.PI * p) / 2000));
};
const clip = (id: string, label: 'good' | 'bad' | null, peak: number): ReviewClip => ({
  source: 'test', id, view: 'side', label, frames: framesOf(6000, bump(peak)),
});

describe('reviewClips', () => {
  it('나쁨(덜 내려감)이 좋음보다 depth에서 더 많이 걸린다', () => {
    const clips = [clip('g1', 'good', 80), clip('g2', 'good', 85), clip('b1', 'bad', 125), clip('b2', 'bad', 130)];
    const r = reviewClips(PUSHUP_SPEC, clips);
    expect(r.nClips).toBe(4);
    expect(r.nUsed).toBe(4);
    expect(r.nReps).toBe(12);
    const depth = r.checks.find((c) => c.id === 'depth')!;
    expect(depth.byLabel!.good).toEqual({ hitRate: 0, n: 2 });
    expect(depth.byLabel!.bad).toEqual({ hitRate: 1, n: 2 });
    expect(depth.byLabel!.bad.hitRate!).toBeGreaterThan(depth.byLabel!.good.hitRate!);
    expect(depth.judgedRate).toBe(1);
    expect(depth.values.p10!).toBeLessThanOrEqual(depth.values.p50!);
    expect(depth.values.p50!).toBeLessThanOrEqual(depth.values.p90!);
  });

  it('frames가 비었거나 관절 null뿐이거나 반복 0인 영상은 사유별로 건너뜀', () => {
    const flat: ReviewClip = { source: 't', id: 'flat', view: 'side', label: null, frames: framesOf(3000, () => 170) };
    const noKps: ReviewClip = { source: 't', id: 'nokps', view: 'side', label: null, frames: [{ t: 0, kps: null }, { t: 33, kps: null }] };
    const empty: ReviewClip = { source: 't', id: 'empty', view: 'side', label: null, frames: [] };
    const front: ReviewClip = { ...clip('front', null, 80), view: 'front' };
    const r = reviewClips(PUSHUP_SPEC, [clip('ok', null, 80), flat, noKps, empty, front]);
    expect(r.nClips).toBe(5);
    expect(r.nUsed).toBe(1);
    expect(r.nSkipped).toEqual({ emptyFrames: 2, noReps: 1, viewNotInSpec: 1 });
    expect(r.checks.find((c) => c.id === 'depth')!.byLabel).toBeUndefined();
  });

  it('바닥 기준을 못 잡는 영상이 있으면 referenceOkRate가 내려간다', () => {
    const noToe: ReviewClip = {
      ...clip('noToe', null, 80),
      // 발끝 점수를 0으로 만들어 floorProne 기준선을 못 구하게 한다
      frames: clip('noToe', null, 80).frames.map((f) => ({
        t: f.t,
        kps: f.kps!.map((k, i) => (i === 20 || i === 21 ? { ...k, score: 0 } : k)),
      })),
    };
    const r = reviewClips(PUSHUP_SPEC, [clip('a', null, 80), noToe]);
    expect(r.referenceOkRate).toBe(0.5);
    expect(reviewClips(PUSHUP_SPEC, [clip('a', null, 80)]).referenceOkRate).toBe(1);
  });
});

describe('데이터셋 검토 CLI', () => {
  const dir = mkdtempSync(join(tmpdir(), 'review-cli-'));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  function poseFile(peak: number) {
    return JSON.stringify({
      file: 'x', fps: 30, stride: 1, w: 200, h: 200, n_src_frames: 0,
      frames: framesOf(6000, bump(peak)).map((f) => ({
        t: f.t, k: f.kps!.map((p) => [p.x, p.y]), s: f.kps!.map((p) => p.score), box: [0, 0, 1, 1],
      })),
    });
  }

  it('Mendeley 형식 합성 파일 2개 + 깨진 파일: 종료 코드 0, review-pushup.md 생성', () => {
    const pose = join(dir, 'pose');
    const out = join(dir, 'out');
    mkdirSync(pose, { recursive: true });
    writeFileSync(join(pose, 'push_up__good__side__subject_001_a.json'), poseFile(80));
    writeFileSync(join(pose, 'push_up__bad__side__subject_002_b.json'), poseFile(130));
    writeFileSync(join(pose, 'push_up__bad__front__subject_003_c.json'), '{깨짐');
    writeFileSync(join(pose, 'squat__good__side__subject_001_d.json'), poseFile(80));
    const r = spawnSync(process.execPath, [tsxCli, script, '--mendeley', pose, '--out', out], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(existsSync(join(out, 'review-pushup.md'))).toBe(true);
    const rep = JSON.parse(readFileSync(join(out, 'review-pushup.json'), 'utf8'));
    expect(rep.nClips).toBe(3);
    expect(rep.nUsed).toBe(2);
    expect(rep.nSkipped.emptyFrames).toBe(1);
    const depth = rep.checks.find((c: { id: string }) => c.id === 'depth');
    expect(depth.byLabel.bad.hitRate).toBeGreaterThan(depth.byLabel.good.hitRate);
  });

  it('출처가 여럿이면 md에 출처별 줄과 근사 안내를 두고 json에 bySource를 담는다', () => {
    const men = join(dir, 'men2');
    const kag = join(dir, 'kag2');
    const out = join(dir, 'out2');
    mkdirSync(men, { recursive: true });
    mkdirSync(kag, { recursive: true });
    writeFileSync(join(men, 'push_up__good__side__subject_001_a.json'), poseFile(80));
    writeFileSync(join(kag, 'Correct sequence__1.json'), poseFile(80));
    writeFileSync(join(kag, 'Wrong sequence__2.json'), poseFile(130));
    const r = spawnSync(process.execPath, [tsxCli, script, '--mendeley', men, '--kaggle', kag, '--out', out], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    const md = readFileSync(join(out, 'review-pushup.md'), 'utf8');
    expect(md).toContain('## 출처별');
    expect(md).toMatch(/\| Mendeley \| 1 \| 1 \|/);
    expect(md).toMatch(/\| Kaggle \| 2 \| 2 \|/);
    expect(md).toContain('## 근사');
    expect(md).toContain('다듬은 시각');
    const rep = JSON.parse(readFileSync(join(out, 'review-pushup.json'), 'utf8'));
    expect(rep.nClips).toBe(3);
    expect(rep.bySource.mendeley.nClips).toBe(1);
    expect(rep.bySource.kaggle.nClips).toBe(2);
  });

  it('--mendeley-map: 폴더=운동id 대응을 따르고, 등록 안 된 운동은 경고 후 건너뜀', () => {
    const pose = join(dir, 'pose-map');
    const out = join(dir, 'out-map');
    mkdirSync(pose, { recursive: true });
    writeFileSync(join(pose, 'push_up__good__side__s1_a.json'), poseFile(80));
    writeFileSync(join(pose, 'squat__good__side__s1_b.json'), poseFile(80));
    writeFileSync(join(pose, 'squat__bad__side__s2_c.json'), poseFile(130));
    writeFileSync(join(pose, 'shoulder__good__front__s1_d.json'), poseFile(80));
    const r = spawnSync(
      process.execPath,
      [tsxCli, script, '--mendeley', pose, '--mendeley-map', 'squat=pushup,shoulder=noSuchExercise', '--out', out],
      { cwd: pkgDir, encoding: 'utf8' },
    );
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('noSuchExercise');
    // 대응을 주면 기본(push_up=pushup)은 대신 쓰이지 않고 지정한 것만 쓴다
    const rep = JSON.parse(readFileSync(join(out, 'review-pushup.json'), 'utf8'));
    expect(rep.nClips).toBe(2);
    expect(existsSync(join(out, 'review-noSuchExercise.md'))).toBe(false);
  });

  it('--mendeley-map이 없으면 push_up=pushup만 쓴다(기존 동작)', () => {
    const pose = join(dir, 'pose-default');
    const out = join(dir, 'out-default');
    mkdirSync(pose, { recursive: true });
    writeFileSync(join(pose, 'push_up__good__side__s1_a.json'), poseFile(80));
    writeFileSync(join(pose, 'squat__good__side__s1_b.json'), poseFile(80));
    const r = spawnSync(process.execPath, [tsxCli, script, '--mendeley', pose, '--out', out], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(JSON.parse(readFileSync(join(out, 'review-pushup.json'), 'utf8')).nClips).toBe(1);
    expect(existsSync(join(out, 'review-squat.md'))).toBe(false);
  });

  it('--mendeley-map 형식이 틀리면 종료 코드 1', () => {
    const pose = join(dir, 'pose-bad-map');
    mkdirSync(pose, { recursive: true });
    const r = spawnSync(process.execPath, [tsxCli, script, '--mendeley', pose, '--mendeley-map', 'squat', '--out', join(dir, 'o')], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('--mendeley-map');
  });

  it('--mydeadlift: 접두어로 좋음/나쁨을 정하고 --mydeadlift-as로 운동을 바꾸며 오류 종류별 표를 낸다', () => {
    const pose = join(dir, 'mydl');
    const out = join(dir, 'out-mydl');
    mkdirSync(pose, { recursive: true });
    writeFileSync(join(pose, 'Gerakan Benar__a.json'), poseFile(80));
    writeFileSync(join(pose, 'Lutut Lebih Jari Kaki__b.json'), poseFile(130));
    writeFileSync(join(pose, 'Punggung Bungkuk__c.json'), poseFile(130));
    writeFileSync(join(pose, '_summary.json'), '{}');
    const r = spawnSync(process.execPath, [tsxCli, script, '--mydeadlift', pose, '--mydeadlift-as', 'pushup', '--out', out], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(0);
    const rep = JSON.parse(readFileSync(join(out, 'review-pushup.json'), 'utf8'));
    expect(rep.nClips).toBe(3);
    expect(rep.bySource.mydeadlift.nClips).toBe(3);
    const depth = rep.checks.find((c: { id: string }) => c.id === 'depth');
    expect(depth.byLabel.good.n).toBe(1);
    expect(depth.byLabel.bad.n).toBe(2);
    const md = readFileSync(join(out, 'review-pushup.md'), 'utf8');
    expect(md).toContain('## 오류 종류별');
    expect(md).toContain('무릎 발끝 넘음');
    expect(md).toContain('등 굽음');
  });

  it('옵션이 없으면 종료 코드 1', () => {
    const r = spawnSync(process.execPath, [tsxCli, script], { cwd: pkgDir, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('사용법');
  });
});
