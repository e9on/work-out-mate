// 운동 카탈로그 항목: shoulderPress
import { CALIBRATE, COMMON, IDLE_END_MS, meanVisibleArms, uprightReady } from '../signals';
import { SHOULDER_PRESS_SPEC } from '../../form/specs/shoulderPress';
import { defineExercise, type ExerciseDef } from './types';

// 새 운동(2026-12-11): 준비 자세 보정 방식. 숄더 프레스는 정면이라 두 팔 평균, 나머지는 측면이라 잘 보이는 쪽.
// 숄더 프레스는 앉아서, 오버헤드 프레스·트라이셉스는 서서(또는 앉아서) 하므로 몸통이 서 있으면 준비 자세다.
export const SHOULDER_PRESS = defineExercise({
  id: 'shoulderPress',
  label: '덤벨 숄더 프레스',
  plainName: '덤벨 숄더 프레스',
  category: 'shoulders',
  equipment: ['dumbbell'],
  guide: {
    setup: [
      { text: '등받이가 있는 벤치에 허리까지 기대어 앉으시길 바랍니다.', checks: [], refs: ['padovan2025', 'luczak2013'] },
      { text: '아래팔이 바닥과 수직이 되도록 덤벨을 잡으시길 바랍니다.', checks: [], refs: ['padovan2025'] },
    ],
    movement: [
      { text: '덤벨을 어깨 높이까지 내리시길 바랍니다.', checks: ['depth'], refs: ['padovan2025', 'androulakiskorakakis2023'] },
      { text: '팔꿈치가 끝까지 펴질 때까지 덤벨을 어깨 바로 위로 미시길 바랍니다.', checks: ['lockout'], refs: ['luczak2013', 'padovan2025'] },
      { text: '올릴 때와 내릴 때 각각 2초쯤 쓰시길 바랍니다.', checks: [], refs: ['padovan2025'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022'] },
    ],
    mistakes: [],
  },
  muscles: {
    primary: [
      { name: '어깨 앞쪽', refs: ['luczak2013', 'campos2020'] },
      { name: '어깨 옆쪽', refs: ['campos2020'] },
    ],
    synergist: [{ name: '승모근 윗부분', refs: ['luczak2013'] }],
  },
  spec: SHOULDER_PRESS_SPEC,
  coach: {
    // 숄더 프레스는 등받이 벤치에 앉아서 한다
    vocab: ['숄더 프레스', '앉'],
    evidence: {
      byCheck: {
        depth: { text: '위팔이 바닥과 평행하고 아래팔이 설 때까지 덤벨을 내리는 것이 기준입니다', source: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명' },
        lockout: { text: '맨 위에서는 팔꿈치를 끝까지 펴 덤벨을 머리 위로 미는 것이 기준입니다', source: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명' },
        symmetry: { text: '두 팔을 같은 높이로 함께 내리고 함께 미는 것이 기준입니다', source: '기준 문장(근육 크기 연구 없음): 판정 기준 문서의 자세 설명' },
      },
    },
    weightRanges: { dumbbell: { min: 8, max: 44, step: 4 } }, // T4 수정 1회차: 한 손 4~22kg
  },
  camera: { extraCheck: '등받이 있는 벤치에 앉아서 하시길 바랍니다.' },
  tracker: {
    id: 'shoulderPress', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 덤벨 숄더 프레스: 어깨 높이로 내린 ~90° → 머리 위 ~170°. 'low'라 minBaseline은 상한(130°보다 편 자세는 준비 자세 아님)
    adaptive: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 90, minBaseline: 130, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
