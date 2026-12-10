import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { checkAnswer } from '../../src/coach/checkAnswer';
import type { CoachFacts } from '../../src/coach/types';
import { EXERCISE_VOCAB, exerciseFromName, otherExerciseWords, vocabExport } from '../../src/coach/vocab';
import type { ExerciseId } from '../../src/exercises/definitions';

const VOCAB_JSON = fileURLToPath(new URL('../../../../ml/llm_coach/vocab.json', import.meta.url));

const pushup: CoachFacts = {
  운동: '푸시업',
  오늘: { 날짜: '12/10', 세트: '3세트 12·12·10회', '덜 내려감': '34회 중 6회' },
  지난번: { 날짜: '12/03', 세트: '3세트 12·12·10회', '덜 내려감': '34회 중 1회' },
  '좋아진 점': [],
  '나빠진 점': ['덜 내려감 반복이 1회에서 6회로 늘었습니다'],
  결론: '다음 운동은 덜 내려감 반복을 줄이는 데 집중하십시오',
  근거: ['효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다'],
  kind: 'judgeWorse',
  mustTerms: ['덜 내려감'],
  forbidden: [],
};
const pushupOk =
  '덜 내려감 반복이 1회에서 6회로 늘었습니다. 효과가 확인된 푸시업 연구는 모두 가슴을 바닥 가까이까지 내렸습니다. ' +
  '가슴이 바닥 가까이 가도록 팔꿈치를 충분히 굽히는 것이 중요합니다. 다음 운동은 덜 내려감 반복을 줄이는 데 집중하십시오.';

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
      결론: '다음 운동은 빠른 내림 반복을 줄이는 데 집중하십시오',
      근거: ['연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다'],
      mustTerms: ['빠른 내림'],
    };
    const ans =
      '빠른 내림 반복이 1회에서 6회로 늘었습니다. 연구들은 대부분 천천히 내렸고, 툭 떨어뜨리듯 내리는 것은 권하지 않습니다. ' +
      '앉을 때 천천히 내려가는 것이 중요합니다. 다음 운동은 빠른 내림 반복을 줄이는 데 집중하십시오.';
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
    expect(otherExerciseWords('deadHang', '조금 더 오래 버티십시오', '')).toEqual([]);
    expect(otherExerciseWords('squat', '조금 더 오래 버티십시오', '')).toEqual(['버티']);
    expect(otherExerciseWords('plank', '철봉에 매달리십시오', '')).toEqual(['매달', '철봉']);
  });

  test('일상어(팔·다리·무릎)는 VOCAB에 없다', () => {
    for (const words of Object.values(EXERCISE_VOCAB)) {
      for (const w of ['팔', '다리', '무릎', '허리', '어깨', '바닥']) expect(words).not.toContain(w);
      for (const w of words) expect([...w].length >= 2 || w === '앉', w).toBe(true);
    }
  });

  test('운동 이름 → id(앱 화면 이름 17개)', () => {
    const names: [string, ExerciseId][] = [
      ['바벨 스쿼트', 'squat'], ['맨몸 스쿼트', 'squat'], ['푸시업', 'pushup'], ['덤벨 벤치프레스', 'dumbbellBench'],
      ['턱걸이', 'pullup'], ['네거티브', 'negative'], ['매달리기', 'deadHang'], ['플랭크', 'plank'], ['런지', 'lunge'],
      ['덤벨 플라이', 'dumbbellFly'], ['사이드 레터럴 레이즈', 'lateralRaise'], ['덤벨 컬', 'dumbbellCurl'],
      ['해머 컬', 'hammerCurl'], ['로프 트라이셉스 푸시다운', 'ropePushdown'], ['랫풀다운', 'latPulldown'],
      ['티바로우', 'tbarRow'], ['바벨 루마니안 데드리프트', 'romanianDeadlift'], ['바벨 데드리프트', 'deadlift'],
    ];
    for (const [n, id] of names) expect(exerciseFromName(n), n).toBe(id);
    expect(exerciseFromName('모르는 운동')).toBeNull();
  });

  test('ml/llm_coach/vocab.json이 core VOCAB과 같다(npm run export-vocab -w packages/core)', () => {
    const json = JSON.parse(readFileSync(VOCAB_JSON, 'utf-8'));
    expect(json).toEqual(vocabExport());
    expect(json.vocab).toEqual(EXERCISE_VOCAB);
  });
});
