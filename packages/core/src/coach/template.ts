import type { ExerciseId } from '../exercises/definitions';
import { CATALOG, type ExerciseEntry } from '../exercises/catalog';
import { COACH_TEXT_MAX_LEN } from './shared';
import type { CoachFacts } from './types';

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
/** 첫 기록 끝에 붙이는 안내(지난번이 없어 비교하지 못한 것을 알려 준다). */
const FILLER_FIRST = '다음 기록부터는 지난번 기록과 비교해 알려 드리겠습니다';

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

/** 결론을 문장으로 나눈다("…니다. " 경계). 마지막 문장이 권유, 앞 문장들은 사실(걸린 횟수·무게 바꿈·판정 못 함)이다. */
function conclusionSentences(c: string): string[] {
  return c.split(/(?<=니다)\.\s+/).map((x) => x.trim()).filter((x) => x.length > 0);
}

const hasFinal = (w: string): boolean => {
  const c = w.charCodeAt(w.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
};

/** "{주어}가 {A}에서 {B}로 줄었습니다/늘었습니다" 꼴(좋아진·나빠진 점 문장). 다른 꼴은 묶지 않는다. */
const CHANGE = /^(.+?)(?:이|가) (\S+(?:회|세트)(?: 중 \S+(?:회|세트))?에서 \S+(?:회|세트)(?: 중 \S+(?:회|세트))?로) (줄었습니다|늘었습니다)$/;

/** 묶을 크기: 셋까지 한 문장, 넷은 둘씩, 그 위는 셋씩(하나만 남지 않게). */
function chunkSizes(n: number): number[] {
  const out: number[] = [];
  let left = n;
  while (left > 0) {
    const k = left === 4 ? 2 : Math.min(3, left);
    out.push(k);
    left -= k;
  }
  return out;
}

/**
 * 같은 방향 문장을 묶는다(2026-12-29: "…줄었습니다"가 네 번 이어지던 것).
 * "A는 12회에서 0회로, B는 8회에서 0회로 줄었습니다". 꼴이 다른 문장은 그대로 둔다.
 */
function groupChanges(lines: string[]): string[] {
  const out: string[] = [];
  let run: { sub: string; range: string; verb: string; raw: string }[] = [];
  const flush = () => {
    let i = 0;
    for (const k of chunkSizes(run.length)) {
      const part = run.slice(i, i + k);
      i += k;
      if (part.length === 1) out.push(part[0]!.raw);
      else out.push(`${part.map((x) => `${x.sub}${hasFinal(x.sub) ? '은' : '는'} ${x.range}`).join(', ')} ${part[0]!.verb}`);
    }
    run = [];
  };
  for (const raw of lines) {
    const m = CHANGE.exec(raw.trim());
    if (m && (run.length === 0 || run[0]!.verb === m[3])) {
      run.push({ sub: m[1]!, range: m[2]!, verb: m[3]!, raw });
      continue;
    }
    flush();
    if (m) run.push({ sub: m[1]!, range: m[2]!, verb: m[3]!, raw });
    else out.push(raw);
  }
  flush();
  return out;
}

/** 공백을 뺀 가장 긴 공통 부분 문자열의 길이 */
function overlap(a: string, b: string): number {
  const x = a.replace(/\s/g, '');
  const y = b.replace(/\s/g, '');
  let best = 0;
  for (let i = 0; i < x.length; i++) {
    for (let j = i + best + 1; j <= x.length; j++) {
      if (y.includes(x.slice(i, j))) best = j - i;
      else break;
    }
  }
  return best;
}
/** 이유 없이 기준만 말하는 근거가 권유와 같은 말을 되풀이하면 뺀다(2026-12-29). 이유가 든 근거는 남긴다. */
const REPEATS = 6;
const restatesAdvice = (ev: string, advice: string): boolean => /기준|기본/.test(ev) && overlap(ev, advice) >= REPEATS;

/**
 * 운동 뒤 코치 말(2026-12-29부터 LLM 없이 이것만 쓴다). CoachFacts의 문장을 이어 붙이고 숫자를 새로 만들지 않는다.
 * 순서: 첫 기록 머리 → 무게 바꿈 → 좋아진 점(묶음) → "다만" 나빠진 점(묶음) → 결론의 사실 문장 → 근거 한 문장 → 권유 → (첫 기록) 다음 비교 안내.
 * 길이를 채우려고 문장을 더 붙이지 않는다.
 */
export function renderTemplate(f: CoachFacts): string {
  const head: string[] = [];
  let conclusion = f.결론.trim();
  const first = f.지난번 === null;
  if (first) {
    head.push('첫 기록입니다.');
    conclusion = conclusion.replace(/^첫 기록입니다\.\s*/, '');
    const set = f.오늘['세트'];
    if (set?.includes('버틴 시간')) head.push(`오늘 ${f.운동} 기록은 ${set}입니다.`);
    else if (set) head.push(`오늘은 ${f.운동} ${set}를 했습니다.`);
  }
  const parts = conclusionSentences(conclusion);
  const factLines = parts.slice(0, -1);
  const advice = parts.length > 0 ? parts[parts.length - 1]! : '';
  // 무게를 바꾼 사실이 먼저 와야 뒤의 변화가 그 결과로 읽힌다
  const isWeight = (x: string) => x.trim().startsWith('무게를');
  const all = [...f['좋아진 점'], ...f['나빠진 점'], ...factLines];
  const weight = all.filter(isWeight).map(sentence);
  const good = groupChanges(f['좋아진 점'].filter((x) => !isWeight(x))).map(sentence);
  const bad = groupChanges(f['나빠진 점'].filter((x) => !isWeight(x))).map(sentence);
  if (good.length > 0 && bad.length > 0) bad[0] = `다만 ${bad[0]}`;
  const facts = factLines.filter((x) => !isWeight(x)).map(sentence);
  // 관련 항목이 없는 결론(이어 가기)은 그 운동의 대표 근거가 결론과 상관없어 붙이지 않는다
  const evidence = f.kind === 'keepGoing' ? [] : f.근거.filter((e) => !restatesAdvice(e, advice)).slice(0, 1).map(sentence);
  const tail = advice ? [sentence(advice)] : [];
  const after = first ? [period(FILLER_FIRST)] : [];
  const build = (ev: string[]) => [...head, ...weight, ...good, ...bad, ...facts, ...ev, ...tail, ...after].join(' ');
  const text = build(evidence);
  return text.length > COACH_TEXT_MAX_LEN ? build([]) : text;
}
