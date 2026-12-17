import type { ExerciseId } from '../exercises/definitions';
import { CATALOG, type ExerciseEntry } from '../exercises/catalog';
import { COACH_TEXT_MAX_LEN, COACH_TEXT_MIN_LEN } from './shared';
import type { CoachFacts } from './types';
import { exerciseFromName } from './vocab';

const ENTRIES: readonly ExerciseEntry[] = CATALOG;

/**
 * 결론별 근거만으로 120자가 안 되는 운동(근거 문장이 1~2개뿐인 푸시업·턱걸이 등)을 위한 채움 문장.
 * 운동에 맞는 일반 근거를 먼저, 그래도 모자라면 숫자·평가어 없는 안내 문장을 쓴다.
 * T2(C5): "실패 가까이까지 하면 가벼운 무게로도…"는 채움에 쓰지 않는다(맨몸·버티기·안전 안내 운동·피로 결론과 어긋난다).
 * 그 문장은 evidenceFor가 모두 좋아짐 결론의 근거에 넣을 때만 나온다.
 * 값은 운동 파일의 coach.evidence.extra.
 */
export const EXTRA_EVIDENCE: Partial<Record<ExerciseId, string[]>> = Object.fromEntries(
  ENTRIES.flatMap((e) => (e.coach.evidence.extra ? [[e.id, [...e.coach.evidence.extra]]] : [])),
);
const FILLER_FIRST = '다음 기록부터는 지난번 기록과 비교해 알려 드리겠습니다';
/** 촬영 권고(폰을 옮기라는 결론)에는 쓰지 않는다(C5). */
const FILLER = '다음 운동도 같은 위치에서 촬영하면 지난번과 더 정확하게 비교할 수 있습니다';
/** 근거가 적은 운동(아직 운동별 근거 표가 없는 운동 등)에서 120자를 채우는 마지막 문장. */
const FILLER_MORE = '기록을 꾸준히 쌓으면 자세가 어떻게 바뀌는지 더 잘 볼 수 있습니다';

function period(s: string): string {
  const t = s.trim();
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * 사실 문장을 문단 문장으로 다듬는다. 숫자는 그대로 둔다.
 * - 끝이 괄호로 끝나는 문장("…했습니다(3°에서 11°)")은 끝말 검사('니다'로 끝남)에 걸리므로 괄호 안을 다음 문장으로 뺀다.
 */
function sentence(s: string): string {
  let t = s.trim();
  const m = /^(.+니다)\(([^()]+)\)$/.exec(t);
  if (m) t = `${m[1]}. ${m[2]}입니다`;
  return period(t);
}

const NUM = /\p{Nd}+(?:\.\p{Nd}+)?/gu;
/** 입력 JSON에 없는 숫자가 든 근거는 길이 채우기에 쓰지 않는다(지어낸 숫자 검사에 걸리므로). */
function numbersIn(f: CoachFacts): Set<string> {
  const inp = JSON.stringify([f.운동, f.오늘, f.지난번, f['좋아진 점'], f['나빠진 점'], f.결론, f.근거]);
  return new Set(inp.match(NUM) ?? []);
}

/** 결론을 문장으로 나눈다("…니다. " 경계). 마지막 문장이 권유, 앞 문장들은 사실(걸린 횟수·무게 바꿈·판정 못 함)이다. */
function conclusionSentences(c: string): string[] {
  return c.split(/(?<=니다)\.\s+/).map((x) => x.trim()).filter((x) => x.length > 0);
}

/**
 * LLM 답이 검사에 걸렸을 때 대신 보여 주는 문단.
 * CoachFacts의 문장을 그대로 이어 붙이고 숫자를 새로 만들지 않는다.
 * 순서(C5): 첫 기록 머리 → 좋아진 점 → 나빠진 점 → 결론의 사실 문장 → 근거 → 결론의 권유 문장.
 */
export function renderTemplate(f: CoachFacts): string {
  const head: string[] = [];
  let conclusion = f.결론.trim();
  if (f.지난번 === null) {
    head.push('첫 기록입니다.');
    conclusion = conclusion.replace(/^첫 기록입니다\.\s*/, '');
    const set = f.오늘['세트'];
    if (set?.includes('버틴 시간')) head.push(`오늘 ${f.운동} 기록은 ${set}입니다.`);
    else if (set) head.push(`오늘은 ${f.운동} ${set}를 했습니다.`);
  }
  const good = f['좋아진 점'].map(sentence);
  const bad = f['나빠진 점'].map(sentence);
  const parts = conclusionSentences(conclusion);
  const facts = parts.slice(0, -1).map(sentence);
  const concl = parts.length > 0 ? [sentence(parts[parts.length - 1]!)] : [];
  // fabrication.ts의 isCameraConclusion과 다르다: 그쪽은 kind가 있으면 kind만 보지만, 여기는 kind가 camera가 아니어도 결론에 '판정하지 못했습니다'가 있으면 카메라 결론으로 본다(문장 틀 시험이 고정한 동작).
  const camera = f.kind === 'camera' || f.결론.includes('판정하지 못했습니다');

  const given = f.근거.map(sentence);
  // 운동 id는 이름으로 정한다(평가 세트는 운동 이름만 있다). 모르는 운동은 운동과 상관없는 일반 근거만 쓴다.
  const ex = exerciseFromName(f.운동);
  // 길이 채우기에는 결론과 상관없는 다른 항목 근거를 쓰지 않는다. 운동별 일반 채움 문장과 안내 문장만 쓴다.
  const extra = [...((ex && EXTRA_EVIDENCE[ex]) || []), ...(camera ? [] : [f.지난번 === null ? FILLER_FIRST : FILLER]), FILLER_MORE];
  const nums = numbersIn(f);
  const usable = extra.filter((s) => (s.match(NUM) ?? []).every((n) => nums.has(n)));
  const evidence = [...new Set([...given, ...usable.map(period)])];

  const build = (n: number) => [...head, ...good, ...bad, ...facts, ...evidence.slice(0, n), ...concl].join(' ');
  // 근거는 먼저 한 문장만 쓰고, 120자 미만이면 더 붙인다.
  let n = Math.min(1, evidence.length);
  while (build(n).length < COACH_TEXT_MIN_LEN && n < evidence.length) n++;
  // 600자를 넘으면 근거부터 줄인다.
  while (build(n).length > COACH_TEXT_MAX_LEN && n > 0) n--;
  return build(n);
}
