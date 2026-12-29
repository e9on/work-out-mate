import type { ExerciseId } from '../exercises/definitions';
import { CATALOG, type ExerciseEntry } from '../exercises/catalog';
import type { SummaryCheck } from './types';

/**
 * 코치 결론에 쓰는 항목별 말(2026-12-16 T2, Fable 규칙 검토 B1·B3·B5·B6과 2절 표).
 *
 * - action(할 일 구절): 결론 "다음 운동은 {action}는 데 집중하시길 바랍니다"에 끼운다.
 *   '-는'이 바로 붙는 동사 줄기여야 한다(받침 ㄹ로 끝나면 "들는"처럼 틀리므로 쓰지 않는다. 시험이 막는다).
 *   '-아/어' 꼴("먼저 X 보시길")은 쓰지 않는다. 모든 결론 틀이 "{action}는 데 …"만 쓰므로 줄기 끝 모음을 가리지 않는다.
 * - terms(핵심어): 답에 이 말이 하나라도 있으면 결론을 전한 것으로 본다(mustTerms). 적어도 하나는 action 안에 있어야 한다
 *   (대체 문단이 자기 검사를 통과해야 하므로).
 * - 키는 `${운동 id}.${항목 id}`를 먼저, 없으면 항목 id를 쓴다(같은 id라도 운동마다 할 일이 다르다).
 * - 다른 운동 말(vocab.ts)은 그 운동 자기 말만 쓴다('앉'은 스쿼트, '보폭'·'뒷무릎'은 런지·불가리안).
 */
export type ItemWords = { action: string; terms: string[] };

const ENTRIES: readonly ExerciseEntry[] = CATALOG;

/** 항목만 쓰는 공통 키(운동마다 다른 말은 운동 파일의 coach.itemActions에 있다). */
const COMMON_ITEM_ACTIONS: Record<string, ItemWords> = {
  // 벤치·인클라인·숄더 프레스·오버헤드 프레스의 덜 폄(위에서 팔)
  lockout: { action: '맨 위에서 팔꿈치를 끝까지 펴', terms: ['끝까지 펴'] },
  // 내리는 운동 공통
  depth: { action: '더 깊이 내리', terms: ['깊이', '내리'] },
  descent: { action: '더 천천히 내리', terms: ['천천히'] },
  symmetry: { action: '두 팔을 같은 높이로 맞추', terms: ['같은 높이', '좌우'] },
  bottomExtension: { action: '아래에서 팔꿈치를 끝까지 펴', terms: ['끝까지 펴'] },
  topFlexion: { action: '위에서 팔꿈치를 더 굽히', terms: ['굽히'] },
  upperArmDrift: { action: '위팔을 고정하', terms: ['위팔'] },
  torsoSwing: { action: '몸통 반동 없이 들어 올리', terms: ['반동'] },
  stretch: { action: '팔꿈치를 더 깊이 굽히', terms: ['굽히'] },
  pullHeight: { action: '몸 쪽으로 끝까지 당기', terms: ['당기'] },
  // 루마니안 데드리프트·데드리프트(바벨·덤벨 모두 '무게를'로 쓴다)
  barDistance: { action: '바를 다리에 붙여 움직이', terms: ['다리에 붙'] },
};

/** 키는 '<운동 id>.<항목 id>'(운동 파일의 coach.itemActions)와 항목 id(위 공통 키) 두 가지다. */
// 맨 위 운동 키 순서는 순서 A다. 순회하는 곳은 없다.
export const ITEM_ACTIONS: Record<string, ItemWords> = {
  ...COMMON_ITEM_ACTIONS,
  ...Object.fromEntries(ENTRIES.flatMap((e) => Object.entries(e.coach.itemActions ?? {}).map(([id, w]) => [`${e.id}.${id}`, { action: w.action, terms: [...w.terms] }]))),
};

/** 설정 이름(label) 키(운동 소속이 없다). 운동마다 다른 이름은 운동 파일의 coach.itemNames에 있다. */
const LABEL_COACH_NAMES: Record<string, string> = {
  '가슴과 바닥 거리': '가슴 덜 내림',
  '몸 일직선': '몸 일직선 무너짐',
  '바닥에서 덜 폄': '매달린 자세에서 덜 폄',
  '꼭대기 팔꿈치': '꼭대기 팔꿈치 덜 굽힘',
  '바닥 튕김': '아래에서 튕김',
  '좌우 차이': '좌우 높이 차이',
  '마지막에 툭': '마지막 툭 떨어짐',
  '팔꿈치 위치': '팔꿈치 위치 벗어남',
  '엉덩이 처짐·들림': '엉덩이 높이 흐트러짐',
  '뒷무릎 높이': '뒷무릎 덜 내림',
  '팔꿈치 각 변화': '팔꿈치 각도 바뀜',
  '몸통 각 변화': '몸통 각도 바뀜',
  '정강이 기울기': '정강이 기울어짐',
  '바가 몸에서 멂': '바 멀어짐',
  '덤벨이 몸에서 멂': '덤벨 멀어짐',
};

/**
 * 코치 입력에서만 쓰는 항목 이름(운동 설정·자세 분석 화면의 이름은 그대로). 잘못을 가리키지 않아 거꾸로 읽히는 이름을 바꾼다
 * (Fable 규칙 검토 B1·B2·B4·B6, 평가 세트 검사 1-5의 7). 수정 1회차: 조사가 붙은 절("뒷무릎이 높음")은 "{이름} 반복이"로 읽기 어려워 명사구로 바꿨다. 키는 `${운동 id}.${항목 id}`를 먼저, 없으면 설정 이름(label)을 쓴다.
 */
// 맨 위 운동 키 순서는 순서 A다. 순회하는 곳은 없다.
export const COACH_NAMES: Record<string, string> = {
  ...Object.fromEntries(ENTRIES.flatMap((e) => Object.entries(e.coach.itemNames ?? {}).map(([id, name]) => [`${e.id}.${id}`, name]))),
  ...LABEL_COACH_NAMES,
};

/** 코치 입력의 항목 이름(기록 칸 이름과 좋아진·나빠진 점 문장에 쓴다). */
export function coachName(exercise: ExerciseId | string, c: Pick<SummaryCheck, 'id' | 'label'>): string {
  return COACH_NAMES[`${exercise}.${c.id}`] ?? COACH_NAMES[c.label] ?? c.label;
}

/** 항목의 할 일 구절과 핵심어. 표에 없으면 null(모든 운동 설정의 judge·guide 항목이 표에 있는지 시험이 확인한다). */
export function itemWords(exercise: ExerciseId | string, id: string): ItemWords | null {
  return ITEM_ACTIONS[`${exercise}.${id}`] ?? ITEM_ACTIONS[id] ?? null;
}

/**
 * 반복 운동 문장의 주어(2026-12-29 사람 말로 다듬기). "{주어}가 14회에서 1회로 줄었습니다", "{주어}가 오늘 39회 중 15회 나왔습니다"처럼 쓴다.
 * 대부분 "~한 횟수"이고, 동작 자체를 세는 항목은 "팔꿈치 각도 변화", "내려갔을 때 반동 사용"처럼 쓴다.
 * 버티기 운동(세트 단위)과 세트 평균 항목은 쓰지 않는다(coachName 그대로). 키는 `${운동 id}.${항목 id}`.
 */
const SUBJECTS: Record<string, Record<string, string>> = {
  squat: { depth: '충분히 앉지 못한 횟수', heel: '뒤꿈치가 들린 횟수' },
  pushup: {
    depth: '충분히 내려가지 못한 횟수', chestFloor: '가슴이 바닥 가까이 내려가지 못한 횟수', lockout: '위에서 팔을 끝까지 펴지 못한 횟수',
    bodyLine: '몸이 일직선을 벗어난 횟수', descent: '너무 빨리 내려간 횟수',
  },
  dumbbellBench: {
    depth: '덤벨을 충분히 내리지 못한 횟수', bounce: '내려갔을 때 반동 사용', descent: '너무 빨리 내린 횟수',
    lockout: '위에서 팔을 끝까지 펴지 못한 횟수', symmetry: '좌우 높이 차이',
  },
  pullup: {
    hangExtension: '매달린 자세에서 팔을 끝까지 펴지 못한 횟수', topReach: '위에서 끝까지 당기지 못한 횟수',
    topElbow: '위에서 팔꿈치를 충분히 굽히지 못한 횟수', lowering: '내려올 때 툭 떨어진 횟수', symmetry: '좌우 높이 차이',
  },
  negative: {
    descent: '너무 빨리 내려온 횟수', endExtension: '끝까지 내려오지 않은 횟수', startHeight: '충분히 높은 곳에서 시작하지 못한 횟수',
    endDrop: '마지막에 툭 떨어진 횟수',
  },
  lunge: { depth: '충분히 내려가지 못한 횟수', shortStep: '보폭이 짧았던 횟수', backKnee: '뒷무릎을 충분히 내리지 못한 횟수' },
  dumbbellFly: { depth: '덤벨을 충분히 내리지 못한 횟수', elbowKeep: '팔꿈치 각도 변화', bounce: '내려갔을 때 반동 사용', symmetry: '좌우 높이 차이' },
  lateralRaise: { height: '끝까지 올리지 못한 횟수', elbowBent: '팔꿈치를 굽혀 든 횟수', shrug: '어깨를 으쓱한 횟수', symmetry: '좌우 높이 차이' },
  dumbbellCurl: {
    bottomExtension: '아래에서 팔을 끝까지 펴지 못한 횟수', topFlexion: '위에서 팔꿈치를 충분히 굽히지 못한 횟수',
    upperArmDrift: '위팔이 움직인 횟수', torsoSwing: '몸통 반동 사용', descent: '너무 빨리 내린 횟수',
  },
  hammerCurl: {
    bottomExtension: '아래에서 팔을 끝까지 펴지 못한 횟수', topFlexion: '위에서 팔꿈치를 충분히 굽히지 못한 횟수',
    upperArmDrift: '위팔이 움직인 횟수', torsoSwing: '몸통 반동 사용', descent: '너무 빨리 내린 횟수',
  },
  ropePushdown: { stretch: '위에서 팔꿈치를 충분히 굽히지 못한 횟수', upperArmForward: '위팔이 앞으로 나온 횟수', torsoSwing: '몸통 반동 사용' },
  latPulldown: { topExtension: '위에서 팔을 끝까지 펴지 못한 횟수', behindNeck: '목 뒤로 당긴 횟수', torsoSwing: '몸통 반동 사용' },
  tbarRow: { bottomExtension: '아래에서 팔을 끝까지 펴지 못한 횟수', pullHeight: '끝까지 당기지 못한 횟수', torsoChange: '몸통 각도 변화' },
  romanianDeadlift: {
    kneeBend: '무릎을 많이 굽힌 횟수', depth: '충분히 내리지 못한 횟수', barDistance: '바가 다리에서 떨어진 횟수',
    descent: '너무 빨리 내린 횟수', lockout: '위에서 엉덩이를 끝까지 펴지 못한 횟수',
  },
  deadlift: { hipsFirst: '엉덩이가 먼저 솟은 횟수', barDistance: '바가 다리에서 떨어진 횟수', lockout: '위에서 엉덩이를 끝까지 펴지 못한 횟수' },
  shoulderPress: { depth: '충분히 내리지 못한 횟수', lockout: '위에서 팔을 끝까지 펴지 못한 횟수', symmetry: '좌우 높이 차이' },
  overheadPress: { lockout: '위에서 팔을 끝까지 펴지 못한 횟수', kneeDip: '무릎 반동 사용', descent: '너무 빨리 내린 횟수' },
  overheadTricepsExtension: { stretch: '팔꿈치를 충분히 굽히지 못한 횟수', upperArmDrift: '위팔이 움직인 횟수' },
  oneArmRow: { pullHeight: '끝까지 당기지 못한 횟수', torsoChange: '몸통이 들리거나 돌아간 횟수' },
  bulgarianSplitSquat: { depth: '충분히 내려가지 못한 횟수', shortStep: '보폭이 짧았던 횟수', backKnee: '뒷무릎을 충분히 내리지 못한 횟수' },
  hipThrust: { lockout: '엉덩이를 끝까지 올리지 못한 횟수', shinAngle: '정강이가 기울어진 횟수' },
  invertedRow: { pullHeight: '끝까지 당기지 못한 횟수', bodyLine: '엉덩이 높이가 흐트러진 횟수' },
  inclineDumbbellPress: { depth: '덤벨을 충분히 내리지 못한 횟수', descent: '너무 빨리 내린 횟수', lockout: '위에서 팔을 끝까지 펴지 못한 횟수' },
  preacherCurl: { bottomExtension: '아래에서 팔을 끝까지 펴지 못한 횟수' },
  hangingKneeRaise: { raiseHeight: '무릎을 충분히 올리지 못한 횟수', swing: '몸이 흔들린 횟수' },
  nordicCurl: { hipBreak: '엉덩이가 꺾인 횟수' },
  gluteBridge: { lockout: '엉덩이를 끝까지 올리지 못한 횟수' },
  oneArmLatPulldown: { topExtension: '위에서 팔을 끝까지 펴지 못한 횟수', torsoSwing: '몸통 반동 사용' },
};

/** 반복 운동 문장의 주어. 표에 없으면 "{코치 이름} 반복"(시험용 설정 등). */
export function coachSubject(exercise: ExerciseId | string, c: Pick<SummaryCheck, 'id' | 'label'>): string {
  // 덤벨로 하면 설정 이름이 '덤벨이 몸에서 멂'이다
  if (c.id === 'barDistance' && c.label.includes('덤벨')) return '덤벨이 다리에서 떨어진 횟수';
  return SUBJECTS[exercise]?.[c.id] ?? `${coachName(exercise, c)} 반복`;
}

/** 버티기 운동(세트 단위) 문장의 주어. "{주어}가 지난번 1세트에서 오늘 0세트로 줄었습니다"처럼 쓴다. */
const HOLD_SUBJECTS: Record<string, Record<string, string>> = {
  plank: { hipShift: '엉덩이 높이가 흐트러진 세트', elbowUnder: '팔꿈치가 어깨 아래를 벗어난 세트' },
  sidePlank: { hipLine: '엉덩이 높이가 흐트러진 세트' },
  deadHang: { bentElbow: '팔을 굽힌 세트', sway: '몸이 흔들린 세트' },
};

/** 버티기 운동 문장의 주어. 표에 없으면 "{코치 이름}이 나온 세트". */
export function coachHoldSubject(exercise: ExerciseId | string, c: Pick<SummaryCheck, 'id' | 'label'>): string {
  const own = HOLD_SUBJECTS[exercise]?.[c.id];
  if (own) return own;
  const name = coachName(exercise, c);
  const c2 = name.charCodeAt(name.length - 1);
  const fin = c2 >= 0xac00 && c2 <= 0xd7a3 && (c2 - 0xac00) % 28 !== 0;
  return `${name}${fin ? '이' : '가'} 나온 세트`;
}
