// 운동 카탈로그 항목: pullup
import { COMMON, IDLE_END_MS, deadHangHolding, meanVisibleArms } from '../signals';
import { PULLUP_SPEC } from '../../form/specs/pullup';
import { EVIDENCE } from '../../coach/evidenceText';
import { FATIGUE_ADVICE } from './shared';
import { defineExercise, type ExerciseDef } from './types';

// 사용자 결정: 턱걸이는 팔꿈치 각도로만 판별한다(코·손목·철봉 위치는 보지 않음).
export const PULLUP = defineExercise({
  id: 'pullup',
  label: '턱걸이',
  plainName: '턱걸이',
  category: 'back',
  equipment: ['bodyweight'],
  coachV2: true,
  variants: [{ id: 'overhand' }, { id: 'chinup', label: '친업' }],
  guide: {
    setup: [
      { text: '철봉에 매달려 팔꿈치를 끝까지 편 자세에서 시작하시길 바랍니다.', checks: ['hangExtension'], refs: ['hayashi2026', 'snarr2017'] },
      { text: '무릎과 엉덩이를 곧게 편 채 몸을 세로로 곧게 두는 것이 기준입니다.', checks: [], refs: ['hayashi2026'] },
      { text: '손등이 보이게 잡을 때는 손을 어깨너비 정도로 두시길 바랍니다.', checks: [], refs: ['prinold2016'], only: { variant: ['overhand'] } },
      { text: '손바닥이 보이게 잡으면 팔 앞쪽 근육과 가슴 근육이 더 쓰였습니다.', checks: [], refs: ['difonza2026'], only: { variant: ['chinup'] } },
    ],
    movement: [
      { text: '코가 철봉 위로 분명히 올라올 때까지 몸을 곧게 위로 당기시길 바랍니다.', checks: ['topReach'], refs: ['hayashi2026', 'snarr2017'] },
      { text: '꼭대기에서는 팔꿈치를 충분히 굽혀 어깨가 손 높이 가까이 올라오게 하는 것이 기준입니다.', checks: ['topElbow'], refs: ['dossantos2026'] },
      { text: '바닥에서 팔을 다 편 채 잠깐 멈췄다가 다시 당기는 것이 기준입니다.', checks: ['hangExtension'], refs: ['hayashi2026', 'sordovacas2024', 'wolf2025'] },
      { text: '내려올 때는 약 2초에 걸쳐 천천히 내려오시길 바랍니다.', checks: ['lowering'], refs: ['snarr2017', 'wilk2021'] },
    ],
    mistakes: [
      { text: '다리를 차거나 몸을 흔들어 올라가면 등 넓은 근육이 덜 쓰이므로 반동을 쓰지 않으시길 바랍니다.', checks: [], refs: ['williamson2021', 'snarr2017'] },
      { text: '손을 지나치게 넓게 잡으면 어깨 충돌 위험과 연관된 어깨 움직임이 나타났습니다.', checks: [], refs: ['prinold2016'], only: { variant: ['overhand'] } },
      { text: '손바닥이 보이게 잡으면 매달린 자세에서 어깨가 바깥으로 크게 돌아가므로, 쉬운 방식이라고 어깨에 편하다고 여기지 않으시길 바랍니다.', checks: [], refs: ['prinold2016'], only: { variant: ['chinup'] } },
      { text: '턱을 위로 쳐들어 철봉을 넘기려 하지 않으시길 바랍니다.', checks: [], refs: ['dossantos2026'] },
    ],
  },
  muscles: {
    primary: [
      { name: '등 넓은 근육', refs: ['snarr2017', 'williamson2021'] },
      { name: '팔 앞쪽', refs: ['williamson2021', 'snarr2017'] },
    ],
    synergist: [
      { name: '어깨 뒤쪽', refs: ['snarr2017'] },
      { name: '등 가운데', refs: ['snarr2017'] },
    ],
  },
  advice: {
    byCheck: {
      hangExtension: '내려올 때 팔을 끝까지 펴고 다음 반복을 시작하시길 바랍니다.',
      topReach: '턱이 봉 위로 올라갈 때까지 당기시길 바랍니다.',
      topElbow: '꼭대기에서 팔꿈치를 더 굽혀 몸을 봉 가까이 당기시길 바랍니다.',
      lowering: '떨어지듯 내려오지 말고 버티며 천천히 내려오시길 바랍니다.',
      symmetry: '양팔로 고르게 당겨 몸이 한쪽으로 기울지 않게 하시길 바랍니다.',
      fatigue: FATIGUE_ADVICE,
    },
  },
  spec: PULLUP_SPEC,
  coach: {
    vocab: ['턱걸이', '풀업', '철봉', '매달', '버티'],
    evidence: {
      byCheck: {
        hangExtension: { text: EVIDENCE.pullup_bottom, source: 'Wolf 2025, Havers 2025' },
        topReach: { text: '연구들은 턱이나 코가 봉 위로 올라간 자세를 꼭대기로 보았습니다', source: 'Snarr 2017, Hayashi 2026' },
        topElbow: { text: '꼭대기에서는 팔꿈치를 충분히 굽혀 몸을 끝까지 끌어올리는 것이 기준입니다', source: 'dos Santos 2026' },
      },
      byVariant: {
        chinup: { note: '매달린 시작 자세에서 어깨가 바깥으로 크게 돌아 어깨 충돌 위험이 커질 수 있으므로, 친업이 쉽다고 어깨에 편한 것은 아닙니다', source: 'Prinold·Bull 2016(3차원 분석, 언더그립 매달림에서 위팔이 어깨뼈 면에서 크게 벗어남)' },
      },
    },
    itemActions: {
      hangExtension: { action: '매달린 자세에서 팔을 끝까지 펴', terms: ['끝까지 펴'] },
      topReach: { action: '턱이 봉 위로 올라올 때까지 당기', terms: ['당기', '봉 위'] },
      topElbow: { action: '꼭대기에서 팔꿈치를 더 굽히', terms: ['굽히'] },
      lowering: { action: '천천히 내려오', terms: ['천천히'] },
    },
    reps: [3, 10, 3],
  },
  camera: { bar: true },
  tracker: {
    id: 'pullup', kind: 'reps', mode: 'fixed', start: 'pose', idleEndMs: IDLE_END_MS,
    signal: meanVisibleArms, startPose: deadHangHolding,
    rep: { restSide: 'high', enter: 140, turn: 80, exit: 155, ...COMMON },
  } as const satisfies ExerciseDef,
});
