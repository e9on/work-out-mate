import type { ExerciseId } from '../exercises/definitions';
import type { ConclusionKind } from './types';

// 원본: ml/llm_coach/cases.py 의 EV (글자 그대로). 출처는 EVIDENCE_SOURCES에 따로 둔다. 키는 ExerciseId에 없는 운동(curl, rdl, plank, lateral)도 평가·학습 데이터용으로 둔다.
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
  pullup_bottom: "바닥에서 팔을 다 펴 근육이 늘어난 자세를 지나는 것이 근성장에 가장 일관된 요인입니다",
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

type EvidenceKey = keyof typeof EVIDENCE;

// Task 2에서 항목별 근거 표(evidenceFor(kind, exercise, checkIds))로 바뀐다. 지금은 새 kind 이름에 맞춘 최소 표다.
const SQUAT_BY_KIND: Record<ConclusionKind, EvidenceKey> = {
  weightUpWorse: 'squat_depth',
  weightUpOk: 'squat_depth',
  weightDownBetter: 'squat_depth',
  judgeWorse: 'squat_depth',
  keepGoing: 'squat_depth',
  first: 'squat_parallel',
  camera: 'squat_parallel',
  guideWorse: 'tempo',
  fatigue: 'failure',
  allBetter: 'failure',
};

/** 결론에 맞는 근거 문장 1~2개. */
export function evidenceFor(kind: ConclusionKind, exercise: ExerciseId): string[] {
  switch (exercise) {
    case 'squat':
      return [EVIDENCE[SQUAT_BY_KIND[kind]]];
    case 'pushup':
      return kind === 'fatigue'
        ? [EVIDENCE.pushup_depth, EVIDENCE.failure]
        : [EVIDENCE.pushup_depth];
    case 'pullup':
      return [EVIDENCE.pullup_bottom];
    case 'negative':
      return [EVIDENCE.negative];
    default:
      return [EVIDENCE.failure];
  }
}
