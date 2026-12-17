import { describe, expect, it } from 'vitest';
import { retryText } from '../src/domain/messages';

describe('retryText', () => {
  it('화면에 보이던 오류 문구를 글자 그대로 만든다', () => {
    expect(retryText('불러오지 못했습니다.')).toBe('불러오지 못했습니다. 다시 시도해 주시길 바랍니다.');
    expect(retryText('순서를 바꾸지 못했습니다.')).toBe('순서를 바꾸지 못했습니다. 다시 시도해 주시길 바랍니다.');
    expect(retryText('저장하지 못했습니다.')).toBe('저장하지 못했습니다. 다시 시도해 주시길 바랍니다.');
    expect(retryText('삭제하지 못했습니다.')).toBe('삭제하지 못했습니다. 다시 시도해 주시길 바랍니다.');
    expect(retryText('영상을 지우지 못했습니다.')).toBe('영상을 지우지 못했습니다. 다시 시도해 주시길 바랍니다.');
    expect(retryText('내보내지 못했습니다.')).toBe('내보내지 못했습니다. 다시 시도해 주시길 바랍니다.');
  });
});
