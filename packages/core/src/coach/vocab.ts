import type { ExerciseId } from '../exercises/definitions';

/**
 * 운동마다 그 운동에만 쓰는 말(다른 운동 말 검사용). 답에 다른 운동의 낱말이 나오고 입력에 없으면 걸린다.
 * - 오탐이 적은 말만 둔다. 여러 운동에서 쓰는 일상어(팔·다리·무릎·허리·어깨·바닥)는 넣지 않는다.
 * - 같은 낱말이 여러 운동에 있으면, 현재 운동에 있는 낱말은 검사하지 않는다(예: '버티'는 플랭크·매달리기·네거티브).
 * - 바꾸면 `npm run export-vocab -w packages/core`로 ml/llm_coach/vocab.json을 다시 만든다(테스트가 같은지 확인한다).
 */
export const EXERCISE_VOCAB: Record<ExerciseId, string[]> = {
  squat: ['스쿼트', '앉'],
  pushup: ['푸시업', '팔굽혀펴기'],
  dumbbellBench: ['벤치프레스'],
  pullup: ['턱걸이', '풀업', '철봉', '매달'],
  negative: ['네거티브', '턱걸이', '철봉', '매달', '버티'],
  deadHang: ['매달', '철봉', '버티'],
  plank: ['플랭크', '버티'],
  lunge: ['런지', '보폭', '뒷무릎', '앞무릎'],
  dumbbellFly: ['플라이', '위팔'],
  lateralRaise: ['레터럴', '레이즈', '위팔'],
  dumbbellCurl: ['덤벨 컬', '위팔'],
  hammerCurl: ['해머 컬', '위팔'],
  ropePushdown: ['푸시다운', '로프', '위팔'],
  latPulldown: ['랫풀다운'],
  tbarRow: ['티바로우', '티바'],
  romanianDeadlift: ['루마니안', '데드리프트', '엉덩이로 접'],
  deadlift: ['데드리프트', '발 중앙'],
};

/**
 * 운동 이름(화면 이름·평가 세트 '운동') → id. 앞에서부터 처음 포함되는 말을 쓴다(긴·특정한 이름을 먼저 둔다).
 * 예: '바벨 루마니안 데드리프트'는 '루마니안'이 '데드리프트'보다 먼저 맞는다.
 */
export const EXERCISE_NAME_KEYS: [ExerciseId, string][] = [
  ['romanianDeadlift', '루마니안'],
  ['deadlift', '데드리프트'],
  ['dumbbellBench', '벤치프레스'],
  ['dumbbellFly', '플라이'],
  ['dumbbellCurl', '덤벨 컬'],
  ['hammerCurl', '해머 컬'],
  ['lateralRaise', '레터럴'],
  ['ropePushdown', '푸시다운'],
  ['latPulldown', '랫풀다운'],
  ['tbarRow', '티바로우'],
  ['deadHang', '매달리기'],
  ['plank', '플랭크'],
  ['lunge', '런지'],
  ['negative', '네거티브'],
  ['pullup', '턱걸이'],
  ['pullup', '풀업'],
  ['pushup', '푸시업'],
  ['squat', '스쿼트'],
];

export function exerciseFromName(name: string): ExerciseId | null {
  for (const [id, key] of EXERCISE_NAME_KEYS) if (name.includes(key)) return id;
  return null;
}

/**
 * 답(text)에 나온 다른 운동의 낱말 중 입력(input)에 없는 것(정렬, 중복 없음).
 * current가 null(모르는 운동)이면 모든 운동의 낱말을 본다. checks.py other_exercise와 같다.
 */
export function otherExerciseWords(current: ExerciseId | null, text: string, input: string): string[] {
  const own = new Set(current ? EXERCISE_VOCAB[current] : []);
  const out = new Set<string>();
  for (const [ex, words] of Object.entries(EXERCISE_VOCAB)) {
    if (ex === current) continue;
    for (const w of words) if (!own.has(w) && text.includes(w) && !input.includes(w)) out.add(w);
  }
  return [...out].sort();
}

/** ml/llm_coach/vocab.json 내용(파이썬 checks.py가 읽는다). */
export function vocabExport(): { vocab: Record<ExerciseId, string[]>; names: [ExerciseId, string][] } {
  return { vocab: EXERCISE_VOCAB, names: EXERCISE_NAME_KEYS };
}
