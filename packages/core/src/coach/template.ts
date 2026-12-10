import type { ExerciseId } from '../exercises/definitions';
import { EVIDENCE, evidenceFor } from './evidence';
import type { CoachFacts, ConclusionKind } from './types';

const ALL_KINDS: ConclusionKind[] = ['first', 'camera', 'weightUpWorse', 'weightUpOk', 'weightDownBetter', 'judgeWorse', 'guideWorse', 'fatigue', 'allBetter', 'keepGoing'];

/**
 * 결론별 근거만으로 120자가 안 되는 운동(근거 문장이 1~2개뿐인 푸시업·턱걸이 등)을 위한 채움 문장.
 * 운동에 맞는 일반 근거를 먼저, 그래도 모자라면 숫자·평가어 없는 안내 문장을 쓴다.
 */
const EXTRA_EVIDENCE: Partial<Record<ExerciseId, string[]>> = {
  squat: [EVIDENCE.squat_parallel, EVIDENCE.failure],
  pushup: [EVIDENCE.pushup_line, EVIDENCE.failure],
  pullup: [EVIDENCE.failure],
  negative: [EVIDENCE.failure],
};
const FILLER_FIRST = '다음 기록부터는 지난번 기록과 비교해 알려 드리겠습니다';
const FILLER = '다음 운동도 같은 위치에서 촬영하면 지난번과 더 정확하게 비교할 수 있습니다';
/** 근거가 적은 운동(아직 운동별 근거 표가 없는 운동 등)에서 120자를 채우는 마지막 문장. */
const FILLER_MORE = '기록을 꾸준히 쌓으면 자세가 어떻게 바뀌는지 더 잘 볼 수 있습니다';

const MIN_LEN = 120;
const MAX_LEN = 600;

function period(s: string): string {
  const t = s.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * 사실 문장을 문단 문장으로 다듬는다. 숫자는 그대로 둔다.
 * - 끝이 괄호로 끝나는 문장("…했습니다(3°에서 11°)")은 다나까체 끝 검사에 걸리므로 괄호 안을 다음 문장으로 뺀다.
 */
function sentence(s: string): string {
  let t = s.trim();
  const m = /^(.+니다)\(([^()]+)\)$/.exec(t);
  if (m) t = `${m[1]}. ${m[2]}입니다`;
  return period(t);
}

/**
 * 근거 문장을 고르기 위한 운동 id 추정(평가 세트는 운동 이름만 있다).
 * 모르는 운동은 null이고, 그때는 운동과 상관없는 일반 근거만 쓴다(다른 운동의 자세 말이 섞이지 않게).
 */
function exerciseId(name: string): ExerciseId | null {
  if (name.includes('스쿼트')) return 'squat';
  if (name.includes('푸시업')) return 'pushup';
  if (name.includes('네거티브')) return 'negative';
  if (name.includes('턱걸이') || name.includes('풀업')) return 'pullup';
  return null;
}

const NUM = /\p{Nd}+(?:\.\p{Nd}+)?/gu;
/** 입력 JSON에 없는 숫자가 든 근거는 길이 채우기에 쓰지 않는다(지어낸 숫자 검사에 걸리므로). */
function numbersIn(f: CoachFacts): Set<string> {
  const inp = JSON.stringify([f.운동, f.오늘, f.지난번, f['좋아진 점'], f['나빠진 점'], f.결론, f.근거]);
  return new Set(inp.match(NUM) ?? []);
}

/**
 * LLM 답이 검사에 걸렸을 때 대신 보여 주는 문단.
 * CoachFacts의 문장을 그대로 이어 붙이고 숫자를 새로 만들지 않는다.
 */
export function renderTemplate(f: CoachFacts): string {
  const head: string[] = [];
  let conclusion = f.결론.trim();
  if (f.지난번 === null) {
    head.push('첫 기록입니다.');
    conclusion = conclusion.replace(/^첫 기록입니다\.\s*/, '');
    const set = f.오늘['세트'];
    if (set?.startsWith('버틴 시간')) head.push(`오늘 ${f.운동} 기록은 ${set}입니다.`);
    else if (set) head.push(`오늘은 ${f.운동} ${set}를 했습니다.`);
  }
  const good = f['좋아진 점'].map(sentence);
  const bad = f['나빠진 점'].map(sentence);
  const concl = conclusion ? [sentence(conclusion)] : [];

  const given = f.근거.map(sentence);
  const ex = exerciseId(f.운동);
  // 결론에 맞는 근거를 먼저, 그다음 다른 결론의 근거를 길이 채우기용으로 쓴다.
  const pool = ex ? [f.kind, ...ALL_KINDS].flatMap((k) => evidenceFor(k, ex)) : [EVIDENCE.failure];
  const extra = [...((ex && EXTRA_EVIDENCE[ex]) || []), f.지난번 === null ? FILLER_FIRST : FILLER, FILLER_MORE];
  const nums = numbersIn(f);
  const usable = [...pool, ...extra].filter((s) => (s.match(NUM) ?? []).every((n) => nums.has(n)));
  const evidence = [...new Set([...given, ...usable.map(period)])];

  const build = (n: number) => [...head, ...good, ...bad, ...evidence.slice(0, n), ...concl].join(' ');
  // 근거는 먼저 한 문장만 쓰고, 120자 미만이면 더 붙인다.
  let n = Math.min(1, evidence.length);
  while (build(n).length < MIN_LEN && n < evidence.length) n++;
  // 600자를 넘으면 근거부터 줄인다.
  while (build(n).length > MAX_LEN && n > 0) n--;
  return build(n);
}
