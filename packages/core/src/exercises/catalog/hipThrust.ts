// 운동 카탈로그 항목: hipThrust
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, notUprightReady } from '../signals';
import { HIP_THRUST_SPEC } from '../../form/specs/hipThrust';
import { defineExercise, type ExerciseDef } from './types';

// 힙 쓰러스트는 등 윗부분을 벤치에 기대고 엉덩이를 내린 자세에서 시작한다. 몸통이 낮아(가로에 가까울 수 있음)
// 20° 하한(bentReady)은 바른 자세를 거를 수 있어, 서 있지만 않으면 준비 자세로 본다(임시, 촬영으로 확인할 값)
export const HIP_THRUST = defineExercise({
  id: 'hipThrust',
  label: '바벨 힙 쓰러스트',
  plainName: '힙 쓰러스트',
  category: 'legs',
  labelByEquipment: { dumbbell: '덤벨 힙 쓰러스트' },
  equipment: ['barbell', 'dumbbell'],
  singleDumbbell: true,
  guide: {
    setup: [
      { text: '발은 어깨너비의 1~1.5배로 벌리는 것이 기준입니다.', checks: [], refs: ['plotkin2023'] },
      { text: '엉덩이를 다 올렸을 때 정강이가 바닥과 수직이 되는 곳에 발을 두시길 바랍니다.', checks: ['shinAngle'], refs: ['plotkin2023'] },
    ],
    movement: [
      { text: '맨 위에서 허벅지가 바닥과 평행이 될 때까지 엉덩이를 올리시길 바랍니다.', checks: ['lockout'], refs: ['plotkin2023'] },
      { text: '약 1초에 올리고 약 2초에 걸쳐 내리는 것이 기준입니다.', checks: [], refs: ['plotkin2023'] },
      { text: '내릴 때는 엉덩이와 원판이 바닥에 잠깐 닿을 만큼 내리는 것이 기준입니다.', checks: [], refs: ['plotkin2023'], only: { equipment: ['barbell'] } },
      { text: '세트는 바른 자세로 한 번 더 올릴 수 없을 때까지 하는 것이 연구의 기준입니다.', checks: ['fatigue'], refs: ['plotkin2023'] },
    ],
    mistakes: [
      { text: '몸통과 골반을 크게 움직여 엉덩이를 밀어 올리지 않으시길 바랍니다.', checks: [], refs: ['plotkin2023'] },
    ],
  },
  muscles: {
    primary: [{ name: '엉덩이', refs: ['plotkin2023'] }],
    synergist: [{ name: '엉덩이 옆', refs: ['plotkin2023'] }],
  },
  spec: HIP_THRUST_SPEC,
  coach: {
    vocab: ['힙 쓰러스트'],
    evidence: {
      byCheck: {
        lockout: { text: '맨 위에서 어깨와 엉덩이와 무릎이 일직선이 되는 것이 목표이며, 연구에서 엉덩이 근육 성장은 대표적인 하체 운동과 비슷했습니다', source: '목표 자세: 판정 기준 문서(임시 값). 근육 크기: Plotkin 2023' },
        shinAngle: { text: '맨 위에서 정강이가 거의 수직이 되도록 발 위치를 잡는 것이 기준입니다', source: 'Escamilla 2025, Escamilla 2022(런지의 정강이 범위를 빌림)' },
      },
    },
    itemActions: {
      lockout: { action: '엉덩이를 끝까지 올리', terms: ['끝까지 올리', '엉덩이'] },
      shinAngle: { action: '맨 위에서 정강이가 곧게 서도록 발 위치를 잡', terms: ['정강이', '발 위치'] },
    },
    itemNames: {
      lockout: '엉덩이 덜 올림',
    },
    weightRanges: {
      barbell: { min: 40, max: 180, step: 5 },
      dumbbell: { min: 10, max: 50, step: 2 }, // 덤벨 하나
    },
  },
  camera: { lying: true, benchMap: true, extraCheck: '벤치나 원판이 엉덩이를 가리지 않게 하시길 바랍니다.' },
  tracker: {
    id: 'hipThrust', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: notUprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤.
    // 힙 쓰러스트: 엉덩이 각(어깨-엉덩이-무릎), 내린 ~100° → 올린 ~175°. 'low'라 minBaseline은 상한(140°보다 편 자세는 준비 자세 아님)
    adaptive: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 100, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
