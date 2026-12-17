import { describe, expect, it } from 'vitest';
import { splitForDisplay } from '../src/coach/splitForDisplay';

const sample =
  '첫 기록입니다. 지난번 기록이 없어 비교하지 않고 오늘 기록만 말씀드립니다. 오늘 푸시업은 3세트 5·5·5회를 했고, 빠른 내림은 0.9초였습니다. 평균 속도는 0.7배였습니다. 다음 운동에서도 같은 자세로 기록을 이어 가시길 바랍니다.';

describe('splitForDisplay', () => {
  it('예문을 5조각으로 나눈다', () => {
    expect(splitForDisplay(sample)).toHaveLength(5);
  });
  it('숫자 안의 점과 ·에서는 나누지 않는다', () => {
    const parts = splitForDisplay(sample);
    expect(parts[2]).toBe('오늘 푸시업은 3세트 5·5·5회를 했고, 빠른 내림은 0.9초였습니다.');
    expect(parts[3]).toBe('평균 속도는 0.7배였습니다.');
  });
  it('빈 문자열이면 []', () => {
    expect(splitForDisplay('')).toEqual([]);
    expect(splitForDisplay('  \n ')).toEqual([]);
  });
  it('다.로 끝나는 마지막 문장도 나온다', () => {
    expect(splitForDisplay('하나입니다. 둘입니다.')).toEqual(['하나입니다.', '둘입니다.']);
  });
  it('줄바꿈에서도 나눈다', () => {
    expect(splitForDisplay('가\n나')).toEqual(['가', '나']);
  });
});
