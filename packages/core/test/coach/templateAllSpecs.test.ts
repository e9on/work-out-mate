import { describe, expect, test } from 'vitest';
import { buildCoachFacts, toSummaryCheck } from '../../src/coach/buildFacts';
import { checkAnswer } from '../../src/coach/checkAnswer';
import { renderTemplate } from '../../src/coach/template';
import type { ExerciseSummary } from '../../src/coach/types';
import type { ExerciseId } from '../../src/exercises/definitions';
import type { CheckResult } from '../../src/form/engine';
import type { ExerciseSpec } from '../../src/form/spec';
import {
  DEAD_HANG_SPEC, DEADLIFT_SPEC, DUMBBELL_BENCH_SPEC, DUMBBELL_CURL_SPEC, DUMBBELL_FLY_SPEC, HAMMER_CURL_SPEC,
  LAT_PULLDOWN_SPEC, LATERAL_RAISE_SPEC, LUNGE_SPEC, NEGATIVE_SPEC, PLANK_SPEC, PULLUP_SPEC, PUSHUP_SPEC,
  ROMANIAN_DEADLIFT_SPEC, ROPE_PUSHDOWN_SPEC, SQUAT_SPEC, TBAR_ROW_SPEC,
} from '../../src/form/specs';

/** 앱 화면 이름(apps/app/src/domain/validate.ts EXERCISE_NAMES와 같다. 스쿼트는 무게에 따라 바벨·맨몸). */
const NAMES: Record<ExerciseId, string> = {
  squat: '스쿼트', pushup: '푸시업', dumbbellBench: '덤벨 벤치프레스', pullup: '턱걸이', negative: '네거티브',
  deadHang: '매달리기', plank: '플랭크', lunge: '런지', dumbbellFly: '덤벨 플라이', lateralRaise: '사이드 레터럴 레이즈',
  dumbbellCurl: '덤벨 컬', hammerCurl: '해머 컬', ropePushdown: '로프 트라이셉스 푸시다운', latPulldown: '랫풀다운',
  tbarRow: '티바로우', romanianDeadlift: '바벨 루마니안 데드리프트', deadlift: '바벨 데드리프트',
  shoulderPress: '덤벨 숄더 프레스', overheadPress: '바벨 오버헤드 프레스', overheadTricepsExtension: '덤벨 오버헤드 트라이셉스 익스텐션',
  oneArmRow: '원암 덤벨 로우', bulgarianSplitSquat: '불가리안 스플릿 스쿼트', hipThrust: '바벨 힙 쓰러스트',
};
const SPECS: ExerciseSpec[] = [
  SQUAT_SPEC, PUSHUP_SPEC, DUMBBELL_BENCH_SPEC, PULLUP_SPEC, NEGATIVE_SPEC, DEAD_HANG_SPEC, PLANK_SPEC, LUNGE_SPEC,
  DUMBBELL_FLY_SPEC, LATERAL_RAISE_SPEC, DUMBBELL_CURL_SPEC, HAMMER_CURL_SPEC, ROPE_PUSHDOWN_SPEC, LAT_PULLDOWN_SPEC,
  TBAR_ROW_SPEC, ROMANIAN_DEADLIFT_SPEC, DEADLIFT_SPEC,
];
const HOLD = new Set(['deadHang', 'plank']);
const SIDES = new Set(['lunge', 'dumbbellCurl', 'hammerCurl']);
const TOTAL = 20;

/** 실제 설정 항목으로 만든 요약. target 항목만 걸린 반복이 hits회(세트 항목은 hits>0이면 걸림), 나머지는 안 걸림. */
function summary(spec: ExerciseSpec, target: string, hits: number, weightKg: number | null, date: string): ExerciseSummary {
  const ex = spec.id as ExerciseId;
  const checks = spec.checks.map((c) => {
    const n = c.id === target ? hits : 0;
    const r: CheckResult = {
      id: c.id, tier: c.tier, value: c.kind === 'fatigue' ? 1.1 : 12, hit: n > 0,
      hitIndexes: Array.from({ length: n }, (_, i) => i), judged: TOTAL, total: TOTAL, skipped: null,
    };
    return toSummaryCheck(c, r);
  });
  const label = ex === 'squat' ? (weightKg !== null ? '바벨 스쿼트' : '맨몸 스쿼트') : NAMES[ex];
  return {
    exercise: ex, label, date, weightKg,
    repsPerSet: HOLD.has(ex) ? [1, 1] : [10, 10],
    sides: SIDES.has(ex) ? { left: [10, 10], right: [10, 10] } : undefined,
    heldSec: HOLD.has(ex) ? 42 : null,
    checks, unjudged: { count: 0, total: TOTAL },
  };
}

describe('renderTemplate → checkAnswer: 17개 운동 × 실제 설정 항목', () => {
  for (const spec of SPECS) {
    const graded = spec.checks.filter((c) => c.tier !== 'info');
    for (const w of [null, 20]) {
      test(`${spec.id} 무게 ${w ?? '없음'}`, () => {
        for (const c of graded) {
          const scenarios: [string, ExerciseSummary, ExerciseSummary | null][] = [
            ['나빠짐', summary(spec, c.id, 8, w, '12/10'), summary(spec, c.id, 1, w, '12/03')],
            ['첫 기록', summary(spec, c.id, 3, w, '12/10'), null],
            ['좋아짐', summary(spec, c.id, 0, w, '12/10'), summary(spec, c.id, 8, w, '12/03')],
          ];
          if (w !== null) {
            scenarios.push(['무게 올림 나빠짐', summary(spec, c.id, 8, 25, '12/10'), summary(spec, c.id, 1, 20, '12/03')]);
            scenarios.push(['무게 올림 같음', summary(spec, c.id, 1, 25, '12/10'), summary(spec, c.id, 1, 20, '12/03')]);
          }
          for (const [name, t, l] of scenarios) {
            const f = buildCoachFacts(t, l);
            const text = renderTemplate(f);
            const r = checkAnswer(f, text);
            expect({ reasons: r.reasons, text }, `${spec.id} ${c.id} ${name} ${f.kind}`).toEqual({ reasons: [], text });
          }
        }
      });
    }
  }
});
