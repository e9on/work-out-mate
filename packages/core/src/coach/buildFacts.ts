import { evidenceFor } from './evidence';
import type { CoachFacts, ConclusionKind, ExerciseSummary } from './types';

// 문턱값 — 앱 기준(숫자 근거 없음)
const RATE_STEP = 0.1; // 앱 기준: 덜 앉은 반복·뒤꿈치 들림 비율 10%p
const DESCENT_STEP = 0.3; // 앱 기준: 평균 내려가는 시간 0.3초
const DESCENT_MIN = 2.0; // 앱 기준: 2.0초 미만으로 빨라지면 나빠짐
const COLLAPSE_STEP = 5; // 앱 기준: 세트 후반 무너짐 5°
const REPS_STEP = 0.1; // 앱 기준: 총 반복 10%
const WEIGHT_STEP = 0.5; // 앱 기준: 무게 0.5kg
const UNJUDGED_MAX = 0.5; // 앱 기준: 판정 못 한 반복 50% 초과면 camera
const EPS = 1e-9;

type Change = 'better' | 'worse' | 'same';
type Ratio = { count: number; total: number };

const BIAS_NAME = { hip: '엉덩이 위주', neutral: '균형', knee: '무릎 위주' } as const;

const fmtKg = (kg: number) => (Number.isInteger(kg) ? String(kg) : kg.toFixed(1));
const fmtSec = (s: number) => s.toFixed(1);
const fmtRatio = (m: Ratio) => `${m.total}회 중 ${m.count}회`;
const totalReps = (s: ExerciseSummary) => s.repsPerSet.reduce((a, b) => a + b, 0);
/** 오늘과 지난번 모두 무게 기록이 없음(맨몸 운동). 무게 문구를 쓰지 않는다. */
const bodyweight = (t: ExerciseSummary, l: ExerciseSummary) => t.weightKg === null && l.weightKg === null;

/** 받침이 없거나 ㄹ이면 '로', 아니면 '으로'. */
function ro(word: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return '로';
  const jong = code % 28;
  return jong === 0 || jong === 8 ? '로' : '으로';
}

function record(s: ExerciseSummary): Record<string, string> {
  const r: Record<string, string> = { 날짜: s.date };
  if (s.weightKg !== null) r['무게'] = `${fmtKg(s.weightKg)}kg`;
  if (s.repsPerSet.length > 0) r['세트'] = `${s.repsPerSet.length}세트 ${s.repsPerSet.join('·')}회`;
  if (s.shallow) r['덜 앉은 반복'] = fmtRatio(s.shallow);
  if (s.avgDescentSec !== null) r['평균 내려가는 시간'] = `${fmtSec(s.avgDescentSec)}초`;
  if (s.heel) r['뒤꿈치 들림'] = fmtRatio(s.heel);
  if (s.lateCollapseDeg !== null) {
    const setName = s.repsPerSet.length > 0 ? `${s.repsPerSet.length}세트` : '마지막 세트';
    const deg = Math.round(s.lateCollapseDeg);
    r['세트 후반 무너짐'] = `${setName} 마지막 3회에서 깊이가 처음보다 ${Math.abs(deg)}° ${deg >= 0 ? '얕아짐' : '깊어짐'}`;
  }
  if (s.unjudged) r['판정 못 한 반복'] = fmtRatio(s.unjudged);
  if (s.bias) r['스쿼트 유형'] = BIAS_NAME[s.bias];
  return r;
}

/** 비율이 10%p 이상 늘면 worse(나쁜 일이 늘어남), 줄면 better. */
function rateChange(t: Ratio | null, l: Ratio | null): Change {
  if (!t || !l || t.total <= 0 || l.total <= 0) return 'same';
  const d = t.count / t.total - l.count / l.total;
  if (d >= RATE_STEP - EPS) return 'worse';
  if (d <= -RATE_STEP + EPS) return 'better';
  return 'same';
}

function ratioSentence(subject: string, t: Ratio, l: Ratio, ch: Change): string {
  const verb = ch === 'worse' ? '늘었습니다' : '줄었습니다';
  const countAgrees = ch === 'worse' ? t.count > l.count : t.count < l.count;
  if (countAgrees) return `${subject}이 ${l.count}회에서 ${t.count}회로 ${verb}`;
  // 반복 수가 달라 횟수와 비율 방향이 어긋나면 양쪽을 모두 쓴다.
  return `${subject} 비율이 ${fmtRatio(l)}에서 ${fmtRatio(t)}로 ${verb}`;
}

type Compare = {
  weight: 'up' | 'down' | 'same' | 'unknown';
  shallow: Change;
  heel: Change;
  descent: Change;
  lateCollapse: Change;
  reps: Change;
  biasChanged: boolean;
  better: string[];
  worse: string[];
};

function compare(t: ExerciseSummary, l: ExerciseSummary): Compare {
  let weight: Compare['weight'] = 'unknown';
  if (t.weightKg === null && l.weightKg === null) weight = 'same';
  else if (t.weightKg !== null && l.weightKg !== null) {
    const d = t.weightKg - l.weightKg;
    weight = d >= WEIGHT_STEP - EPS ? 'up' : d <= -WEIGHT_STEP + EPS ? 'down' : 'same';
  }

  const shallow = rateChange(t.shallow, l.shallow);
  const heel = rateChange(t.heel, l.heel);

  let descent: Change = 'same';
  if (t.avgDescentSec !== null && l.avgDescentSec !== null) {
    const d = t.avgDescentSec - l.avgDescentSec;
    if (d >= DESCENT_STEP - EPS) descent = 'better';
    // 0.3초 이상 빨라졌고 오늘 2.0초 미만이면 나빠짐
    else if (d <= -DESCENT_STEP + EPS && t.avgDescentSec < DESCENT_MIN) descent = 'worse';
  }

  let lateCollapse: Change = 'same';
  // 판정은 문장에 쓰는 반올림한 정수 값으로 한다. 음수(끝에서 오히려 깊어짐)는 무너짐 없음이다.
  // 나빠짐: 오늘 5° 이상 무너졌고 지난번보다 5° 이상 큼. 좋아짐: 지난번 5° 이상이었고 오늘이 5° 이상 작음.
  const tc = t.lateCollapseDeg === null ? null : Math.round(t.lateCollapseDeg);
  const lc = l.lateCollapseDeg === null ? null : Math.round(l.lateCollapseDeg);
  if (tc !== null && lc !== null) {
    if (tc >= COLLAPSE_STEP && tc - lc >= COLLAPSE_STEP) lateCollapse = 'worse';
    else if (lc >= COLLAPSE_STEP && lc - tc >= COLLAPSE_STEP) lateCollapse = 'better';
  }

  let reps: Change = 'same';
  const tr = totalReps(t);
  const lr = totalReps(l);
  if (t.repsPerSet.length > 0 && l.repsPerSet.length > 0 && lr > 0) {
    const d = (tr - lr) / lr;
    reps = d >= REPS_STEP - EPS ? 'better' : d <= -REPS_STEP + EPS ? 'worse' : 'same';
  }

  const biasChanged = t.bias !== null && l.bias !== null && t.bias !== l.bias;

  const better: string[] = [];
  const worse: string[] = [];
  const push = (ch: Change, s: string) => (ch === 'better' ? better : worse).push(s);
  if (reps !== 'same') push(reps, `총 반복이 ${lr}회에서 ${tr}회로 ${reps === 'better' ? '늘었습니다' : '줄었습니다'}`);
  if (shallow !== 'same') push(shallow, ratioSentence('덜 앉은 반복', t.shallow!, l.shallow!, shallow));
  if (descent !== 'same') {
    push(descent, `평균 내려가는 시간이 ${fmtSec(l.avgDescentSec!)}초에서 ${fmtSec(t.avgDescentSec!)}초로 ${descent === 'better' ? '느려졌습니다' : '빨라졌습니다'}`);
  }
  if (heel !== 'same') {
    push(heel, ratioSentence('뒤꿈치가 들린 반복', t.heel!, l.heel!, heel));
  }
  // 음수 각도는 비교 문장에 쓰지 않는다(무너짐 없음이라 "-4°에서" 같은 말은 틀린 인상을 준다).
  if (lateCollapse === 'worse') {
    const lead = weight === 'same' && !bodyweight(t, l) ? '무게는 같은데 ' : '';
    const nums = lc! >= 0 ? `${lc}°에서 ${tc}°` : `오늘 ${tc}°`;
    worse.push(`${lead}마지막 세트 후반에 깊이가 더 많이 무너졌습니다(${nums})`);
  }
  if (lateCollapse === 'better') {
    const nums = tc! >= 0 ? `${lc}°에서 ${tc}°` : `지난번 ${lc}°`;
    better.push(`마지막 세트 후반에 깊이가 덜 무너졌습니다(${nums})`);
  }

  return { weight, shallow, heel, descent, lateCollapse, reps, biasChanged, better, worse };
}

export function buildCoachFacts(today: ExerciseSummary, last: ExerciseSummary | null): CoachFacts {
  const base = {
    운동: today.label,
    오늘: record(today),
    지난번: last ? record(last) : null,
  };
  const finish = (
    kind: ConclusionKind,
    결론: string,
    better: string[],
    worse: string[],
    mustTerms: string[] = [],
    forbidden: string[] = [],
  ): CoachFacts => ({
    ...base,
    '좋아진 점': better,
    '나빠진 점': worse,
    결론,
    근거: evidenceFor(kind, today.exercise),
    kind,
    mustTerms,
    forbidden,
  });

  // 1 camera
  const u = today.unjudged;
  if (u && u.total > 0 && u.count / u.total > UNJUDGED_MAX) {
    return finish(
      'camera',
      `이번에는 ${u.count}회를 판정하지 못했습니다. 다음 운동은 폰을 몸 바로 옆 허리 높이에 두고 몸 전체가 화면에 들어오게 하십시오`,
      [], [], ['화면'], ['좋아졌', '나빠졌'],
    );
  }

  // 2 first
  if (!last) {
    const 결론 = today.shallow && today.shallow.count > 0
      ? '첫 기록입니다. 다음 운동에서는 덜 앉은 반복을 줄이는 것을 목표로 하십시오'
      : '첫 기록입니다. 다음 운동에서도 같은 자세로 기록을 쌓으십시오';
    return finish('first', 결론, [], [], ['첫'], ['좋아졌', '나빠졌']);
  }

  const c = compare(today, last);
  const { better, worse } = c;
  const postureWorse = c.shallow === 'worse' || c.heel === 'worse';
  const postureBetter = !postureWorse && (c.shallow === 'better' || c.heel === 'better');
  const worseKeys = (['shallow', 'heel', 'descent', 'lateCollapse', 'reps'] as const).filter((k) => c[k] === 'worse');
  const betterKeys = (['shallow', 'heel', 'descent', 'lateCollapse', 'reps'] as const).filter((k) => c[k] === 'better');

  // 3 weightUpWorse / 4 weightUpOk (무게 올림이면 둘 다 non-null)
  if (c.weight === 'up') {
    const lk = `${fmtKg(last.weightKg!)}kg`;
    const tk = `${fmtKg(today.weightKg!)}kg`;
    if (postureWorse) {
      const shallowWorse = c.shallow === 'worse';
      const what = shallowWorse ? '깊이가 얕아졌습니다' : '뒤꿈치가 더 자주 들렸습니다';
      const goal = shallowWorse ? '평행 깊이를 먼저 지키십시오' : '뒤꿈치를 붙인 자세를 먼저 지키십시오';
      return finish(
        'weightUpWorse',
        `아직 무게를 올릴 때가 아닙니다. 다음 운동은 ${lk}으로 ${goal}`,
        better,
        [...worse, `무게를 ${lk}에서 ${tk}으로 올린 뒤 ${what}`],
        [lk],
        [`${tk}을 유지`, '무게를 더 올리'],
      );
    }
    return finish(
      'weightUpOk',
      `새 무게에 잘 적응하고 있습니다. 다음 운동도 ${tk}으로 같은 자세를 지키십시오`,
      [`무게를 ${lk}에서 ${tk}으로 올렸습니다`, ...better],
      worse,
      [tk],
    );
  }

  // 5 weightDownBetter
  if (c.weight === 'down' && postureBetter) {
    return finish('weightDownBetter', '이 무게에서 자세를 지키고 있습니다. 같은 자세를 두 번 더 지키면 무게를 다시 올려 보십시오', better, worse);
  }

  // 6 fatigue
  if (c.lateCollapse === 'worse' && c.weight === 'same') {
    const lead = bodyweight(today, last) ? '' : '무게 때문이 아니라 ';
    return finish(
      'fatigue',
      `${lead}피로가 쌓인 것으로 보입니다. 마지막 세트는 깊이가 무너지기 전에 멈추고, 충분히 쉬고 운동하십시오`,
      better, worse, ['피로'],
    );
  }

  // 7 condition
  if (worseKeys.length >= 2 && c.reps === 'worse') {
    return finish('condition', '오늘은 컨디션이 떨어진 것으로 보입니다. 충분히 쉰 뒤 지난번 기록을 다시 목표로 하십시오', better, worse, ['쉬', '쉰']);
  }

  // 8 tempo
  if (worseKeys.length === 1 && worseKeys[0] === 'descent') {
    return finish('tempo', '다음 운동은 2초 이상 천천히 내려가십시오', better, worse, ['2초']);
  }

  // 9 heel
  if (c.heel === 'worse') {
    return finish('heel', '다음 운동은 발 전체로 바닥을 누르며 뒤꿈치를 붙이십시오', better, worse, ['뒤꿈치']);
  }

  // 10 allBetter (무게를 내렸으면 자세가 좋아진 경우 5에서 끝났고, 나머지는 keepGoing으로 간다)
  if (worseKeys.length === 0 && betterKeys.length >= 2 && c.weight !== 'down') {
    return finish('allBetter', '나빠진 항목 없이 좋아졌습니다. 다음 운동은 무게를 더하거나 실패 가까이까지 반복하십시오', better, worse, ['좋아']);
  }

  // 11 biasInfo
  if (c.biasChanged && worseKeys.length === 0 && betterKeys.length === 0) {
    const name = BIAS_NAME[today.bias!];
    return finish(
      'biasInfo',
      `자세 문제는 없습니다. 스쿼트 유형이 ${name}${ro(name)} 바뀌었지만 오류가 아닙니다`,
      better, worse, ['오류가 아'], ['고치', '잘못', '교정'],
    );
  }

  // 12 keepGoing
  return finish('keepGoing', '지난번과 비슷하게 운동했습니다. 다음 운동도 같은 깊이와 속도를 지키십시오', better, worse);
}
