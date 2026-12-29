import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../src/coach/buildFacts';
import { makeEvalSetD } from '../src/coach/train/evalSetD';
import { coachTargets, makeInputRows, makeStillHitRows, parseReview, type ExerciseDist } from '../src/coach/train/synth';
import { renderTemplate } from '../src/coach/template';
import type { ConclusionKind, ExerciseSummary, FailedSet, SummaryCheck } from '../src/coach/types';
import { listSpecs } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';

/**
 * 리팩터링 3단계 고정 사진 시험. 정리 전 코드의 결과를 JSON으로 찍어 두고, 뒤 작업이 같은 결과를 내는지 본다.
 * - coach-branches.json: buildCoachFacts의 결론 갈래마다 손으로 만든 요약 쌍 하나씩(CoachFacts 전체 + 템플릿 말).
 * - coach-rows-hash.json: 큰 생성(학습·평가·대상별 입력 줄)의 SHA-256 해시.
 * 파일(test/fixtures/refactor/*.json)은 Task 1 뒤로 고치지 않는다.
 */
registerBuiltinSpecs();

const dir = (name: string) => `./fixtures/refactor/${name}.json`;
const toJson = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === 'function' ? '[fn]' : x), 1);

// ---- 요약 만들기 도우미 ----

const per = (id: string, label: string, tier: SummaryCheck['tier'], hit: number, judged: number): SummaryCheck => ({
  id, label, tier, kind: 'perRep', hit, judged, value: null, unit: '',
});
const set = (id: string, label: string, tier: SummaryCheck['tier'], value: number | null, hit: 0 | 1, unit: SummaryCheck['unit'], judged = 10): SummaryCheck => ({
  id, label, tier, kind: 'set', hit, judged, value, unit,
});

type SqOpts = {
  depth?: number; heel?: number; knee?: number | null; date?: string; weightKg?: number | null; repsPerSet?: number[];
  unjudged?: ExerciseSummary['unjudged']; checks?: SummaryCheck[]; judged?: number;
};
/** 스쿼트 요약: 덜 앉음·뒤꿈치 들림(judge), 무릎 모임(guide, knee를 주면 넣는다). 판정한 반복 30. */
function sq(o: SqOpts = {}): ExerciseSummary {
  const { depth = 0, heel = 0, knee = null, date = '12/10', weightKg = 60, repsPerSet = [10, 10, 10], unjudged = { count: 0, total: 30 }, judged = 30 } = o;
  return {
    exercise: 'squat', label: '바벨 스쿼트', date, weightKg, repsPerSet, heldSec: null,
    checks: o.checks ?? [
      per('depth', '덜 앉음', 'judge', depth, judged),
      per('heel', '뒤꿈치 들림', 'judge', heel, judged),
      ...(knee !== null ? [per('knee', '무릎 모임', 'guide', knee, judged)] : []),
    ],
    unjudged,
  };
}
const lastSq = (o: SqOpts = {}) => sq({ date: '12/03', ...o });

/** 무릎 모임(guide)만 있는 스쿼트(공통 judge 항목이 없는 운동). */
const kneeOnly = (knee: number, o: SqOpts = {}) => sq({ ...o, checks: [per('knee', '무릎 모임', 'guide', knee, 30)] });

/** 플랭크 요약: 엉덩이 처짐(guide), 버티기 2세트. */
function plank(o: { hip?: number; heldSec?: number; date?: string; weightKg?: number | null; noCheck?: boolean } = {}): ExerciseSummary {
  const { hip = 0, heldSec = 35, date = '12/10', weightKg = null, noCheck = false } = o;
  return {
    exercise: 'plank', label: '플랭크', date, weightKg, repsPerSet: [1, 1], heldSec,
    checks: noCheck ? [] : [per('hipShift', '엉덩이 처짐', 'guide', hip, 2)],
    unjudged: null,
  };
}

/** 푸시업 요약: 덜 내려감(judge), 몸 일직선(guide), 반복 속도 저하(info). 맨몸. */
function pushup(o: { depth?: number; fatigue?: [number, 0 | 1]; repsPerSet?: number[]; date?: string } = {}): ExerciseSummary {
  const { depth = 0, fatigue = [1.1, 0], repsPerSet = [10, 10], date = '12/10' } = o;
  return {
    exercise: 'pushup', label: '푸시업', date, weightKg: null, repsPerSet, heldSec: null,
    checks: [
      per('depth', '덜 내려감', 'judge', depth, 20),
      per('bodyLine', '몸 일직선', 'guide', 0, 20),
      set('fatigue', '반복 속도 저하', 'info', fatigue[0], fatigue[1], '배'),
    ],
    unjudged: { count: 0, total: 20 },
  };
}

/** 노르딕 컬(실패 가까이를 권하지 않는 운동) 요약. 맨몸. */
function nordic(o: { depth?: number; date?: string } = {}): ExerciseSummary {
  const { depth = 0, date = '12/10' } = o;
  return {
    exercise: 'nordicCurl', label: '노르딕 컬', date, weightKg: null, repsPerSet: [5, 5], heldSec: null,
    checks: [per('depth', '덜 내려감', 'judge', depth, 10)],
    unjudged: { count: 0, total: 10 },
  };
}

/** 고블릿 스쿼트(덤벨, 위험 운동 아님) */
const goblet = (s: ExerciseSummary): ExerciseSummary => ({ ...s, label: '고블릿 스쿼트', equipment: 'dumbbell' });
/** 실패 세트 하나(목표 10회, 기본 9회·자세 지킴) */
const fset = (setNo: number, o: Partial<FailedSet> = {}): FailedSet => ({ setNo, targetReps: 10, done: 9, posture: 'kept', restShort: false, ...o });
const lateP = (id: string, label: string, collapse: 'lengthened' | 'shortened' | 'alignment'): Partial<FailedSet> =>
  ({ posture: 'late', postureCheck: { id, label, collapse, hitInWindow: 2, window: 3 } });
/** 요약에 실패 세트를 붙인다. 목표를 채운 세트는 실패 세트가 아닌 세트다 */
const failed = (s: ExerciseSummary, sets: FailedSet[], n = s.repsPerSet.length): ExerciseSummary =>
  ({ ...s, failedSets: sets, setsMetTarget: Array.from({ length: n }, (_, i) => !sets.some((f) => f.setNo === i + 1)) });

type Case = { name: string; today: ExerciseSummary; last: ExerciseSummary | null; kind: ConclusionKind; has: string[] };

const CASES: Case[] = [
  // 1 camera
  { name: 'camera', today: sq({ unjudged: { count: 20, total: 30 } }), last: lastSq(), kind: 'camera', has: ['20회를 판정하지 못했습니다', '화면'] },
  { name: 'camera-hold', today: { ...plank(), unjudged: { count: 2, total: 2 } }, last: null, kind: 'camera', has: ['2세트를 판정하지 못했습니다'] },

  // 2 first 4갈래
  { name: 'first-fix', today: sq({ depth: 9 }), last: null, kind: 'first', has: ['첫 기록입니다. 충분히 앉지 못한 횟수가 오늘 30회 중 9회 나왔습니다'] },
  { name: 'first-anyHit-noFix', today: sq({ depth: 3 }), last: null, kind: 'first', has: ['같은 방식으로 기록을 이어 가시길'] },
  { name: 'first-posture', today: sq(), last: null, kind: 'first', has: ['같은 자세로 기록을 이어 가시길'] },
  { name: 'first-noPosture', today: sq({ checks: [] }), last: null, kind: 'first', has: ['첫 기록입니다. 다음 운동에서도 기록을 이어 가시길'] },

  // 3 weightUpWorse 2갈래(+버틴 시간 한 갈래)
  { name: 'weightUpWorse-judge', today: sq({ weightKg: 62.5, heel: 9 }), last: lastSq({ weightKg: 60 }), kind: 'weightUpWorse', has: ['아직 무게를 올릴 때가 아닙니다', '60kg으로 먼저'] },
  { name: 'weightUpWorse-guideOnly', today: kneeOnly(9, { weightKg: 62.5 }), last: kneeOnly(0, { date: '12/03', weightKg: 60 }), kind: 'weightUpWorse', has: ['다음 운동도 62.5kg으로 하되'] },
  { name: 'weightUpWorse-hold', today: plank({ weightKg: 10, heldSec: 20 }), last: plank({ weightKg: 5, heldSec: 35, date: '12/03' }), kind: 'weightUpWorse', has: ['지난번처럼 버틴 시간 합 35초를 채우'] },

  // 3 무게를 올린 뒤의 stillHit
  { name: 'weightUp-stillHit', today: sq({ weightKg: 62.5, depth: 9 }), last: lastSq({ weightKg: 60, depth: 9 }), kind: 'stillHit', has: ['무게를 올린 뒤에도 나빠진 항목은 없습니다', '62.5kg으로'] },

  // 3 weightUpOk 3갈래
  { name: 'weightUpOk-repsShort', today: sq({ weightKg: 62.5, repsPerSet: [6, 6, 6] }), last: lastSq({ weightKg: 60 }), kind: 'weightUpOk', has: ['횟수를 지난번만큼 채워'] },
  { name: 'weightUpOk-anyHit', today: sq({ weightKg: 62.5, depth: 3 }), last: lastSq({ weightKg: 60, depth: 3 }), kind: 'weightUpOk', has: ['62.5kg으로 지금처럼 기록을 이어 가시길'] },
  { name: 'weightUpOk-adapt', today: sq({ weightKg: 62.5 }), last: lastSq({ weightKg: 60 }), kind: 'weightUpOk', has: ['새 무게에 잘 적응하고 있습니다'] },

  // 3a·3b에서 결론이 안 나고 아래 규칙으로 빠지는 경우
  { name: 'weightUp-fallThrough-noItems', today: sq({ weightKg: 62.5, checks: [] }), last: lastSq({ weightKg: 60, checks: [] }), kind: 'keepGoing', has: ['무게를 60kg에서 62.5kg으로 올렸습니다'] },
  { name: 'weightUp-fallThrough-guideWorse', today: sq({ weightKg: 62.5, knee: 9 }), last: lastSq({ weightKg: 60, knee: 0 }), kind: 'guideWorse', has: ['무게를 60kg에서 62.5kg으로 올렸습니다', '무릎 모임'] },

  // 무게 내림 weightDownBetter 3갈래(고칠 항목은 둘로 나눠 4줄)
  { name: 'weightDown-fromWorse', today: sq({ weightKg: 55, depth: 1, knee: 12 }), last: lastSq({ weightKg: 60, depth: 12, knee: 0 }), kind: 'weightDownBetter', has: ['무게를 60kg에서 55kg으로 내렸습니다', '무릎 모임'] },
  { name: 'weightDown-fix', today: sq({ weightKg: 55, depth: 7 }), last: lastSq({ weightKg: 60, depth: 20 }), kind: 'weightDownBetter', has: ['충분히 앉지 못한 횟수는 오늘도 30회 중 7회였습니다'] },
  { name: 'weightDown-anyHit', today: sq({ weightKg: 55, depth: 1 }), last: lastSq({ weightKg: 60, depth: 12 }), kind: 'weightDownBetter', has: ['내린 뒤 나빠진 항목은 없습니다'] },
  { name: 'weightDown-clean', today: sq({ weightKg: 55 }), last: lastSq({ weightKg: 60, depth: 12 }), kind: 'weightDownBetter', has: ['자세를 지키고 있습니다'] },

  // 4 judgeWorse
  { name: 'judgeWorse', today: sq({ heel: 12 }), last: lastSq(), kind: 'judgeWorse', has: ['뒤꿈치'] },
  { name: 'judgeWorse-weightDown', today: sq({ weightKg: 55, heel: 12 }), last: lastSq({ weightKg: 60 }), kind: 'judgeWorse', has: ['무게를 60kg에서 55kg으로 내렸습니다'] },

  // 5 guideWorse 2갈래
  { name: 'guideWorse-hold', today: plank({ heldSec: 20 }), last: plank({ heldSec: 35, date: '12/03' }), kind: 'guideWorse', has: ['지난번처럼 버틴 시간 합 35초를 채워'] },
  { name: 'guideWorse-other', today: sq({ knee: 12 }), last: lastSq({ knee: 0 }), kind: 'guideWorse', has: ['무릎 모임'] },

  // 6 stillHit
  { name: 'stillHit', today: sq({ depth: 9 }), last: lastSq({ depth: 9 }), kind: 'stillHit', has: ['충분히 앉지 못한 횟수가 오늘 30회 중 9회 나왔습니다'] },

  // 7 fatigue는 2026-12-30에 뺐다: 반복 속도 저하가 걸려도 결론을 바꾸지 않는다
  { name: 'fatigueInfo-keepGoing', today: pushup({ fatigue: [0.7, 1] }), last: pushup({ date: '12/03' }), kind: 'keepGoing', has: ['지난번과 비슷하게'] },

  // 8 allBetter
  { name: 'allBetter-hold', today: plank({ heldSec: 45 }), last: plank({ heldSec: 35, date: '12/03' }), kind: 'allBetter', has: ['조금 더 오래 버텨'] },
  { name: 'allBetter-repsShort', today: sq({ repsPerSet: [6, 6, 6] }), last: lastSq({ depth: 12 }), kind: 'allBetter', has: ['횟수를 지난번만큼 채워'] },
  { name: 'allBetter-bodyweight', today: pushup(), last: pushup({ depth: 10, date: '12/03' }), kind: 'allBetter', has: ['횟수를 늘리거나 실패 가까이까지 반복해'] },
  { name: 'allBetter-bodyweight-noFail', today: nordic(), last: nordic({ depth: 5, date: '12/03' }), kind: 'allBetter', has: ['횟수를 조금 늘려'] },
  { name: 'allBetter-weight', today: goblet(sq()), last: goblet(lastSq({ depth: 12 })), kind: 'allBetter', has: ['무게를 더하거나 실패 가까이까지 반복해'] },
  // 바벨 스쿼트는 안전 안내가 실패 지점을 막는다(2026-12-30)
  { name: 'allBetter-weight-noFail', today: sq(), last: lastSq({ depth: 12 }), kind: 'allBetter', has: ['무게를 조금 올리거나 횟수를 한두 번 늘려'] },


  // 9 keepGoing
  { name: 'keepGoing-noComparable', today: sq({ checks: [per('depth', '덜 앉음', 'judge', 0, 30)] }), last: lastSq({ checks: [per('heel', '뒤꿈치 들림', 'judge', 0, 30)] }), kind: 'keepGoing', has: ['견줄 자세 기록이 없습니다'] },
  { name: 'keepGoing-hold-keep', today: plank(), last: plank({ date: '12/03' }), kind: 'keepGoing', has: ['같은 자세로 같은 시간을 버텨'] },
  { name: 'keepGoing-hold-notKeep', today: plank(), last: plank({ date: '12/03', noCheck: true }), kind: 'keepGoing', has: ['다음 운동도 같은 시간을 버텨'] },
  { name: 'keepGoing-keep', today: sq(), last: lastSq(), kind: 'keepGoing', has: ['지금 자세를 그대로 이어 가시길'] },
  { name: 'keepGoing-anyHit', today: sq({ depth: 3 }), last: lastSq({ depth: 3 }), kind: 'keepGoing', has: ['같은 방식으로 기록을 이어 가시길'] },
  { name: 'keepGoing-notKeep', today: sq({ checks: [] }), last: lastSq({ checks: [] }), kind: 'keepGoing', has: ['다음 운동도 기록을 이어 가시길'] },
  { name: 'keepGoing-weightDown-keep', today: sq({ weightKg: 55 }), last: lastSq({ weightKg: 60 }), kind: 'keepGoing', has: ['55kg으로 지금 자세를 그대로 이어 가시길'] },
  { name: 'keepGoing-weightDown-anyHit', today: sq({ weightKg: 55, depth: 3 }), last: lastSq({ weightKg: 60, depth: 3 }), kind: 'keepGoing', has: ['55kg으로 지금처럼 기록을 이어 가시길'] },
  { name: 'keepGoing-repsDiffer', today: sq({ repsPerSet: [5, 5, 5] }), last: lastSq(), kind: 'keepGoing', has: ['오늘은 3세트 5·5·5회를 했습니다'] },

  // 10 failure(2026-12-30): 사용자가 고른 실패 지점. 고블릿 스쿼트·푸시업은 위험 운동이 아니다
  { name: 'failure-kept', today: failed(goblet(sq({ repsPerSet: [10, 10, 9] })), [fset(3)]), last: goblet(lastSq()), kind: 'failure', has: ['마지막까지 자세를 지켰습니다', '같은 무게로'] },
  { name: 'failure-kept-short3', today: failed(goblet(sq({ repsPerSet: [10, 10, 7] })), [fset(3, { done: 7 })]), last: null, kind: 'failure', has: ['무게가 무거웠던'] },
  { name: 'failure-none-bodyweight', today: failed(pushup({ repsPerSet: [10, 9] }), [fset(2, { posture: 'none' })], 2), last: null, kind: 'failure', has: ['다음 운동도 목표 횟수를'] },
  { name: 'failure-late-lengthened', today: failed(goblet(sq({ repsPerSet: [10, 10, 9] })), [fset(3, lateP('depth', '덜 앉음', 'lengthened'))]), last: goblet(lastSq()), kind: 'failure', has: ['실패 지점으로 봅니다', '세트를 끝내시길'] },
  { name: 'failure-late-shortened', today: failed(pushup({ repsPerSet: [10, 9] }), [fset(2, lateP('lockout', '덜 폄', 'shortened'))], 2), last: pushup({ date: '12/03' }), kind: 'failure', has: ['늘어나는 구간은 지켰습니다'] },
  { name: 'failure-late-alignment-short3', today: failed(pushup({ repsPerSet: [10, 7] }), [fset(2, { done: 7, ...lateP('bodyLine', '몸 일직선', 'alignment') })], 2), last: null, kind: 'failure', has: ['지친 끝에', '목표 횟수를 줄여 끝까지'] },
  { name: 'failure-early-weight', today: failed(goblet(sq({ repsPerSet: [10, 10, 9] })), [fset(3, { ...lateP('depth', '덜 앉음', 'lengthened'), posture: 'early' })]), last: null, kind: 'failure', has: ['앞 반복부터', '한 단계 내려 자세를 지키'] },
  { name: 'failure-risky-barbellSquat', today: failed(sq({ repsPerSet: [10, 10, 9], heel: 12 }), [fset(3)]), last: lastSq(), kind: 'failure', has: ['안전 바를 설치하거나', '실패 직전에 멈추'] },
  { name: 'failure-before-judgeWorse', today: failed(goblet(sq({ repsPerSet: [10, 10, 9], heel: 12 })), [fset(3)]), last: goblet(lastSq()), kind: 'judgeWorse', has: ['목표 10회 중 9회를 하고 10번째 시도에서 실패했습니다. 다음 운동은'] },
  { name: 'failure-x8-run', today: failed(goblet(sq({ repsPerSet: [10, 9, 8] })), [fset(2), fset(3, { done: 8 })]), last: null, kind: 'failure', has: ['2세트부터 3세트까지 연달아'] },
  { name: 'failure-x7-firstSet', today: failed(goblet(sq({ repsPerSet: [9, 10, 10] })), [fset(1)]), last: null, kind: 'failure', has: ['첫 세트부터 실패하면'] },
  { name: 'failure-x7-lastSet', today: failed(goblet(sq({ repsPerSet: [10, 10, 9] })), [fset(3)]), last: null, kind: 'failure', has: ['계획대로 끝까지'] },
  { name: 'failure-x9-restShort', today: failed(goblet(sq({ repsPerSet: [10, 9, 10] })), [fset(2, { restShort: true })]), last: null, kind: 'failure', has: ['쉬는 시간을 넉넉히'] },
];

describe('결론 갈래 고정', () => {
  test('갈래 이름이 겹치지 않는다', () => {
    expect(new Set(CASES.map((c) => c.name)).size).toBe(CASES.length);
  });

  for (const c of CASES) {
    test(`${c.name}은(는) ${c.kind} 결론으로 간다`, () => {
      const f = buildCoachFacts(c.today, c.last);
      expect(f.kind).toBe(c.kind);
      for (const s of c.has) expect(f.결론, c.name).toContain(s);
    });
  }

  test('coach-branches.json', async () => {
    const out = CASES.map(({ name, today, last }) => {
      const facts = buildCoachFacts(today, last);
      return { name, today, last, facts, template: renderTemplate(facts) };
    });
    await expect(toJson(out)).toMatchFileSnapshot(dir('coach-branches'));
  });
});

/** 손으로 정한 합성 분포: 스펙의 판정·안내 항목마다 기준값 근처의 고정 분위수. 난수·시각 없음(refactorSnapshot.test.ts와 같은 방식). */
function fixedDists(): Record<string, ExerciseDist[]> {
  const out: Record<string, ExerciseDist[]> = {};
  for (const s of listSpecs()) {
    const checks = s.checks
      .filter((c) => c.tier !== 'info')
      .map((c, i) => {
        const raw = 'threshold' in c ? c.threshold : 'thresholdMs' in c ? c.thresholdMs : null;
        const base = typeof raw === 'number' && raw !== 0 ? raw : 100;
        const q = [base * 0.7, base, base * 1.4].sort((a, b) => a - b);
        return { id: c.id, label: c.label, judgedRate: 0.9, hitRate: [0, 0.2, 0.5][i % 3], values: { p10: q[0], p50: q[1], p90: q[2] } };
      });
    const d = parseReview({ exercise: s.id, nClips: 10, nUsed: 8 + (Object.keys(out).length % 5), nReps: 40, checks });
    if (d) out[s.id] = [d];
  }
  return out;
}

describe('큰 생성 해시 고정', () => {
  const sha = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');

  test('coach-rows-hash.json', async () => {
    const specs = listSpecs();
    const train = makeInputRows({ specs, dists: {}, seed: 7, split: 'train', perExercise: 40 });
    const evalRows = makeInputRows({ specs, dists: {}, seed: 99, split: 'eval', perExercise: 40 });
    const targets = coachTargets('all');
    const byTarget = makeInputRows({ dists: {}, seed: 7, split: 'train', targets: targets.map((target) => ({ target, n: 12 })) });
    expect(train.length).toBeGreaterThan(0);
    expect(evalRows.length).toBeGreaterThan(0);
    expect(byTarget.length).toBeGreaterThan(0);
    const out = {
      train7: { count: train.length, sha256: sha(train) },
      eval99: { count: evalRows.length, sha256: sha(evalRows) },
      targetsN12: { count: byTarget.length, sha256: sha(byTarget) },
    };
    // 분포(dists)가 있을 때만 타는 길(pickWeighted·hitRate·values)을 잡는 해시. 위 세 칸(dists: {})은 그대로 둔다.
    const dists = fixedDists();
    expect(Object.keys(dists).length).toBeGreaterThan(5);
    const dTrain = makeInputRows({ specs, dists, seed: 7, split: 'train', perExercise: 40 });
    const dEval = makeInputRows({ specs, dists, seed: 99, split: 'eval', perExercise: 40 });
    const dTargets = makeInputRows({ dists, seed: 7, split: 'train', targets: targets.map((target) => ({ target, n: 12 })) });
    const stillHit = makeStillHitRows({ dists, seed: 11, n: 60 });
    const evalD = makeEvalSetD({ dists, seed: 13 });
    for (const r of [dTrain, dEval, dTargets, stillHit, evalD]) expect(r.length).toBeGreaterThan(0);
    expect(dTrain.some((r) => r.source === 'dataset')).toBe(true);
    const out2 = {
      ...out,
      distsTrain7: { count: dTrain.length, sha256: sha(dTrain) },
      distsEval99: { count: dEval.length, sha256: sha(dEval) },
      distsTargetsN12: { count: dTargets.length, sha256: sha(dTargets) },
      stillHitRows: { count: stillHit.length, sha256: sha(stillHit) },
      evalSetD: { count: evalD.length, sha256: sha(evalD) },
    };
    await expect(toJson(out2)).toMatchFileSnapshot(dir('coach-rows-hash'));
  });
});
