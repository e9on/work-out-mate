// 운동 카탈로그 항목: pushup
import { CALIBRATE, COMMON, IDLE_END_MS, armAngle, lyingReady, notUprightReady } from '../signals';
import { PUSHUP_SPEC } from '../../form/specs/pushup';
import { EVIDENCE } from '../../coach/evidenceText';
import { FATIGUE_ADVICE } from './shared';
import { defineExercise, type ExerciseDef } from './types';

export const PUSHUP = defineExercise({
  id: 'pushup',
  label: '푸시업',
  plainName: '푸시업',
  category: 'chest',
  equipment: ['bodyweight'],
  coachV2: true,
  variants: [{ id: 'standard' }, { id: 'incline', label: '인클라인 푸시업' }],
  guide: {
    setup: [
      { text: '손은 어깨너비로 짚고 가운뎃손가락이 앞을 향하게 두시길 바랍니다.', checks: [], refs: ['intziegianni2026', 'kowalski2021'] },
      { text: '배에 힘을 주어 머리부터 발뒤꿈치까지(무릎을 대면 무릎까지) 일직선을 만든 채 시작하시길 바랍니다.', checks: ['bodyLine'], refs: ['intziegianni2026', 'kowalski2021'] },
      { text: '일반 푸시업이 너무 힘들면 무릎을 대거나 손을 높은 곳에 짚어 부담을 줄여도 근육은 자랐습니다.', checks: ['knees'], refs: ['kikuchi2017'], only: { variant: ['standard'] } },
      { text: '손을 짚는 곳이 높을수록 쉬워지므로 자기 힘에 맞는 높이를 고르시길 바랍니다.', checks: [], refs: ['kowalski2021', 'kikuchi2017'], only: { variant: ['incline'] } },
    ],
    movement: [
      { text: '가슴이 바닥 바로 위에 올 때까지 내려가시길 바랍니다.', checks: ['depth', 'chestFloor'], refs: ['intziegianni2026', 'kowalski2021'], only: { variant: ['standard'] } },
      { text: '가슴이 손을 짚은 곳 가까이 올 때까지 내려가시길 바랍니다.', checks: ['depth'], refs: ['kowalski2021', 'intziegianni2026'], only: { variant: ['incline'] } },
      { text: '내려갈 때는 2~3초쯤 걸려 천천히 내려가시길 바랍니다.', checks: ['descent'], refs: ['intziegianni2026', 'kang2014', 'wilk2021'] },
      { text: '올라올 때는 팔꿈치가 끝까지 펴질 때까지 미시길 바랍니다.', checks: ['lockout'], refs: ['intziegianni2026', 'kim2016'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['kikuchi2017', 'refalo2022'] },
    ],
    mistakes: [
      { text: '손을 어깨너비보다 훨씬 넓게 짚으면 가슴과 팔 뒤쪽 근육이 덜 쓰이므로 너무 넓게 짚지 않으시길 바랍니다.', checks: [], refs: ['kim2016'] },
      { text: '엉덩이를 들어 몸을 꺾으면 가슴 아래쪽과 배 근육이 덜 쓰이므로 몸을 꺾지 않으시길 바랍니다.', checks: ['bodyLine'], refs: ['kang2014'] },
    ],
  },
  muscles: {
    primary: [
      { name: '가슴', refs: ['kikuchi2017', 'kang2014', 'kowalski2021'] },
      { name: '팔 뒤쪽', refs: ['kikuchi2017', 'kowalski2021'] },
    ],
    synergist: [{ name: '날개뼈 옆 근육', refs: ['kang2014', 'kowalski2021'] }],
  },
  advice: {
    byCheck: {
      depth: '팔꿈치가 직각보다 더 굽을 때까지 가슴을 내리시길 바랍니다.',
      chestFloor: '가슴을 바닥 가까이까지 내리시길 바랍니다.',
      lockout: '올라올 때 팔을 끝까지 펴시길 바랍니다.',
      bodyLine: '엉덩이가 처지거나 솟지 않게 머리부터 발끝까지(무릎을 댔다면 무릎까지) 일직선을 유지하시길 바랍니다.',
      descent: '1초 이상 걸려 천천히 내려가시길 바랍니다.',
      fatigue: FATIGUE_ADVICE,
    },
  },
  spec: PUSHUP_SPEC,
  coach: {
    vocab: ['푸시업', '팔굽혀펴기'],
    evidence: {
      byCheck: {
        depth: { text: '효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다', source: '종합 보고서 3-2 ①(근육 크기 연구 공통 방식)' },
        chestFloor: { text: '가슴을 바닥 가까이까지 내린 푸시업을 실패 가까이 하면 가슴 근육이 무게 운동만큼 컸습니다', source: 'Kikuchi 2017' },
        lockout: { text: '연구들은 위 자세에서 팔꿈치를 완전히 펴는 것을 기준으로 했습니다', source: '종합 보고서 3-2 ②(여러 연구)' },
        bodyLine: { text: EVIDENCE.pushup_line, source: 'Intziegianni 2026' },
        knees: { text: '부하는 능력에 맞추면 되며, 무릎을 대면 가벼워집니다', source: 'van den Tillaar 2019' },
      },
      byVariant: {
        incline: { checks: { depth: '손을 높은 곳에 짚어도 바닥 푸시업과 같은 깊이까지 팔꿈치를 굽히는 것이 기준입니다' }, source: '기준 문장(인클라인 깊이 연구 없음): 판정 기준 문서가 바닥 푸시업 기준 숫자를 그대로 씀' },
      },
      extra: [EVIDENCE.pushup_line],
    },
    itemActions: {
      depth: { action: '가슴을 더 깊이 내리', terms: ['깊이', '내리'] },
      chestFloor: { action: '가슴을 바닥 가까이까지 내리', terms: ['바닥 가까이', '가슴'] },
      bodyLine: { action: '머리부터 발끝까지 몸을 곧게 유지하', terms: ['곧게', '일직선'] },
      descent: { action: '더 천천히 내려가', terms: ['천천히'] },
      lockout: { action: '위에서 팔을 끝까지 펴', terms: ['끝까지 펴'] },
    },
  },
  camera: { lying: true },
  tracker: {
    id: 'pushup', kind: 'reps', mode: 'adaptive', start: 'calibrate', idleEndMs: IDLE_END_MS,
    signal: armAngle, ready: lyingReady,
    // minReturn·maxBackMs: 세트 처음에 엎드려 자세를 잡는 장면을 반복으로 세지 않게 한다(12/17 무릎 푸시업 세트).
    // 엎드린 채 팔꿈치 값이 흔들려(바닥+30을 넘음) 올라온 것으로 보였고, 바닥에 4초 가까이 머물다 밀고 일어났다.
    // 진짜 반복은 바닥에서 복귀까지 0.7~0.9초였다. 복귀선을 바닥선과 같게(baseline-40) 하고 3초를 넘으면 세지 않는다(임시)
    adaptive: { restSide: 'high', depth: 40, rebound: 30, startDrop: 10, minReturn: 40, maxBackMs: 3000, defaultBaseline: 165, minBaseline: 140, ...CALIBRATE, ...COMMON },
  } as const satisfies ExerciseDef,
  // 방식별 정의 덮어쓰기(exerciseDefFor가 tracker 위에 얹는다).
  // 인클라인 푸시업은 손을 높은 곳에 짚어 몸통이 기울므로(lyingReady의 35°를 넘을 수 있음) 서 있지만 않으면,
  // 곧 몸통이 수평에서 70° 이하(notUprightReady, NOT_UPRIGHT_MAX_DEG)면 준비 자세다.
  // 반복 설정(tracker.adaptive)은 팔꿈치 각도 범위가 같아 그대로 쓴다(임시, 촬영으로 확인할 값)
  variantTrackers: { incline: { ready: notUprightReady } },
});
