import { describe, expect, it } from 'vitest';
import { findingLine, isAdviceNote, mmss, notePhrase } from '../src/domain/formPhrases';

describe('formPhrases', () => {
  it('squatBias는 유형과 각도(정수, 절댓값)를 말하고 조언으로 치지 않는다', () => {
    expect(notePhrase({ kind: 'squatBias', bias: 'hip', medianDeg: 14.6, n: 8 })).toBe('이번 세트는 엉덩이 위주 스쿼트입니다. 상체가 정강이보다 15° 더 기울었습니다. 자세 오류는 아닙니다.');
    expect(notePhrase({ kind: 'squatBias', bias: 'knee', medianDeg: -12.2, n: 8 })).toBe('이번 세트는 무릎 위주 스쿼트입니다. 정강이가 상체보다 12° 더 기울었습니다. 자세 오류는 아닙니다.');
    expect(notePhrase({ kind: 'squatBias', bias: 'neutral', medianDeg: -3.4, n: 8 })).toBe('이번 세트는 엉덩이·무릎 균형 스쿼트입니다. 상체와 정강이 기울기 차이가 3° 이내입니다.');
    expect(isAdviceNote({ kind: 'squatBias', bias: 'hip', medianDeg: 14, n: 1 })).toBe(false);
    expect(isAdviceNote({ kind: 'shallow', count: 1, total: 2 })).toBe(true);
  });

  it('fastRep: 반복 한 번 평균 시간을 0.1초로 보이고 2초 이상 하라고 한다', () => {
    expect(notePhrase({ kind: 'fastRep', avgRepMs: 1450 })).toBe('이번 세트는 반복 한 번에 평균 1.5초가 걸렸습니다. 반복 한 번을 2초 이상 하고, 내려갈 때 툭 떨어지지 않게 조절하시길 바랍니다.');
  });

  // 옛 기록(2026-12-23 전)의 조언은 그때 문구 그대로
  it('fastDescent 값은 0.1초 반올림(1450ms → 1.5초, toFixed의 부동소수 내림 없이)', () => {
    expect(notePhrase({ kind: 'fastDescent', avgDescentMs: 1450 })).toBe('이번 세트는 평균 1.5초 만에 내려갔습니다. 2초 이상 천천히 내려가시길 바랍니다.');
  });

  it('fastDescent 600ms는 "0.6초"로 소수 한 자리', () => {
    expect(notePhrase({ kind: 'fastDescent', avgDescentMs: 600 })).toBe('이번 세트는 평균 0.6초 만에 내려갔습니다. 2초 이상 천천히 내려가시길 바랍니다.');
  });
  it('shallow는 몇 회 중 몇 회를 덜 앉았는지 알려 준다', () => {
    expect(notePhrase({ kind: 'shallow', count: 4, total: 10 })).toBe('이번 세트는 10회 중 4회를 덜 앉았습니다. 허벅지가 바닥과 평행해질 때까지 앉으시길 바랍니다.');
  });
  it('m:ss는 0 아래를 0으로', () => {
    expect(mmss(18)).toBe('0:18');
    expect(mmss(65.9)).toBe('1:05');
    expect(mmss(-3)).toBe('0:00');
  });
  it('줄 형식: 시각이 없으면 괄호를 뺀다', () => {
    expect(findingLine(4, 18, '문구')).toBe('4번째 (0:18)  문구');
    expect(findingLine(4, null, '문구')).toBe('4번째  문구');
  });
});
