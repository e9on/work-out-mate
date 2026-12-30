// 운동 카탈로그 항목: overheadTricepsExtension
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, uprightReady } from '../signals';
import { OVERHEAD_TRICEPS_EXTENSION_SPEC } from '../../form/specs/overheadTricepsExtension';
import { defineExercise, type ExerciseDef } from './types';

// 새 운동(2026-12-11): 준비 자세 보정 방식. 숄더 프레스는 정면이라 두 팔 평균, 나머지는 측면이라 잘 보이는 쪽.
// 숄더 프레스는 앉아서, 오버헤드 프레스·트라이셉스는 서서(또는 앉아서) 하므로 몸통이 서 있으면 준비 자세다.
export const OVERHEAD_TRICEPS_EXTENSION = defineExercise({
  id: 'overheadTricepsExtension',
  label: '덤벨 오버헤드 트라이셉스 익스텐션',
  plainName: '덤벨 오버헤드 트라이셉스 익스텐션',
  category: 'arms',
  equipment: ['dumbbell'],
  singleDumbbell: true,
  safety: { note: '덤벨이 머리 뒤로 지나갑니다. 팔꿈치를 굽힐 때 덤벨을 천천히 내려야 합니다.' },
  guide: {
    setup: [
      { text: '팔을 머리 위로 올린 자세로 팔꿈치를 펴는 방식은 팔을 몸 옆에 둔 방식보다 삼두가 더 컸다는 연구와 차이가 없었다는 연구가 함께 있습니다.', checks: [], refs: ['pedrosa2026'] },
    ],
    movement: [
      { text: '덤벨을 머리 뒤로 내리며 팔꿈치를 깊이 굽혀 삼두가 늘어난 위치까지 가시길 바랍니다.', checks: ['stretch'], refs: ['wolf2025', 'pedrosa2026'] },
      { text: '가장 깊이 내린 위치에서 약 1초 멈추는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '내리는 구간은 약 2초에 걸쳐 천천히 하는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '위팔은 머리 옆에 세운 채 두고 팔꿈치만 움직이는 것이 기준입니다.', checks: ['upperArmDrift'], refs: ['augustin2025'] },
    ],
    mistakes: [
      { text: '얕게 내려 위쪽에서만 반복하면 삼두가 늘어난 구간에 부하가 실리지 않으므로 그렇게 하지 않으시길 바랍니다.', checks: ['stretch'], refs: ['pedrosa2026', 'wolf2025'] },
    ],
  },
  muscles: {
    primary: [{ name: '팔 뒤쪽', refs: ['maeo2023'] }],
    synergist: [],
  },
  spec: OVERHEAD_TRICEPS_EXTENSION_SPEC,
  coach: {
    vocab: ['트라이셉스 익스텐션'],
    evidence: {
      byCheck: {
        stretch: { text: '케이블로 한 연구에서 팔을 머리 위로 든 채 팔꿈치를 깊게 굽혔다가 끝까지 펴는 방식이 팔을 몸 옆에 둔 방식보다 삼두 긴갈래를 더 키웠습니다', source: 'Maeo 2023(케이블, 운동 안 하던 사람. 반대 결과 Stasinaki 2018)' },
        upperArmDrift: { text: '위팔은 머리 옆에 세워 두고 팔꿈치만 움직이는 것이 기준입니다', source: '기준 문장(근거 논문 없음): 판정 기준 문서의 위팔 움직임 설명' },
      },
    },
    itemActions: {
      upperArmDrift: { action: '위팔을 머리 옆에 고정하', terms: ['위팔'] },
    },
    weightRanges: { dumbbell: { min: 6, max: 30, step: 2 } }, // 덤벨 하나를 두 손으로(T4 수정 1회차: 최대 30kg)
    // 덤벨이 머리 뒤로 지나가는 운동이라 "실패 가까이까지 반복"을 권하지 않는다(실패 결론의 위험 운동은 아니다, 2026-12-30)
    skipFailureAdvice: true,
  },
  tracker: {
    id: 'overheadTricepsExtension', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: uprightReady,
    // 새 운동(2026-12-11), 임시, 촬영으로 맞춤. 신호는 팔꿈치 각도.
    // 오버헤드 트라이셉스 익스텐션: 머리 위로 편 ~170° → 머리 뒤로 내린 ~80°
    adaptive: { restSide: 'high', depth: 50, rebound: 30, startDrop: 10, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
