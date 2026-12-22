// 운동 카탈로그 항목: deadHang
import { HOLD_CFG, IDLE_END_MS, deadHangHolding } from '../signals';
import { DEAD_HANG_SPEC } from '../../form/specs/deadHang';
import { defineExercise, type ExerciseDef } from './types';

export const DEAD_HANG = defineExercise({
  id: 'deadHang',
  label: '매달리기',
  plainName: '매달리기',
  category: 'back',
  equipment: ['bodyweight'],
  coachV2: true,
  guide: {
    setup: [
      { text: '팔꿈치를 끝까지 편 채 매달리시길 바랍니다.', checks: ['bentElbow'], refs: ['exel2026'] },
      { text: '시선은 앞을 향해 수평으로 두는 것이 기준입니다.', checks: [], refs: ['exel2026'] },
    ],
    movement: [
      { text: '버티다가 팔꿈치가 굽기 시작하면 그때 매달리기를 마치시길 바랍니다.', checks: ['bentElbow'], refs: ['exel2026'] },
    ],
    mistakes: [],
  },
  muscles: { primary: [], synergist: [] },
  muscleGap:
    '철봉 매달리기의 근육 활동 크기를 잰 논문을 찾지 못했다. 가진 논문은 손끝으로 모서리에 매달린 클라이머 연구이고 근육끼리 신호가 맞물리는 정도만 봤다.',
  advice: {
    byCheck: {
      bentElbow: '팔꿈치를 펴고 매달리시길 바랍니다.',
      sway: '배에 힘을 주어 몸이 흔들리지 않게 하시길 바랍니다.',
    },
  },
  spec: DEAD_HANG_SPEC,
  coach: {
    vocab: ['매달', '철봉', '버티'],
    evidence: {
      byCheck: {
        bentElbow: { text: '매달린 동안 팔꿈치를 완전히 편 채 유지하고, 팔꿈치가 굽으면 멈추는 것이 기준입니다', source: 'Exel 2026' },
      },
    },
    itemActions: {
      bentElbow: { action: '팔을 편 채 매달리', terms: ['팔을 편', '편 채'] },
      sway: { action: '몸이 흔들리지 않게 하', terms: ['흔들'] },
    },
  },
  camera: { bar: true },
  tracker: {
    id: 'deadHang', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: deadHangHolding, hold: HOLD_CFG,
  } as const satisfies ExerciseDef,
});
