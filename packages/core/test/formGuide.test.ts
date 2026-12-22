import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../src/exercises/runner';
import type { ExerciseId } from '../src/exercises/definitions';
import { equipmentsOf } from '../src/exercises/equipment';
import { variantsOf, type Variant } from '../src/exercises/variant';
import { specFor, type Equipment } from '../src/form/spec';
import { registerBuiltinSpecs } from '../src/form/specs';
import { FORM_GUIDES } from '../src/guide/data';
import { GUIDE_GAPS } from '../src/guide/gaps';
import { GUIDE_PAPERS } from '../src/guide/papers';
import { formGuideFor, guideViews, lineApplies } from '../src/guide/guide';
import { EXERCISE_MUSCLES, MUSCLE_GAPS } from '../src/guide/muscles';
import { GUIDE_SECTIONS, MUSCLE_ROLES, type GuideLine, type MuscleLine, type MuscleRole } from '../src/guide/types';

registerBuiltinSpecs();

const ids = Object.keys(EXERCISES) as ExerciseId[];
const combos = (ex: ExerciseId): [Equipment, Variant][] =>
  equipmentsOf(ex).flatMap((eq) => variantsOf(ex, eq).map((v): [Equipment, Variant] => [eq, v]));
const linesOf = (ex: ExerciseId): GuideLine[] => GUIDE_SECTIONS.flatMap((s) => [...FORM_GUIDES[ex][s]]);
const allLines = ids.flatMap((ex) => linesOf(ex).map((line) => ({ ex, line })));

const musclesOf = (ex: ExerciseId): { role: MuscleRole; m: MuscleLine }[] =>
  MUSCLE_ROLES.flatMap((role) => (EXERCISE_MUSCLES[ex]?.[role] ?? []).map((m) => ({ role, m })));
const allMuscles = ids.flatMap((ex) => musclesOf(ex).map((x) => ({ ex, ...x })));

/** 사람이 읽을 수 있는 실패 메시지용 */
const where = (ex: string, line: GuideLine) => `${ex}: ${line.text}`;

describe('올바른 자세 보기 데이터', () => {
  it('앱의 모든 운동이 빠짐없이 있고 남는 운동이 없다', () => {
    expect(Object.keys(FORM_GUIDES).sort()).toEqual([...ids].sort());
  });

  it('근거 없음으로 적은 운동 말고는 모든 도구·방식에 문장이 하나 이상 있다', () => {
    for (const ex of ids) {
      for (const [eq, v] of combos(ex)) {
        const g = formGuideFor(ex, eq, v);
        const n = g.sections.reduce((a, s) => a + s.items.length, 0);
        if (ex in GUIDE_GAPS) {
          expect(n, `${ex}/${eq}/${v}`).toBe(0);
          expect(g.hasTips).toBe(false);
        } else {
          expect(n, `${ex}/${eq}/${v}`).toBeGreaterThan(0);
          expect(g.hasTips).toBe(true);
        }
      }
    }
    expect(Object.keys(GUIDE_GAPS)).toEqual([]);
  });

  it('모든 문장은 "다."로 끝나고, 금지한 말투·저자·연도·영어가 없다', () => {
    for (const { ex, line } of allLines) {
      const w = where(ex, line);
      expect(line.text.endsWith('다.'), w).toBe(true);
      expect(line.text, w).not.toMatch(/십시오|세요|해요|오\./);
      expect(line.text, w).not.toMatch(/[A-Za-z]/);
      expect(line.text, w).not.toMatch(/\d{4}/);
      expect(line.text, w).not.toMatch(/ 외 |연구진|학술지/);
      expect(line.text.trim(), w).toBe(line.text);
    }
  });

  it('한 운동 안에 같은 문장이 두 번 나오지 않는다', () => {
    for (const ex of ids) {
      const texts = linesOf(ex).map((l) => l.text);
      expect(new Set(texts).size, ex).toBe(texts.length);
    }
  });

  it('only의 도구·방식은 그 운동에 실제로 있고, 문장은 적어도 한 도구·방식에 해당한다', () => {
    for (const { ex, line } of allLines) {
      const w = where(ex, line);
      for (const eq of line.only?.equipment ?? []) expect(equipmentsOf(ex), w).toContain(eq);
      const allVariants = new Set(equipmentsOf(ex).flatMap((eq) => variantsOf(ex, eq)));
      for (const v of line.only?.variant ?? []) expect(allVariants.has(v), w).toBe(true);
      expect(combos(ex).some(([eq, v]) => lineApplies(line, eq, v)), w).toBe(true);
    }
  });

  it('카메라 판정 항목 id는 그 문장이 해당하는 모든 도구·방식의 운동 설정에 실제로 있다', () => {
    for (const { ex, line } of allLines) {
      for (const [eq, v] of combos(ex)) {
        if (!lineApplies(line, eq, v)) continue;
        const spec = specFor(ex, eq, v);
        expect(spec, ex).not.toBeNull();
        const have = new Set(spec!.checks.map((c) => c.id));
        for (const id of line.checks) expect(have.has(id), `${where(ex, line)} [${eq}/${v}] 항목 ${id}`).toBe(true);
      }
    }
  });

  it('모든 문장에 근거 논문이 있고, 그 논문은 목록에 있다', () => {
    for (const { ex, line } of allLines) {
      expect(line.refs.length, where(ex, line)).toBeGreaterThan(0);
      for (const r of line.refs) expect(GUIDE_PAPERS[r], `${where(ex, line)} 논문 ${r}`).toBeDefined();
    }
  });

  it('논문 목록에 쓰이지 않는 논문이 없고, 원문 경로가 있다', () => {
    const used = new Set([...allLines.flatMap(({ line }) => line.refs), ...allMuscles.flatMap(({ m }) => m.refs)]);
    for (const [key, p] of Object.entries(GUIDE_PAPERS)) {
      expect(used.has(key as keyof typeof GUIDE_PAPERS), key).toBe(true);
      expect(p.file.length, key).toBeGreaterThan(0);
      expect(p.title.length, key).toBeGreaterThan(0);
    }
  });
});

describe('주로 쓰는 근육·함께 쓰는 근육 데이터', () => {
  const namesFor = (ex: ExerciseId, eq: Equipment, v: Variant, role: MuscleRole) =>
    (EXERCISE_MUSCLES[ex]?.[role] ?? []).filter((m) => lineApplies(m, eq, v)).map((m) => m.name);

  it('앱의 모든 운동이 빠짐없이 있고 남는 운동이 없다', () => {
    expect(Object.keys(EXERCISE_MUSCLES).sort()).toEqual([...ids].sort());
  });

  it('근거 없음으로 적은 운동 말고는 모든 도구·방식에 주로 쓰는 근육이 1~3개, 함께 쓰는 근육은 0~3개다', () => {
    for (const ex of ids) {
      for (const [eq, v] of combos(ex)) {
        const w = `${ex}/${eq}/${v}`;
        const primary = namesFor(ex, eq, v, 'primary');
        const synergist = namesFor(ex, eq, v, 'synergist');
        if (ex in MUSCLE_GAPS) {
          expect(primary, w).toEqual([]);
          expect(synergist, w).toEqual([]);
        } else {
          expect(primary.length, w).toBeGreaterThanOrEqual(1);
          expect(primary.length, w).toBeLessThanOrEqual(3);
          expect(synergist.length, w).toBeLessThanOrEqual(3);
        }
        // 한 도구·방식 안에서 같은 근육이 두 번(주로·함께 양쪽 포함) 나오지 않는다
        const all = [...primary, ...synergist];
        expect(new Set(all).size, w).toBe(all.length);
      }
    }
    for (const [ex, why] of Object.entries(MUSCLE_GAPS)) expect(why.length, ex).toBeGreaterThan(0);
  });

  it('근육 이름은 짧은 우리말이고 문장·영어·저자·연도가 없다', () => {
    for (const { ex, m } of allMuscles) {
      const w = `${ex}: ${m.name}`;
      expect(m.name.trim(), w).toBe(m.name);
      expect(m.name.length, w).toBeGreaterThan(0);
      expect(m.name.length, w).toBeLessThanOrEqual(12);
      expect(m.name, w).not.toMatch(/[A-Za-z0-9]/);
      expect(m.name, w).not.toMatch(/다\.$|[.,]/);
      expect(m.name, w).not.toMatch(/ 외 |연구진|학술지|논문/);
    }
  });

  it('모든 근육 줄에 근거 논문이 있고, 그 논문은 목록에 있다', () => {
    for (const { ex, m } of allMuscles) {
      expect(m.refs.length, `${ex}: ${m.name}`).toBeGreaterThan(0);
      for (const r of m.refs) expect(GUIDE_PAPERS[r], `${ex}: ${m.name} 논문 ${r}`).toBeDefined();
    }
  });

  it('only의 도구·방식은 그 운동에 실제로 있고, 근육 줄은 적어도 한 도구·방식에 해당한다', () => {
    for (const { ex, m } of allMuscles) {
      const w = `${ex}: ${m.name}`;
      for (const eq of m.only?.equipment ?? []) expect(equipmentsOf(ex), w).toContain(eq);
      const allVariants = new Set(equipmentsOf(ex).flatMap((eq) => variantsOf(ex, eq)));
      for (const v of m.only?.variant ?? []) expect(allVariants.has(v), w).toBe(true);
      expect(combos(ex).some(([eq, v]) => lineApplies(m, eq, v)), w).toBe(true);
    }
  });

  it('근거를 확인하지 못한 운동은 이 셋이고, 스쿼트·턱걸이·해머 컬은 논문에서 확인한 근육이 나온다', () => {
    expect(Object.keys(MUSCLE_GAPS).sort()).toEqual(['deadHang', 'hangingKneeRaise', 'oneArmLatPulldown']);
    expect(formGuideFor('oneArmRow').muscles.map((m) => m.names)).toEqual([['등 가운데'], ['승모근 윗부분', '승모근 아랫부분']]);
    expect(formGuideFor('overheadTricepsExtension').muscles[0]!.names).toEqual(['팔 뒤쪽']);
    const squat = formGuideFor('squat', 'barbell');
    expect(squat.muscles[0]!.names).toEqual(['허벅지 앞', '엉덩이']);
    expect(squat.muscles[1]!.names).toEqual(['허벅지 안쪽']);
    expect(formGuideFor('pullup', 'bodyweight', 'chinup').muscles[0]!.names).toContain('등 넓은 근육');
    expect(formGuideFor('hammerCurl', 'dumbbell').muscles[0]!.names).toEqual(['팔 앞쪽', '아래팔']);
    const hang = formGuideFor('deadHang');
    expect(hang.hasMuscles).toBe(false);
    expect(hang.muscles.every((m) => m.names.length === 0)).toBe(true);
  });

  it('formGuideFor 결과에 주로 쓰는 근육과 함께 쓰는 근육 줄이 이름만 담겨 나온다', () => {
    for (const ex of ids) {
      for (const [eq, v] of combos(ex)) {
        const g = formGuideFor(ex, eq, v);
        expect(g.muscles.map((x) => x.role)).toEqual(['primary', 'synergist']);
        expect(g.muscles.map((x) => x.title)).toEqual(['주로 쓰는 근육', '함께 쓰는 근육']);
        expect(g.muscles[0]!.names, `${ex}/${eq}/${v}`).toEqual(namesFor(ex, eq, v, 'primary'));
        expect(g.muscles[1]!.names, `${ex}/${eq}/${v}`).toEqual(namesFor(ex, eq, v, 'synergist'));
        expect(g.hasMuscles).toBe(!(ex in MUSCLE_GAPS));
      }
    }
  });
});

describe('formGuideFor', () => {
  it('화면 데이터에는 근거 논문 id·저자·연도·DOI가 들어가지 않는다', () => {
    const papers = Object.entries(GUIDE_PAPERS);
    for (const ex of ids) {
      for (const [eq, v] of combos(ex)) {
        const json = JSON.stringify(formGuideFor(ex, eq, v));
        expect(json).not.toContain('refs');
        expect(json, ex).not.toMatch(/(19|20)\d{2}/);
        expect(json, ex).not.toMatch(/ 외 |et al|doi|PMC/i);
        for (const [k, p] of papers) {
          expect(json.includes(`"${k}"`), `${ex} ${k}`).toBe(false);
          expect(json.includes(p.cite), `${ex} ${p.cite}`).toBe(false);
          expect(json.includes(p.title), `${ex} ${k} 제목`).toBe(false);
        }
      }
    }
  });

  it('촬영 각도는 운동 설정의 기본 각도가 먼저이고, 안내 문장은 모두 "다."로 끝난다', () => {
    for (const ex of ids) {
      for (const [eq, v] of combos(ex)) {
        const spec = specFor(ex, eq, v)!;
        const g = formGuideFor(ex, eq, v);
        expect(g.camera.views[0], `${ex}/${eq}/${v}`).toBe(spec.defaultView);
        expect(g.camera.views).toEqual(guideViews(ex, eq, v));
        expect(g.camera.sentences.length).toBeGreaterThan(0);
        for (const s of g.camera.sentences) {
          expect(s.endsWith('다.'), s).toBe(true);
          expect(s).not.toMatch(/십시오|세요/);
        }
      }
    }
  });

  it('스쿼트는 옆에서 찍고, 덤벨 벤치는 발 쪽 보기도 알려 주며 바벨 벤치는 옆만 남는다', () => {
    expect(formGuideFor('squat', 'barbell').camera.views).toEqual(['side']);
    const db = formGuideFor('dumbbellBench', 'dumbbell');
    expect(db.camera.views).toEqual(['side', 'feet']);
    expect(db.camera.sentences).toContain('발 쪽에서 찍으면 좌우 차이를 봅니다.');
    expect(formGuideFor('dumbbellBench', 'barbell').camera.views).toEqual(['side']);
  });

  it('도구·방식을 모르면 기본으로 읽고, 카메라 판정 문장에는 항목 이름이 붙는다', () => {
    const g = formGuideFor('pullup', 'unknown', 'unknown');
    expect(g.equipment).toBe('bodyweight');
    expect(g.variant).toBe('overhand');
    const judged = g.sections.flatMap((s) => s.items).filter((i) => i.camera);
    for (const i of judged) for (const c of i.camera!) expect(c.label.length).toBeGreaterThan(0);
  });

  it('한쪽씩 하는 운동은 방향 안내가 붙고, 번갈아 방식에는 붙지 않는다', () => {
    expect(formGuideFor('oneArmRow', 'dumbbell').camera.sentences).toContain('당기는 팔이 카메라를 향하게 서시길 바랍니다.');
    const alt = formGuideFor('dumbbellCurl', 'dumbbell', 'alternating');
    expect(alt.camera.views[0]).toBe('front');
    expect(alt.camera.sentences.some((s) => s.includes('한쪽씩'))).toBe(false);
  });
});
