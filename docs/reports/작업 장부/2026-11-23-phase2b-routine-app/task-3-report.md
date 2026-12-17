# 작업 3 보고: 앱 골격, CSP, 포트, CI

## 설치 버전
react 18.3.1, react-dom 18.3.1, @types/react 18.3.31, @vitejs/plugin-react 6.3.0, @testing-library/react 16.3.3, @testing-library/jest-dom 8.0.0, jsdom 31.0.1, vitest 5.1.1, vite 8.3.8, typescript ^7.0.2 (package.json은 위 버전의 캐럿 범위)

## 구성
- apps/app (@wom/app): Vite + React 18 + TS. App은 `screen` 상태 하나로 화면을 고르고(지금은 home만), 제목 "Work Out Mate"만 렌더.
- 포트: src/ports/{pose,speech,keepAwake,storage}.ts. CameraError는 실제 class(kind 필드).
- dev CSP 완화는 apps/app/csp.ts의 `relaxCspHtml`(순수 함수)과 `relaxCspForDev`(apply: 'serve'). 치환 대상 문자열이 없으면 throw.
- 테스트 빌드 방식: vitest `globalSetup`(test/build-before-test.ts)에서 `vite build`를 한 번 실행. 이유: `npm test`뿐 아니라 단일 파일·IDE 실행에서도 항상 최신 dist를 검사하고, 스크립트 한 줄(`vitest run`)로 단순하게 유지하기 위해서.
- style 속성 금지: csp.test.ts가 src의 .tsx를 읽어 `style={`/`style="` 패턴을 검사(임시 Bad.tsx로 실패하는 것을 확인 후 삭제).
- vite.config.ts는 `./csp.ts`로 확장자를 붙여 import(Vite native config loader 경고 제거), tsconfig에 allowImportingTsExtensions.
- CI: core-and-web에 `npm test -w apps/app`, `npm run typecheck -w apps/app`, `npm run build -w apps/app` 추가(시험용 앱 빌드 단계 앞).

## 최종 CSP
`default-src 'self'; connect-src 'self' blob: data:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; base-uri 'none'; form-action 'none'`

## RED
테스트만 있고 index.html·구현이 없는 상태에서 `npx vitest run`: globalSetup의 `npx vite build`가 실패(`Error: Command failed: npx vite build`)하여 테스트가 시작되지 못함. 테스트 단위 RED가 아니라 빌드 단계 실패였음(구현이 없으므로 csp.ts·App도 없음).

## GREEN
- `npm test -w apps/app`: 2 files, 8 tests passed
- `npm run typecheck -w apps/app`: 오류 없음
- `npm run build -w apps/app`: 성공
- `npm test -w packages/core`: 329 passed

## 바뀐 파일
.github/workflows/ci.yml, package-lock.json, apps/app/ 전체(package.json, index.html, csp.ts, vite.config.ts, vitest.config.ts, tsconfig.json, src/{main.tsx,App.tsx,style.css}, src/ports/*.ts, test/{csp.test.ts,App.test.tsx,setup.ts,build-before-test.ts})

## 우려 사항
- RED가 테스트 단위가 아니라 빌드 실패로 나타났다(globalSetup 방식의 특성).
- dev 서버 포트는 spike(5173/5174)와 겹치지 않게 5175로 정함.
- npm test는 dist를 덮어쓴다(.gitignore에 dist 포함).

---
# 수정 1회차 (검토 반영)

## 변경
1. style 금지 검사 확장: `test/styleScan.ts`(`findStyleViolations`)로 패턴을 분리하고 `src/**/*.{ts,tsx,js,jsx}` 전체를 검사. 패턴: `style=`(JSX 큰따옴표/작은따옴표/중괄호 포함), 객체 키 `style:`, `.style`(접근·대입), `setAttribute('style'`/`("style"`, `cssText`, `<style`. `fillStyle`/`strokeStyle`은 대소문자가 달라 걸리지 않으며, 이를 확인하는 테스트(styleScan.test.ts)를 추가.
2. `build-before-test.ts`: `vite`의 `build()` API 직접 호출. 실패 시 "CSP 테스트용 빌드에 실패했어요: …".
3. dev 완화 미포함 검사: CSP에서 `connect-src` 지시어만 뽑아 토큰 단위로 `ws:`/`wss:`가 없는지, 전체에 `unsafe-inline`이 없는지 확인.
4. `relaxCspForDev().apply === 'serve'` 테스트 추가(test/ports.test.ts).
5. `CameraError` instanceof CameraError/Error, kind, message 테스트 추가(test/ports.test.ts).

## RED
- styleScan.test.ts를 구현(styleScan.ts) 전에 실행: `Failed to resolve import "./styleScan"`로 실패.
- 패턴별 임시 파일(src/TmpN.tsx) 실제 검사: 아래 10개 모두 csp.test.ts가 실패(1 failed | 6 passed)했고, 임시 파일은 모두 삭제함.
  - JSX `style={{}}`, JSX `style="..."`, JSX `style='...'`, 객체 키 `style:`, `document.body.style.color =`, `document.body.style =`, `setAttribute('style'`, `setAttribute("style"`, `cssText`, 문자열 안 `<style>` : 전부 실패(검출)
- fillStyle/strokeStyle/styleSheet/className 문자열은 검출되지 않음(styleScan.test.ts 통과).

## GREEN
`npm test -w apps/app` 4파일 21테스트 통과, typecheck·build 통과.

## 우려
- 정규식 기반이라 주석·문자열 속 "style:" 같은 글자도 걸릴 수 있다(보수적 오탐 쪽). 지금 src에는 해당 없음.
