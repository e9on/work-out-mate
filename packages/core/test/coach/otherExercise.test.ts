import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { checkAnswer } from '../../src/coach/checkAnswer';
import type { CoachFacts } from '../../src/coach/types';
import { EXERCISE_VOCAB, exerciseFromName, otherExerciseWords, vocabExport } from '../../src/coach/vocab';
import { COACH_EXERCISE_NAMES } from '../../src/coach/names';
import { EXERCISES, type ExerciseId } from '../../src/exercises/definitions';
import { equipmentsOf, exerciseLabel } from '../../src/exercises/equipment';

const VOCAB_JSON = fileURLToPath(new URL('../../../../ml/llm_coach/vocab.json', import.meta.url));

const pushup: CoachFacts = {
  운동: '푸시업',
  오늘: { 날짜: '12/10', 세트: '3세트 12·12·10회', '덜 내려감': '34회 중 6회' },
  지난번: { 날짜: '12/03', 세트: '3세트 12·12·10회', '덜 내려감': '34회 중 1회' },
  '좋아진 점': [],
  '나빠진 점': ['덜 내려감 반복이 1회에서 6회로 늘었습니다'],
  결론: '다음 운동은 덜 내려감 반복을 줄이는 데 집중하시길 바랍니다',
  근거: ['효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다'],
  kind: 'judgeWorse',
  mustTerms: ['덜 내려감'],
  forbidden: [],
};
const pushupOk =
  '덜 내려감 반복이 1회에서 6회로 늘었습니다. 효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다. ' +
  '가슴이 바닥 가까이 가도록 팔꿈치를 충분히 굽히는 것이 중요합니다. 다음 운동은 덜 내려감 반복을 줄이는 데 집중하시길 바랍니다.';

describe('otherExercise — 다른 운동 말 검사', () => {
  test('검사를 통과하는 푸시업 답', () => {
    expect(checkAnswer(pushup, pushupOk).reasons).toEqual([]);
  });

  test('푸시업 답에 "무릎을 굽혀 앉으십시오"가 있으면 걸린다', () => {
    const r = checkAnswer(pushup, pushupOk.replace('다음 운동은', '힘들면 무릎을 굽혀 앉으십시오. 다음 운동은'));
    expect(r.reasons).toContain('otherExercise');
    expect(r.ok).toBe(false);
  });

  test('스쿼트 답의 "앉"은 걸리지 않는다', () => {
    const squat: CoachFacts = {
      ...pushup,
      운동: '맨몸 스쿼트',
      오늘: { 날짜: '12/10', 세트: '3세트 12·12·10회', '빠른 내림': '34회 중 6회' },
      지난번: { 날짜: '12/03', 세트: '3세트 12·12·10회', '빠른 내림': '34회 중 1회' },
      '나빠진 점': ['빠른 내림 반복이 1회에서 6회로 늘었습니다'],
      결론: '다음 운동은 빠른 내림 반복을 줄이는 데 집중하시길 바랍니다',
      근거: ['연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다'],
      mustTerms: ['빠른 내림'],
    };
    const ans =
      '빠른 내림 반복이 1회에서 6회로 늘었습니다. 연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다. ' +
      '앉을 때 천천히 내려가는 것이 중요합니다. 다음 운동은 빠른 내림 반복을 줄이는 데 집중하시길 바랍니다.';
    expect(checkAnswer(squat, ans).reasons).toEqual([]);
  });

  test('입력에 있는 낱말은 다른 운동 말이어도 걸리지 않는다', () => {
    const f = { ...pushup, 근거: [...pushup.근거, '앉는 동작과 달리 팔로 밉니다'] };
    expect(otherExerciseWords('pushup', '앉는 동작이 아닙니다', JSON.stringify(f))).toEqual([]);
  });

  test('여러 운동에 있는 낱말은 현재 운동 VOCAB에 있으면 검사하지 않는다', () => {
    // '버티'는 플랭크·매달리기 모두에 있다
    expect(EXERCISE_VOCAB.plank).toContain('버티');
    expect(EXERCISE_VOCAB.deadHang).toContain('버티');
    expect(otherExerciseWords('deadHang', '조금 더 오래 버티는 것이 좋습니다', '')).toEqual([]);
    expect(otherExerciseWords('squat', '조금 더 오래 버티는 것이 좋습니다', '')).toEqual(['버티']);
    expect(otherExerciseWords('plank', '철봉에 매달리십시오', '')).toEqual(['매달', '철봉']);
  });

  test('일상어(팔·다리·무릎)는 VOCAB에 없다', () => {
    for (const words of Object.values(EXERCISE_VOCAB)) {
      for (const w of ['팔', '다리', '무릎', '허리', '어깨', '바닥', '위팔', '발 중앙']) expect(words).not.toContain(w);
      for (const w of words) expect([...w].length >= 2 || w === '앉', w).toBe(true);
    }
  });

  test('운동마다 정상 답 예문은 걸리지 않는다(입력에 없어도)', () => {
    const normal: Record<ExerciseId, string[]> = {
      squat: ['체중을 발 중앙에 두십시오', '평행보다 깊게 앉으십시오'],
      pushup: ['가슴을 바닥 가까이까지 내리고 몸을 일직선으로 유지하십시오'],
      dumbbellBench: ['위팔을 몸통에서 너무 벌리지 마십시오', '벤치에 앉은 뒤 누우십시오'],
      pullup: ['꼭대기에서 잠깐 버티십시오', '철봉에 매달린 자세에서 팔을 다 펴십시오'],
      negative: ['철봉에 매달린 자세까지 천천히 버티며 내려오십시오'],
      deadHang: ['팔꿈치를 편 채 철봉에 매달려 버티십시오'],
      plank: ['엉덩이가 처지지 않게 끝까지 버티십시오'],
      lunge: ['뒤로 앉듯이 내려가십시오', '보폭을 넓히고 뒷무릎을 바닥 가까이 내리십시오'],
      dumbbellFly: ['위팔이 바닥과 평행해질 때까지 내리십시오'],
      lateralRaise: ['위팔을 어깨 높이까지 들고, 앉아서 해도 됩니다'],
      dumbbellCurl: ['위팔을 몸통 옆에 고정하십시오'],
      hammerCurl: ['앉아서 위팔을 고정하고 드십시오'],
      ropePushdown: ['위팔을 몸통 옆에 붙이십시오'],
      latPulldown: ['앉아서 허벅지를 패드에 고정하십시오'],
      tbarRow: ['아래에서 팔을 다 펴고 몸통 각도를 유지하십시오'],
      romanianDeadlift: ['바를 발 중앙 위로 붙여 내리십시오', '뒤로 앉듯이 엉덩이를 빼십시오'],
      deadlift: ['바를 발 중앙 위에 두고 앉듯이 바를 잡으십시오'],
      shoulderPress: ['덤벨을 어깨 높이까지 내리십시오'],
      overheadPress: ['바를 쇄골 앞에서 머리 위로 미십시오'],
      overheadTricepsExtension: ['위팔을 머리 옆에 세우고 팔꿈치만 굽히십시오'],
      oneArmRow: ['한 손과 무릎을 벤치에 받치고 팔꿈치를 엉덩이 쪽으로 당기십시오'],
      bulgarianSplitSquat: ['뒷발을 벤치에 올리고 뒷무릎을 바닥 가까이 내리십시오'],
      hipThrust: ['등 윗부분을 벤치에 기대고 엉덩이를 끝까지 올리십시오'],
      invertedRow: ['몸을 곧게 편 채 가슴을 손 높이까지 당기십시오'],
      inclineDumbbellPress: ['덤벨을 가슴 높이까지 내렸다가 끝까지 미십시오'],
      preacherCurl: ['위팔을 받침대에 대고 아래에서 팔꿈치를 끝까지 펴십시오'],
      hangingKneeRaise: ['몸을 흔들지 말고 무릎을 엉덩이 높이까지 올리십시오'],
      sidePlank: ['어깨와 엉덩이와 발목을 일직선으로 유지하십시오'],
      calfRaise: ['뒤꿈치를 끝까지 내렸다가 끝까지 드십시오'],
      nordicCurl: ['엉덩이를 굽히지 말고 천천히 내려가십시오'],
      gluteBridge: ['맨 위에서 엉덩이를 끝까지 올리십시오', '글루트 브리지는 바닥에 누워 합니다'],
      oneArmLatPulldown: ['위에서 팔꿈치를 끝까지 펴고 반동 없이 당기십시오'],
    };
    normal.inclineDumbbellPress.push('기운 벤치에 앉아 등을 기대십시오');
    normal.preacherCurl.push('프리처 벤치에 앉아 위팔을 받침대에 대십시오');
    normal.hangingKneeRaise.push('철봉에 매달려 행잉 니 레이즈를 하십시오');
    normal.sidePlank.push('사이드 플랭크로 옆으로 누워 버티십시오');
    normal.calfRaise.push('카프 레이즈는 종아리 운동입니다');
    normal.nordicCurl.push('노르딕 컬은 처음에 짧은 범위로 하십시오');
    for (const [ex, sents] of Object.entries(normal)) {
      for (const t of sents) expect(otherExerciseWords(ex as ExerciseId, t, ''), `${ex}: ${t}`).toEqual([]);
    }
  });

  test('운동 이름 → id(앱 화면 이름 31개와 도구 붙은 이름)', () => {
    const names: [string, ExerciseId][] = [
      ['바벨 스쿼트', 'squat'], ['맨몸 스쿼트', 'squat'], ['푸시업', 'pushup'], ['덤벨 벤치프레스', 'dumbbellBench'],
      ['턱걸이', 'pullup'], ['네거티브', 'negative'], ['매달리기', 'deadHang'], ['플랭크', 'plank'], ['런지', 'lunge'],
      ['덤벨 플라이', 'dumbbellFly'], ['사이드 레터럴 레이즈', 'lateralRaise'], ['덤벨 컬', 'dumbbellCurl'],
      ['해머 컬', 'hammerCurl'], ['로프 트라이셉스 푸시다운', 'ropePushdown'], ['랫풀다운', 'latPulldown'],
      ['티바로우', 'tbarRow'], ['바벨 루마니안 데드리프트', 'romanianDeadlift'], ['바벨 데드리프트', 'deadlift'],
      ['덤벨 숄더 프레스', 'shoulderPress'], ['바벨 오버헤드 프레스', 'overheadPress'],
      ['덤벨 오버헤드 트라이셉스 익스텐션', 'overheadTricepsExtension'],
      ['원암 덤벨 로우', 'oneArmRow'], ['불가리안 스플릿 스쿼트', 'bulgarianSplitSquat'],
      ['덤벨 불가리안 스플릿 스쿼트', 'bulgarianSplitSquat'], ['바벨 불가리안 스플릿 스쿼트', 'bulgarianSplitSquat'],
      ['바벨 힙 쓰러스트', 'hipThrust'], ['덤벨 힙 쓰러스트', 'hipThrust'],
      ['인버티드 로우', 'invertedRow'], ['인클라인 덤벨 프레스', 'inclineDumbbellPress'], ['프리처 컬', 'preacherCurl'],
      ['덤벨 프리처 컬', 'preacherCurl'], ['행잉 니 레이즈', 'hangingKneeRaise'], ['사이드 플랭크', 'sidePlank'],
      ['카프 레이즈', 'calfRaise'], ['덤벨 카프 레이즈', 'calfRaise'], ['노르딕 햄스트링 컬', 'nordicCurl'], ['글루트 브리지', 'gluteBridge'], ['원암 랫풀다운', 'oneArmLatPulldown'],
    ];
    for (const [n, id] of names) expect(exerciseFromName(n), n).toBe(id);
    expect(exerciseFromName('모르는 운동')).toBeNull();
  });

  test('도구 붙은 모든 이름(equipmentsOf × exerciseLabel)이 자기 운동 id로 돌아온다', () => {
    for (const id of Object.keys(EXERCISES) as ExerciseId[]) {
      for (const eq of equipmentsOf(id)) {
        const name = exerciseLabel(id, eq);
        expect(exerciseFromName(name), `${id}/${eq} ${name}`).toBe(id);
      }
    }
    expect(exerciseFromName('바벨 컬')).toBe('dumbbellCurl');
  });

  test('방식 이름(인클라인 푸시업·친업)은 제 운동 id로 돌아온다(인클라인 덤벨 프레스·다른 운동으로 오인하지 않는다)', () => {
    expect(exerciseFromName('인클라인 푸시업')).toBe('pushup');
    expect(exerciseFromName('친업')).toBe('pullup');
    expect(exerciseFromName(exerciseLabel('pushup', 'bodyweight', 'incline'))).toBe('pushup');
    expect(exerciseFromName(exerciseLabel('pullup', 'bodyweight', 'chinup'))).toBe('pullup');
  });

  test('새 운동 8개는 낱말이 있고, 서로·기존 운동과 겹치는 말(플랭크·버티·매달·레이즈)은 함께 쓰는 운동끼리만 허용된다', () => {
    const NEW: ExerciseId[] = ['invertedRow', 'inclineDumbbellPress', 'preacherCurl', 'hangingKneeRaise', 'sidePlank', 'calfRaise', 'nordicCurl', 'gluteBridge'];
    for (const ex of NEW) expect(EXERCISE_VOCAB[ex].length, ex).toBeGreaterThan(0);
    // 사이드 플랭크는 플랭크 말('플랭크'·'버티')을 같이 쓴다. 플랭크 답에 '사이드 플랭크'가 나오면 걸린다
    expect(otherExerciseWords('sidePlank', '플랭크 자세로 끝까지 버티십시오', '')).toEqual([]);
    expect(otherExerciseWords('plank', '사이드 플랭크처럼 옆으로 버티십시오', '')).toEqual(['사이드 플랭크']);
    expect(otherExerciseWords('squat', '사이드 플랭크로 버티십시오', '')).toEqual(['버티', '사이드 플랭크', '플랭크']);
    // 행잉 니 레이즈는 철봉에 매달려 한다. 매달리기 답에 '행잉'이 나오면 걸린다
    expect(otherExerciseWords('hangingKneeRaise', '철봉에 매달린 채 무릎을 올리십시오', '')).toEqual([]);
    expect(otherExerciseWords('deadHang', '행잉 자세로 무릎을 올리십시오', '')).toEqual(['행잉']);
    // '레이즈'는 레터럴·행잉 니·카프 레이즈가 같이 쓴다
    expect(otherExerciseWords('lateralRaise', '레이즈 동작에서 반동을 쓰지 마십시오', '')).toEqual([]);
    expect(otherExerciseWords('calfRaise', '레이즈 동작을 천천히 하십시오', '')).toEqual([]);
    // '종아리'는 일상 신체어라 카프 레이즈 낱말에 넣지 않는다(다른 운동 답 오탐 방지)
    expect(EXERCISE_VOCAB.calfRaise).not.toContain('종아리');
    expect(otherExerciseWords('pushup', '종아리에 힘을 주십시오', '')).toEqual([]);
    expect(otherExerciseWords('lunge', '앞쪽 종아리가 바닥과 수직이 되게 하십시오', '')).toEqual([]);
    // 새 운동 답이 기존 운동 말을 쓰면 걸린다
    expect(otherExerciseWords('nordicCurl', '앉듯이 내려가십시오', '')).toEqual(['앉']);
    expect(otherExerciseWords('gluteBridge', '힙 쓰러스트처럼 올리십시오', '')).toEqual(['힙 쓰러스트']);
    expect(otherExerciseWords('invertedRow', '철봉에 매달리십시오', '')).toEqual(['매달', '철봉']);
    // '인버티드' 안에 '버티'가 들어 있다. 입력의 운동 이름에 늘 있으므로 인버티드 로우 답에서는 걸리지 않는다('버티'를 낱말에 넣지 않는다)
    expect(EXERCISE_VOCAB.invertedRow).not.toContain('버티');
    expect(otherExerciseWords('invertedRow', '인버티드 로우는 낮은 바 아래에 누워 당깁니다', JSON.stringify({ 운동: '인버티드 로우' }))).toEqual([]);
  });

  test('기존 17개 학습 이름의 매핑은 그대로다', () => {
    for (const [id, name] of Object.entries(COACH_EXERCISE_NAMES)) expect(exerciseFromName(name), name).toBe(id);
  });

  test('불가리안·숄더 프레스(앉아서 함)는 "앉"을 자기 낱말로 둔다', () => {
    expect(EXERCISE_VOCAB.bulgarianSplitSquat).toContain('앉');
    expect(EXERCISE_VOCAB.shoulderPress).toContain('앉');
    expect(otherExerciseWords('bulgarianSplitSquat', '뒤로 앉듯이 내려가십시오', '')).toEqual([]);
    expect(otherExerciseWords('overheadPress', '앉아서 미십시오', '')).toEqual(['앉']);
  });

  test('ml/llm_coach/vocab.json이 core VOCAB과 같다(npm run export-vocab -w packages/core)', () => {
    const json = JSON.parse(readFileSync(VOCAB_JSON, 'utf-8'));
    expect(json).toEqual(vocabExport());
    expect(json.vocab).toEqual(EXERCISE_VOCAB);
  });
});
