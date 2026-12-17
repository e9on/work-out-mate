### Task 4: 저장소 (IndexedDB + 메모리)

**Files:** Create `apps/app/src/storage/{idbStorage.ts,memoryStorage.ts}`, `apps/app/test/storage.test.ts`

**Interfaces:**
- Consumes: `Storage`(Task 3)
- Produces: `createIdbStorage(dbName = 'work-out-mate'): Storage`, `createMemoryStorage(): Storage`
- DB 스키마 v1: object store `routines`(keyPath `id`), `sessions`(keyPath `id`, index `endedAt`). `listRoutines`는 order 오름차순, `listSessions`는 endedAt 내림차순으로 돌려준다.

- [ ] **Step 1: 실패 테스트** — 같은 테스트 묶음을 두 구현에 모두 돌린다(`describe.each`). idb는 `fake-indexeddb/auto`를 쓴다.
  - saveRoutine → listRoutines 순서
  - deleteRoutine
  - saveSession 같은 id 두 번 → 1개, 나중 값
  - getSession 없는 id → null
  - 저장한 객체를 밖에서 바꿔도 저장된 값은 그대로(복사)
  - DB를 다시 열어도 데이터가 남는다(idb만)
- [ ] **Step 2: RED 확인**
- [ ] **Step 3: 구현** — `idb` 라이브러리를 쓴다.
- [ ] **Step 4: GREEN**
- [ ] **Step 5: 커밋** — `feat(app): IndexedDB·메모리 저장소`

