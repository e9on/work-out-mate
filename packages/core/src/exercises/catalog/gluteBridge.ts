// 운동 카탈로그 항목: gluteBridge
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, lyingReady } from '../signals';
import { GLUTE_BRIDGE_SPEC } from '../../form/specs/gluteBridge';
import { defineExercise, type ExerciseDef } from './types';

// 글루트 브리지: 바닥에 누운 자세가 준비 자세. 신호는 힙 쓰러스트와 같은 엉덩이 각
export const GLUTE_BRIDGE = defineExercise({
  id: 'gluteBridge',
  label: '글루트 브리지',
  plainName: '글루트 브리지',
  category: 'legs',
  equipment: ['bodyweight'],
  guide: {
    setup: [
      { text: '누워서 무릎을 세우고 발과 무릎을 엉덩이 너비로 벌리시길 바랍니다.', checks: [], refs: ['escamilla2024'] },
      { text: '팔은 몸 옆에 두고 손바닥을 바닥에 대시길 바랍니다.', checks: [], refs: ['escamilla2024'] },
      { text: '발바닥 전체를 바닥에 붙이면 엉덩이 근육은 똑같이 쓰이면서 허벅지 뒤 근육이 더 쓰였습니다.', checks: [], refs: ['escamilla2024'] },
    ],
    movement: [
      { text: '발과 손으로 바닥을 밀면서 엉덩이를 들어 올리시길 바랍니다.', checks: [], refs: ['escamilla2024'] },
      { text: '맨 위에서 어깨·엉덩이·무릎이 거의 일직선이 될 때까지 올리시길 바랍니다.', checks: ['lockout'], refs: ['escamilla2024'] },
    ],
    mistakes: [],
  },
  muscles: {
    primary: [
      { name: '엉덩이', refs: ['escamilla2024'] },
      { name: '허벅지 뒤', refs: ['escamilla2024'] },
    ],
    synergist: [{ name: '허리 근육', refs: ['escamilla2024'] }],
  },
  spec: GLUTE_BRIDGE_SPEC,
  coach: {
    vocab: ['글루트', '브리지'],
    evidence: {
      byCheck: {
        // 맨몸 글루트 브리지로 근육 크기를 잰 연구가 없어 기준 문장만 둔다
        lockout: { text: '맨 위에서 어깨와 엉덩이와 무릎이 일직선이 되도록 엉덩이를 올리는 것이 기준입니다', source: '목표 자세: 판정 기준 문서(임시 값). 근육 크기 연구 없음' },
      },
    },
    itemActions: {
      lockout: { action: '엉덩이를 끝까지 올리', terms: ['끝까지 올리', '엉덩이'] },
    },
  },
  camera: { lying: true },
  tracker: {
    id: 'gluteBridge', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: lyingReady,
    // 맨몸 작업 새 운동(2026-12-12), 임시, 촬영으로 맞춤.
    // 글루트 브리지: 엉덩이 각, 내린 ~135° → 올린 ~175°. 'low'라 minBaseline은 상한
    adaptive: { restSide: 'low', depth: 25, rebound: 15, startDrop: 8, defaultBaseline: 135, minBaseline: 155, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
