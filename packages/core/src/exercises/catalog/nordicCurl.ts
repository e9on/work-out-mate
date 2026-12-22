// 운동 카탈로그 항목: nordicCurl
import { CALIBRATE, COMMON, IDLE_END_MS, thighTiltWorld, uprightReady } from '../signals';
import { NORDIC_CURL_SPEC } from '../../form/specs/nordicCurl';
import { defineExercise, type ExerciseDef } from './types';

// 노르딕 햄스트링 컬: 무릎 꿇고 몸통을 세운 자세가 준비 자세. 신호는 허벅지 기울기(world)
export const NORDIC_CURL = defineExercise({
  id: 'nordicCurl',
  label: '노르딕 햄스트링 컬',
  plainName: '노르딕 햄스트링 컬',
  category: 'legs',
  equipment: ['bodyweight'],
  // 근거: 노르딕 컬 근육 크기 연구의 훈련 방법(발목 끈 고정, 앞쪽 매트, 세트·반복 수를 차츰 늘림). 범위를 차츰 늘린 것은 비교한 기계 운동이었다
  safety: { note: '두 발목을 단단히 고정하고 앞쪽 바닥에 푹신한 매트를 깔아 두어야 합니다. 처음에는 세트와 반복 수를 적게 하고 몇 주에 걸쳐 차츰 늘려야 합니다.' },
  guide: {
    setup: [
      { text: '푹신한 받침 위에 무릎을 꿇고 두 발목을 단단히 고정한 채 시작하는 것이 기준입니다.', checks: [], refs: ['maeo2024'] },
      { text: '허벅지와 상체를 세우고 두 팔은 가슴 가까이 모은 채 시작하는 것이 기준입니다.', checks: [], refs: ['maeo2024'] },
      { text: '앞쪽 바닥에 푹신한 매트를 깔아 두는 것이 기준입니다.', checks: [], refs: ['maeo2024'] },
    ],
    movement: [
      { text: '엉덩이와 몸통을 곧게 편 채 무릎에서부터 앞으로 천천히 기울이시길 바랍니다.', checks: ['hipBreak'], refs: ['maeo2024'] },
      { text: '내려가는 데 약 4초가 걸리도록 끝까지 버티는 것이 기준입니다.', checks: ['lowerTime'], refs: ['maeo2024'] },
    ],
    mistakes: [
      { text: '엉덩이를 뒤로 빼며 꺾은 채 내려가지 않으시길 바랍니다.', checks: ['hipBreak'], refs: ['maeo2024'] },
    ],
  },
  muscles: {
    primary: [{ name: '허벅지 뒤', refs: ['maeo2024', 'crawford2025'] }],
    synergist: [{ name: '허벅지 안쪽 가는 근육', refs: ['maeo2024'] }],
  },
  spec: NORDIC_CURL_SPEC,
  coach: {
    // '햄스트링'은 루마니안 데드리프트 답에도 나올 수 있어 넣지 않는다
    vocab: ['노르딕'],
    evidence: {
      byCheck: {
        // 첫 항목이 1순위 근거(관련 항목 없는 결론): 허벅지 뒤쪽 전체가 아니라 무릎을 굽히는 근육 운동이라고 말한다
        lowerTime: { text: '몸을 곧게 편 채 천천히 내려가는 훈련으로 무릎을 굽히는 근육이 커졌으며, 늘어난 것은 주로 허벅지 뒤 안쪽 근육이었습니다', source: 'Maeo 외 2024(무릎 굽힘근 부피, 안쪽 근육 위주)' },
        hipBreak: { text: '엉덩이를 뒤로 빼고 내려가면 지렛대가 짧아져 허벅지 뒤 근육이 덜 일하므로, 엉덩이를 굽히지 않고 몸을 곧게 편 채 천천히 내려가는 것이 기준입니다', source: '원리 문장: 판정 기준 문서의 엉덩이 꺾임 설명(숫자를 준 논문 없음)' },
      },
    },
    itemActions: {
      hipBreak: { action: '엉덩이를 굽히지 않고 몸을 곧게 편 채 내려가', terms: ['곧게'] },
    },
    // "처음에는 짧은 범위로" 안내하는 운동이라 "실패 가까이까지 반복"을 권하지 않는다(A7)
    skipFailureAdvice: true,
  },
  camera: { lowCoach: '낮고 먼 곳에', lowApp: '낮고 멀리' },
  tracker: {
    id: 'nordicCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: thighTiltWorld, ready: uprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤.
    // 노르딕 햄스트링 컬: 허벅지가 수직과 이루는 각, 무릎 꿇고 선 ~5° → 내려간 ~70°. 처음엔 짧은 범위라 depth를 작게. 'low'라 minBaseline은 상한
    adaptive: { restSide: 'low', depth: 25, rebound: 12, startDrop: 6, defaultBaseline: 5, minBaseline: 30, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
