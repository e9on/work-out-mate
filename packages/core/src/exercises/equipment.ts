import type { Equipment } from '../form/spec';
import type { ExerciseId } from './definitions';
import { nonDefaultVariant, variantLabel, type Variant } from './variant';

/** 운동별 쓸 수 있는 도구. 첫째가 기본 도구다(옛 기록·도구를 모를 때 쓴다). */
const EQUIPMENTS: Record<ExerciseId, readonly Equipment[]> = {
  squat: ['barbell', 'dumbbell', 'bodyweight'],
  pushup: ['bodyweight'],
  dumbbellBench: ['dumbbell', 'barbell'],
  pullup: ['bodyweight'],
  negative: ['bodyweight'],
  deadHang: ['bodyweight'],
  plank: ['bodyweight'],
  lunge: ['bodyweight', 'dumbbell', 'barbell'],
  dumbbellFly: ['dumbbell'],
  lateralRaise: ['dumbbell'],
  dumbbellCurl: ['dumbbell', 'barbell'],
  hammerCurl: ['dumbbell'],
  ropePushdown: ['cable'],
  latPulldown: ['cable'],
  tbarRow: ['barbell'],
  romanianDeadlift: ['barbell', 'dumbbell'],
  deadlift: ['barbell'],
  shoulderPress: ['dumbbell'],
  overheadPress: ['barbell'],
  overheadTricepsExtension: ['dumbbell'],
  oneArmRow: ['dumbbell'],
  bulgarianSplitSquat: ['bodyweight', 'dumbbell', 'barbell'],
  hipThrust: ['barbell', 'dumbbell'],
  invertedRow: ['bodyweight'],
  inclineDumbbellPress: ['dumbbell'],
  preacherCurl: ['dumbbell'],
  hangingKneeRaise: ['bodyweight'],
  sidePlank: ['bodyweight'],
  calfRaise: ['bodyweight', 'dumbbell'],
  nordicCurl: ['bodyweight'],
  gluteBridge: ['bodyweight'],
};

/** 기본 도구의 학습 이름(기존 17개 운동 이름과 같다. 2026-12-11에 더한 6개는 LLM 학습 범위 밖). */
const DEFAULT_LABELS: Record<ExerciseId, string> = {
  squat: '바벨 스쿼트',
  pushup: '푸시업',
  dumbbellBench: '덤벨 벤치프레스',
  pullup: '턱걸이',
  negative: '네거티브',
  deadHang: '매달리기',
  plank: '플랭크',
  lunge: '런지',
  dumbbellFly: '덤벨 플라이',
  lateralRaise: '사이드 레터럴 레이즈',
  dumbbellCurl: '덤벨 컬',
  hammerCurl: '해머 컬',
  ropePushdown: '로프 트라이셉스 푸시다운',
  latPulldown: '랫풀다운',
  tbarRow: '티바로우',
  romanianDeadlift: '바벨 루마니안 데드리프트',
  deadlift: '바벨 데드리프트',
  shoulderPress: '덤벨 숄더 프레스',
  overheadPress: '바벨 오버헤드 프레스',
  overheadTricepsExtension: '덤벨 오버헤드 트라이셉스 익스텐션',
  oneArmRow: '원암 덤벨 로우',
  bulgarianSplitSquat: '불가리안 스플릿 스쿼트',
  hipThrust: '바벨 힙 쓰러스트',
  invertedRow: '인버티드 로우',
  inclineDumbbellPress: '인클라인 덤벨 프레스',
  preacherCurl: '덤벨 프리처 컬',
  hangingKneeRaise: '행잉 니 레이즈',
  sidePlank: '사이드 플랭크',
  calfRaise: '카프 레이즈',
  nordicCurl: '노르딕 햄스트링 컬',
  gluteBridge: '글루트 브리지',
};

/** 기본이 아닌 도구의 학습 이름 */
const LABEL_OVERRIDES: Partial<Record<ExerciseId, Partial<Record<Equipment, string>>>> = {
  squat: { dumbbell: '고블릿 스쿼트', bodyweight: '맨몸 스쿼트' },
  romanianDeadlift: { dumbbell: '덤벨 루마니안 데드리프트' },
  dumbbellCurl: { barbell: '바벨 컬' },
  lunge: { dumbbell: '덤벨 런지', barbell: '바벨 런지' },
  dumbbellBench: { barbell: '바벨 벤치프레스' },
  bulgarianSplitSquat: { dumbbell: '덤벨 불가리안 스플릿 스쿼트', barbell: '바벨 불가리안 스플릿 스쿼트' },
  hipThrust: { dumbbell: '덤벨 힙 쓰러스트' },
  calfRaise: { dumbbell: '덤벨 카프 레이즈' },
};

/** 어느 도구로든 한쪽씩 할 수 있는 운동(실제 판단은 isUnilateral). */
const UNILATERAL_BY_TOOL: Partial<Record<ExerciseId, readonly Equipment[]>> = {
  lunge: ['bodyweight', 'dumbbell', 'barbell'],
  dumbbellCurl: ['dumbbell'],
  hammerCurl: ['dumbbell'],
  oneArmRow: ['dumbbell'],
  bulgarianSplitSquat: ['bodyweight', 'dumbbell', 'barbell'],
  preacherCurl: ['dumbbell'],
  sidePlank: ['bodyweight'],
};

/** 덤벨 하나를 드는 경우(무게 칸 이름이 다르다) */
const SINGLE_DUMBBELL: ReadonlySet<string> = new Set(['squat', 'overheadTricepsExtension', 'oneArmRow', 'hipThrust', 'preacherCurl']);

const BENCH_BARBELL_NOTE = '안전 바를 설치하거나 보조자와 함께 해야 합니다. 혼자라면 실패 지점까지 하지 않아야 합니다.';
const OVERHEAD_TRICEPS_NOTE = '덤벨이 머리 뒤로 지나갑니다. 실패 지점까지 하지 않아야 합니다.';
const INVERTED_ROW_NOTE = '튼튼한 바나 받침을 써야 합니다. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인해야 합니다.';
/** 근거: 노르딕 컬 근육 크기 연구의 훈련 방법(발목 끈 고정, 앞쪽 매트, 세트·반복 수를 차츰 늘림). 범위를 차츰 늘린 것은 비교한 기계 운동이었다 */
const NORDIC_CURL_NOTE = '두 발목을 단단히 고정하고 앞쪽 바닥에 푹신한 매트를 깔아 두어야 합니다. 처음에는 세트와 반복 수를 적게 하고 몇 주에 걸쳐 차츰 늘려야 합니다.';
const HANGING_KNEE_RAISE_NOTE = '허리가 아프면 멈춰야 합니다. 무릎을 굽혀도 허리 부담은 줄지 않습니다.';
/** 계획 2(lora_v2) 학습 범위 밖 운동(2026-12-11 추가와 맨몸 작업 새 운동). 옛 학습 입력 길(inV2CoachScope)에만 쓴다 */
const NOT_IN_V2: ReadonlySet<ExerciseId> = new Set<ExerciseId>([
  'shoulderPress', 'overheadPress', 'overheadTricepsExtension', 'oneArmRow', 'bulgarianSplitSquat', 'hipThrust',
  'invertedRow', 'inclineDumbbellPress', 'preacherCurl',
  'hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge',
]);

/** 운동의 도구 목록. 첫째가 기본 도구다. */
export function equipmentsOf(ex: ExerciseId): readonly Equipment[] {
  return EQUIPMENTS[ex];
}

/**
 * 저장된 도구 값을 해석한다. 목록에 있으면 그대로, 없거나 옛 기록이면 기본 도구.
 * 스쿼트의 옛 기록은 무게가 있으면 바벨, 없으면 맨몸이다.
 */
export function resolveEquipment(ex: ExerciseId, eq: string | undefined, weightKg: number | undefined): Equipment {
  const list = EQUIPMENTS[ex];
  const hit = list.find((e) => e === eq);
  if (hit) return hit;
  if (ex === 'squat') return typeof weightKg === 'number' && weightKg > 0 ? 'barbell' : 'bodyweight';
  return list[0]!;
}

/** 한쪽 운동인가. 번갈아 방식은 양팔을 번갈아 한 세트로 하므로 아니다(방식 해석은 부르는 쪽 책임). */
export function isUnilateral(ex: ExerciseId, eq: Equipment, variant?: Variant): boolean {
  if (variant === 'alternating') return false;
  return UNILATERAL_BY_TOOL[ex]?.includes(eq) ?? false;
}

/** 학습·기록에 쓰는 이름. 기본이 아닌 방식이면 그 방식 이름(인클라인 푸시업·친업) */
export function exerciseLabel(ex: ExerciseId, eq: Equipment, variant?: Variant): string {
  const vl = variantLabel(ex, variant, eq);
  if (vl) return vl;
  if (eq === EQUIPMENTS[ex][0]) return DEFAULT_LABELS[ex];
  return LABEL_OVERRIDES[ex]?.[eq] ?? DEFAULT_LABELS[ex];
}

/** 무게 입력 칸 이름. 맨몸이면 null */
export function weightFieldLabel(ex: ExerciseId, eq: Equipment): string | null {
  if (eq === 'bodyweight') return null;
  if (eq === 'dumbbell') return SINGLE_DUMBBELL.has(ex) ? '덤벨 무게(kg)' : '덤벨 합계(kg)';
  return '무게(kg)';
}

export function safetyNote(ex: ExerciseId, eq: Equipment): string | null {
  if (ex === 'dumbbellBench' && eq === 'barbell') return BENCH_BARBELL_NOTE;
  if (ex === 'overheadTricepsExtension') return OVERHEAD_TRICEPS_NOTE;
  if (ex === 'invertedRow') return INVERTED_ROW_NOTE;
  if (ex === 'nordicCurl') return NORDIC_CURL_NOTE;
  if (ex === 'hangingKneeRaise') return HANGING_KNEE_RAISE_NOTE;
  return null;
}

/**
 * 계획 2(lora_v2) 학습 범위였는가(기본 도구, 스쿼트는 바벨·맨몸. 2026-12-11에 더한 운동과 기본 아닌 방식은 아니다).
 * 옛 학습 입력 길(synth makeInputs)이 같은 결과를 내도록 고정해 둔다. 앱 갈림길은 coachUsesLlm을 쓴다.
 */
export function inV2CoachScope(ex: ExerciseId, eq: Equipment, variant?: Variant): boolean {
  if (NOT_IN_V2.has(ex)) return false;
  if (nonDefaultVariant(ex, variant, eq)) return false;
  if (ex === 'squat') return eq === 'barbell' || eq === 'bodyweight';
  return eq === EQUIPMENTS[ex][0];
}

/**
 * LLM 코치를 쓰는가. 계획 3 재학습(lora_v3e, 2026-12-16)이 운동 31개의 도구·방식 46개를 모두 배웠으므로
 * 그 운동에 있는 도구면 true, 없는 도구면 false다. 방식은 모두 배웠고, 목록에 없는 방식 값은 기본 방식으로 읽는다(resolveVariant).
 */
export function coachUsesLlm(ex: ExerciseId, eq: Equipment, _variant?: Variant): boolean {
  return EQUIPMENTS[ex]?.includes(eq) ?? false;
}
