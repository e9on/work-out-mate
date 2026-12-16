import type { ExerciseId } from '../exercises/definitions';
import type { ExerciseGuide } from './types';

/**
 * 운동별 "올바른 자세 보기" 문장. 근거와 본문 위치는 docs/reports/올바른 자세 보기 근거.md에 있다.
 * checks는 카메라가 판정하는 항목 id(빈 배열 = 카메라로 못 봄), refs는 근거 논문 id(화면에 안 보임).
 */
export const FORM_GUIDES: Record<ExerciseId, ExerciseGuide> = {
  squat: {
    setup: [
      { text: '발뒤꿈치를 어깨너비 정도로 벌리고 발끝은 정면이나 조금 바깥으로 두시길 바랍니다.', checks: [], refs: ['myer2014', 'lorenzetti2018'] },
      { text: '시작 전에 허리의 자연스러운 곡선을 유지하고 배에 단단히 힘을 주시길 바랍니다.', checks: [], refs: ['myer2014'] },
      { text: '머리는 몸통과 일직선으로 두고 시선은 정면이나 약간 위를 보시길 바랍니다.', checks: [], refs: ['myer2014'] },
      { text: '바벨은 목 바로 아래 어깨 뒤쪽 근육 위에 얹고 손목은 곧게 두시길 바랍니다.', checks: [], refs: ['myer2014'], only: { equipment: ['barbell'] } },
    ],
    movement: [
      { text: '엉덩이를 뒤로 빼며 내려가기 시작하고, 옆에서 볼 때 상체 선이 정강이 선과 나란하도록 하는 것이 기준입니다.', checks: ['trunkTibia'], refs: ['myer2014'] },
      { text: '덤벨을 가슴 앞에 들면 상체가 더 곧게 서는 편이라 허벅지 앞쪽 부담이 커집니다.', checks: ['trunkTibia'], refs: ['straub2024'], only: { equipment: ['dumbbell'] } },
      { text: '허벅지 윗면이 적어도 바닥과 평행해질 때까지 앉고, 몸이 허락하는 범위에서 더 깊이 앉으시길 바랍니다.', checks: ['depth'], refs: ['myer2014', 'krauseneto2025', 'plotkin2023'] },
      { text: '내려갈 때는 올라올 때보다 두 배 이상 천천히, 일정한 속도로 내려가시길 바랍니다.', checks: ['descent'], refs: ['myer2014', 'plotkin2023'] },
    ],
    mistakes: [
      { text: '상체를 숙일 때 허리를 굽혀 숙이지 않으시길 바랍니다. 허리를 굽혀 숙이면 허리가 누르는 힘과 밀리는 힘을 덜 견딥니다.', checks: [], refs: ['straub2024'] },
      { text: '무릎이 발끝을 넘지 않게 억지로 막지 않으시길 바랍니다. 막으면 상체가 더 숙여져 엉덩이와 허리 부담이 커집니다.', checks: [], refs: ['myer2014'] },
      { text: '뒤꿈치가 바닥에서 뜨지 않게 하시길 바랍니다. 발 전체로 바닥을 누르고 체중은 뒤꿈치와 발 바깥쪽에 두는 것이 기준입니다.', checks: ['heel'], refs: ['myer2014'] },
      { text: '바닥으로 툭 떨어지듯 빠르게 내려가지 않으시길 바랍니다.', checks: ['descent'], refs: ['myer2014'] },
    ],
  },
  pushup: {
    setup: [
      { text: '손은 어깨너비로 짚고 가운뎃손가락이 앞을 향하게 두시길 바랍니다.', checks: [], refs: ['intziegianni2026', 'kowalski2021'] },
      { text: '배에 힘을 주어 머리부터 발뒤꿈치까지 일직선을 만든 채 시작하시길 바랍니다.', checks: ['bodyLine'], refs: ['intziegianni2026', 'kowalski2021'] },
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
  dumbbellBench: {
    setup: [
      { text: '머리와 어깨, 엉덩이를 벤치에 붙이고 두 발은 바닥에 평평하게 두시길 바랍니다.', checks: [], refs: ['bartolomei2024', 'solstad2020', 'chaves2020'] },
      { text: '날개뼈를 뒤로 모으고 등을 살짝 아치 지은 채 시작하시길 바랍니다.', checks: [], refs: ['noteboom2024'] },
    ],
    movement: [
      { text: '덤벨이나 바가 가슴 높이에 올 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['chaves2020', 'bartolomei2024', 'androulakiskorakakis2023'] },
      { text: '내릴 때는 2초쯤 걸려 천천히 내리시길 바랍니다.', checks: ['descent'], refs: ['bartolomei2024', 'chaves2020', 'androulakiskorakakis2023'] },
      { text: '맨 위에서는 팔꿈치를 끝까지 펴 무게가 어깨 바로 위에 오게 하시길 바랍니다.', checks: ['lockout'], refs: ['luczak2013', 'chaves2020'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022', 'chaves2020'], only: { equipment: ['dumbbell'] } },
    ],
    mistakes: [
      { text: '가슴 높이에서 덤벨을 튕겨 올리지 않으시길 바랍니다.', checks: ['bounce'], refs: ['solstad2020', 'androulakiskorakakis2023'], only: { equipment: ['dumbbell'] } },
      { text: '바를 어깨너비의 1.5배보다 넓게 잡으면 어깨 관절에 걸리는 힘이 커지므로 너무 넓게 잡지 않으시길 바랍니다.', checks: [], refs: ['noteboom2024'], only: { equipment: ['barbell'] } },
    ],
  },
  pullup: {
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
  negative: {
    setup: [
      { text: '의자나 받침을 딛고 올라가 턱이 손 위에 오고 팔꿈치를 끝까지 굽힌 꼭대기 자세에서 시작하시길 바랍니다.', checks: ['startHeight'], refs: ['vigouroux2024'] },
    ],
    movement: [
      { text: '약 5초에 걸쳐 내려오도록 빠르기를 조절하는 것이 기준입니다.', checks: ['descent'], refs: ['vigouroux2024'] },
      { text: '팔 힘으로 끝까지 조절하며 팔이 다 펴진 매달림까지 내려오시길 바랍니다.', checks: ['endExtension', 'endDrop'], refs: ['vigouroux2024'] },
    ],
    mistakes: [
      { text: '마지막에 팔을 덜 편 채 멈추지 않으시길 바랍니다.', checks: ['endExtension'], refs: ['vigouroux2024'] },
    ],
  },
  deadHang: {
    setup: [
      { text: '팔꿈치를 끝까지 편 채 매달리시길 바랍니다.', checks: ['bentElbow'], refs: ['exel2026'] },
      { text: '시선은 앞을 향해 수평으로 두는 것이 기준입니다.', checks: [], refs: ['exel2026'] },
    ],
    movement: [
      { text: '버티다가 팔꿈치가 굽기 시작하면 그때 매달리기를 마치시길 바랍니다.', checks: ['bentElbow'], refs: ['exel2026'] },
    ],
    mistakes: [],
  },
  plank: {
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
  lunge: {
    setup: [
      { text: '두 발은 한 줄에 두지 말고 골반 너비만큼 옆으로 벌려 서시길 바랍니다. 발을 한 줄에 가깝게 두면 좌우로 더 흔들렸습니다.', checks: [], refs: ['marchetti2018'] },
      { text: '상체는 곧게 세우거나 조금만 앞으로 기울인 채 시작하는 것이 기준입니다.', checks: ['torsoLean'], refs: ['song2023', 'escamilla2022'] },
      { text: '덤벨은 양손에 하나씩 드는 것이 기준입니다.', checks: [], refs: ['escamilla2025'], only: { equipment: ['dumbbell'] } },
    ],
    movement: [
      { text: '앞으로 다리 길이 정도 크게 내딛어, 가장 낮은 자세에서 앞 정강이가 거의 수직이 되게 하시길 바랍니다.', checks: ['shortStep'], refs: ['escamilla2025', 'song2023'] },
      { text: '앞 허벅지가 바닥과 평행해지고 뒷무릎이 바닥에 닿을 듯할 때까지 내려가시길 바랍니다.', checks: ['depth', 'backKnee'], refs: ['escamilla2025', 'song2023'] },
      { text: '앞으로 내딛었다가 앞다리로 밀어 제자리로 돌아오면, 발을 고정한 채 할 때보다 올라올 때 엉덩이 근육이 더 많이 쓰였습니다.', checks: [], refs: ['escamilla2025'] },
      { text: '내려가는 데 약 2초를 들여 천천히 내려가는 것이 기준입니다.', checks: [], refs: ['song2023'] },
    ],
    mistakes: [
      { text: '보폭을 너무 짧게 하지 않으시길 바랍니다. 보폭이 짧으면 엉덩이와 허벅지 뒤 근육이 덜 쓰입니다.', checks: ['shortStep'], refs: ['escamilla2025', 'song2023'] },
      { text: '얕게만 굽혔다 펴지 않으시길 바랍니다. 스쿼트에서는 깊이 앉을수록 엉덩이 근육이 더 컸습니다.', checks: ['depth'], refs: ['krauseneto2025'] },
      { text: '무릎 앞쪽이 아프다면 무리해서 깊이 내려가지 않으시길 바랍니다. 무릎을 많이 굽힐수록 무릎뼈 관절을 누르는 힘이 커졌습니다.', checks: [], refs: ['escamilla2022'] },
    ],
  },
  dumbbellFly: {
    setup: [
      { text: '머리와 어깨, 엉덩이를 벤치에 대고 누워 덤벨을 가슴 위로 곧게 든 채 시작하시길 바랍니다.', checks: [], refs: ['solstad2020', 'bergquist2018'] },
      { text: '팔꿈치는 살짝만 굽힌 채로 시작하시길 바랍니다.', checks: [], refs: ['bergquist2018', 'solstad2020'] },
    ],
    movement: [
      { text: '팔꿈치 각도를 처음 그대로 둔 채 팔을 양옆으로 둥글게 벌려 내리시길 바랍니다.', checks: ['elbowKeep'], refs: ['solstad2020', 'bergquist2018'] },
      { text: '위팔이 바닥과 나란해질 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['bergquist2018', 'androulakiskorakakis2023'] },
      { text: '가장 아래 구간에서 가슴 근육이 가장 많이 쓰이므로 그 구간을 튕기지 말고 천천히 지나시길 바랍니다.', checks: ['bounce'], refs: ['solstad2020', 'bergquist2018'] },
    ],
    mistakes: [
      { text: '팔꿈치를 점점 굽혀 벤치프레스처럼 밀어 올리지 않으시길 바랍니다.', checks: ['elbowKeep'], refs: ['solstad2020'] },
      { text: '맨 위에서는 가슴에 걸리는 힘이 크게 줄어드므로 그곳에서 오래 쉬지 않으시길 바랍니다.', checks: [], refs: ['solstad2020'] },
    ],
  },
  lateralRaise: {
    setup: [
      { text: '엄지가 앞을 향하게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['coratella2020'] },
      { text: '팔꿈치는 거의 펴고 손목은 아래팔과 일직선으로 두는 것이 기준입니다.', checks: ['elbowBent'], refs: ['coratella2020', 'larsen2025_2'] },
      { text: '허리 반동이 섞이지 않도록 상체를 곧게 세운 채 하는 것이 기준입니다.', checks: [], refs: ['coratella2020'] },
    ],
    movement: [
      { text: '팔을 몸 옆으로 들어 위팔이 바닥과 수평이 될 때까지 올리시길 바랍니다.', checks: ['height'], refs: ['larsen2025_2', 'coratella2020'] },
      { text: '팔은 몸의 옆면을 따라 드는 것이 기준입니다.', checks: [], refs: ['larsen2025_2'] },
      { text: '들 때 어깨가 아프면 팔을 조금 앞쪽으로 비스듬히 들어도 됩니다.', checks: [], refs: ['larsen2025_2'] },
      { text: '맨 아래에서 잠깐 멈췄다가 다시 들어 올리는 것이 기준입니다.', checks: [], refs: ['larsen2025_2'] },
    ],
    mistakes: [
      { text: '엄지를 아래로 돌려 들면 날개뼈가 위로 들리며 어깨 윗부분 근육(승모근)이 더 많이 쓰입니다.', checks: ['shrug'], refs: ['coratella2020'] },
      { text: '팔꿈치를 크게 굽혀 들면 어깨 옆 근육이 덜 쓰이고 승모근이 더 많이 쓰입니다.', checks: ['elbowBent'], refs: ['coratella2020'] },
      { text: '팔을 몸 앞으로 들면 어깨 옆 근육보다 어깨 앞 근육과 가슴 윗부분이 주로 쓰입니다.', checks: [], refs: ['coratella2020'] },
    ],
  },
  dumbbellCurl: {
    setup: [
      { text: '발을 어깨너비나 엉덩이 너비로 벌리고 무릎을 살짝 굽혀 서는 것이 기준입니다.', checks: [], refs: ['augustin2025'] },
      { text: '팔을 몸통 옆에 내리고 손바닥이 앞을 향하게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['augustin2025'], only: { equipment: ['dumbbell'], variant: ['standard'] } },
      { text: '바벨은 손바닥이 앞을 향하게 쥐고 그 손 방향을 끝까지 유지하는 것이 기준입니다.', checks: [], refs: ['marcolin2018'], only: { equipment: ['barbell'] } },
      { text: '번갈아 할 때는 엄지가 앞을 향한 채 시작해 팔꿈치가 직각 근처를 지날 때 손바닥이 위를 향하게 돌리는 방식이 연구에서 쓰였습니다.', checks: [], refs: ['marcolin2018'], only: { equipment: ['dumbbell'], variant: ['alternating'] } },
    ],
    movement: [
      { text: '팔꿈치가 펴진 쪽 구간까지 내려야 팔꿈치 쪽 위팔 근육이 더 컸으므로 아래에서 팔꿈치를 거의 끝까지 펴시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023', 'augustin2025'] },
      { text: '위에서는 팔꿈치를 끝까지 굽히는 것이 기준입니다.', checks: ['topFlexion'], refs: ['augustin2025'] },
      { text: '위팔은 몸통 옆에 둔 채 팔꿈치만 움직이는 것이 기준입니다.', checks: ['upperArmDrift'], refs: ['coratella2023', 'augustin2025'], only: { variant: ['standard'] } },
      { text: '내릴 때는 약 2초에 걸쳐 천천히 내리는 것이 기준입니다.', checks: ['descent'], refs: ['augustin2025', 'coratella2023', 'wolf2025'] },
    ],
    mistakes: [
      { text: '반동을 쓰면 힘이 팔 대신 다른 부위로 나뉘어 실릴 수 있으므로 몸통을 뒤로 젖히거나 무릎을 펴며 들어 올리지 않으시길 바랍니다.', checks: ['torsoSwing'], refs: ['augustin2025', 'coratella2023', 'marcolin2018'] },
      { text: '어깨를 으쓱하거나 목을 젖히는 것은 바른 자세 기준에서 벗어나므로 하지 않으시길 바랍니다.', checks: [], refs: ['augustin2025', 'coratella2023'] },
      { text: '팔꿈치를 굽힌 쪽 절반만 반복하면 펴진 쪽 구간을 반복할 때보다 근육이 덜 컸으므로 위쪽에서만 짧게 반복하지 않으시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023'] },
    ],
  },
  hammerCurl: {
    setup: [
      { text: '발을 어깨너비나 엉덩이 너비로 벌리고 무릎을 살짝 굽혀 서는 것이 기준입니다.', checks: [], refs: ['augustin2025'] },
      { text: '엄지가 위를 향하도록 손바닥을 몸 쪽으로 마주 보게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['coratella2023', 'chen2026'] },
      { text: '엄지가 위를 향하게 쥐면 손바닥이나 손등이 위를 향할 때보다 팔꿈치를 굽히는 힘이 크게 나왔습니다.', checks: [], refs: ['chen2026'] },
    ],
    movement: [
      { text: '팔꿈치가 펴진 쪽 구간까지 내려야 팔꿈치 쪽 위팔 근육이 더 컸으므로 아래에서 팔꿈치를 거의 끝까지 펴시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023', 'augustin2025'] },
      { text: '위에서는 팔꿈치를 끝까지 굽히는 것이 기준입니다.', checks: ['topFlexion'], refs: ['augustin2025'] },
      { text: '위팔은 몸통 옆에 둔 채 팔꿈치만 움직이는 것이 기준입니다.', checks: ['upperArmDrift'], refs: ['coratella2023', 'augustin2025'], only: { variant: ['standard'] } },
      { text: '내릴 때는 약 2초에 걸쳐 천천히 내리는 것이 기준입니다.', checks: ['descent'], refs: ['augustin2025', 'coratella2023', 'wolf2025'] },
    ],
    mistakes: [
      { text: '반동을 쓰면 힘이 팔 대신 다른 부위로 나뉘어 실릴 수 있으므로 몸통을 뒤로 젖히거나 무릎을 펴며 들어 올리지 않으시길 바랍니다.', checks: ['torsoSwing'], refs: ['augustin2025', 'coratella2023', 'marcolin2018'] },
      { text: '어깨를 으쓱하거나 목을 젖히는 것은 바른 자세 기준에서 벗어나므로 하지 않으시길 바랍니다.', checks: [], refs: ['augustin2025', 'coratella2023'] },
      { text: '팔꿈치를 굽힌 쪽 절반만 반복하면 펴진 쪽 구간을 반복할 때보다 근육이 덜 컸으므로 위쪽에서만 짧게 반복하지 않으시길 바랍니다.', checks: ['bottomExtension'], refs: ['sato2021', 'pedrosa2023'] },
    ],
  },
  ropePushdown: {
    setup: [
      { text: '몸통을 곧게 세우고 위팔을 몸통 옆에 붙인 채 시작하는 것이 기준입니다.', checks: ['upperArmForward'], refs: ['augustin2025'] },
    ],
    movement: [
      { text: '위팔은 움직이지 말고 팔꿈치를 펴는 움직임만 일어나게 하시길 바랍니다.', checks: ['upperArmForward'], refs: ['augustin2025'] },
      { text: '되돌아 올라올 때는 팔꿈치를 충분히 굽혀 삼두가 늘어나는 위치까지 오시길 바랍니다.', checks: ['stretch'], refs: ['wolf2025', 'pedrosa2026'] },
      { text: '삼두가 가장 늘어난 위치에서 약 1초 멈추는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '되돌아 올라오는 구간은 약 2초에 걸쳐 천천히 하는 것이 기준입니다.', checks: [], refs: ['augustin2025', 'wolf2025'] },
    ],
    mistakes: [
      { text: '몸을 앞으로 숙이거나 무릎을 굽혀 체중으로 누르면 힘이 삼두 대신 다른 부위로 나뉘어 실릴 수 있으므로 그렇게 하지 않으시길 바랍니다.', checks: ['torsoSwing'], refs: ['augustin2025'] },
      { text: '팔꿈치를 양옆으로 벌리며 누르는 것은 반동을 섞는 방식에 해당하므로 하지 않으시길 바랍니다.', checks: [], refs: ['augustin2025'] },
    ],
  },
  latPulldown: {
    setup: [
      { text: '허벅지를 패드 밑에 고정해 엉덩이가 의자에서 뜨지 않게 하시길 바랍니다.', checks: [], refs: ['padovan2024'] },
      { text: '손 간격과 잡는 방향은 손목과 어깨가 편한 것으로 고르시길 바랍니다.', checks: [], refs: ['buonsenso2025', 'difonza2026'] },
    ],
    movement: [
      { text: '바를 머리 앞으로 지나 가슴 가운데까지 당기시길 바랍니다.', checks: ['behindNeck'], refs: ['padovan2024', 'difonza2026'] },
      { text: '올라갈 때는 팔꿈치가 다 펴질 때까지 바를 끝까지 올리시길 바랍니다.', checks: ['topExtension'], refs: ['padovan2024', 'wolf2025'] },
      { text: '몸통은 살짝만 뒤로 기울이고, 당기는 동안 그 기울기가 커지지 않게 하는 것이 기준입니다.', checks: ['torsoSwing'], refs: ['padovan2024'] },
      { text: '당기기와 놓기는 각각 약 2초에 걸쳐 하는 것이 기준입니다.', checks: [], refs: ['padovan2024', 'buonsenso2025'] },
    ],
    mistakes: [
      { text: '바를 목 뒤로 당기면 들 수 있는 무게가 줄고 당길 때 등 넓은 근육이 덜 쓰였습니다.', checks: ['behindNeck'], refs: ['padovan2024'] },
      { text: '어깨가 충분히 돌아가지 않는데 목 뒤로 당기면 목을 앞으로 숙이게 되므로 피하시길 바랍니다.', checks: ['behindNeck'], refs: ['padovan2024', 'difonza2026'] },
      { text: '몸통을 크게 뒤로 젖혀 당기면 등 넓은 근육은 더 쓰이지 않고 어깨 뒤쪽 근육이 더 쓰였습니다.', checks: [], refs: ['buonsenso2025'] },
    ],
  },
  tbarRow: {
    setup: [
      { text: '엉덩이를 접어 몸통을 숙이고 허리는 곧게 편 채 시작하는 것이 기준입니다.', checks: [], refs: ['fenwick2009'] },
    ],
    movement: [
      { text: '팔꿈치를 굽혀 바를 가슴 쪽으로 당기시길 바랍니다.', checks: ['pullHeight'], refs: ['fenwick2009'] },
      { text: '내릴 때는 팔이 다 펴질 때까지 내려 근육이 가장 늘어난 자세를 지나는 것이 기준입니다.', checks: ['bottomExtension'], refs: ['wolf2025'] },
    ],
    mistakes: [
      { text: '숙여서 당기는 로우는 허리 부담이 커서 허리가 둥글게 말리지 않게 특히 신경 쓰시길 바랍니다.', checks: [], refs: ['fenwick2009'] },
    ],
  },
  romanianDeadlift: {
    setup: [
      { text: '발은 엉덩이 너비로 벌리고 무릎을 살짝 굽힌 채 서시길 바랍니다.', checks: [], refs: ['coratella2022', 'lee2018'] },
      { text: '바는 어깨너비로 잡는 것이 기준입니다.', checks: [], refs: ['coratella2022'], only: { equipment: ['barbell'] } },
      { text: '어깨를 뒤로, 아래로 당긴 채 시작하시길 바랍니다.', checks: [], refs: ['coratella2022'] },
    ],
    movement: [
      { text: '허리를 곧게 편 채 엉덩이를 뒤로 접으며 상체를 숙이시길 바랍니다.', checks: [], refs: ['coratella2022'] },
      { text: '바가 무릎 아래로 내려갈 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['crawford2023', 'coratella2022'] },
      { text: '바(덤벨)를 다리에 붙여 오르내리시길 바랍니다.', checks: ['barDistance'], refs: ['shoji2025'] },
      { text: '내리는 데 약 4~6초를 들이는 것이 연구의 기준입니다.', checks: ['descent'], refs: ['crawford2025', 'crawford2023'] },
    ],
    mistakes: [
      { text: '무릎을 많이 굽혀 내려가면 일반 데드리프트에 가까워져 허벅지 앞 근육이 더 쓰입니다.', checks: ['kneeBend'], refs: ['lee2018'] },
      { text: '맨 위에서 엉덩이와 무릎을 다 펴지 않은 채 다음 반복을 시작하지 않으시길 바랍니다.', checks: ['lockout'], refs: ['coratella2022', 'crawford2023'] },
    ],
  },
  deadlift: {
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
  shoulderPress: {
    setup: [
      { text: '등받이가 있는 벤치에 허리까지 기대어 앉으시길 바랍니다.', checks: [], refs: ['padovan2025', 'luczak2013'] },
      { text: '아래팔이 바닥과 수직이 되도록 덤벨을 잡으시길 바랍니다.', checks: [], refs: ['padovan2025'] },
    ],
    movement: [
      { text: '덤벨을 어깨 높이까지 내리시길 바랍니다.', checks: ['depth'], refs: ['padovan2025', 'androulakiskorakakis2023'] },
      { text: '팔꿈치가 끝까지 펴질 때까지 덤벨을 어깨 바로 위로 미시길 바랍니다.', checks: ['lockout'], refs: ['luczak2013', 'padovan2025'] },
      { text: '올릴 때와 내릴 때 각각 2초쯤 쓰시길 바랍니다.', checks: [], refs: ['padovan2025'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022'] },
    ],
    mistakes: [],
  },
  overheadPress: {
    setup: [
      { text: '바는 어깨너비보다 조금 넓게, 손이 어깨 바로 바깥에 오도록 잡으시길 바랍니다.', checks: [], refs: ['padovan2025'] },
      { text: '바를 쇄골 앞 가슴 높이에 두고 아래팔이 바닥과 수직이 되게 하시길 바랍니다.', checks: [], refs: ['padovan2025'] },
    ],
    movement: [
      { text: '팔꿈치가 끝까지 펴질 때까지 밀어 바가 머리 위, 살짝 뒤쪽에 오게 하시길 바랍니다.', checks: ['lockout'], refs: ['padovan2025'] },
      { text: '내릴 때는 2초쯤 걸려 천천히 내리시길 바랍니다.', checks: ['descent'], refs: ['padovan2025'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022'] },
    ],
    mistakes: [],
  },
  overheadTricepsExtension: {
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
  oneArmRow: {
    setup: [],
    movement: [
      { text: '팔꿈치를 굽혀 덤벨을 몸통 쪽으로 곧게 뒤로 당기시길 바랍니다.', checks: ['pullHeight'], refs: ['fenwick2009'] },
      { text: '당길 때는 힘차게 올리려고 하는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '덤벨은 약 2초에 걸쳐 팔이 다 펴질 때까지 내리는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
      { text: '팔이 다 펴진 자세에서 잠깐 멈췄다가 다시 당기는 것이 기준입니다.', checks: [], refs: ['wolf2025'] },
    ],
    mistakes: [
      { text: '당길 때 몸통을 비틀어 열지 않으시길 바랍니다.', checks: ['torsoChange'], refs: ['fenwick2009'] },
    ],
  },
  bulgarianSplitSquat: {
    setup: [
      { text: '뒷발은 등 뒤 벤치 위에 발등을 얹어 두고, 벤치 높이는 정강이 길이 정도로 맞추는 것이 기준입니다.', checks: [], refs: ['aygunpolat2025', 'wang2026'] },
      { text: '앞발은 벤치에서 다리 길이 정도 떨어진 곳에 두는 것이 기준입니다.', checks: ['shortStep'], refs: ['arakawa2025'] },
    ],
    movement: [
      { text: '앞 허벅지가 바닥과 평행해지고 뒷무릎이 바닥에 닿을 듯할 때까지 내려가시길 바랍니다.', checks: ['depth', 'backKnee'], refs: ['aygunpolat2025', 'wang2026'] },
      { text: '엉덩이와 허벅지 뒤 근육을 더 쓰고 싶다면 상체를 앞으로 약 40° 기울인 채 내려가시길 바랍니다.', checks: ['torsoLean'], refs: ['aygunpolat2025', 'arakawa2025'] },
      { text: '내려가는 데 약 2초를 들여 천천히 내려가는 것이 기준입니다.', checks: [], refs: ['wang2026', 'arakawa2025'] },
    ],
    mistakes: [
      { text: '앞발을 벤치에 너무 가깝게 두지 않으시길 바랍니다. 앞발이 벤치에 가까우면 앞다리 엉덩이 근육 부담이 작아집니다.', checks: ['shortStep'], refs: ['arakawa2025'] },
    ],
  },
  hipThrust: {
    setup: [
      { text: '발은 어깨너비의 1~1.5배로 벌리는 것이 기준입니다.', checks: [], refs: ['plotkin2023'] },
      { text: '엉덩이를 다 올렸을 때 정강이가 바닥과 수직이 되는 곳에 발을 두시길 바랍니다.', checks: ['shinAngle'], refs: ['plotkin2023'] },
    ],
    movement: [
      { text: '맨 위에서 허벅지가 바닥과 평행이 될 때까지 엉덩이를 올리시길 바랍니다.', checks: ['lockout'], refs: ['plotkin2023'] },
      { text: '약 1초에 올리고 약 2초에 걸쳐 내리는 것이 기준입니다.', checks: [], refs: ['plotkin2023'] },
      { text: '내릴 때는 엉덩이와 원판이 바닥에 잠깐 닿을 만큼 내리는 것이 기준입니다.', checks: [], refs: ['plotkin2023'], only: { equipment: ['barbell'] } },
      { text: '세트는 바른 자세로 한 번 더 올릴 수 없을 때까지 하는 것이 연구의 기준입니다.', checks: ['fatigue'], refs: ['plotkin2023'] },
    ],
    mistakes: [
      { text: '몸통과 골반을 크게 움직여 엉덩이를 밀어 올리지 않으시길 바랍니다.', checks: [], refs: ['plotkin2023'] },
    ],
  },
  invertedRow: {
    setup: [
      { text: '바를 엉덩이 높이 정도에 두고 그 아래에 누워 손등이 보이게 바를 잡으시길 바랍니다.', checks: [], refs: ['snarr2013'] },
      { text: '쉬운 단계에서는 무릎을 직각으로 굽히고 발바닥을 바닥에 대는 것이 기준입니다.', checks: [], refs: ['snarr2013', 'fenwick2009'] },
      { text: '몸은 판자처럼 곧고 단단하게 유지하시길 바랍니다.', checks: ['bodyLine'], refs: ['snarr2013', 'fenwick2009'] },
    ],
    movement: [
      { text: '가슴이 손 높이에 닿을 때까지 몸을 당기시길 바랍니다.', checks: ['pullHeight'], refs: ['snarr2013'] },
      { text: '내려올 때는 천천히 팔이 다 펴진 처음 자세로 돌아가시길 바랍니다.', checks: [], refs: ['snarr2013'] },
    ],
    mistakes: [
      { text: '허리를 과하게 젖혀 버티지 않으시길 바랍니다.', checks: [], refs: ['fenwick2009'] },
    ],
  },
  inclineDumbbellPress: {
    setup: [
      { text: '벤치 등받이를 약 45도로 세우시길 바랍니다.', checks: [], refs: ['chaves2020', 'luczak2013'] },
      { text: '두 발은 바닥에 평평하게 두시길 바랍니다.', checks: [], refs: ['chaves2020'] },
    ],
    movement: [
      { text: '덤벨이 가슴 높이에 올 때까지 내리시길 바랍니다.', checks: ['depth'], refs: ['chaves2020', 'androulakiskorakakis2023'] },
      { text: '내릴 때는 2초쯤 걸려 천천히 내리시길 바랍니다.', checks: ['descent'], refs: ['chaves2020'] },
      { text: '맨 위에서는 팔꿈치를 끝까지 펴 덤벨을 어깨 바로 위에 두시길 바랍니다.', checks: ['lockout'], refs: ['luczak2013', 'chaves2020'] },
      { text: '한 세트는 더 하기 어려울 만큼 가까이 가서 끝내시길 바랍니다.', checks: ['fatigue'], refs: ['refalo2022', 'chaves2020'] },
    ],
    mistakes: [
      { text: '등받이를 거의 세워 앉으면 가슴보다 어깨 앞쪽 근육이 더 쓰이므로 너무 높이 세우지 않으시길 바랍니다.', checks: [], refs: ['luczak2013'] },
    ],
  },
  preacherCurl: {
    setup: [
      { text: '팔 뒤쪽을 받침대에 대고 손바닥이 위를 향하게 덤벨을 쥐시길 바랍니다.', checks: [], refs: ['sato2021', 'zabaletakorta2023'] },
    ],
    movement: [
      { text: '팔꿈치가 펴진 쪽 구간을 반복한 훈련에서 팔꿈치 쪽 위팔 근육이 더 컸으므로 팔꿈치가 거의 다 펴질 때까지 내리시길 바랍니다.', checks: ['bottomExtension'], refs: ['pedrosa2023', 'sato2021'] },
      { text: '위로는 아래팔이 바닥과 수직이 될 때까지 올리는 것이 기준입니다.', checks: [], refs: ['pedrosa2023'] },
      { text: '올리기와 내리기를 각각 약 2초로 하는 것이 기준입니다.', checks: [], refs: ['sato2021'] },
    ],
    mistakes: [
      { text: '위쪽 절반만 짧게 반복하면 아래쪽 구간을 반복할 때보다 근육이 덜 컸으므로 그렇게 하지 않으시길 바랍니다.', checks: ['bottomExtension'], refs: ['pedrosa2023', 'sato2021'] },
      { text: '몸을 뒤로 젖히는 등 다른 동작의 도움을 받은 반복은 바르게 든 것으로 치지 않으므로 그렇게 하지 않으시길 바랍니다.', checks: [], refs: ['pedrosa2023'] },
    ],
  },
  hangingKneeRaise: {
    setup: [
      { text: '팔을 끝까지 편 채 철봉에 매달린 자세에서 시작하는 것이 기준입니다.', checks: [], refs: ['lockie2022'] },
    ],
    movement: [
      { text: '한 번 올린 뒤에는 몸과 팔을 다 편 매달림 자세로 돌아왔다가 다음 반복을 하는 것이 기준입니다.', checks: [], refs: ['lockie2022'] },
    ],
    mistakes: [
      { text: '내려올 때 몸이 시작 자세보다 뒤로 흔들려 넘어가지 않게 하시길 바랍니다.', checks: ['swing'], refs: ['lockie2022'] },
      { text: '다리를 철봉에 걸쳐 쉬지 않으시길 바랍니다.', checks: [], refs: ['lockie2022'] },
    ],
  },
  sidePlank: {
    setup: [
      { text: '옆으로 누워 아래쪽 팔꿈치를 직각으로 굽혀 어깨 바로 아래에 두시길 바랍니다.', checks: [], refs: ['kawama2022', 'turner2026', 'park2024'] },
      { text: '다리는 곧게 펴서 두 발을 포개는 것이 기준입니다.', checks: [], refs: ['turner2026'] },
    ],
    movement: [
      { text: '어깨·엉덩이·발목이 일직선이 되도록 엉덩이를 들어 버티시길 바랍니다.', checks: ['hipLine'], refs: ['kawama2022', 'park2024', 'turner2026'] },
      { text: '버티는 동안 숨을 끝까지 내쉬면 배 근육이 더 많이 쓰였습니다.', checks: [], refs: ['olivalozano2020'] },
    ],
    mistakes: [
      { text: '엉덩이가 바닥 쪽으로 처지거나 위로 들리면 일직선 기준에서 벗어난 것이므로 그 전에 쉬시길 바랍니다.', checks: ['hipLine'], refs: ['park2024'] },
    ],
  },
  calfRaise: {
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
  nordicCurl: {
    setup: [
      { text: '푹신한 받침 위에 무릎을 꿇고 두 발목을 단단히 고정한 채 시작하는 것이 기준입니다.', checks: [], refs: ['maeo2024'] },
      { text: '허벅지와 상체를 세우고 두 팔은 가슴 가까이 모은 채 시작하는 것이 기준입니다.', checks: [], refs: ['maeo2024'] },
      { text: '앞쪽 바닥에 푹신한 매트를 깔아 두는 것이 기준입니다.', checks: [], refs: ['maeo2024'] },
    ],
    movement: [
      { text: '엉덩이와 몸통을 곧게 편 채 무릎에서부터 앞으로 천천히 기울이시길 바랍니다.', checks: ['hipBreak'], refs: ['maeo2024'] },
      { text: '내려가는 데 약 4초가 걸리도록 끝까지 버티는 것이 기준입니다.', checks: ['lowerTime'], refs: ['maeo2024'] },
    ],
    mistakes: [
      { text: '엉덩이를 뒤로 빼며 꺾은 채 내려가지 않으시길 바랍니다.', checks: ['hipBreak'], refs: ['maeo2024'] },
    ],
  },
  gluteBridge: {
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
};
