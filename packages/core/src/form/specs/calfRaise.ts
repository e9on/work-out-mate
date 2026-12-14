import type { ExerciseSpec } from '../spec';

/**
 * 카프 레이즈(맨몸·덤벨, 측면). 판정 항목은 없고 반복만 센다(발목 각도가 폰 촬영에서 얼마나 튀는지 재고 나서
 * heelDrop·kneeBend를 더한다). 신호는 무릎–발목–엄지발가락 각도, 쉬는 자세는 뒤꿈치를 내린 자세라 restSide low.
 */
export const CALF_RAISE_SPEC: ExerciseSpec = {
  id: 'calfRaise',
  label: '카프 레이즈',
  equipment: 'bodyweight',
  unilateral: false,
  views: [{ view: 'side', checks: [] }],
  defaultView: 'side',
  signal: { joints: ['knee', 'ankle', 'bigToe'], restSide: 'low' },
  checks: [],
};
