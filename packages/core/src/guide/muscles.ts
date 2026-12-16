import type { ExerciseId } from '../exercises/definitions';
import type { ExerciseMuscles } from './types';

/**
 * 운동별 주로 쓰는 근육과 함께 쓰는 근육. 근거와 본문 위치는 docs/reports/올바른 자세 보기 근거.md에 있다.
 * - 주로 쓰는 근육: 근전도로 가장 크게 쓰였거나, 그 운동으로 자랐거나, 논문 본문이 주동근이라고 적은 근육.
 * - 함께 쓰는 근육: 논문이 실제로 재서 꽤 쓰였다고 확인한 근육만(재지 않았으면 비워 둔다).
 * 같은 움직임을 다른 도구로 잰 연구(예: 바벨 벤치 → 덤벨 벤치)는 옮겨 썼고, 보고서에 적었다.
 * refs는 근거 논문 id(화면에 안 보임).
 */
export const EXERCISE_MUSCLES: Record<ExerciseId, ExerciseMuscles> = {
  squat: {
    primary: [
      { name: '허벅지 앞', refs: ['plotkin2023'] },
      { name: '엉덩이', refs: ['plotkin2023', 'krauseneto2025'] },
    ],
    synergist: [{ name: '허벅지 안쪽', refs: ['plotkin2023'] }],
  },
  pushup: {
    primary: [
      { name: '가슴', refs: ['kikuchi2017', 'kang2014', 'kowalski2021'] },
      { name: '팔 뒤쪽', refs: ['kikuchi2017', 'kowalski2021'] },
    ],
    synergist: [{ name: '날개뼈 옆 근육', refs: ['kang2014', 'kowalski2021'] }],
  },
  dumbbellBench: {
    primary: [
      { name: '가슴', refs: ['saeterbakken2021', 'kikuchi2017'] },
      { name: '어깨 앞쪽', refs: ['saeterbakken2021'] },
      { name: '팔 뒤쪽', refs: ['saeterbakken2021', 'kikuchi2017'] },
    ],
    synergist: [{ name: '어깨 옆쪽', refs: ['saeterbakken2021'] }],
  },
  pullup: {
    primary: [
      { name: '등 넓은 근육', refs: ['snarr2017', 'williamson2021'] },
      { name: '팔 앞쪽', refs: ['williamson2021', 'snarr2017'] },
    ],
    synergist: [
      { name: '어깨 뒤쪽', refs: ['snarr2017'] },
      { name: '등 가운데', refs: ['snarr2017'] },
    ],
  },
  negative: {
    primary: [{ name: '등 넓은 근육', refs: ['williamson2021', 'buonsenso2025'] }],
    synergist: [],
  },
  deadHang: { primary: [], synergist: [] },
  plank: {
    primary: [
      { name: '배 앞쪽', refs: ['garciajaen2020', 'saglam2025'] },
      { name: '옆구리', refs: ['garciajaen2020', 'kong2015'] },
    ],
    synergist: [{ name: '어깨 앞쪽', refs: ['saglam2025'] }],
  },
  lunge: {
    primary: [
      { name: '허벅지 앞', refs: ['escamilla2025'] },
      { name: '엉덩이', refs: ['escamilla2025', 'marchetti2018'] },
    ],
    synergist: [
      { name: '허벅지 안쪽', refs: ['escamilla2025'] },
      { name: '엉덩이 옆', refs: ['escamilla2025'] },
    ],
  },
  dumbbellFly: {
    primary: [
      { name: '가슴', refs: ['solstad2020', 'bergquist2018'] },
      { name: '어깨 앞쪽', refs: ['solstad2020', 'campos2020'] },
    ],
    synergist: [{ name: '팔 앞쪽', refs: ['solstad2020'] }],
  },
  lateralRaise: {
    primary: [{ name: '어깨 옆쪽', refs: ['larsen2025_2', 'coratella2020', 'campos2020'] }],
    synergist: [
      { name: '어깨 뒤쪽', refs: ['coratella2020', 'campos2020'] },
      { name: '어깨 앞쪽', refs: ['coratella2020', 'campos2020'] },
    ],
  },
  dumbbellCurl: {
    primary: [{ name: '팔 앞쪽', refs: ['parpa2025', 'augustin2025'] }],
    synergist: [{ name: '아래팔', refs: ['uysal2026', 'coratella2023'] }],
  },
  hammerCurl: {
    primary: [
      { name: '팔 앞쪽', refs: ['uysal2026', 'coratella2023'] },
      { name: '아래팔', refs: ['uysal2026', 'coratella2023'] },
    ],
    synergist: [],
  },
  ropePushdown: {
    primary: [{ name: '팔 뒤쪽', refs: ['augustin2025', 'maeo2023'] }],
    synergist: [],
  },
  latPulldown: {
    primary: [{ name: '등 넓은 근육', refs: ['buonsenso2025', 'lehman2004'] }],
    synergist: [
      { name: '등 가운데', refs: ['lehman2004'] },
      { name: '팔 앞쪽', refs: ['lehman2004', 'gentil2015'] },
    ],
  },
  tbarRow: {
    primary: [{ name: '등 넓은 근육', refs: ['fenwick2009'] }],
    synergist: [{ name: '허리 근육', refs: ['fenwick2009'] }],
  },
  romanianDeadlift: {
    primary: [
      { name: '허벅지 뒤', refs: ['crawford2025', 'martinfuentes2020', 'coratella2022'] },
      { name: '엉덩이', refs: ['coratella2022'] },
    ],
    synergist: [{ name: '허리 근육', refs: ['coratella2022'] }],
  },
  deadlift: {
    primary: [
      { name: '엉덩이', refs: ['gundersen2025', 'martinfuentes2020'] },
      { name: '허벅지 뒤', refs: ['gundersen2025', 'martinfuentes2020'] },
      { name: '허리 근육', refs: ['martinfuentes2020'] },
    ],
    synergist: [{ name: '허벅지 앞', refs: ['martinfuentes2020'] }],
  },
  shoulderPress: {
    primary: [
      { name: '어깨 앞쪽', refs: ['luczak2013', 'campos2020'] },
      { name: '어깨 옆쪽', refs: ['campos2020'] },
    ],
    synergist: [{ name: '승모근 윗부분', refs: ['luczak2013'] }],
  },
  overheadPress: {
    primary: [
      { name: '어깨 앞쪽', refs: ['padovan2025', 'campos2020'] },
      { name: '어깨 옆쪽', refs: ['campos2020'] },
    ],
    synergist: [
      { name: '팔 뒤쪽', refs: ['padovan2025'] },
      { name: '승모근 윗부분', refs: ['padovan2025'] },
    ],
  },
  overheadTricepsExtension: {
    primary: [{ name: '팔 뒤쪽', refs: ['maeo2023'] }],
    synergist: [],
  },
  oneArmRow: {
    primary: [{ name: '등 가운데', refs: ['ekstrom2003'] }],
    synergist: [
      { name: '승모근 윗부분', refs: ['ekstrom2003'] },
      { name: '승모근 아랫부분', refs: ['ekstrom2003'] },
    ],
  },
  bulgarianSplitSquat: {
    primary: [{ name: '허벅지 앞', refs: ['aygunpolat2025', 'wang2026'] }],
    synergist: [
      { name: '허리 근육', refs: ['aygunpolat2025'] },
      { name: '허벅지 뒤', refs: ['aygunpolat2025'] },
      { name: '엉덩이', refs: ['aygunpolat2025'] },
    ],
  },
  hipThrust: {
    primary: [{ name: '엉덩이', refs: ['plotkin2023'] }],
    synergist: [{ name: '엉덩이 옆', refs: ['plotkin2023'] }],
  },
  invertedRow: {
    primary: [
      { name: '등 넓은 근육', refs: ['snarr2013', 'fenwick2009'] },
      { name: '등 가운데', refs: ['snarr2013'] },
      { name: '어깨 뒤쪽', refs: ['snarr2013'] },
    ],
    synergist: [{ name: '팔 앞쪽', refs: ['snarr2013'] }],
  },
  inclineDumbbellPress: {
    primary: [
      { name: '가슴 위쪽', refs: ['luczak2013', 'chaves2020'] },
      { name: '어깨 앞쪽', refs: ['luczak2013'] },
    ],
    synergist: [
      { name: '가슴 아래쪽', refs: ['luczak2013'] },
      { name: '승모근 윗부분', refs: ['luczak2013'] },
    ],
  },
  preacherCurl: {
    primary: [{ name: '팔 앞쪽', refs: ['pedrosa2023', 'zabaletakorta2023', 'sato2021'] }],
    synergist: [{ name: '팔 앞쪽 깊은 근육', refs: ['attarieh2025'] }],
  },
  hangingKneeRaise: { primary: [], synergist: [] },
  sidePlank: {
    primary: [{ name: '옆구리', refs: ['olivalozano2020'] }],
    synergist: [
      { name: '배 앞쪽', refs: ['olivalozano2020'] },
      { name: '허리 근육', refs: ['olivalozano2020'] },
    ],
  },
  calfRaise: {
    primary: [{ name: '종아리', refs: ['kinoshita2023', 'larsen2025'] }],
    synergist: [{ name: '종아리 깊은 근육', refs: ['kinoshita2023'] }],
  },
  nordicCurl: {
    primary: [{ name: '허벅지 뒤', refs: ['maeo2024', 'crawford2025'] }],
    synergist: [{ name: '허벅지 안쪽 가는 근육', refs: ['maeo2024'] }],
  },
  gluteBridge: {
    primary: [
      { name: '엉덩이', refs: ['escamilla2024'] },
      { name: '허벅지 뒤', refs: ['escamilla2024'] },
    ],
    synergist: [{ name: '허리 근육', refs: ['escamilla2024'] }],
  },
};

/**
 * 본문을 확인한 근거가 없어 근육을 하나도 적지 않은 운동과 그 까닭(보고서·개발자용, 화면에 쓰지 않는다).
 * 여기 있는 운동은 EXERCISE_MUSCLES가 비어 있어야 한다(시험이 확인한다).
 */
export const MUSCLE_GAPS: Partial<Record<ExerciseId, string>> = {
  deadHang:
    '철봉 매달리기의 근육 활동 크기를 잰 논문을 찾지 못했다. 가진 논문은 손끝으로 모서리에 매달린 클라이머 연구이고 근육끼리 신호가 맞물리는 정도만 봤다.',
  hangingKneeRaise:
    '매달려 무릎을 드는 운동의 근육을 잰 논문을 찾지 못했다. 가진 논문은 체력 시험 기록만 봤고, 근육 이야기는 다른 논문을 옮긴 서론 문장뿐이다. 후보 논문(배 운동 근전도, 2006)은 원문에 접근할 권한이 없어 읽지 못했다.',
};
