// 운동 카탈로그 항목: calfRaise
import { CALIBRATE, COMMON, IDLE_END_MS, L_CALF, R_CALF, betterSideAngle, uprightReady } from '../signals';
import { CALF_RAISE_SPEC } from '../../form/specs/calfRaise';
import { defineExercise, type ExerciseDef } from './types';

// 카프 레이즈: 선 자세에서 발목 각도(MediaPipe 발끝 점)
export const CALF_RAISE = defineExercise({
  id: 'calfRaise',
  label: '카프 레이즈',
  labelByEquipment: { dumbbell: '덤벨 카프 레이즈' },
  equipment: ['bodyweight', 'dumbbell'],
  guide: {
    setup: [
      { text: '무릎을 편 채 서서 하시길 바랍니다. 무릎을 편 선 자세가 앉은 자세보다 종아리 바깥쪽 근육을 훨씬 더 키웠습니다.', checks: [], refs: ['kinoshita2023'] },
      { text: '발끝은 정면을 향하게 두는 것이 기준입니다.', checks: [], refs: ['kinoshita2023'] },
      { text: '미끄럽지 않은 계단 턱 같은 받침에 발 앞쪽을 올리는 것이 기준입니다.', checks: [], refs: ['larsen2025'] },
    ],
    movement: [
      { text: '뒤꿈치를 끝까지 내렸다가 끝까지 들어 올리는 전체 범위로 움직이시길 바랍니다.', checks: [], refs: ['larsen2025'] },
      { text: '들어 올리기와 내리기에 각각 약 2초를 들이는 것이 기준입니다.', checks: [], refs: ['kinoshita2023'] },
      { text: '끝까지 못 올릴 만큼 지친 뒤 뒤꿈치를 내린 쪽에서 짧게 더 반복하면 종아리 근육이 더 컸습니다.', checks: [], refs: ['larsen2025'] },
    ],
    mistakes: [
      { text: '무릎을 크게 굽힌 채 하지 않으시길 바랍니다. 무릎을 90° 굽힌 자세에서는 종아리 바깥쪽 근육이 거의 크지 않았습니다.', checks: [], refs: ['kinoshita2023'] },
    ],
  },
  muscles: {
    primary: [{ name: '종아리', refs: ['kinoshita2023', 'larsen2025'] }],
    synergist: [{ name: '종아리 깊은 근육', refs: ['kinoshita2023'] }],
  },
  spec: CALF_RAISE_SPEC,
  tracker: {
    id: 'calfRaise', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_CALF, R_CALF), ready: uprightReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤.
    // 카프 레이즈: 발목 각(무릎-발목-발끝), 내린 ~110°(계단 턱 끝 ~90°) → 든 ~140°. 'low'라 minBaseline은 상한
    adaptive: { restSide: 'low', depth: 20, rebound: 10, startDrop: 5, defaultBaseline: 110, minBaseline: 130, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
