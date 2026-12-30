// 운동 카탈로그 항목: gluteBridge
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, betterSideAngle, torsoTiltFromHorizontal } from '../signals';
import { GLUTE_BRIDGE_SPEC } from '../../form/specs/gluteBridge';
import type { PoseFrame } from '../../types';
import { defineExercise, type ExerciseDef } from './types';

/**
 * 글루트 브리지 준비 자세: 등을 바닥에 붙이고 누움(몸통이 수평에서 25° 이내).
 * 다른 누운 운동의 35°보다 좁다. 2026-12-30 촬영: 앉았다 눕는 도중(몸통 20~35°, 엉덩이 각 106~114°)이
 * 0.7초 안정으로 보여 준비 자세로 잡혀 기준값이 109°(실제 누운 자세는 118~125°)가 되었고, 재무장선이
 * 내린 자세보다 낮아져 10회 중 4회를 놓쳤다. 다 누운 뒤 쉬는 자세는 몸통 1~17°, 올린 자세는 30~35°였다.
 */
export const BRIDGE_READY_TORSO_DEG = 25;
export function bridgeReady(f: PoseFrame): boolean | null {
  const a = torsoTiltFromHorizontal(f);
  return a === null ? null : a <= BRIDGE_READY_TORSO_DEG;
}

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
    // 신호는 그대로 엉덩이 각. 몸통이 선 프레임을 null로 버리면 서 있는 사람에게 '누우세요'(notReady) 대신
    // '안 보임'(notVisible)이 나가서 거르지 않았다. 세트 끝에 일어나며 출렁인 각도(사진 그대로 최고 148°,
    // 평활 뒤 ~140°)는 올린 자세 판정선(기준값 + 30)에 닿지 않아 세지 않는다(2026-12-30 촬영, 기준값 115°면 145°).
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: bridgeReady,
    // 맨몸 작업 새 운동(2026-12-12), 촬영으로 맞춤. 'low'라 minBaseline은 상한
    // 엉덩이 각: 2026-12-30 촬영(옆에서)으로 내린 118~125° → 올린 165~176°. 엉덩이를 바닥까지 다 내리지 않은
    // 반복은 131~135°에서 다시 올라갔다. depth 30이면 재무장선(기준값 + 15)이 ~138°로 덜 내린 반복도 세고,
    // 올린 자세 판정선(기준값 + 30) ~153°는 실제 올린 자세보다 10° 넘게 아래다(25면 재무장선 여유가 3°뿐이었다).
    adaptive: { restSide: 'low', depth: 30, rebound: 15, startDrop: 8, defaultBaseline: 135, minBaseline: 155, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
