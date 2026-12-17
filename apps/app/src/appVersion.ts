/**
 * 앱 버전. 값은 빌드할 때 apps/app/package.json의 version과 git 커밋에서 들어온다(buildInfo.ts).
 * 번호를 바꿀 때는 package.json만 고친다. 규칙: docs/versioning.md
 */
declare const __APP_VERSION__: string;
declare const __GIT_COMMIT__: string;

export const APP_VERSION: string = __APP_VERSION__;
/** 짧은 커밋 번호. 커밋 안 된 변경으로 빌드했으면 끝에 +가 붙는다 */
export const GIT_COMMIT: string = __GIT_COMMIT__;

export function versionLabel(version: string = APP_VERSION, commit: string = GIT_COMMIT): string {
  return commit ? `버전 ${version} (${commit})` : `버전 ${version}`;
}

/** Android versionCode: 주×10000 + 부×100 + 고침. android/app/build.gradle도 같은 식을 쓴다 */
export function androidVersionCode(version: string): number {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!m) throw new Error(`버전 형식이 틀렸습니다: ${version}`);
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (minor >= 100 || patch >= 100) throw new Error(`부·고침 번호는 100 미만이어야 합니다: ${version}`);
  return major * 10000 + minor * 100 + patch;
}
