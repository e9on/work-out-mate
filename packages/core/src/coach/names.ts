import type { ExerciseId } from '../exercises/definitions';

/**
 * 코치 입력의 운동 이름(앱 화면 이름). apps/app/src/domain/validate.ts EXERCISE_NAMES와 같아야 한다
 * (앱 테스트 coachExerciseName.test.ts가 같은지 확인한다). core는 앱을 import할 수 없어 복사본을 둔다.
 */
export const COACH_EXERCISE_NAMES: Record<ExerciseId, string> = {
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

/** 요약 label. 스쿼트는 무게가 있으면 '바벨 스쿼트', 없으면 '맨몸 스쿼트'(앱 coach/summarize.ts와 같다). */
export function coachExerciseLabel(exercise: ExerciseId, weightKg: number | null): string {
  if (exercise === 'squat') return weightKg !== null ? '바벨 스쿼트' : '맨몸 스쿼트';
  return COACH_EXERCISE_NAMES[exercise];
}
