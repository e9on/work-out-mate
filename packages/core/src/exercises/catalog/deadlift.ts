// 운동 카탈로그 항목: deadlift
import { CALIBRATE, COMMON, IDLE_END_MS, L_HIPANGLE, R_HIPANGLE, bentReady, betterSideAngle } from '../signals';
import { DEADLIFT_SPEC } from '../../form/specs/deadlifts';
import { defineExercise, type ExerciseDef } from './types';

// 서서 하는 운동은 준비 자세 보정 방식(런지·레이즈·컬·RDL·데드리프트), 플라이는 누운 자세.
export const DEADLIFT = defineExercise({
  id: 'deadlift',
  label: '바벨 데드리프트',
  plainName: '바벨 데드리프트',
  category: 'legs',
  equipment: ['barbell'],
  coachV2: true,
  guide: {
    setup: [
      { text: '발은 엉덩이 너비로 자연스럽게 벌리시길 바랍니다.', checks: [], refs: ['shoji2025', 'hanen2025'] },
      { text: '바는 발 중앙 위, 정강이 가까이에 두고 시작하시길 바랍니다.', checks: ['barDistance'], refs: ['edington2018'] },
      { text: '손은 무릎 바깥쪽에서 바를 잡는 것이 기준입니다.', checks: [], refs: ['hanen2025'] },
      { text: '시작할 때 엉덩이는 어깨보다 낮게 두는 것이 기준입니다.', checks: [], refs: ['hanen2025'] },
    ],
    movement: [
      { text: '엉덩이와 무릎을 함께 펴면서 바를 들어 올리시길 바랍니다.', checks: ['hipsFirst'], refs: ['hanen2025'] },
      { text: '바가 다리를 따라 올라오게 하시길 바랍니다.', checks: [], refs: ['shoji2025'] },
      { text: '들어 올리는 처음과 중간에는 허리의 자연스러운 곡선을 지키시길 바랍니다.', checks: [], refs: ['shoji2025'] },
      { text: '맨 위에서는 엉덩이와 무릎을 끝까지 펴고 똑바로 서시길 바랍니다.', checks: ['lockout'], refs: ['plotkin2023', 'gundersen2025'] },
    ],
    mistakes: [
      { text: '엉덩이 근육 운동이 목적이라면 최대에 가까운 무게까지 무리하게 올리지 않으시길 바랍니다.', checks: [], refs: ['gundersen2025', 'shoji2025'] },
      { text: '무게를 갑자기 크게 올리지 않으시길 바랍니다.', checks: [], refs: ['cherni2026'] },
      { text: '반복이 크게 느려질 만큼 지쳤다면 무리하게 이어 가지 않으시길 바랍니다.', checks: ['fatigue'], refs: ['cherni2026'] },
    ],
  },
  muscles: {
    primary: [
      { name: '엉덩이', refs: ['gundersen2025', 'martinfuentes2020'] },
      { name: '허벅지 뒤', refs: ['gundersen2025', 'martinfuentes2020'] },
      { name: '허리 근육', refs: ['martinfuentes2020'] },
    ],
    synergist: [{ name: '허벅지 앞', refs: ['martinfuentes2020'] }],
  },
  spec: DEADLIFT_SPEC,
  coach: {
    vocab: ['데드리프트', '앉'],
    evidence: {
      byCheck: {
        barDistance: { text: '바를 발 중앙 위로 수직에 가깝게 움직이는 것이 기준입니다', source: 'Shoji 2025' },
        // hipsFirst(엉덩이 먼저 솟음)는 ①·②에 직접 근거가 없어 기준 문장만 둔다(C3).
        hipsFirst: { text: '엉덩이와 어깨가 함께 올라오도록 드는 것이 기준입니다', source: '기준 문장(근거 논문 없음): 판정 기준 문서의 자세 설명' },
      },
    },
    itemActions: {
      lockout: { action: '맨 위에서 엉덩이를 끝까지 펴', terms: ['끝까지 펴'] },
      hipsFirst: { action: '엉덩이와 어깨를 함께 올리', terms: ['함께 올리'] },
    },
    itemNames: {
      lockout: '위에서 엉덩이 덜 폄',
    },
    weightRanges: { barbell: { min: 40, max: 200, step: 5 } },
  },
  camera: { readyPhrase: '바를 잡고 바닥 자세를 잡으시길 바랍니다' },
  tracker: {
    id: 'deadlift', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    // 준비 자세는 바닥에서 바를 잡고 숙인 자세: 몸통이 수평에서 20° 넘게 일어나 있음(티바로우와 같음)
    signal: (f) => betterSideAngle(f, L_HIPANGLE, R_HIPANGLE), ready: bentReady,
    // 임시, 촬영으로 맞춤(운동 동작 범위 기준). 'low'는 준비 자세가 작은 각도다.
    // 데드리프트: 매 반복 바닥에서 시작해 바닥으로 돌아오므로 쉬는 자세는 바닥(엉덩이 각 ~80°) → 선 ~178°.
    // 'low'라 minBaseline은 상한이다(130°보다 편 자세, 즉 선 자세는 준비 자세로 잡지 않음).
    // 선 자세로 기다리는 동안은 보정 시계를 멈춘다(서서 3초 넘게 기다리면 기본값 80으로 잡혀
    // 바닥 엉덩이 각 110~120°인 사람이 0회가 되던 문제). 바닥에 내려온 뒤의 시간만 타임아웃에 센다.
    adaptive: { restSide: 'low', depth: 45, rebound: 30, startDrop: 10, defaultBaseline: 80, minBaseline: 130, pauseClockOutsideLimit: true, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
