import type { ExerciseId } from '../exercises/definitions';
import { exerciseLabel, isUnilateral, resolveEquipment } from '../exercises/equipment';
import { resolveVariant, type Variant } from '../exercises/variant';
import { specFor, type Equipment, type Tier, type View } from '../form/spec';
import { registerBuiltinSpecs } from '../form/specs';
import { FORM_GUIDES } from './data';
import { GUIDE_GAPS } from './gaps';
import { EXERCISE_MUSCLES, MUSCLE_GAPS } from './muscles';
import {
  GUIDE_SECTIONS,
  GUIDE_SECTION_TITLES,
  MUSCLE_ROLES,
  MUSCLE_ROLE_TITLES,
  type GuideOnly,
  type GuideSection,
  type GuideLine,
  type MuscleRole,
} from './types';

/** 촬영 각도 이름(화면용) */
export const VIEW_NAMES: Record<View, string> = {
  side: '옆',
  front: '정면',
  back: '뒤',
  head: '머리 쪽',
  feet: '발 쪽',
  diag45: '비스듬히 45도',
};

/** 기본 촬영 각도의 안내 문장 */
const VIEW_SENTENCES: Record<View, string> = {
  side: '휴대폰을 몸 옆에 두고 옆모습이 머리부터 발까지 보이게 찍으시길 바랍니다.',
  front: '휴대폰을 몸 앞에 두고 정면에서 온몸이 보이게 찍으시길 바랍니다.',
  back: '휴대폰을 몸 뒤에 두고 뒷모습이 보이게 찍으시길 바랍니다.',
  head: '휴대폰을 머리 쪽에 두고 누운 몸을 머리 쪽에서 찍으시길 바랍니다.',
  feet: '휴대폰을 발 쪽에 두고 누운 몸을 발 쪽에서 찍으시길 바랍니다.',
  diag45: '휴대폰을 몸 앞쪽 비스듬히 45도에 두고 찍으시길 바랍니다.',
};

/** 한쪽씩 하는 운동의 방향 안내(앱 음성 안내 phrases.ts의 sideFacing과 같은 내용) */
const UNILATERAL_SENTENCES: Partial<Record<ExerciseId, string>> = {
  sidePlank: '받치는 팔꿈치 쪽에서 가슴이 카메라를 향하게 하시길 바랍니다.',
  oneArmRow: '당기는 팔이 카메라를 향하게 서시길 바랍니다.',
  preacherCurl: '받침대 반대쪽, 일하는 팔 쪽 옆에서 찍으시길 바랍니다.',
  lunge: '한쪽씩 하며, 하는 쪽 다리가 카메라를 향하게 서시길 바랍니다.',
  bulgarianSplitSquat: '한쪽씩 하며, 하는 쪽 다리가 카메라를 향하게 서시길 바랍니다.',
};
const UNILATERAL_DEFAULT = '한쪽씩 하며, 하는 쪽 팔이 카메라를 향하게 서시길 바랍니다.';

/** 화면에 보일 문장 하나. 근거 논문 id는 넣지 않는다 */
export type GuideItem = {
  text: string;
  /** 카메라가 판정하는 항목(이름·강도). null이면 카메라로 못 봄 */
  camera: { id: string; label: string; tier: Tier }[] | null;
};

export type FormGuide = {
  exercise: ExerciseId;
  equipment: Equipment;
  variant: Variant;
  /** 운동 이름(도구·방식에 따라 바벨 스쿼트·친업 등) */
  title: string;
  /** 근거를 확인한 요령이 하나도 없으면 false(sections의 items가 모두 비어 있다). 화면은 촬영 안내만 보이거나 칸을 숨긴다 */
  hasTips: boolean;
  camera: {
    /** 찍을 수 있는 각도. 첫째가 기본이다(앱 shootViews와 같은 규칙) */
    views: View[];
    /** 촬영 안내 문장(모두 "다."로 끝남) */
    sentences: string[];
  };
  sections: { section: GuideSection; title: string; items: GuideItem[] }[];
  /** 근거를 확인한 근육이 하나도 없으면 false(muscles의 names가 모두 비어 있다) */
  hasMuscles: boolean;
  /** 주로 쓰는 근육, 함께 쓰는 근육 순서. 근육 이름만 담는다(근거 논문 id는 넣지 않는다). 함께 쓰는 근육은 비어 있을 수 있다 */
  muscles: { role: MuscleRole; title: string; names: string[] }[];
};

/** 이 도구·방식에 해당하는 문장(또는 근육 줄)인가 */
export function lineApplies(line: { only?: GuideOnly }, equipment: Equipment, variant: Variant): boolean {
  if (line.only?.equipment && !line.only.equipment.includes(equipment)) return false;
  if (line.only?.variant && !line.only.variant.includes(variant)) return false;
  return true;
}

/** 찍을 수 있는 각도(기본이 먼저). 판정 항목이 모두 빠진 각도는 뺀다. 항목이 하나도 없으면 기본 각도만 */
export function guideViews(exercise: ExerciseId, equipment: Equipment, variant: Variant): View[] {
  registerBuiltinSpecs();
  const spec = specFor(exercise, equipment, variant);
  if (!spec) return [];
  const usable = spec.views.filter((v) => v.checks.length > 0).map((v) => v.view);
  if (usable.length === 0) return [spec.defaultView];
  return usable.includes(spec.defaultView) ? [spec.defaultView, ...usable.filter((v) => v !== spec.defaultView)] : usable;
}

/** 목적격 조사: 받침이 있으면 "을", 없으면 "를" */
function objectParticle(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '를';
  return code % 28 === 0 ? '를' : '을';
}

function cameraSentences(exercise: ExerciseId, equipment: Equipment, variant: Variant, views: View[]): string[] {
  const spec = specFor(exercise, equipment, variant);
  const out: string[] = [];
  const [first, ...rest] = views;
  if (first) out.push(VIEW_SENTENCES[first]);
  for (const v of rest) {
    const ids = spec?.views.find((x) => x.view === v)?.checks ?? [];
    const labels = ids
      .map((id) => spec?.checks.find((c) => c.id === id))
      .filter((c) => c && c.tier !== 'info')
      .map((c) => c!.label);
    if (labels.length > 0) {
      const joined = labels.join(', ');
      out.push(`${VIEW_NAMES[v]}에서 찍으면 ${joined}${objectParticle(joined)} 봅니다.`);
    }
  }
  if (isUnilateral(exercise, equipment, variant)) out.push(UNILATERAL_SENTENCES[exercise] ?? UNILATERAL_DEFAULT);
  return out;
}

/**
 * "올바른 자세 보기" 화면 데이터. 도구·방식은 저장된 값 그대로 줘도 된다(없거나 모르는 값이면 기본으로 읽는다).
 * 근거 논문 id는 내지 않는다(그것이 필요하면 FORM_GUIDES를 직접 읽는다).
 */
export function formGuideFor(exercise: ExerciseId, equipment?: string, variant?: string): FormGuide {
  registerBuiltinSpecs();
  const eq = resolveEquipment(exercise, equipment, undefined);
  const v = resolveVariant(exercise, variant, eq);
  const spec = specFor(exercise, eq, v);
  const guide = FORM_GUIDES[exercise];
  const views = guideViews(exercise, eq, v);
  const toItem = (line: GuideLine): GuideItem => {
    if (line.checks.length === 0) return { text: line.text, camera: null };
    const camera = line.checks.flatMap((id) => {
      const c = spec?.checks.find((x) => x.id === id);
      return c ? [{ id: c.id, label: c.label, tier: c.tier }] : [];
    });
    return { text: line.text, camera: camera.length > 0 ? camera : null };
  };
  return {
    exercise,
    equipment: eq,
    variant: v,
    title: exerciseLabel(exercise, eq, v),
    hasTips: !(exercise in GUIDE_GAPS),
    camera: { views, sentences: cameraSentences(exercise, eq, v, views) },
    sections: GUIDE_SECTIONS.map((section) => ({
      section,
      title: GUIDE_SECTION_TITLES[section],
      items: guide[section].filter((l) => lineApplies(l, eq, v)).map(toItem),
    })),
    hasMuscles: !(exercise in MUSCLE_GAPS),
    muscles: MUSCLE_ROLES.map((role) => ({
      role,
      title: MUSCLE_ROLE_TITLES[role],
      names: (EXERCISE_MUSCLES[exercise]?.[role] ?? []).filter((m) => lineApplies(m, eq, v)).map((m) => m.name),
    })),
  };
}
