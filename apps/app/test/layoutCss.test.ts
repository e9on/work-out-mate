import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = (name: string) => readFileSync(resolve(__dirname, `../src/styles/${name}.css`), 'utf8');
/** 줄 맨 앞에서 시작하는 `selector {` 규칙의 본문 */
const rule = (src: string, selector: string) => {
  const lines = src.split(/\r?\n/);
  const start = lines.findIndex((l) => l.startsWith(`${selector} {`));
  if (start < 0) return '';
  const body = lines.slice(start + 1);
  return body.slice(0, body.indexOf('}')).join('\n');
};

describe('레이아웃 CSS', () => {
  it('쉬는 시간 "다음" 카드는 줄어들지 않아 무게 줄이 카드 밖으로 넘쳐 사진 밑에 깔리지 않는다', () => {
    expect(rule(css('rest'), '.rest-next')).toMatch(/flex-shrink:\s*0/);
  });

  it('쉬는 시간 원은 200px까지만 커져 무게 줄 아래 자세 사진 자리를 남긴다', () => {
    expect(rule(css('rest'), '.rest-ring')).toContain('width: min(56vw, 200px)');
  });

  it('운동 중 상태 문구는 멀리서 읽을 크기(clamp)이고 가운데 영역을 넘지 않는다', () => {
    const r = rule(css('workout'), '.hud-status');
    expect(r).toContain('font-size: clamp(1.25rem, 6vw, 1.75rem)');
    expect(r).toMatch(/max-width:\s*100%/);
    expect(r).toMatch(/overflow-wrap:\s*anywhere|word-break:\s*keep-all/);
  });

  it('탭 아래 여백은 --tabbar-h 한 변수로, .with-tabbar > .screen 한 곳에만 둔다', () => {
    const t = css('tabbar');
    expect(t).toMatch(/--tabbar-h:\s*56px/);
    expect(t).not.toMatch(/calc\(56px/);
    expect(rule(t, '.with-tabbar')).not.toMatch(/padding/);
    const inner = rule(t, '.with-tabbar > .screen');
    expect(inner).toContain('calc(var(--tabbar-h) + env(safe-area-inset-bottom, 0px))');
    expect(inner).toMatch(/min-height:\s*100vh/);
    expect(inner).toMatch(/box-sizing:\s*border-box/);
  });

  it('자세 분석 요약 글은 블록 흐름이라 이름·숫자·"회"가 따로 줄을 차지하지 않는다', () => {
    const f = css('form');
    expect(rule(f, '.form-summary-text')).not.toMatch(/display:\s*flex/);
    expect(rule(f, '.form-summary-hint')).toMatch(/display:\s*block/);
  });

  it('지적 줄은 아이콘+문장 덩어리가 한 줄을 다 쓰고 버튼은 그 아래로 간다', () => {
    const f = css('form');
    expect(rule(f, '.form-finding-main')).toMatch(/flex:\s*1 1 100%/);
    expect(rule(f, '.form-finding-text')).not.toMatch(/flex:\s*1 1 100%/);
  });
  it('루틴 편집 끌기 손잡이는 44px 이상이고 터치 스크롤을 막으며, 버튼 줄과 겹치지 않게 자리를 비운다', () => {
    const c = css('routine-edit');
    const h = rule(c, '.re-drag');
    expect(h).toMatch(/touch-action:\s*none/);
    expect(h).toMatch(/width:\s*44px/);
    expect(h).toMatch(/height:\s*44px/);
    expect(rule(c, '.re-ex')).toMatch(/position:\s*relative/);
    expect(rule(c, '.re-actions')).toMatch(/padding-right:\s*52px/);
  });
});
