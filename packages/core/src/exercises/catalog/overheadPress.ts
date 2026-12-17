// 운동 카탈로그 항목: overheadPress
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { OVERHEAD_PRESS_SPEC } from '../../form/specs/overheadPress';
import { defineExercise, type ExerciseDef } from './types';

// 새 운동(2026-12-11): 준비 자세 보정 방식. 숄더 프레스는 정면이라 두 팔 평균, 나머지는 측면이라 잘 보이는 쪽.
// 숄더 프레스는 앉아서, 오버헤드 프레스·트라이셉스는 서서(또는 앉아서) 하므로 몸통이 서 있으면 준비 자세다.
export const OVERHEAD_PRESS = defineExercise({
  id: 'overheadPress',
  label: '바벨 오버헤드 프레스',
  equipment: ['barbell'],
  guide: {
    setup: [
      { text: '바는 어깨너비보다 조금 넓게, 손이 어깨 바로 바깥에 오도록 잡으시길 바랍니다.', checks: [], refs: ['padovan2025'] },
      { text: '바를 쇄골 앞 가슴 높이에 두고 아래팔이 바닥과 수직이 되게 하시길 바랍니다.', checks: [], refs: ['padovan2025'] },
    ],
    movement: [
      { text: '팔꿈치가 끝까지 펴질 때까지 밀어 바가 머리 위, 살짝 뒤쪽에 오게 하시길 바랍니다.', checks: ['lockout'], refs: ['padovan2025'] },
      { text: '내릴 때는 2초쯤 걸려 천천히 내리시길 바랍니다.', checks: ['descent'], refs: ['padovan2025'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022'] },
    ],
    mistakes: [],
  },
  muscles: {
    primary: [
      { name: '어깨 앞쪽', refs: ['padovan2025', 'campos2020'] },
      { name: '어깨 옆쪽', refs: ['campos2020'] },
    ],
    synergist: [
      { name: '팔 뒤쪽', refs: ['padovan2025'] },
      { name: '승모근 윗부분', refs: ['padovan2025'] },
    ],
  },
  spec: OVERHEAD_PRESS_SPEC,
  tracker: {
    id: 'overheadPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 바벨 오버헤드 프레스: 바를 쇄골 앞에 둔 ~70° → 머리 위 ~170°
    adaptive: { restSide: 'low', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 75, minBaseline: 120, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
