import type { ExerciseId } from '../exercises/definitions';
import { exerciseLabel } from '../exercises/equipment';
import type { Equipment } from '../form/spec';
import type { Variant } from '../exercises/variant';

/**
 * 코치 학습 때 쓴 운동 이름(옛 앱 화면 이름). 학습·평가 데이터와 맞추려고 바꾸지 않는다.
 * 스쿼트 말고는 기본 도구의 exerciseLabel과 같다(core synth.test·앱 coachExerciseName.test가 확인한다).
 * 앱 목록의 도구 없는 기본 이름(apps/app/src/domain/validate.ts EXERCISE_NAMES)과는 따로다(2026-12-11부터 다르다).
 * 실제 코치 입력의 운동 이름은 coachExerciseLabel(= exerciseLabel)이 만든다.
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
  // 2026-12-11 추가. LLM 학습 범위 밖이라 학습 데이터에는 없다(exerciseLabel 기본 이름과 같게 둔다)
  shoulderPress: '덤벨 숄더 프레스',
  overheadPress: '바벨 오버헤드 프레스',
  overheadTricepsExtension: '덤벨 오버헤드 트라이셉스 익스텐션',
  oneArmRow: '원암 덤벨 로우',
  bulgarianSplitSquat: '불가리안 스플릿 스쿼트',
  hipThrust: '바벨 힙 쓰러스트',
  // 맨몸 작업 새 운동. LLM 학습 범위 밖(exerciseLabel 기본 이름과 같게 둔다)
  invertedRow: '인버티드 로우',
  inclineDumbbellPress: '인클라인 덤벨 프레스',
  preacherCurl: '덤벨 프리처 컬',
  hangingKneeRaise: '행잉 니 레이즈',
  sidePlank: '사이드 플랭크',
  calfRaise: '카프 레이즈',
  nordicCurl: '노르딕 햄스트링 컬',
  gluteBridge: '글루트 브리지',
};

/**
 * 요약 label. 도구 붙은 학습 이름(exerciseLabel). 옛 기록의 도구는 resolveEquipment로 구해 넘긴다(스쿼트: 무게 있으면 바벨, 없으면 맨몸).
 * 기본이 아닌 방식이면 방식 이름(인클라인 푸시업·친업)이다.
 */
export function coachExerciseLabel(exercise: ExerciseId, equipment: Equipment, variant?: Variant): string {
  return exerciseLabel(exercise, equipment, variant);
}
