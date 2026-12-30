// 운동 카탈로그 항목: calfRaise
import { CALIBRATE, COMMON, IDLE_END_MS, L_CALF, R_CALF, betterSideImageAngle, uprightReady } from '../signals';
import { CALF_RAISE_SPEC } from '../../form/specs/calfRaise';
import { defineExercise, type ExerciseDef } from './types';
import type { PoseFrame } from '../../types';

/**
 * 발 점을 사진 밖으로 이만큼(사진 크기 비율)까지는 봐준다. 발이 화면 아래 끝에 걸쳐 서 있으면 발끝 점이 사진 바로 밖(y 1.0~1.02)으로
 * 잡힐 수 있다. 2026-12-30 촬영에서 계단을 내려오며 발이 화면 밖으로 나갈 때는 발끝 y가 1.05~1.15였다.
 */
const OUT_OF_IMAGE_TOL = 0.03;

/**
 * 양쪽 무릎·발목·발끝 점이 모두 사진 안(여유 OUT_OF_IMAGE_TOL)에 있는지. 발이 화면 밖으로 나가면 MediaPipe가 점을 사진 밖으로
 * 짐작해 주는데, 그 짐작으로 잰 각도는 실제 움직임과 상관이 없다(2026-12-30 촬영: 계단에서 내려오며 발끝이 사진 아래로 나가
 * 각도가 120°→177°로 뛰어 한 번 더 셌고, 사람을 놓친 뒤 사진 위 밖(y −0.6)으로 잡힌 점으로 한 번 더 셌다).
 */
function calfPointsInImage(f: PoseFrame): boolean {
  const lo = -OUT_OF_IMAGE_TOL, hi = 1 + OUT_OF_IMAGE_TOL;
  return [...L_CALF, ...R_CALF].every((i) => {
    const p = f.image[i];
    return p !== undefined && p.x >= lo && p.x <= hi && p.y >= lo && p.y <= hi;
  });
}

// 카프 레이즈: 선 자세에서 발목 각도(MediaPipe 발끝 점)
export const CALF_RAISE = defineExercise({
  id: 'calfRaise',
  label: '카프 레이즈',
  plainName: '카프 레이즈',
  category: 'legs',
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
  coach: {
    // '뒤꿈치'는 스쿼트·푸시업 근거에도 나와, '종아리'는 일상 신체어라 다른 운동 답에도 나올 수 있어 넣지 않는다
    vocab: ['카프', '레이즈'],
    evidence: {
      // 카프 레이즈는 판정 항목이 없다(근거 한 줄은 noCheck)
      byCheck: {},
      noCheck: { text: '무릎을 편 채 서서 한 쪽이 무릎을 굽힌 자세보다 종아리 바깥 근육을 훨씬 더 키웠으므로, 무릎을 편 채 뒤꿈치를 끝까지 내렸다가 끝까지 드는 것이 기준입니다', source: 'Kinoshita 외 2023(선 자세 대 앉은 자세 기계 운동, 맨몸 부하는 모름)' },
    },
    weightRanges: { dumbbell: { min: 8, max: 48, step: 4 } },
  },
  camera: { lowCoach: '낮은 곳에', lowApp: '낮게', extraCheck: '휴대폰을 조금 멀리 두어 머리와 발뒤꿈치가 함께 화면에 들어오게 하시길 바랍니다. 계단 턱에서 하면 난간이나 벽을 잡으시길 바랍니다.' },
  tracker: {
    id: 'calfRaise', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    // 발목 각(무릎-발목-발끝)을 사진 위 2D로 센다. world 각도로는 오르내림이 13~16°뿐이라 0회였다(2026-12-30).
    // 2026-12-30 촬영(계단 턱, 비스듬히 뒤) 2D: 내린 88~95° → 든 115~122°. 'low'라 minBaseline은 상한
    // (평지·다른 각도에서 선 발목이 더 펴져 보일 수 있어 상한은 115°로 여유를 둔다)
    // 무릎·발목·발끝이 사진 밖이면 신호를 버린다(calfPointsInImage)
    signal: (f) => (calfPointsInImage(f) ? betterSideImageAngle(f, L_CALF, R_CALF) : null), ready: uprightReady,
    adaptive: { restSide: 'low', depth: 15, rebound: 8, startDrop: 5, defaultBaseline: 92, minBaseline: 115, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
});
