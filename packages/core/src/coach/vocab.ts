import type { ExerciseId } from '../exercises/definitions';

/**
 * 운동마다 그 운동에만 쓰는 말(다른 운동 말 검사용). 답에 다른 운동의 낱말이 나오고 입력에 없으면 걸린다.
 * - 오탐이 적은 말만 둔다. 여러 운동에서 쓰는 일상어(팔·다리·무릎·허리·어깨·바닥·위팔·발 중앙)는 넣지 않는다.
 * - '앉'은 스쿼트 말이지만 앉아서 하거나(랫풀다운·컬·레이즈·벤치·플라이·숄더 프레스) "앉듯이"로 설명하는 운동
 *   (런지·불가리안·RDL·데드리프트)도 자기 낱말로 둔다. 그래서 '앉'은 푸시업·턱걸이·네거티브·매달리기·플랭크·푸시다운·티바로우와
 *   오버헤드 프레스(서서)·오버헤드 트라이셉스·원암 로우·힙 쓰러스트 답에서만 걸린다.
 * - '로우'는 '티바로우' 안에 들어 있어 원암 로우 낱말로 두지 않는다(티바로우 답이 걸린다).
 * - 같은 낱말이 여러 운동에 있으면, 현재 운동에 있는 낱말은 검사하지 않는다(예: '버티'는 플랭크·매달리기·네거티브).
 * - 바꾸면 `npm run export-vocab -w packages/core`로 ml/llm_coach/vocab.json을 다시 만든다(테스트가 같은지 확인한다).
 */
export const EXERCISE_VOCAB: Record<ExerciseId, string[]> = {
  squat: ['스쿼트', '앉'],
  pushup: ['푸시업', '팔굽혀펴기'],
  dumbbellBench: ['벤치프레스', '앉'],
  pullup: ['턱걸이', '풀업', '철봉', '매달', '버티'],
  negative: ['네거티브', '턱걸이', '철봉', '매달', '버티'],
  deadHang: ['매달', '철봉', '버티'],
  plank: ['플랭크', '버티'],
  lunge: ['런지', '보폭', '뒷무릎', '앞무릎', '앉'],
  dumbbellFly: ['플라이', '앉'],
  lateralRaise: ['레터럴', '레이즈', '앉'],
  dumbbellCurl: ['덤벨 컬', '앉'],
  hammerCurl: ['해머 컬', '앉'],
  ropePushdown: ['푸시다운', '로프'],
  latPulldown: ['랫풀다운', '앉'],
  tbarRow: ['티바로우', '티바'],
  romanianDeadlift: ['루마니안', '데드리프트', '엉덩이로 접', '앉'],
  deadlift: ['데드리프트', '앉'],
  // 2026-12-11 추가(LLM 학습 범위 밖. 학습 운동 답에 이 말이 나오면 걸리도록 둔다)
  // 숄더 프레스는 등받이 벤치에 앉아서 한다
  shoulderPress: ['숄더 프레스', '앉'],
  overheadPress: ['오버헤드 프레스'],
  overheadTricepsExtension: ['트라이셉스 익스텐션'],
  oneArmRow: ['원암'],
  // 불가리안은 런지와 같은 항목(보폭·뒷무릎·앞무릎)을 보고 런지처럼 "앉듯이" 내려가며, 이름에 '스쿼트'가 들어 있다
  bulgarianSplitSquat: ['불가리안', '스쿼트', '보폭', '뒷무릎', '앞무릎', '앉'],
  hipThrust: ['힙 쓰러스트'],
  // 맨몸 작업 새 운동: 낱말은 Task 8에서 채운다
  invertedRow: [],
  inclineDumbbellPress: [],
  preacherCurl: [],
  hangingKneeRaise: [],
  sidePlank: [],
  calfRaise: [],
  nordicCurl: [],
  gluteBridge: [],
};

/**
 * 운동 이름(화면 이름·평가 세트 '운동'·도구 붙은 이름 exerciseLabel) → id. 앞에서부터 처음 포함되는 말을 쓴다(긴·특정한 이름을 먼저 둔다).
 * 예: '바벨 루마니안 데드리프트'는 '루마니안'이 '데드리프트'보다 먼저 맞는다. '바벨 컬'(덤벨 컬의 바벨 도구)은 따로 둔다.
 * 도구 붙은 모든 이름이 자기 id로 돌아오는지 테스트가 확인한다(otherExercise.test).
 */
export const EXERCISE_NAME_KEYS: [ExerciseId, string][] = [
  // 맨몸 작업 새 운동(낱말은 Task 8에서 채운다). '사이드 플랭크'는 '플랭크'보다 먼저 맞아야 하고, 나머지는 이름이 다른 키를 포함하지 않는다
  ['sidePlank', '사이드 플랭크'],
  ['invertedRow', '인버티드'],
  ['inclineDumbbellPress', '인클라인 덤벨'],
  ['preacherCurl', '프리처'],
  ['hangingKneeRaise', '행잉'],
  ['calfRaise', '카프'],
  ['nordicCurl', '노르딕'],
  ['gluteBridge', '글루트'],
  ['hipThrust', '힙 쓰러스트'],
  ['bulgarianSplitSquat', '불가리안'],
  ['oneArmRow', '원암'],
  ['overheadTricepsExtension', '트라이셉스 익스텐션'],
  ['overheadPress', '오버헤드 프레스'],
  ['shoulderPress', '숄더 프레스'],
  ['romanianDeadlift', '루마니안'],
  ['deadlift', '데드리프트'],
  ['dumbbellBench', '벤치프레스'],
  ['dumbbellFly', '플라이'],
  ['dumbbellCurl', '덤벨 컬'],
  ['dumbbellCurl', '바벨 컬'],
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
