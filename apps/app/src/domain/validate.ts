import { EXERCISES, type ExerciseId, type Routine } from '@wom/core';

export const EXERCISE_NAMES: Record<ExerciseId, string> = {
  squat: '스쿼트',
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
};

export const EXERCISE_IDS: ExerciseId[] = ['squat', 'pushup', 'dumbbellBench', 'pullup', 'negative', 'deadHang'];

/**
 * 새로 들어온 11개 운동. 이름·음성 문구·판정 설정은 갖췄지만 선택 목록(EXERCISE_IDS)에는 아직 넣지 않는다.
 * 화면 작업이 끝나면 이 목록을 선택 목록에 합친다.
 */
export const PENDING_EXERCISE_IDS: ExerciseId[] = [
  'plank', 'lunge', 'dumbbellFly', 'lateralRaise', 'dumbbellCurl', 'hammerCurl',
  'ropePushdown', 'latPulldown', 'tbarRow', 'romanianDeadlift', 'deadlift',
];

export function newRoutine(name: string, order: number, now: number, id: string): Routine {
  return { id, name, order, exercises: [], createdAt: now, updatedAt: now };
}

const inRange = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max;
const inIntRange = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

export const WEIGHT_ERROR = '무게는 0~500 사이, 0.5kg 단위로 입력하십시오.';
/** 무게 입력 범위: 0~500kg, 0.5kg 단위 */
export const isValidWeightKg = (v: number) => inRange(v, 0, 500) && Number.isInteger(v * 2);

/** 한국어 오류 문구 목록. 비어 있으면 통과. */
export function validateRoutine(r: Routine): string[] {
  const errors: string[] = [];
  const nameLen = r.name.trim().length;
  if (nameLen < 1 || nameLen > 20) errors.push('루틴 이름은 1자 이상 20자 이하로 입력하십시오.');
  if (r.exercises.length < 1) errors.push('운동을 1개 이상 추가하십시오.');
  r.exercises.forEach((e, i) => {
    const label = `${i + 1}번 ${EXERCISE_NAMES[e.exercise]}`;
    if (!inIntRange(e.sets, 1, 10)) errors.push(`${label}: 세트는 1~10 사이 정수로 입력하십시오.`);
    // 저장된 루틴에 지금은 없는 운동 id가 있어도 예외가 나지 않게 안전하게 접근한다
    if (EXERCISES[e.exercise]?.kind === 'hold') {
      if (e.target.kind !== 'seconds') errors.push(`${label}: 목표는 초로 정해야 합니다.`);
      else if (!inRange(e.target.seconds, 5, 600)) errors.push(`${label}: 초는 5~600 사이로 입력하십시오.`);
    } else if (e.target.kind !== 'reps') {
      errors.push(`${label}: 목표는 횟수로 정해야 합니다.`);
    } else if (!inIntRange(e.target.reps, 1, 100)) {
      errors.push(`${label}: 횟수는 1~100 사이 정수로 입력하십시오.`);
    }
    if (!inIntRange(e.restSec, 0, 600)) errors.push(`${label}: 쉬는 시간은 0~600 사이 정수로 입력하십시오.`);
    if (e.weightKg !== undefined && !isValidWeightKg(e.weightKg)) errors.push(`${label}: ${WEIGHT_ERROR}`);
  });
  return errors;
}
