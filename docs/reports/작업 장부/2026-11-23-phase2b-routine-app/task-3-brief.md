### Task 3: 앱 골격, CSP, 포트, CI

**Files:**
- Create `apps/app/{package.json,index.html,vite.config.ts,tsconfig.json,vitest.config.ts}`, `apps/app/src/{main.tsx,App.tsx,style.css}`, `apps/app/src/ports/*.ts`, `apps/app/test/csp.test.ts`, `apps/app/test/App.test.tsx`
- Modify `.github/workflows/ci.yml`

**Interfaces:**
- Produces (포트):
  ```ts
  // ports/pose.ts
  interface PoseSource { start(video: HTMLVideoElement): Promise<void>; stop(): void;
    onFrame(cb: (f: PoseFrame) => void): () => void; readonly delegate: 'GPU' | 'CPU' | null }
  class CameraError extends Error { kind: 'denied' | 'notFound' | 'other' }
  // ports/speech.ts
  interface Speech { speak(text: string): Promise<'ok' | 'unsupported'>; cancel(): void }
  // ports/keepAwake.ts
  interface KeepAwake { on(): Promise<void>; off(): Promise<void> }
  // ports/storage.ts
  interface Storage {
    listRoutines(): Promise<Routine[]>; saveRoutine(r: Routine): Promise<void>; deleteRoutine(id: string): Promise<void>;
    listSessions(): Promise<WorkoutSession[]>; getSession(id: string): Promise<WorkoutSession | null>;
    saveSession(s: WorkoutSession): Promise<void>;   // id 기준 덮어쓰기(upsert)
  }
  ```
- 라우팅은 `App.tsx`의 상태 하나(`screen`)로 한다. 라우터 라이브러리는 쓰지 않는다. [제안]
- CSP: 앱 index.html은 spec 5.7 원문에 `base-uri 'none'; form-action 'none'`을 더한 값으로 한다. 스타일은 외부 CSS만 쓴다(React 인라인 `style` 속성 금지, className만).
- dev 완화는 시험용 앱의 `relaxCspForDev`를 옮겨 온다. **replace가 실제로 적용되지 않으면 throw**한다(조용히 실패하지 않게).

- [ ] **Step 1: 실패 테스트**
  - `csp.test.ts`: 빌드 산출물 `dist/index.html`의 CSP meta가 기대 문자열과 정확히 같다(테스트 전에 `vite build`를 실행하는 스크립트를 둔다). dev 완화 함수에 CSP가 없는 html을 넣으면 throw한다.
  - `App.test.tsx`: 렌더하면 홈 제목 "Work Out Mate"가 보인다.
- [ ] **Step 2: RED 확인** — `npm test -w apps/app`
- [ ] **Step 3: 구현** — React 18, `@vitejs/plugin-react`, jsdom 환경으로 구성한다. `src/`에서 `style=` 속성을 쓰지 않는지 확인하는 테스트도 둔다(소스 grep).
- [ ] **Step 4: GREEN** — `npm test -w apps/app`, `npm run build -w apps/app`, 타입 검사
- [ ] **Step 5: CI** — core-and-web 작업에 `apps/app` 테스트·타입 검사·빌드를 추가한다.
- [ ] **Step 6: 커밋** — `feat(app): 루틴 앱 골격·CSP·플랫폼 포트`

