import { describe, expect, test } from 'vitest';
import { buildCoachFacts } from '../../src/coach/buildFacts';
import {
  CAMERA_FACT, EVIDENCE, EVIDENCE_BY_CHECK, EVIDENCE_BY_CHECK_EQUIPMENT, EVIDENCE_BY_CHECK_SOURCES, EVIDENCE_BY_VARIANT, EVIDENCE_BY_VARIANT_SOURCES,
  EVIDENCE_NO_CHECK, EVIDENCE_NO_CHECK_SOURCES, evidenceFor,
} from '../../src/coach/evidence';
import type { ConclusionKind, ExerciseSummary } from '../../src/coach/types';
import { otherExerciseWords } from '../../src/coach/vocab';
import type { ExerciseId } from '../../src/exercises/definitions';
import type { ExerciseSpec } from '../../src/form/spec';
import {
  DEAD_HANG_SPEC, DEADLIFT_SPEC, DUMBBELL_BENCH_SPEC, DUMBBELL_CURL_SPEC, DUMBBELL_FLY_SPEC, HAMMER_CURL_SPEC,
  LAT_PULLDOWN_SPEC, LATERAL_RAISE_SPEC, LUNGE_SPEC, NEGATIVE_SPEC, PLANK_SPEC, PULLUP_SPEC, PUSHUP_SPEC,
  ROMANIAN_DEADLIFT_SPEC, ROPE_PUSHDOWN_SPEC, SQUAT_SPEC, TBAR_ROW_SPEC,
  SHOULDER_PRESS_SPEC, OVERHEAD_PRESS_SPEC, OVERHEAD_TRICEPS_EXTENSION_SPEC,
  ONE_ARM_ROW_SPEC, BULGARIAN_SPLIT_SQUAT_SPEC, HIP_THRUST_SPEC,
  INVERTED_ROW_SPEC, INCLINE_DUMBBELL_PRESS_SPEC, PREACHER_CURL_SPEC,
  HANGING_KNEE_RAISE_SPEC, SIDE_PLANK_SPEC, CALF_RAISE_SPEC, NORDIC_CURL_SPEC, GLUTE_BRIDGE_SPEC, ONE_ARM_LAT_PULLDOWN_SPEC,
} from '../../src/form/specs';

const SPECS: ExerciseSpec[] = [
  SQUAT_SPEC, PUSHUP_SPEC, DUMBBELL_BENCH_SPEC, PULLUP_SPEC, NEGATIVE_SPEC, DEAD_HANG_SPEC, PLANK_SPEC, LUNGE_SPEC,
  DUMBBELL_FLY_SPEC, LATERAL_RAISE_SPEC, DUMBBELL_CURL_SPEC, HAMMER_CURL_SPEC, ROPE_PUSHDOWN_SPEC, LAT_PULLDOWN_SPEC,
  TBAR_ROW_SPEC, ROMANIAN_DEADLIFT_SPEC, DEADLIFT_SPEC,
  SHOULDER_PRESS_SPEC, OVERHEAD_PRESS_SPEC, OVERHEAD_TRICEPS_EXTENSION_SPEC,
  ONE_ARM_ROW_SPEC, BULGARIAN_SPLIT_SQUAT_SPEC, HIP_THRUST_SPEC,
  INVERTED_ROW_SPEC, INCLINE_DUMBBELL_PRESS_SPEC, PREACHER_CURL_SPEC,
  HANGING_KNEE_RAISE_SPEC, SIDE_PLANK_SPEC, CALF_RAISE_SPEC, NORDIC_CURL_SPEC, GLUTE_BRIDGE_SPEC, ONE_ARM_LAT_PULLDOWN_SPEC,
];
const KINDS: ConclusionKind[] = ['camera', 'first', 'weightUpWorse', 'weightUpOk', 'weightDownBetter', 'judgeWorse', 'guideWorse', 'fatigue', 'allBetter', 'keepGoing'];
const exOf = (s: ExerciseSpec) => s.id as ExerciseId;

describe('EVIDENCE_BY_CHECK — 운동별 항목 근거 표', () => {
  test('32개 운동 모두 표가 있고, 키는 그 운동 설정의 실제 항목 id다', () => {
    expect(Object.keys(EVIDENCE_BY_CHECK).sort()).toEqual(SPECS.map(exOf).sort());
    for (const s of SPECS) {
      const ids = new Set(s.checks.map((c) => c.id));
      for (const k of Object.keys(EVIDENCE_BY_CHECK[exOf(s)])) expect(ids.has(k), `${s.id}.${k}`).toBe(true);
    }
  });

  test('운동마다 judge 항목(judge가 없으면 guide 항목) 하나 이상에 근거가 있다(판정 항목이 없는 운동은 항목 없는 근거 한 줄)', () => {
    for (const s of SPECS) {
      const judge = s.checks.filter((c) => c.tier === 'judge');
      const pool = judge.length > 0 ? judge : s.checks.filter((c) => c.tier === 'guide');
      const table = EVIDENCE_BY_CHECK[exOf(s)];
      if (s.checks.length === 0) {
        expect(EVIDENCE_NO_CHECK[exOf(s)], s.id).toBeTruthy();
        expect(EVIDENCE_NO_CHECK_SOURCES[exOf(s)], s.id).toBeTruthy();
        expect(otherExerciseWords(exOf(s), EVIDENCE_NO_CHECK[exOf(s)]!, ''), s.id).toEqual([]);
        continue;
      }
      expect(pool.some((c) => table[c.id]), s.id).toBe(true);
    }
  });

  // 도구별로 덮는 근거도 같은 규칙을 지킨다
  const allTables = (): [string, Record<string, string>][] => [
    ...Object.entries(EVIDENCE_BY_CHECK),
    ...Object.entries(EVIDENCE_BY_CHECK_EQUIPMENT).flatMap(([ex, byEq]) => Object.values(byEq ?? {}).map((t) => [ex, t] as [string, Record<string, string>])),
  ];

  test('근거 문장에 연도·영어 낱말·숫자가 없다(출처 없이 쉬운 말)', () => {
    for (const [ex, table] of allTables()) {
      for (const [id, v] of Object.entries(table)) {
        expect(v, `${ex}.${id}`).not.toMatch(/\d{4}/);
        expect(v, `${ex}.${id}`).not.toMatch(/[A-Za-z]{2,}/);
        expect(v, `${ex}.${id}`).not.toMatch(/\p{Nd}/u);
        expect(v.length, `${ex}.${id}`).toBeGreaterThan(10);
      }
    }
  });

  test('출처는 같은 키로 따로 있다', () => {
    for (const [ex, table] of Object.entries(EVIDENCE_BY_CHECK)) {
      const src = EVIDENCE_BY_CHECK_SOURCES[ex as ExerciseId];
      expect(Object.keys(src).sort(), ex).toEqual(Object.keys(table).sort());
      for (const v of Object.values(src)) expect(v.length).toBeGreaterThan(0);
    }
  });

  test('근거 문장에 다른 운동의 말이 없다', () => {
    for (const [ex, table] of allTables()) {
      for (const [id, v] of Object.entries(table)) {
        // 해머 컬 아래 펴기는 따로 잰 연구가 없어 덤벨 컬 연구임을 문장에서 밝힌다(2026-12-29 확정 문장)
        const borrowed = ex === 'hammerCurl' && id === 'bottomExtension' ? ['덤벨 컬'] : [];
        expect(otherExerciseWords(ex as ExerciseId, v, ''), `${ex}.${id}`).toEqual(borrowed);
      }
    }
  });
});

describe('새 운동 6개 근거(2026-12-11)', () => {
  const NEW = [SHOULDER_PRESS_SPEC, OVERHEAD_PRESS_SPEC, OVERHEAD_TRICEPS_EXTENSION_SPEC, ONE_ARM_ROW_SPEC, BULGARIAN_SPLIT_SQUAT_SPEC, HIP_THRUST_SPEC];

  test('guide 항목마다 근거가 하나 이상 있다(운동 표 또는 공통 근거)', () => {
    for (const s of NEW) {
      for (const c of s.checks.filter((x) => x.tier === 'guide')) {
        expect(evidenceFor('guideWorse', exOf(s), [c.id]).length, `${s.id}.${c.id}`).toBeGreaterThan(0);
      }
    }
  });

  test('오버헤드 트라이셉스 근거는 케이블로 한 연구임을 밝히고, 키운 곳은 삼두 긴갈래다', () => {
    expect(EVIDENCE_BY_CHECK.overheadTricepsExtension.stretch).toContain('케이블');
    expect(EVIDENCE_BY_CHECK.overheadTricepsExtension.stretch).toContain('삼두 긴갈래를 더 키웠습니다');
  });

  test('힙 쓰러스트 lockout 근거는 근육 성장이 연구 결과임을 밝힌다', () => {
    expect(EVIDENCE_BY_CHECK.hipThrust.lockout).toMatch(/연구에서 엉덩이 근육 성장은/);
  });

  test('근거 논문이 없는 항목(오버헤드 프레스 무릎 반동)은 출처에 논문(연도)을 걸지 않는다', () => {
    expect(EVIDENCE_BY_CHECK_SOURCES.overheadPress.kneeDip).not.toMatch(/\d{4}/);
    expect(EVIDENCE_BY_CHECK_SOURCES.overheadPress.kneeDip).toContain('근거 논문 없음');
    expect(EVIDENCE_BY_CHECK.overheadPress.kneeDip).not.toMatch(/연구/);
  });

  test('근육 크기 연구가 없는 운동(숄더 프레스·원암 로우·오버헤드 프레스)은 "연구" 결과를 말하지 않는다(기준·원리 문장)', () => {
    for (const ex of ['shoulderPress', 'oneArmRow', 'overheadPress'] as const) {
      for (const [id, v] of Object.entries(EVIDENCE_BY_CHECK[ex])) expect(v, `${ex}.${id}`).not.toMatch(/연구|커졌|늘었/);
    }
  });

  test('출처 표는 판정 기준 문서의 "본문 확인" 논문만 쓴다(참고만 한 자료는 쓰지 않는다)', () => {
    const allowed = ['Aygun-Polat', 'Song', 'Escamilla', 'Wang', 'Plotkin', 'Maeo', 'Stasinaki'];
    for (const s of NEW) {
      for (const [id, src] of Object.entries(EVIDENCE_BY_CHECK_SOURCES[exOf(s)])) {
        expect(src, `${s.id}.${id}`).not.toMatch(/Yin|Parmar/);
        for (const m of src.matchAll(/([A-Z][A-Za-z-]+)(?: 외| &)? ?\d{4}/g)) expect(allowed, `${s.id}.${id}: ${src}`).toContain(m[1]);
      }
    }
  });
});

describe('맨몸 작업 새 운동 8개·방식 근거(설계 6절)', () => {
  const GROW = /키웠|커졌|늘었|두꺼워|더 컸습니다/;
  const textsOf = (ex: ExerciseId) => [...Object.values(EVIDENCE_BY_CHECK[ex]), ...(EVIDENCE_NO_CHECK[ex] ? [EVIDENCE_NO_CHECK[ex]!] : [])];

  test('근육을 키운다는 연구 문장은 네 운동(노르딕 컬·카프 레이즈·인클라인 덤벨 프레스·프리처 컬)에만 있다', () => {
    for (const ex of ['invertedRow', 'sidePlank', 'hangingKneeRaise', 'gluteBridge'] as const) {
      for (const v of textsOf(ex)) expect(v, ex).not.toMatch(GROW);
    }
    for (const ex of ['nordicCurl', 'calfRaise', 'inclineDumbbellPress', 'preacherCurl'] as const) {
      expect(textsOf(ex).some((v) => GROW.test(v)), ex).toBe(true);
    }
  });

  test('인버티드 로우·사이드 플랭크·행잉 니 레이즈는 근육이 일하는 정도나 원리를 말한다', () => {
    expect(textsOf('invertedRow').some((v) => /일했습니다/.test(v))).toBe(true);
    expect(textsOf('sidePlank').some((v) => /일했습니다/.test(v))).toBe(true);
    expect(textsOf('hangingKneeRaise').some((v) => /반동/.test(v))).toBe(true);
  });

  test('꼭 정확히 말할 것: 노르딕 컬·카프 레이즈·행잉 니 레이즈·인클라인 덤벨 프레스·프리처 컬', () => {
    expect(textsOf('nordicCurl').some((v) => v.includes('무릎을 굽히는 근육'))).toBe(true);
    for (const v of textsOf('nordicCurl')) expect(v).not.toMatch(/허벅지 뒤쪽 전체를/);
    expect(EVIDENCE_NO_CHECK.calfRaise).toMatch(/무릎을 편 채/);
    expect(EVIDENCE_NO_CHECK.calfRaise).toMatch(/뒤꿈치를 끝까지 내/);
    expect(EVIDENCE_BY_CHECK.hangingKneeRaise.raiseHeight).toMatch(/무릎을 굽혀.*허리 부담이 줄지 않/);
    // 근거 연구는 레일에 고정된 기계로 했다: 덤벨로 옮긴 것은 판단이라는 단서
    expect(EVIDENCE_BY_CHECK.inclineDumbbellPress.depth).toMatch(/기계/);
    expect(EVIDENCE_BY_CHECK.inclineDumbbellPress.depth).toMatch(/판단/);
    expect(EVIDENCE_BY_CHECK.inclineDumbbellPress.depth).toMatch(/위쪽 가슴/);
    expect(EVIDENCE_BY_CHECK.preacherCurl.bottomExtension).not.toMatch(/먼 쪽/);
    expect(EVIDENCE_BY_CHECK.preacherCurl.bottomExtension).toMatch(/팔꿈치 가까운 쪽 이두/);
  });

  test('새 운동 guide 항목마다 근거가 있다(운동 표 또는 공통 근거)', () => {
    for (const s of [INVERTED_ROW_SPEC, INCLINE_DUMBBELL_PRESS_SPEC, PREACHER_CURL_SPEC, HANGING_KNEE_RAISE_SPEC, SIDE_PLANK_SPEC, NORDIC_CURL_SPEC, GLUTE_BRIDGE_SPEC]) {
      for (const c of s.checks.filter((x) => x.tier === 'guide')) {
        expect(evidenceFor('guideWorse', exOf(s), [c.id]).length, `${s.id}.${c.id}`).toBeGreaterThan(0);
      }
    }
  });

  test('항목 없는 운동 근거(카프 레이즈)도 숫자·영어·연도가 없다', () => {
    for (const v of Object.values(EVIDENCE_NO_CHECK)) {
      expect(v).not.toMatch(/\p{Nd}/u);
      expect(v).not.toMatch(/[A-Za-z]{2,}/);
    }
  });

  test('방식 근거: 친업은 쉽다고 어깨에 편한 것이 아니라고 말하고, 인클라인 푸시업은 깊이 기준을 바닥 푸시업과 같게 말한다', () => {
    const chin = evidenceFor('keepGoing', 'pullup', [], 'bodyweight', 'chinup');
    expect(chin.some((v) => v.includes('어깨에 편한 것은 아닙니다'))).toBe(true);
    expect(evidenceFor('keepGoing', 'pullup', [], 'bodyweight', 'overhand')).toEqual([EVIDENCE_BY_CHECK.pullup.hangExtension]);
    expect(evidenceFor('keepGoing', 'pullup', [])).toEqual([EVIDENCE_BY_CHECK.pullup.hangExtension]);
    const incline = evidenceFor('guideWorse', 'pushup', ['depth'], 'bodyweight', 'incline');
    expect(incline).not.toContain(EVIDENCE_BY_CHECK.pushup.depth);
    for (const v of incline) expect(v).not.toMatch(/바닥 가까이/);
    for (const [ex, byVar] of Object.entries(EVIDENCE_BY_VARIANT)) {
      for (const [variant, e] of Object.entries(byVar ?? {})) {
        for (const v of [...(e!.note ? [e!.note] : []), ...Object.values(e!.checks ?? {})]) {
          expect(v, `${ex}/${variant}`).not.toMatch(/\p{Nd}|[A-Za-z]{2,}/u);
          expect(otherExerciseWords(ex as ExerciseId, v, ''), `${ex}/${variant}`).toEqual([]);
        }
        expect(EVIDENCE_BY_VARIANT_SOURCES[ex as ExerciseId]?.[variant as 'chinup'], `${ex}/${variant}`).toBeTruthy();
      }
    }
  });

  test('친업 요약의 코치 사실 근거에 어깨 주의 문장이 들어간다', () => {
    const sum = (hit: number, date: string): ExerciseSummary => ({
      exercise: 'pullup', label: '친업', date, weightKg: null, equipment: 'bodyweight', variant: 'chinup',
      repsPerSet: [8, 8], heldSec: null, unjudged: null,
      checks: [{ id: 'hangExtension', label: '바닥에서 덜 폄', tier: 'judge', kind: 'perRep', hit, judged: 16, value: null, unit: '' }],
    });
    const f = buildCoachFacts(sum(9, '12/10'), sum(1, '12/03'));
    expect(f.근거.some((v) => v.includes('어깨에 편한 것은 아닙니다'))).toBe(true);
  });

  test('출처 표의 논문은 판정 기준 문서 "근거로 쓴 논문" 표에 있는 것만', () => {
    const allowed = ['Kowalski', 'Prinold', 'Bull', 'Snarr', 'Esco', 'Fenwick', 'Chaves', 'Pedrosa', 'Zabaleta-Korta', 'McGill', 'Youdas', 'Kinoshita', 'Maeo'];
    const NEW: ExerciseId[] = ['invertedRow', 'inclineDumbbellPress', 'preacherCurl', 'hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge'];
    const srcs = [
      ...NEW.flatMap((ex) => Object.values(EVIDENCE_BY_CHECK_SOURCES[ex])),
      ...NEW.flatMap((ex) => (EVIDENCE_NO_CHECK_SOURCES[ex] ? [EVIDENCE_NO_CHECK_SOURCES[ex]!] : [])),
      ...Object.values(EVIDENCE_BY_VARIANT_SOURCES).flatMap((m) => Object.values(m ?? {})),
    ];
    for (const src of srcs) for (const m of src.matchAll(/([A-Z][A-Za-z-]+)[^A-Z\d]{0,6}\d{4}/g)) expect(allowed, src).toContain(m[1]);
  });
});

describe('evidenceFor(kind, exercise, checkIds)', () => {
  test('관련 항목이 없는 결론: 31개 운동 × kind 10개 모두 근거가 하나 이상', () => {
    for (const s of SPECS) for (const k of KINDS) expect(evidenceFor(k, exOf(s), []).length, `${s.id} ${k}`).toBeGreaterThan(0);
  });

  test('관련 항목 근거는 최대 2문장, 순서대로', () => {
    const t = EVIDENCE_BY_CHECK.squat;
    expect(evidenceFor('judgeWorse', 'squat', ['heel', 'depth', 'descent'])).toEqual([t.heel, t.depth]);
    expect(evidenceFor('judgeWorse', 'squat', ['heel'])).toEqual([t.heel]);
  });

  test('없는 항목 id나 근거 없는 항목은 건너뛰고, 아무것도 없으면 운동 1순위 근거', () => {
    const t = EVIDENCE_BY_CHECK.pullup;
    expect(evidenceFor('judgeWorse', 'pullup', ['nope', 'hangExtension'])).toEqual([t.hangExtension]);
    expect(evidenceFor('keepGoing', 'pullup', [])).toEqual([t.hangExtension]);
    // T2(C3): 촬영 권고는 앱 사실 한 줄
    expect(evidenceFor('camera', 'squat', [])).toEqual([CAMERA_FACT]);
  });

  test('결론 항목 근거가 없으면 다른 항목 근거를 가져오지 않고 kind 공통 근거만 쓴다', () => {
    // T2(C3): 데드리프트 hipsFirst·플랭크 hipShift에는 기준 문장을 두었으므로 근거 없는 항목은 데드리프트 lockout으로 본다
    expect(EVIDENCE_BY_CHECK.deadlift.lockout).toBeUndefined();
    expect(evidenceFor('guideWorse', 'deadlift', ['lockout'])).toEqual([]);
    expect(evidenceFor('weightUpWorse', 'deadlift', ['lockout'])).toEqual([]);
    expect(evidenceFor('allBetter', 'deadlift', ['lockout'])).toEqual([]);
    expect(evidenceFor('allBetter', 'deadlift', ['lockout'], undefined, undefined, { failure: true })).toEqual([EVIDENCE.failure]);
    expect(evidenceFor('guideWorse', 'plank', ['hipShift'])).toEqual([EVIDENCE_BY_CHECK.plank.hipShift]);
  });

  test('kind 공통 근거: fatigue에는 없고, allBetter는 failure 선택일 때만 실패 가까이(T2 A12·C1)', () => {
    expect(evidenceFor('fatigue', 'pushup', ['fatigue'])).toEqual([]);
    expect(evidenceFor('allBetter', 'squat', ['depth'])).toEqual([EVIDENCE_BY_CHECK.squat.depth]);
    expect(evidenceFor('allBetter', 'squat', ['depth'], undefined, undefined, { failure: true })).toEqual([EVIDENCE_BY_CHECK.squat.depth, EVIDENCE.failure]);
  });

  test('운동 표에 없는 공통 항목(빠른 내림 등)은 공통 근거를 쓴다', () => {
    const r = evidenceFor('guideWorse', 'pullup', ['lowering']);
    expect(r.length).toBe(1);
    expect(r[0]).not.toMatch(/\p{Nd}/u);
  });
});

describe('buildCoachFacts가 결론 항목의 근거를 쓴다', () => {
  const sum = (heelHit: number, date: string): ExerciseSummary => ({
    exercise: 'squat', label: '맨몸 스쿼트', date, weightKg: null, repsPerSet: [10, 10, 10], heldSec: null, unjudged: null,
    checks: [
      { id: 'depth', label: '덜 앉음', tier: 'judge', kind: 'perRep', hit: 0, judged: 30, value: null, unit: '도' },
      { id: 'heel', label: '뒤꿈치 들림', tier: 'judge', kind: 'perRep', hit: heelHit, judged: 30, value: null, unit: '' },
    ],
  });
  test('뒤꿈치가 나빠지면 뒤꿈치 근거', () => {
    const f = buildCoachFacts(sum(9, '12/10'), sum(1, '12/03'));
    expect(f.kind).toBe('judgeWorse');
    expect(f.근거).toEqual([EVIDENCE_BY_CHECK.squat.heel]);
  });
});

describe('도구별 근거(덤벨 루마니안 데드리프트)', () => {
  test('덤벨이면 바·덤벨이라는 말 없이 무게로 말하고, 바벨 문장(학습 데이터에 든 문장)은 그대로다', () => {
    const dumbbell = evidenceFor('guideWorse', 'romanianDeadlift', ['barDistance', 'descent'], 'dumbbell');
    expect(dumbbell).toHaveLength(2);
    for (const v of dumbbell) expect(v).not.toMatch(/바를|바가|바벨/);
    expect(dumbbell[0]).toContain('무게를 다리에 붙여');
    const barbell = EVIDENCE_BY_CHECK.romanianDeadlift;
    expect(barbell.barDistance).toBe('바를 다리에 붙여 내리는 것이 기준입니다');
    expect(barbell.descent).toBe('연구에서는 바를 천천히 통제하며 내리는 방식으로 훈련했습니다');
    expect(evidenceFor('guideWorse', 'romanianDeadlift', ['barDistance', 'descent'], 'barbell')).toEqual([barbell.barDistance, barbell.descent]);
    expect(evidenceFor('guideWorse', 'romanianDeadlift', ['barDistance', 'descent'])).toEqual([barbell.barDistance, barbell.descent]);
  });

  test('덤벨 루마니안 데드리프트 요약의 코치 사실에는 바라는 말이 없다', () => {
    const sum = (hit: number, date: string): ExerciseSummary => ({
      exercise: 'romanianDeadlift', label: '덤벨 루마니안 데드리프트', date, weightKg: 30, equipment: 'dumbbell',
      repsPerSet: [8, 8], heldSec: null, unjudged: null,
      checks: [{ id: 'barDistance', label: '덤벨이 다리에서 멀어짐', tier: 'guide', kind: 'perRep', hit, judged: 16, value: null, unit: '' }],
    });
    const f = buildCoachFacts(sum(9, '12/10'), sum(1, '12/03'));
    expect(f.근거.length).toBeGreaterThan(0);
    for (const v of f.근거) expect(v).not.toMatch(/바를|바가/);
  });
});
