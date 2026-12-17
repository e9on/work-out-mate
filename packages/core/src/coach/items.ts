import type { ExerciseId } from '../exercises/definitions';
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

export const ITEM_ACTIONS: Record<string, ItemWords> = {
  // 스쿼트
  'squat.depth': { action: '더 깊이 앉', terms: ['깊이', '앉'] },
  'squat.heel': { action: '뒤꿈치를 바닥에 붙이', terms: ['뒤꿈치'] },
  'squat.descent': { action: '더 천천히 내려가', terms: ['천천히'] },
  // 푸시업
  'pushup.depth': { action: '가슴을 더 깊이 내리', terms: ['깊이', '내리'] },
  'pushup.chestFloor': { action: '가슴을 바닥 가까이까지 내리', terms: ['바닥 가까이', '가슴'] },
  'pushup.bodyLine': { action: '머리부터 발끝까지 몸을 곧게 유지하', terms: ['곧게', '일직선'] },
  'pushup.descent': { action: '더 천천히 내려가', terms: ['천천히'] },
  // 벤치·인클라인·숄더 프레스·오버헤드 프레스의 덜 폄(위에서 팔)
  lockout: { action: '맨 위에서 팔꿈치를 끝까지 펴', terms: ['끝까지 펴'] },
  'pushup.lockout': { action: '위에서 팔을 끝까지 펴', terms: ['끝까지 펴'] },
  // 내리는 운동 공통
  depth: { action: '더 깊이 내리', terms: ['깊이', '내리'] },
  descent: { action: '더 천천히 내리', terms: ['천천히'] },
  'dumbbellBench.bounce': { action: '맨 아래에서 튕기지 않고 밀어 올리', terms: ['튕기'] },
  'dumbbellFly.bounce': { action: '맨 아래에서 튕기지 않고 팔을 모으', terms: ['튕기'] },
  'dumbbellFly.elbowKeep': { action: '팔꿈치 각도를 고정하', terms: ['팔꿈치 각도'] },
  symmetry: { action: '두 팔을 같은 높이로 맞추', terms: ['같은 높이', '좌우'] },
  // 턱걸이·네거티브·매달리기
  'pullup.hangExtension': { action: '매달린 자세에서 팔을 끝까지 펴', terms: ['끝까지 펴'] },
  'pullup.topReach': { action: '턱이 봉 위로 올라올 때까지 당기', terms: ['당기', '봉 위'] },
  'pullup.topElbow': { action: '꼭대기에서 팔꿈치를 더 굽히', terms: ['굽히'] },
  'pullup.lowering': { action: '천천히 내려오', terms: ['천천히'] },
  'negative.descent': { action: '더 천천히 내려오', terms: ['천천히'] },
  'negative.endExtension': { action: '팔이 다 펴질 때까지 내려오', terms: ['다 펴', '펴질'] },
  'negative.startHeight': { action: '턱이 봉 위에 있는 높이에서 시작하', terms: ['봉 위', '시작'] },
  'negative.endDrop': { action: '끝까지 같은 속도로 내려오', terms: ['같은 속도'] },
  'deadHang.bentElbow': { action: '팔을 편 채 매달리', terms: ['팔을 편', '편 채'] },
  'deadHang.sway': { action: '몸이 흔들리지 않게 하', terms: ['흔들'] },
  // 플랭크·사이드 플랭크·인버티드 로우
  'plank.hipShift': { action: '엉덩이 높이를 그대로 유지하', terms: ['엉덩이 높이'] },
  'plank.elbowUnder': { action: '팔꿈치를 어깨 바로 아래에 두', terms: ['어깨 바로 아래', '어깨 아래'] },
  'sidePlank.hipLine': { action: '엉덩이 높이를 그대로 유지하', terms: ['엉덩이 높이'] },
  'invertedRow.bodyLine': { action: '엉덩이 높이를 그대로 유지하', terms: ['엉덩이 높이'] },
  'invertedRow.pullHeight': { action: '가슴이 손 높이에 올 때까지 당기', terms: ['당기', '손 높이'] },
  // 런지·불가리안 스플릿 스쿼트
  'lunge.depth': { action: '더 깊이 내려가', terms: ['깊이'] },
  'lunge.shortStep': { action: '보폭을 더 넓히', terms: ['보폭'] },
  'lunge.backKnee': { action: '뒷무릎을 바닥 가까이까지 내리', terms: ['뒷무릎'] },
  'bulgarianSplitSquat.depth': { action: '더 깊이 내려가', terms: ['깊이'] },
  'bulgarianSplitSquat.shortStep': { action: '보폭을 더 넓히', terms: ['보폭'] },
  'bulgarianSplitSquat.backKnee': { action: '뒷무릎을 바닥 가까이까지 내리', terms: ['뒷무릎'] },
  // 레터럴 레이즈
  'lateralRaise.height': { action: '팔을 어깨 높이까지 올리', terms: ['어깨 높이'] },
  'lateralRaise.elbowBent': { action: '팔꿈치를 편 채 들어 올리', terms: ['팔꿈치를 편'] },
  'lateralRaise.shrug': { action: '어깨를 으쓱하지 않고 들어 올리', terms: ['으쓱'] },
  // 컬·프리처 컬·티바로우
  bottomExtension: { action: '아래에서 팔꿈치를 끝까지 펴', terms: ['끝까지 펴'] },
  'tbarRow.bottomExtension': { action: '아래에서 팔을 끝까지 펴', terms: ['끝까지 펴'] },
  topFlexion: { action: '위에서 팔꿈치를 더 굽히', terms: ['굽히'] },
  upperArmDrift: { action: '위팔을 고정하', terms: ['위팔'] },
  'overheadTricepsExtension.upperArmDrift': { action: '위팔을 머리 옆에 고정하', terms: ['위팔'] },
  torsoSwing: { action: '몸통 반동 없이 들어 올리', terms: ['반동'] },
  'ropePushdown.torsoSwing': { action: '몸통 반동 없이 누르', terms: ['반동'] },
  'latPulldown.torsoSwing': { action: '몸통 반동 없이 당기', terms: ['반동'] },
  // 푸시다운·오버헤드 트라이셉스·랫풀다운
  stretch: { action: '팔꿈치를 더 깊이 굽히', terms: ['굽히'] },
  'ropePushdown.upperArmForward': { action: '위팔을 몸통 옆에 붙이', terms: ['위팔'] },
  'latPulldown.topExtension': { action: '위에서 팔꿈치를 끝까지 펴', terms: ['끝까지 펴'] },
  'latPulldown.behindNeck': { action: '바를 가슴 쪽으로 당기', terms: ['가슴 쪽'] },
  // 로우
  pullHeight: { action: '몸 쪽으로 끝까지 당기', terms: ['당기'] },
  'tbarRow.torsoChange': { action: '몸통 각도를 고정하', terms: ['몸통 각도'] },
  'oneArmRow.torsoChange': { action: '몸통을 그대로 두고 당기', terms: ['몸통'] },
  // 루마니안 데드리프트·데드리프트(바벨·덤벨 모두 '무게를'로 쓴다)
  'romanianDeadlift.kneeBend': { action: '무릎을 살짝만 굽힌 채 고정하', terms: ['무릎'] },
  'romanianDeadlift.depth': { action: '무릎 아래까지 내리', terms: ['무릎 아래'] },
  barDistance: { action: '무게를 다리에 붙여 움직이', terms: ['다리에 붙'] },
  'romanianDeadlift.lockout': { action: '맨 위에서 엉덩이를 끝까지 펴', terms: ['끝까지 펴'] },
  'deadlift.lockout': { action: '맨 위에서 엉덩이를 끝까지 펴', terms: ['끝까지 펴'] },
  'deadlift.hipsFirst': { action: '엉덩이와 어깨를 함께 올리', terms: ['함께 올리'] },
  // 오버헤드 프레스
  'overheadPress.kneeDip': { action: '무릎을 편 채 밀어 올리', terms: ['무릎'] },
  // 힙 쓰러스트·글루트 브리지
  'hipThrust.lockout': { action: '엉덩이를 끝까지 올리', terms: ['끝까지 올리', '엉덩이'] },
  'hipThrust.shinAngle': { action: '맨 위에서 정강이가 곧게 서도록 발 위치를 잡', terms: ['정강이', '발 위치'] },
  'gluteBridge.lockout': { action: '엉덩이를 끝까지 올리', terms: ['끝까지 올리', '엉덩이'] },
  // 행잉 니 레이즈·노르딕 컬
  'hangingKneeRaise.raiseHeight': { action: '무릎을 엉덩이 높이까지 올리', terms: ['엉덩이 높이'] },
  'hangingKneeRaise.swing': { action: '몸이 흔들리지 않게 하', terms: ['흔들'] },
  'nordicCurl.hipBreak': { action: '엉덩이를 굽히지 않고 몸을 곧게 편 채 내려가', terms: ['곧게'] },
};

/**
 * 코치 입력에서만 쓰는 항목 이름(운동 설정·자세 분석 화면의 이름은 그대로). 잘못을 가리키지 않아 거꾸로 읽히는 이름을 바꾼다
 * (Fable 규칙 검토 B1·B2·B4·B6, 평가 세트 검사 1-5의 7). 수정 1회차: 조사가 붙은 절("뒷무릎이 높음")은 "{이름} 반복이"로 읽기 어려워 명사구로 바꿨다. 키는 `${운동 id}.${항목 id}`를 먼저, 없으면 설정 이름(label)을 쓴다.
 */
export const COACH_NAMES: Record<string, string> = {
  // 스쿼트 빠른 내림은 세트 평균 내려가는 시간이라 값(초)과 이름을 맞춘다
  'squat.descent': '평균 내려가는 시간',
  'hipThrust.lockout': '엉덩이 덜 올림',
  'romanianDeadlift.lockout': '위에서 엉덩이 덜 폄',
  'deadlift.lockout': '위에서 엉덩이 덜 폄',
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

/** 코치 입력의 항목 이름(기록 칸 이름과 좋아진·나빠진 점 문장에 쓴다). */
export function coachName(exercise: ExerciseId | string, c: Pick<SummaryCheck, 'id' | 'label'>): string {
  return COACH_NAMES[`${exercise}.${c.id}`] ?? COACH_NAMES[c.label] ?? c.label;
}

/** 항목의 할 일 구절과 핵심어. 표에 없으면 null(모든 운동 설정의 judge·guide 항목이 표에 있는지 시험이 확인한다). */
export function itemWords(exercise: ExerciseId | string, id: string): ItemWords | null {
  return ITEM_ACTIONS[`${exercise}.${id}`] ?? ITEM_ACTIONS[id] ?? null;
}
