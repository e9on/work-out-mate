import type { ExerciseId } from '../exercises/definitions';
import type { Equipment } from '../form/spec';
import { nonDefaultVariant, type Variant } from '../exercises/variant';
import type { ConclusionKind } from './types';

// 원본은 이 파일이다(옛 원본 ml/llm_coach/cases.py의 EV를 글자 그대로 옮겼고, cases.py는 평가 세트를 core coach-inputs가 만들게 되면서 지웠다). 출처는 EVIDENCE_SOURCES에 따로 둔다. 키는 ExerciseId에 없는 운동(curl, rdl, plank, lateral)도 평가·학습 데이터용으로 둔다.
export const EVIDENCE: Record<
  | 'squat_depth' | 'squat_parallel' | 'tempo' | 'failure' | 'heel' | 'bias' | 'pushup_depth' | 'pushup_line'
  | 'curl_rom' | 'rdl_knee' | 'pullup_bottom' | 'negative' | 'plank' | 'lateral' | 'shrug',
  string
> = {
  squat_depth: "평행보다 깊게 앉을수록 둔근·내전근이 더 컸습니다",
  squat_parallel: "평행은 엉덩이 관절이 무릎 관절 높이와 같거나 낮은 자세입니다",
  tempo: "연구들은 대부분 약 2초에 걸쳐 내려갔고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다",
  failure: "실패 가까이까지 하면 가벼운 무게로도 근육이 커졌습니다",
  heel: "뒤꿈치를 바닥에 붙이고 발 전체로 누르는 것이 바른 스쿼트 기준입니다",
  bias: "상체와 정강이 기울기 차이는 엉덩이·무릎 중 어디를 더 쓰는지 보여 줄 뿐 오류가 아니며, 바 위치는 허벅지 성장을 바꾸지 않았습니다",
  pushup_depth: "가슴을 바닥 가까이까지 내린 푸시업은 실패 가까이 하면 벤치프레스만큼 대흉근을 키웠습니다",
  pushup_line: "머리부터 발뒤꿈치까지 일직선을 유지하는 것이 연구의 표준 자세입니다",
  curl_rom: "아래에서 팔꿈치를 끝까지 펴는 구간을 포함하면 이두 두께가 더 늘었습니다",
  rdl_knee: "루마니안 데드리프트는 무릎을 살짝 굽힌 채 고정하고 엉덩이로 접는 운동이며, 연구의 무릎 굽힘은 15~33°였습니다",
  pullup_bottom: "매달린 자세에서 팔을 다 펴 근육이 늘어난 자세를 지나는 것이 근성장에 가장 일관된 요인입니다",
  negative: "꼭대기에서 팔이 다 펴질 때까지 5초에 걸쳐 내려오는 훈련으로 턱걸이 근력이 늘었습니다",
  plank: "정상인도 버티다 보면 몸통이 평균 6~8° 벗어나므로 시작 자세와 비교해 봅니다",
  lateral: "팔을 옆으로 수평(90°)까지 올리는 방법으로 측면 삼각근 두께가 늘었습니다",
  shrug: "엄지를 아래로 돌리거나 어깨를 으쓱하면 승모근 개입이 커집니다",
};

/** 코치 말에는 쓰지 않는다. "올바른 자세 보기"와 보고서용 출처. */
export const EVIDENCE_SOURCES: Record<keyof typeof EVIDENCE, string> = {
  squat_depth: "Schoenfeld & Grgic 2020, Krause Neto 2025",
  squat_parallel: "Myer 2014",
  tempo: "Wilk 2021",
  failure: "Refalo 2023, Kikuchi 2017",
  heel: "Myer 2014",
  bias: "Straub & Powers 2024, Enes 2024",
  pushup_depth: "Kikuchi 2017",
  pushup_line: "Intziegianni 2026",
  curl_rom: "Sato 2021, Pedrosa 2023",
  rdl_knee: "Lee 2018",
  pullup_bottom: "Wolf 2025, Havers 2025",
  negative: "Vigouroux 2024",
  plank: "Turner 2026",
  lateral: "Larsen 2025",
  shrug: "Coratella 2020",
};

/**
 * 운동별 판정 항목 근거(항목 id → 한 문장). 종합 보고서(docs/reports/운동별 근성장 수행 방법 종합.md) 3-1~3-17절의 ①·②에서 뽑았다.
 * - 쉬운 말로 쓰고 저자·연도는 쓰지 않는다(출처는 EVIDENCE_BY_CHECK_SOURCES에 같은 키로 둔다).
 * - 숫자를 넣지 않는다(대체 문단은 입력에 없는 숫자가 든 근거를 빼므로).
 * - 다른 운동 이름이나 그 운동의 말(vocab.ts)을 쓰지 않는다(테스트가 확인한다).
 * - 근거가 없는 항목은 비워 둔다. 키는 운동 설정(form/specs)의 실제 항목 id다.
 * - 운동 안의 첫 항목이 그 운동의 1순위 근거다(관련 항목이 없을 때 쓴다).
 */
export const EVIDENCE_BY_CHECK: Record<ExerciseId, Record<string, string>> = {
  squat: {
    depth: EVIDENCE.squat_depth,
    heel: EVIDENCE.heel,
    trunkTibia: '상체와 정강이 기울기 차이는 엉덩이와 무릎 중 어디를 더 쓰는지 보여 줄 뿐 오류가 아닙니다',
  },
  pushup: {
    depth: '효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다',
    chestFloor: '가슴을 바닥 가까이까지 내린 푸시업을 실패 가까이 하면 가슴 근육이 무게 운동만큼 컸습니다',
    lockout: '연구들은 위 자세에서 팔꿈치를 완전히 펴는 것을 기준으로 했습니다',
    bodyLine: EVIDENCE.pushup_line,
    knees: '부하는 능력에 맞추면 되며, 무릎을 대면 가벼워집니다',
  },
  dumbbellBench: {
    depth: '근육 크기를 잰 연구는 모두 무게를 가슴 깊이까지 내려 가슴 근육이 늘어난 자세를 지났습니다',
    bounce: '내림을 통제하고 아래에서 튕기지 않는 방식이 권장됩니다',
    descent: '내림을 통제하고 아래에서 튕기지 않는 방식이 권장됩니다',
  },
  pullup: {
    hangExtension: EVIDENCE.pullup_bottom,
    topReach: '연구들은 턱이나 코가 봉 위로 올라간 자세를 꼭대기로 보았습니다',
    topElbow: '꼭대기에서는 팔꿈치를 충분히 굽혀 몸을 끝까지 끌어올리는 것이 기준입니다',
  },
  negative: {
    descent: '꼭대기에서 팔이 다 펴질 때까지 천천히 내려오는 훈련으로 턱걸이 근력이 늘었습니다',
    endExtension: '내려오는 끝은 팔이 다 펴져 매달린 자세가 기준입니다',
    startHeight: '시작은 턱이 손보다 위에 있고 팔꿈치를 다 굽힌 자세가 기준입니다',
    endDrop: '느리게 내려오는 것이 근육 성장에 유리하다는 정리가 있습니다',
  },
  deadHang: {
    bentElbow: '매달린 동안 팔꿈치를 완전히 편 채 유지하고, 팔꿈치가 굽으면 멈추는 것이 기준입니다',
  },
  plank: {
    // hipShift(엉덩이 처짐·들림)는 왜 중요한지 말하는 연구 근거가 ①·②에 없어 기준 문장만 둔다(C3, 허용 범위 숫자는 쓰지 않는다).
    // 첫 항목이 1순위 근거라 elbowUnder를 먼저 둔다(T2 전과 같은 1순위).
    elbowUnder: '팔꿈치와 손이 어깨 바로 아래에 오는 자세가 기준입니다',
    hipShift: '어깨부터 발목까지 몸을 곧게 펴 엉덩이 높이를 그대로 유지하는 것이 기준입니다',
  },
  lunge: {
    shortStep: '보폭을 다리 길이 정도로 하면 짧은 보폭보다 엉덩이 근육과 허벅지 뒤 근육이 더 많이 쓰였습니다',
    backKnee: '뒷무릎은 바닥 가까이까지 내리는 것이 기준입니다',
    depth: '보폭이 긴 런지에서는 앞무릎을 거의 직각까지 굽혔습니다',
    torsoLean: '몸통을 앞으로 조금 더 숙이면 엉덩이 근육이 더 많이 쓰였습니다',
  },
  dumbbellFly: {
    elbowKeep: '팔꿈치를 살짝 굽힌 각도로 고정하고 동작 내내 일정하게 두는 것이 기준입니다',
    depth: '위팔이 바닥과 평행해질 때까지 내려 아래 구간을 통제하는 것이 기준입니다',
    bounce: '부하는 아래 구간에 몰리므로 아래에서 튕기지 않고 통제하는 것이 중요합니다',
  },
  lateralRaise: {
    height: '팔을 옆으로 수평까지 올리는 방법으로 어깨 옆 근육 두께가 늘었습니다',
    elbowBent: '팔꿈치를 편 채 드는 것이 기준이며, 많이 굽히면 어깨 옆 근육이 덜 쓰였습니다',
    shrug: EVIDENCE.shrug,
  },
  dumbbellCurl: {
    bottomExtension: EVIDENCE.curl_rom,
    // C2: "차이를 만들지 않았습니다"로 끝나면 "위팔을 고정하라"는 결론을 깎으므로 기본 자세를 뒤에 잇는다(반동은 공통 문장 COMMON_BY_CHECK).
    upperArmDrift: '위팔 각도는 이두 두께 성장에 차이를 만들지 않았지만, 위팔을 고정하고 팔꿈치만 움직이는 것을 기본 자세로 합니다',
  },
  hammerCurl: {
    bottomExtension: '이 운동만 따로 잰 연구는 없어, 아래에서 팔꿈치를 끝까지 펴는 구간이 이두 성장에 유리했던 근거를 옮겨 씁니다',
  },
  ropePushdown: {
    stretch: '팔꿈치를 굽힌 쪽, 곧 삼두가 늘어난 쪽에서 하는 반복이 전체 범위 반복과 같은 근성장을 냈습니다',
    upperArmForward: '연구의 기준 자세는 위팔을 몸통 옆에 붙인 자세입니다',
    // torsoSwing은 C2에 따라 공통 문장(COMMON_BY_CHECK)을 쓴다
  },
  latPulldown: {
    topExtension: '위에서 팔꿈치를 다 펴 근육이 늘어난 자세를 지나는 것이 중요합니다',
    behindNeck: '바를 목 뒤로 당기면 들 수 있는 무게가 줄고 등 근육도 덜 쓰였으므로 가슴 쪽으로 당깁니다',
  },
  tbarRow: {
    bottomExtension: '다른 상체 운동에서 근육이 늘어난 자세를 지나는 것이 근성장에 중요했고, 같은 원리로 아래에서 팔을 다 폅니다',
    torsoChange: '허리를 곧게 두라고 해도 허리가 굽기 쉬워, 이 운동은 허리 부담이 큰 편입니다',
  },
  romanianDeadlift: {
    kneeBend: '이 운동은 무릎을 살짝 굽힌 채 고정하고 엉덩이로 접는 운동입니다',
    depth: '최소 무릎 아래까지 내리는 방식으로 허벅지 뒤 근육이 커졌습니다',
    barDistance: '바를 다리에 붙여 내리는 것이 기준입니다',
    descent: '연구에서는 바를 천천히 통제하며 내리는 방식으로 훈련했습니다',
  },
  deadlift: {
    barDistance: '바를 발 중앙 위로 수직에 가깝게 움직이는 것이 기준입니다',
    // hipsFirst(엉덩이 먼저 솟음)는 ①·②에 직접 근거가 없어 기준 문장만 둔다(C3).
    hipsFirst: '엉덩이와 어깨가 함께 올라오도록 드는 것이 기준입니다',
  },
  // 2026-12-11 추가 6개: 문서 "새 프리웨이트 운동 판정 기준"의 "근거로 쓴 논문(모두 본문 확인)"과 운동별 설명에서 뽑았다.
  // 근육 크기 연구가 없는 운동(숄더 프레스·원암 로우)과 근거 논문이 없는 오버헤드 프레스는 자세 기준·원리 문장만 쓴다.
  shoulderPress: {
    depth: '위팔이 바닥과 평행하고 아래팔이 설 때까지 덤벨을 내리는 것이 기준입니다',
    lockout: '맨 위에서는 팔꿈치를 끝까지 펴 덤벨을 머리 위로 미는 것이 기준입니다',
    symmetry: '두 팔을 같은 높이로 함께 내리고 함께 미는 것이 기준입니다',
  },
  overheadPress: {
    lockout: '맨 위에서는 팔꿈치를 끝까지 펴 바를 머리 위로 미는 것이 기준입니다',
    // 근거 논문 없음: 원리 문장만 둔다(출처 표에도 논문을 걸지 않는다)
    kneeDip: '무릎을 편 채 어깨 힘으로 미는 것이 기준이며, 다리로 튕겨 밀면 어깨가 할 일을 다리가 대신합니다',
  },
  overheadTricepsExtension: {
    stretch: '케이블로 한 연구에서 팔을 머리 위로 든 채 팔꿈치를 깊게 굽혔다가 끝까지 펴는 방식이 팔을 몸 옆에 둔 방식보다 삼두 긴갈래를 더 키웠습니다',
    upperArmDrift: '위팔은 머리 옆에 세워 두고 팔꿈치만 움직이는 것이 기준입니다',
  },
  oneArmRow: {
    pullHeight: '팔꿈치를 충분히 굽혀 덤벨을 몸 쪽으로 끝까지 당기는 것이 기준입니다',
    torsoChange: '몸을 벤치에 받치고 하므로 당기는 동안 몸통은 거의 그대로여야 합니다',
  },
  bulgarianSplitSquat: {
    depth: '뒷무릎이 바닥에 닿을 때까지 내려가면 앞무릎이 직각에 가깝게 굽습니다',
    shortStep: '앞 정강이가 거의 수직에 가깝도록 앞발을 멀리 두는 것이 기준입니다',
    backKnee: '연구에서는 뒷무릎이 바닥에 닿을 때까지 내려갔습니다',
    torsoLean: '몸통을 앞으로 숙이면 엉덩이와 허벅지 뒤 근육을 더 쓰므로, 숙이는 정도는 목표에 따라 고르면 됩니다',
  },
  hipThrust: {
    lockout: '맨 위에서 어깨와 엉덩이와 무릎이 일직선이 되는 것이 목표이며, 연구에서 엉덩이 근육 성장은 대표적인 하체 운동과 비슷했습니다',
    shinAngle: '맨 위에서 정강이가 거의 수직이 되도록 발 위치를 잡는 것이 기준입니다',
  },
  // 맨몸 작업 새 운동 8개: 판정 기준 문서 "새 맨몸 운동 판정 기준"의 운동별 근거와 설계 6절에서 뽑았다.
  // "근육을 키운다는 연구" 문장은 노르딕 컬·카프 레이즈·인클라인 덤벨 프레스·프리처 컬에만 쓴다.
  // 인버티드 로우·사이드 플랭크·행잉 니 레이즈는 근육이 일하는 정도(근육 전기 신호)·허리 압박·원리 문장만, 글루트 브리지는 기준 문장만 쓴다.
  // 빠른 내림(descent)은 운동별 근거가 없어 공통 근거(COMMON_BY_CHECK)를 쓴다.
  invertedRow: {
    pullHeight: '가슴이 손 높이에 닿을 때까지 당기는 것이 기준이며, 연구에서 이렇게 당길 때 넓은 등 근육과 등 가운데 근육이 많이 일했습니다',
    bodyLine: '몸을 곧게 편 채 당기는 것이 기본 자세이며, 상체를 숙이고 당기는 운동보다 허리 아래쪽 압박이 낮았습니다',
  },
  inclineDumbbellPress: {
    // 근거 연구는 레일에 고정된 기계(스미스 머신)로 했다: 덤벨로 옮긴 것은 판단이라는 단서를 문장에 남긴다
    depth: '레일에 고정된 기계로 한 예비 연구에서 기운 벤치에서 가슴까지 내렸다가 끝까지 미는 훈련이 평평한 벤치보다 위쪽 가슴을 더 두껍게 키웠으며, 덤벨로도 같다고 보는 것은 판단입니다',
    lockout: '맨 위에서는 팔꿈치를 끝까지 펴는 것이 기준이며, 연구에서도 팔꿈치를 끝까지 폈습니다',
  },
  preacherCurl: {
    bottomExtension: '받침대에 위팔을 대고 팔이 펴진 쪽 절반 범위로만 한 팔이 굽혀진 쪽 절반만 한 팔보다 팔꿈치 가까운 쪽 이두가 더 커졌으므로, 아래에서 팔꿈치를 끝까지 펴는 것이 기준입니다',
  },
  hangingKneeRaise: {
    raiseHeight: '무릎을 엉덩이 높이까지 올리는 것이 기준이며, 무릎을 굽혀 올려도 다리를 편 채 올릴 때보다 허리 부담이 줄지 않았습니다',
    swing: '몸을 흔들어 반동으로 올리면 복근이 할 일을 반동이 대신하므로, 몸을 흔들지 않고 올리는 것이 기준입니다',
  },
  sidePlank: {
    hipLine: '어깨와 엉덩이와 발목을 일직선으로 유지하는 것이 기준이며, 이 자세에서 옆구리 바깥 근육과 엉덩이 옆 근육이 많이 일했습니다',
    holdTime: '허리 압박은 윗몸 일으키기보다 낮았고, 처음에는 무릎을 짚은 쉬운 단계로 시작하는 방법이 권장됩니다',
  },
  // 카프 레이즈는 판정 항목이 없다(근거 한 줄은 EVIDENCE_NO_CHECK)
  calfRaise: {},
  nordicCurl: {
    // 첫 항목이 1순위 근거(관련 항목 없는 결론): 허벅지 뒤쪽 전체가 아니라 무릎을 굽히는 근육 운동이라고 말한다
    lowerTime: '몸을 곧게 편 채 천천히 내려가는 훈련으로 무릎을 굽히는 근육이 커졌으며, 늘어난 것은 주로 허벅지 뒤 안쪽 근육이었습니다',
    hipBreak: '엉덩이를 뒤로 빼고 내려가면 지렛대가 짧아져 허벅지 뒤 근육이 덜 일하므로, 엉덩이를 굽히지 않고 몸을 곧게 편 채 천천히 내려가는 것이 기준입니다',
  },
  gluteBridge: {
    // 맨몸 글루트 브리지로 근육 크기를 잰 연구가 없어 기준 문장만 둔다
    lockout: '맨 위에서 어깨와 엉덩이와 무릎이 일직선이 되도록 엉덩이를 올리는 것이 기준입니다',
  },
};

/**
 * 판정 항목이 없는 운동의 근거 한 줄(관련 항목이 없는 결론에만 쓴다). 출처는 EVIDENCE_NO_CHECK_SOURCES.
 * 카프 레이즈는 발목 각도 튐을 재기 전까지 판정 항목이 없다.
 */
export const EVIDENCE_NO_CHECK: Partial<Record<ExerciseId, string>> = {
  calfRaise: '무릎을 편 채 서서 한 쪽이 무릎을 굽힌 자세보다 종아리 바깥 근육을 훨씬 더 키웠으므로, 무릎을 편 채 뒤꿈치를 끝까지 내렸다가 끝까지 드는 것이 기준입니다',
};
export const EVIDENCE_NO_CHECK_SOURCES: Partial<Record<ExerciseId, string>> = {
  calfRaise: 'Kinoshita 외 2023(선 자세 대 앉은 자세 기계 운동, 맨몸 부하는 모름)',
};

/**
 * 기본이 아닌 방식의 근거(운동 id → 방식). 출처는 EVIDENCE_BY_VARIANT_SOURCES.
 * - note: 그 방식에서 늘 먼저 말할 문장(근거 목록 맨 앞). 친업은 "쉽다고 어깨에 편한 것은 아니다"(설계 6절).
 * - checks: 같은 항목의 운동 근거를 덮는다(인클라인 푸시업의 깊이는 바닥 기준 문장 대신).
 */
export type VariantEvidence = { note?: string; checks?: Record<string, string> };
export const EVIDENCE_BY_VARIANT: Partial<Record<ExerciseId, Partial<Record<Variant, VariantEvidence>>>> = {
  pushup: {
    incline: { checks: { depth: '손을 높은 곳에 짚어도 바닥 푸시업과 같은 깊이까지 팔꿈치를 굽히는 것이 기준입니다' } },
  },
  pullup: {
    chinup: { note: '매달린 시작 자세에서 어깨가 바깥으로 크게 돌아 어깨 충돌 위험이 커질 수 있으므로, 친업이 쉽다고 어깨에 편한 것은 아닙니다' },
  },
};
/** 코치 말에는 쓰지 않는다. EVIDENCE_BY_VARIANT의 출처. */
export const EVIDENCE_BY_VARIANT_SOURCES: Partial<Record<ExerciseId, Partial<Record<Variant, string>>>> = {
  pushup: { incline: '기준 문장(인클라인 깊이 연구 없음): 판정 기준 문서가 바닥 푸시업 기준 숫자를 그대로 씀' },
  pullup: { chinup: 'Prinold·Bull 2016(3차원 분석, 언더그립 매달림에서 위팔이 어깨뼈 면에서 크게 벗어남)' },
};

/**
 * 기본이 아닌 도구로 할 때 바뀌는 근거(운동 id → 도구 → 항목 id). 없는 항목은 EVIDENCE_BY_CHECK를 쓴다.
 * 출처는 EVIDENCE_BY_CHECK_SOURCES의 같은 항목과 같다(도구 말만 바꾼 문장).
 * 바벨 루마니안 데드리프트 문장("바를 …")은 이미 LLM 학습·평가 데이터에 들어 있어 그대로 두고, 덤벨일 때만 도구 중립 문장으로 덮는다.
 */
export const EVIDENCE_BY_CHECK_EQUIPMENT: Partial<Record<ExerciseId, Partial<Record<Equipment, Record<string, string>>>>> = {
  romanianDeadlift: {
    dumbbell: {
      barDistance: '무게를 다리에 붙여 내리는 것이 기준입니다',
      descent: '연구에서는 무게를 천천히 통제하며 내리는 방식으로 훈련했습니다',
    },
  },
};

/** 코치 말에는 쓰지 않는다. EVIDENCE_BY_CHECK와 같은 키의 출처. */
export const EVIDENCE_BY_CHECK_SOURCES: Record<ExerciseId, Record<string, string>> = {
  squat: { depth: 'Schoenfeld & Grgic 2020, Krause Neto 2025', heel: 'Myer 2014', trunkTibia: 'Straub & Powers 2024' },
  pushup: {
    depth: '종합 보고서 3-2 ①(근육 크기 연구 공통 방식)',
    chestFloor: 'Kikuchi 2017',
    lockout: '종합 보고서 3-2 ②(여러 연구)',
    bodyLine: 'Intziegianni 2026',
    knees: 'van den Tillaar 2019',
  },
  dumbbellBench: {
    depth: 'Ogasawara 2012, Chaves 2020',
    bounce: 'Androulakis Korakakis 2023',
    descent: 'Androulakis Korakakis 2023',
  },
  pullup: { hangExtension: 'Wolf 2025, Havers 2025', topReach: 'Snarr 2017, Hayashi 2026', topElbow: 'dos Santos 2026' },
  negative: { descent: 'Vigouroux 2024', endExtension: 'Vigouroux 2024', startHeight: 'Vigouroux 2024', endDrop: 'Wilk 2021' },
  deadHang: { bentElbow: 'Exel 2026' },
  plank: { elbowUnder: 'Park 2016', hipShift: '기준 문장(근거 논문 없음): 판정 기준 문서의 자세 설명' },
  lunge: {
    shortStep: 'Escamilla 2025, Song 2023',
    backKnee: '종합 보고서 3-8 ①',
    depth: 'Escamilla 2025, Song 2023',
    torsoLean: 'Aygun-Polat 2025',
  },
  dumbbellFly: { elbowKeep: 'Solstad 2020', depth: 'Bergquist 2018', bounce: 'Solstad 2020, Bergquist 2018' },
  lateralRaise: { height: 'Larsen 2025', elbowBent: 'Larsen 2025, Coratella 2020', shrug: 'Coratella 2020(EVIDENCE.shrug)' },
  dumbbellCurl: {
    bottomExtension: 'Sato 2021, Pedrosa 2023',
    upperArmDrift: 'Attarieh 2025, Larsen 2026(뒤 절은 판정 기준 문서의 기본 자세)',
  },
  hammerCurl: { bottomExtension: 'Sato 2021, Pedrosa 2023(덤벨 컬 근거를 옮겨 씀)' },
  ropePushdown: { stretch: 'Wolf 2025', upperArmForward: 'Augustin 2025' },
  latPulldown: { topExtension: 'Wolf 2025', behindNeck: 'Padovan 2024' },
  tbarRow: { bottomExtension: 'Wolf 2025', torsoChange: 'Fenwick 2009' },
  romanianDeadlift: { kneeBend: 'Lee 2018', depth: 'Crawford 2025', barDistance: 'Crawford 2025', descent: 'Crawford 2025' },
  deadlift: { barDistance: 'Shoji 2025', hipsFirst: '기준 문장(근거 논문 없음): 판정 기준 문서의 자세 설명' },
  // 2026-12-11 추가 6개: 판정 기준 문서 "근거로 쓴 논문(모두 본문 확인)" 표의 논문만 건다. 논문이 없으면 그렇다고 적는다.
  shoulderPress: {
    depth: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명',
    lockout: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명',
    symmetry: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명',
  },
  overheadPress: {
    lockout: '기준 문장(근거 논문 없음): 판정 기준 문서의 자세 설명',
    kneeDip: '원리 문장(근거 논문 없음): 판정 기준 문서의 무릎 반동 설명',
  },
  overheadTricepsExtension: {
    stretch: 'Maeo 2023(케이블, 운동 안 하던 사람. 반대 결과 Stasinaki 2018)',
    upperArmDrift: '기준 문장(근거 논문 없음): 판정 기준 문서의 위팔 움직임 설명',
  },
  oneArmRow: {
    pullHeight: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명',
    torsoChange: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명',
  },
  bulgarianSplitSquat: {
    depth: 'Aygun-Polat 2025, Song 2023',
    shortStep: 'Escamilla 2025, Escamilla 2022(런지 값을 빌림)',
    backKnee: 'Aygun-Polat 2025',
    torsoLean: 'Aygun-Polat 2025',
  },
  hipThrust: {
    lockout: '목표 자세: 판정 기준 문서(임시 값). 근육 크기: Plotkin 2023',
    shinAngle: 'Escamilla 2025, Escamilla 2022(런지의 정강이 범위를 빌림)',
  },
  // 맨몸 작업 새 운동: 판정 기준 문서 "근거로 쓴 논문(모두 본문 확인)" 표에서
  invertedRow: {
    pullHeight: 'Snarr·Esco 2013(가슴이 손 높이까지 당김, 근육 전기 신호. 근육 크기 연구 없음)',
    bodyLine: '기본 자세: 판정 기준 문서(임시 값). 허리 압박: Fenwick 2009',
  },
  inclineDumbbellPress: {
    depth: 'Chaves 2020(스미스 머신 인클라인, 운동 안 하던 사람, 덤벨로 옮긴 것은 판단)',
    lockout: 'Chaves 2020(끝까지 폄)',
  },
  preacherCurl: { bottomExtension: 'Pedrosa 2023, Zabaleta-Korta 2023(본문 일부)' },
  hangingKneeRaise: {
    raiseHeight: '높이: 판정 기준 문서(임시 값). 허리 부담: McGill 1998',
    swing: '원리 문장(근거 논문 없음): 판정 기준 문서의 몸 흔들림 설명',
  },
  sidePlank: {
    hipLine: 'Youdas 외 2014(근육 전기 신호, 일직선은 눈으로 판정)',
    holdTime: 'McGill 1998(허리 압박, 무릎 짚은 사이드 플랭크 권고)',
  },
  calfRaise: {},
  nordicCurl: {
    lowerTime: 'Maeo 외 2024(무릎 굽힘근 부피, 안쪽 근육 위주)',
    hipBreak: '원리 문장: 판정 기준 문서의 엉덩이 꺾임 설명(숫자를 준 논문 없음)',
  },
  gluteBridge: { lockout: '목표 자세: 판정 기준 문서(임시 값). 근육 크기 연구 없음' },
};

/**
 * 운동 표에 없는 공통 항목의 근거(종합 보고서 1절 "모든 운동에 공통인 결론"). 숫자 없는 문장.
 * 출처: descent·lowering = Wilk 2021, Lacerda 2021 / torsoSwing = Augustin 2025 / heldSec = 앱 사실(버틴 시간을 더하는 방식).
 */
const COMMON_BY_CHECK: Record<string, string> = {
  descent: '연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다',
  lowering: '연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다',
  torsoSwing: '반동은 근육 성장을 크게 해치지 않았지만, 엄격하게 드는 것을 기본으로 합니다',
  // C3: 버틴 시간 결론에 근거가 없던 것을 앱 사실로 채운다(A14: 세트 합이라는 것을 알려 준다)
  heldSec: '버틴 시간 합은 모든 세트에서 버틴 시간을 더한 값입니다',
};

/** 촬영 권고의 근거(C3): 연구 문장 대신 앱 사실 한 줄. 촬영 권고와 이어지지 않는 연구 문장을 억지로 잇지 않게 한다. */
export const CAMERA_FACT = '몸 전체가 화면에 보여야 자세를 판정할 수 있습니다';
/**
 * 피로 결론의 근거(A12): 결론("쉬고, 자세가 무너지지 않는 선에서 횟수를 채우라")과 반대 방향인 "실패 가까이까지 하면 근육이 큰다" 대신,
 * 반복 속도 저하가 무엇을 잰 값인지 알려 주는 앱 사실(엔진 fatigue: 세트 마지막 반복 3개와 처음 반복 2개의 올라오는 시간 비).
 */
export const FATIGUE_FACT = '반복 속도 저하는 세트 마지막 반복이 처음 반복보다 올라오는 데 몇 배 걸렸는지를 잰 값입니다';

/** kind 공통 근거(늘 붙는 것). 모두 좋아짐의 "실패 가까이"는 조건부라 여기 없다(evidenceFor의 opts.failure). */
const KIND_COMMON: Partial<Record<ConclusionKind, string[]>> = {
  fatigue: [FATIGUE_FACT],
};

/** evidenceFor 선택: failure = 모두 좋아짐에 "실패 가까이" 근거를 붙일지(무게를 드는 반복 운동이고 안전 안내가 막지 않을 때만, C1·A7). */
export type EvidenceOpts = { failure?: boolean };

const MAX_CHECK_EVIDENCE = 2;

/**
 * 결론 근거: 결론에 관련된 항목(checkIds 순서)의 근거 최대 2문장 + kind 공통 근거.
 * - 관련 항목이 있는데 근거가 없으면 다른 항목 근거를 가져오지 않고 kind 공통 근거만 쓴다(없으면 빈 목록).
 * - 촬영 권고(camera)는 연구 문장 대신 앱 사실 한 줄(CAMERA_FACT)만 쓴다(C3).
 * - 관련 항목이 없는 결론(keepGoing·걸린 항목 없는 first)만 그 운동의 1순위 근거(표의 첫 항목)를 쓴다.
 * - 모두 좋아짐은 opts.failure일 때만 "실패 가까이" 근거를 더한다(맨몸·버티기·안전 안내 운동에는 붙이지 않는다, C1·A7).
 * - equipment를 주면 그 도구의 문장(EVIDENCE_BY_CHECK_EQUIPMENT)이 같은 항목을 덮는다(순서는 그대로).
 * - 기본이 아닌 방식(variant)이면 그 방식의 문장(EVIDENCE_BY_VARIANT)이 같은 항목을 덮고, note가 있으면 맨 앞에 둔다.
 */
export function evidenceFor(
  kind: ConclusionKind, exercise: ExerciseId, checkIds: string[], equipment?: Equipment, variant?: Variant, opts: EvidenceOpts = {},
): string[] {
  if (kind === 'camera') return [CAMERA_FACT];
  const base = EVIDENCE_BY_CHECK[exercise] ?? {};
  const byTool = equipment ? EVIDENCE_BY_CHECK_EQUIPMENT[exercise]?.[equipment] : undefined;
  const nd = nonDefaultVariant(exercise, variant, equipment);
  const byVariant = nd ? EVIDENCE_BY_VARIANT[exercise]?.[nd] : undefined;
  const table = { ...base, ...byTool, ...byVariant?.checks };
  const byCheck: string[] = [];
  for (const id of checkIds) {
    const s = table[id] ?? COMMON_BY_CHECK[id];
    if (s && !byCheck.includes(s)) byCheck.push(s);
    if (byCheck.length >= MAX_CHECK_EVIDENCE) break;
  }
  if (checkIds.length === 0) {
    const primary = Object.values(table)[0] ?? EVIDENCE_NO_CHECK[exercise];
    if (primary) byCheck.push(primary);
  }
  const out = byVariant?.note ? [byVariant.note, ...byCheck] : [...byCheck];
  for (const s of KIND_COMMON[kind] ?? []) if (!out.includes(s)) out.push(s);
  if (kind === 'allBetter' && opts.failure && !out.includes(EVIDENCE.failure)) out.push(EVIDENCE.failure);
  return out;
}

/**
 * 그 운동에서 evidenceFor가 낼 수 있는 모든 문장(중복 없이). 지난 학습 줄을 다시 확인할 때 쓴다.
 * - equipment·variant를 주면 그 도구·방식에서 나올 수 있는 문장만, 안 주면 모든 도구·방식의 문장을 합친다.
 */
export function evidenceSentences(exercise: ExerciseId, equipment?: Equipment, variant?: Variant): string[] {
  const base = EVIDENCE_BY_CHECK[exercise] ?? {};
  const tools = EVIDENCE_BY_CHECK_EQUIPMENT[exercise] ?? {};
  const variants = EVIDENCE_BY_VARIANT[exercise] ?? {};
  const out = new Set<string>();
  if (equipment === undefined && variant === undefined) {
    for (const s of Object.values(base)) out.add(s);
    for (const t of Object.values(tools)) for (const s of Object.values(t ?? {})) out.add(s);
    for (const v of Object.values(variants)) {
      if (v?.note) out.add(v.note);
      for (const s of Object.values(v?.checks ?? {})) out.add(s);
    }
  } else {
    const byTool = equipment ? tools[equipment] : undefined;
    const nd = nonDefaultVariant(exercise, variant, equipment);
    const byVariant = nd ? variants[nd] : undefined;
    for (const s of Object.values({ ...base, ...byTool, ...byVariant?.checks })) out.add(s);
    if (byVariant?.note) out.add(byVariant.note);
  }
  for (const s of Object.values(COMMON_BY_CHECK)) out.add(s);
  for (const list of Object.values(KIND_COMMON)) for (const s of list ?? []) out.add(s);
  out.add(CAMERA_FACT);
  out.add(EVIDENCE.failure);
  const noCheck = EVIDENCE_NO_CHECK[exercise];
  if (noCheck) out.add(noCheck);
  return [...out];
}

/** evidenceFor가 그 결론에 늘 붙이는 고정 근거 문장(피로의 앱 사실, 촬영 권고의 앱 사실). 없으면 빈 목록. 모두 좋아짐의 "실패 가까이"는 조건부라 넣지 않는다. */
export function kindCommonEvidence(kind: ConclusionKind): string[] {
  if (kind === 'camera') return [CAMERA_FACT];
  return [...(KIND_COMMON[kind] ?? [])];
}
