// 운동 카탈로그 항목: preacherCurl
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, bentReady } from '../signals';
import { PREACHER_CURL_SPEC } from '../../form/specs/preacherCurl';
import { defineExercise, type ExerciseDef } from './types';

// 프리처 컬은 받침대에 몸을 숙이므로 누워 있지만 않으면 준비 자세(bentReady). 카메라 쪽 팔
export const PREACHER_CURL = defineExercise({
  id: 'preacherCurl',
  label: '덤벨 프리처 컬',
  plainName: '프리처 컬',
  category: 'arms',
  equipment: ['dumbbell'],
  unilateralWith: ['dumbbell'],
  singleDumbbell: true,
  guide: {
    setup: [
      { text: '팔 뒤쪽을 받침대에 대고 손바닥이 위를 향하게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['sato2021', 'zabaletakorta2023'] },
    ],
    movement: [
      { text: '팔꿈치가 펴진 쪽 구간을 반복한 훈련에서 팔꿈치 쪽 위팔 근육이 더 컸으므로 팔꿈치가 거의 다 펴질 때까지 내리시길 바랍니다.', checks: ['bottomExtension'], refs: ['pedrosa2023', 'sato2021'] },
      { text: '위로는 아래팔이 바닥과 수직이 될 때까지 올리는 것이 기준입니다.', checks: [], refs: ['pedrosa2023'] },
      { text: '올리기와 내리기를 각각 약 2초로 하는 것이 기준입니다.', checks: [], refs: ['sato2021'] },
    ],
    mistakes: [
      { text: '위쪽 절반만 짧게 반복하면 아래쪽 구간을 반복할 때보다 근육이 덜 컸으므로 그렇게 하지 않으시길 바랍니다.', checks: ['bottomExtension'], refs: ['pedrosa2023', 'sato2021'] },
      { text: '몸을 뒤로 젖히는 등 다른 동작의 도움을 받은 반복은 바르게 든 것으로 치지 않으므로 그렇게 하지 않으시길 바랍니다.', checks: [], refs: ['pedrosa2023'] },
    ],
  },
  muscles: {
    primary: [{ name: '팔 앞쪽', refs: ['pedrosa2023', 'zabaletakorta2023', 'sato2021'] }],
    synergist: [{ name: '팔 앞쪽 깊은 근육', refs: ['attarieh2025'] }],
  },
  unilateralGuideSentence: '받침대 반대쪽, 일하는 팔 쪽 옆에서 찍으시길 바랍니다.',
  unilateralVoice: {
    limb: '팔',
    // 프리처 컬은 받침대에 앉아서 하고, 받침대가 일하는 팔을 가리지 않게 그 팔 쪽 옆에서 찍는다(서라고 하지 않는다)
    sentence: (side) => `${side} 팔로 하고, 받침대 반대쪽인 일하는 팔 쪽 옆에서 찍으시길 바랍니다`,
  },
  spec: PREACHER_CURL_SPEC,
  coach: {
    // 프리처 벤치에 앉아서 한다. '받침대'는 인클라인 푸시업 설명에도 나와 넣지 않는다
    vocab: ['프리처', '앉'],
    evidence: {
      byCheck: {
        bottomExtension: { text: '받침대에 위팔을 대고 팔이 펴진 쪽 절반 범위로만 한 팔이 굽혀진 쪽 절반만 한 팔보다 팔꿈치 가까운 쪽 이두가 더 커졌으므로, 아래에서 팔꿈치를 끝까지 펴는 것이 기준입니다', source: 'Pedrosa 2023, Zabaleta-Korta 2023(본문 일부)' },
      },
    },
    weightRanges: { dumbbell: { min: 4, max: 20, step: 2 } }, // 덤벨 하나(T4 수정 1회차: 최대 20kg)
  },
  tracker: {
    id: 'preacherCurl', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: bentReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 프리처 컬: 덤벨 컬과 같은 값(편 ~170° → ~50°)
    adaptive: { restSide: 'high', depth: 70, rebound: 40, startDrop: 12, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
