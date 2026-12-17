/**
 * 빌드할 때 앱에 넣는 버전 정보. vite.config.ts와 vitest.config.ts가 함께 쓴다.
 * 버전 번호는 apps/app/package.json의 version 한 곳에만 적는다(규칙: docs/versioning.md).
 */
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function readAppVersion(): string {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
  return pkg.version;
}

/** 지금 커밋의 짧은 번호. 커밋 안 된 변경이 있으면 끝에 +를 붙인다. git이 없으면 빈 문자열 */
export function readGitCommit(): string {
  try {
    const opts = { cwd: new URL('.', import.meta.url), encoding: 'utf8' as const, stdio: ['ignore', 'pipe', 'ignore'] as ('ignore' | 'pipe')[] };
    const hash = execSync('git rev-parse --short HEAD', opts).trim();
    const dirty = execSync('git status --porcelain --untracked-files=no', opts).trim() !== '';
    return dirty ? `${hash}+` : hash;
  } catch {
    return '';
  }
}

export function buildDefines(): { __APP_VERSION__: string; __GIT_COMMIT__: string } {
  return { __APP_VERSION__: JSON.stringify(readAppVersion()), __GIT_COMMIT__: JSON.stringify(readGitCommit()) };
}
