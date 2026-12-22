// 운동 카탈로그 항목: plank
import { HOLD_CFG, IDLE_END_MS, plankHolding } from '../signals';
import { PLANK_SPEC } from '../../form/specs/plank';
import { defineExercise, type ExerciseDef } from './types';

// 플랭크: 버티기(임시, 촬영으로 맞춤). 매달리기와 같은 방식(버티기는 holding만 보므로 startPose를 두지 않는다)
export const PLANK = defineExercise({
  id: 'plank',
  label: '플랭크',
  plainName: '플랭크',
  category: 'core',
  equipment: ['bodyweight'],
  coachV2: true,
  guide: {
    setup: [
      { text: '팔꿈치를 어깨 바로 아래에 두고 아래팔과 발끝으로 몸을 받치시길 바랍니다.', checks: ['elbowUnder'], refs: ['garciajaen2020', 'eimiller2025', 'saglam2025'] },
      { text: '팔꿈치와 발은 어깨너비로 벌리는 것이 기준입니다.', checks: [], refs: ['garciajaen2020', 'saglam2025'] },
      { text: '머리는 몸통과 일직선이 되도록 중립으로 두는 것이 기준입니다.', checks: [], refs: ['garciajaen2020', 'saglam2025'] },
    ],
    movement: [
      { text: '머리부터 발끝까지 일직선을 유지한 채 버티시길 바랍니다.', checks: ['hipShift'], refs: ['park2024', 'eimiller2025', 'chen2022'] },
      { text: '배꼽을 안쪽 위로 당긴 채 버티면 배 근육이 더 많이 쓰였습니다.', checks: [], refs: ['garciajaen2020'] },
      { text: '날개뼈를 모으고 골반을 뒤로 살짝 말아 버티면 옆구리 깊은 근육이 더 많이 쓰였습니다.', checks: [], refs: ['olivalozano2020'] },
      { text: '30초 버티고 30초 쉬기를 여러 번 반복하는 훈련을 8주 동안 했을 때 허리 통증이 있는 사람의 배 깊은 근육이 두꺼워졌습니다.', checks: ['holdTime'], refs: ['kong2015'] },
    ],
    mistakes: [
      { text: '엉덩이가 처져 허리가 꺾이거나 엉덩이가 들리면 일직선 기준에서 벗어난 것이므로 그 전에 쉬시길 바랍니다.', checks: ['hipShift'], refs: ['eimiller2025', 'park2024'] },
    ],
  },
  muscles: {
    primary: [
      { name: '배 앞쪽', refs: ['garciajaen2020', 'saglam2025'] },
      { name: '옆구리', refs: ['garciajaen2020', 'kong2015'] },
    ],
    synergist: [{ name: '어깨 앞쪽', refs: ['saglam2025'] }],
  },
  spec: PLANK_SPEC,
  coach: {
    vocab: ['플랭크', '버티'],
    evidence: {
      byCheck: {
        // hipShift(엉덩이 처짐·들림)는 왜 중요한지 말하는 연구 근거가 ①·②에 없어 기준 문장만 둔다(C3, 허용 범위 숫자는 쓰지 않는다).
        // 첫 항목이 1순위 근거라 elbowUnder를 먼저 둔다(T2 전과 같은 1순위).
        elbowUnder: { text: '팔꿈치와 손이 어깨 바로 아래에 오는 자세가 기준입니다', source: 'Park 2016' },
        hipShift: { text: '어깨부터 발목까지 몸을 곧게 펴 엉덩이 높이를 그대로 유지하는 것이 기준입니다', source: '기준 문장(근거 논문 없음): 판정 기준 문서의 자세 설명' },
      },
    },
    itemActions: {
      hipShift: { action: '엉덩이 높이를 그대로 유지하', terms: ['엉덩이 높이'] },
      elbowUnder: { action: '팔꿈치를 어깨 바로 아래에 두', terms: ['어깨 바로 아래', '어깨 아래'] },
    },
  },
  camera: { lying: true },
  tracker: {
    id: 'plank', kind: 'hold', start: 'pose', idleEndMs: IDLE_END_MS,
    holding: plankHolding, hold: HOLD_CFG,
  } as const satisfies ExerciseDef,
});
