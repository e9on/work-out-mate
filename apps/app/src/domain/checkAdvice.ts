import { formGuideFor, type Equipment, type ExerciseId, type GuideSection, type Variant } from '@wom/core';

/**
 * 운동별 판정 항목 조언("다."로 끝나는 한 문장). 기록 상세의 지적·안내 줄 아래 보조 글자로 보인다.
 * 키는 운동 id → 항목 id(@wom/core specFor(운동).checks[].id). 문장이 없는 항목은 이름만 보인다.
 * 스쿼트는 전용 문구(formPhrases)를 쓰므로 여기 없다. 논문 이름·연도는 쓰지 않는다.
 */
const FATIGUE = '반복이 뒤로 갈수록 느려졌습니다. 세트 끝에서도 자세가 무너지지 않게 횟수를 조절하시길 바랍니다.';

export const CHECK_ADVICE: Record<string, Record<string, string>> = {
  pushup: {
    depth: '팔꿈치가 직각보다 더 굽을 때까지 가슴을 내리시길 바랍니다.',
    chestFloor: '가슴을 바닥 가까이까지 내리시길 바랍니다.',
    lockout: '올라올 때 팔을 끝까지 펴시길 바랍니다.',
    bodyLine: '엉덩이가 처지거나 솟지 않게 머리부터 발끝까지 일직선을 유지하시길 바랍니다.',
    descent: '1초 이상 걸려 천천히 내려가시길 바랍니다.',
    fatigue: FATIGUE,
  },
  dumbbellBench: {
    depth: '팔꿈치가 직각보다 더 굽을 때까지 덤벨을 내리시길 바랍니다.',
    bounce: '내린 자리에서 반동 없이 밀어 올리시길 바랍니다.',
    descent: '1초 이상 걸려 덤벨을 천천히 내리시길 바랍니다.',
    lockout: '밀어 올릴 때 팔을 끝까지 펴시길 바랍니다.',
    symmetry: '양팔 높이를 맞춰 같은 속도로 움직이시길 바랍니다.',
    fatigue: FATIGUE,
  },
  pullup: {
    hangExtension: '내려올 때 팔을 끝까지 펴고 다음 반복을 시작하시길 바랍니다.',
    topReach: '턱이 봉 위로 올라갈 때까지 당기시길 바랍니다.',
    topElbow: '꼭대기에서 팔꿈치를 더 굽혀 몸을 봉 가까이 당기시길 바랍니다.',
    lowering: '떨어지듯 내려오지 말고 버티며 천천히 내려오시길 바랍니다.',
    symmetry: '양팔로 고르게 당겨 몸이 한쪽으로 기울지 않게 하시길 바랍니다.',
    fatigue: FATIGUE,
  },
  negative: {
    descent: '내려오는 데 4~5초가 걸리도록 천천히 버티시길 바랍니다.',
    endExtension: '팔이 끝까지 펴질 때까지 내려오시길 바랍니다.',
    startHeight: '턱이 봉 위에 있는 높이에서 시작하시길 바랍니다.',
    endDrop: '마지막 구간에서도 힘을 풀지 말고 끝까지 천천히 내려오시길 바랍니다.',
  },
  deadHang: {
    bentElbow: '팔꿈치를 펴고 매달리시길 바랍니다.',
    sway: '배에 힘을 주어 몸이 흔들리지 않게 하시길 바랍니다.',
  },
};

/**
 * 기본이 아닌 도구로 할 때 바뀌는 조언(운동 id → 도구 → 항목 id). 없는 항목은 CHECK_ADVICE를 쓴다.
 * 바벨 벤치는 덤벨 벤치와 같은 운동 id라 "덤벨을 …" 문장을 바로 덮는다.
 */
export const EQUIPMENT_ADVICE: Record<string, Partial<Record<Equipment, Record<string, string>>>> = {
  dumbbellBench: {
    barbell: {
      depth: '팔꿈치가 직각보다 더 굽을 때까지 바를 내리시길 바랍니다.',
      descent: '1초 이상 걸려 바를 천천히 내리시길 바랍니다.',
    },
  },
};

/** "올바른 자세" 데이터에서 찾을 때 묶음 순서: 고칠 점을 말하는 흔한 실수 → 움직임 요령 → 준비 자세 */
const GUIDE_ORDER: readonly GuideSection[] = ['mistakes', 'movement', 'setup'];

/** "올바른 자세" 데이터에서 이 항목에 연결된 첫 문장(그 도구·방식에 해당하는 것만) */
function guideAdvice(exercise: string, checkId: string, equipment?: Equipment, variant?: Variant): string | undefined {
  if (exercise === 'squat') return undefined;
  let g;
  try {
    g = formGuideFor(exercise as ExerciseId, equipment, variant);
  } catch {
    return undefined;
  }
  for (const section of GUIDE_ORDER) {
    const hit = g.sections.find((s) => s.section === section)?.items.find((i) => i.camera?.some((c) => c.id === checkId));
    if (hit) return hit.text;
  }
  return undefined;
}

/**
 * 항목 조언. 세트의 도구를 넘기면 그 도구의 문장을 먼저 쓴다(모르면 기본 도구 문장).
 * 문장표에 없는 운동·항목은 "올바른 자세" 데이터(@wom/core formGuideFor)에서 그 항목과 연결된 문장을 쓴다.
 */
export const adviceFor = (exercise: string, checkId: string, equipment?: Equipment, variant?: Variant): string | undefined =>
  (equipment ? EQUIPMENT_ADVICE[exercise]?.[equipment]?.[checkId] : undefined) ??
  CHECK_ADVICE[exercise]?.[checkId] ??
  guideAdvice(exercise, checkId, equipment, variant);
