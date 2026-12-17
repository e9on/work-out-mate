// 운동 카탈로그 항목: invertedRow
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, notUprightReady } from '../signals';
import { INVERTED_ROW_SPEC } from '../../form/specs/invertedRow';
import { defineExercise, type ExerciseDef } from './types';

// 인버티드 로우는 비스듬히 누워, 인클라인 덤벨 프레스는 기운 벤치에 기대어 하므로 서 있지만 않으면 준비 자세(측면이라 잘 보이는 쪽 팔)
export const INVERTED_ROW = defineExercise({
  id: 'invertedRow',
  label: '인버티드 로우',
  equipment: ['bodyweight'],
  safety: { note: '튼튼한 바나 받침을 써야 합니다. 식탁 밑에서 할 때는 식탁이 밀리거나 기울지 않는지 먼저 확인해야 합니다.' },
  guide: {
    setup: [
      { text: '바를 엉덩이 높이 정도에 두고 그 아래에 누워 손등이 보이게 바를 잡으시길 바랍니다.', checks: [], refs: ['snarr2013'] },
      { text: '쉬운 단계에서는 무릎을 직각으로 굽히고 발바닥을 바닥에 대는 것이 기준입니다.', checks: [], refs: ['snarr2013', 'fenwick2009'] },
      { text: '몸은 판자처럼 곧고 단단하게 유지하시길 바랍니다.', checks: ['bodyLine'], refs: ['snarr2013', 'fenwick2009'] },
    ],
    movement: [
      { text: '가슴이 손 높이에 닿을 때까지 몸을 당기시길 바랍니다.', checks: ['pullHeight'], refs: ['snarr2013'] },
      { text: '내려올 때는 천천히 팔이 다 펴진 처음 자세로 돌아가시길 바랍니다.', checks: [], refs: ['snarr2013'] },
    ],
    mistakes: [
      { text: '허리를 과하게 젖혀 버티지 않으시길 바랍니다.', checks: [], refs: ['fenwick2009'] },
    ],
  },
  muscles: {
    primary: [
      { name: '등 넓은 근육', refs: ['snarr2013', 'fenwick2009'] },
      { name: '등 가운데', refs: ['snarr2013'] },
      { name: '어깨 뒤쪽', refs: ['snarr2013'] },
    ],
    synergist: [{ name: '팔 앞쪽', refs: ['snarr2013'] }],
  },
  spec: INVERTED_ROW_SPEC,
  tracker: {
    id: 'invertedRow', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: notUprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 인버티드 로우: 편 ~165° → 당긴 ~80°(원암 로우와 같은 값)
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
