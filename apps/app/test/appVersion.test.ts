// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_VERSION, GIT_COMMIT, androidVersionCode, versionLabel } from '../src/appVersion';
import { buildDefines, readAppVersion } from '../buildInfo';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };

describe('앱 버전', () => {
  it('앱 상수는 apps/app/package.json의 version을 그대로 쓴다', () => {
    expect(APP_VERSION).toBe(pkg.version);
    expect(readAppVersion()).toBe(pkg.version);
  });

  it('버전은 주.부.고침 세 자리 숫자이고 부·고침은 100 미만이다', () => {
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(() => androidVersionCode(pkg.version)).not.toThrow();
  });

  it('Android versionCode는 주×10000 + 부×100 + 고침이다', () => {
    expect(androidVersionCode('1.0.0')).toBe(10000);
    expect(androidVersionCode('1.2.3')).toBe(10203);
    expect(androidVersionCode('2.10.99')).toBe(21099);
  });

  it('형식이 틀리거나 부·고침이 100 이상이면 오류를 낸다', () => {
    expect(() => androidVersionCode('1.0')).toThrow();
    expect(() => androidVersionCode('1.100.0')).toThrow();
    expect(() => androidVersionCode('1.0.100')).toThrow();
    expect(() => androidVersionCode('1.0.0-beta')).toThrow();
  });

  it('화면 표시는 커밋이 있으면 괄호로 붙이고 없으면 번호만 쓴다', () => {
    expect(versionLabel('1.2.3', 'abc1234')).toBe('버전 1.2.3 (abc1234)');
    expect(versionLabel('1.2.3', '')).toBe('버전 1.2.3');
  });

  it('빌드 상수는 버전과 커밋을 문자열로 넣는다', () => {
    const d = buildDefines();
    expect(JSON.parse(d.__APP_VERSION__)).toBe(pkg.version);
    expect(typeof JSON.parse(d.__GIT_COMMIT__)).toBe('string');
    expect(GIT_COMMIT).toBe(JSON.parse(d.__GIT_COMMIT__));
  });

  it('Android 빌드는 versionCode·versionName을 package.json에서 읽는다', () => {
    const gradle = readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');
    expect(gradle).toContain('JsonSlurper');
    expect(gradle).not.toMatch(/versionCode\s+1\s*$/m);
    expect(gradle).not.toMatch(/versionName\s+"1\.0"/);
  });
});
