# Task 4 보고: 저장소 (IndexedDB + 메모리)

## 설치 버전
- idb ^8.0.4 (dependency)
- fake-indexeddb ^6.2.8 (devDependency)

## RED
`npx vitest run test/storage.test.ts` -> 구현 모듈(`src/storage/idbStorage`, `memoryStorage`)이 없어 import 해석 실패, "Test Files 1 failed, no tests".

## GREEN
`npm test -w apps/app` -> Test Files 5 passed, Tests 34 passed (기존 21 + 신규 13).
typecheck(`tsc --noEmit`) 통과, `npm run build -w apps/app` 통과.

## 바뀐 파일
- apps/app/src/storage/idbStorage.ts (신규): `createIdbStorage(dbName='work-out-mate')`. v1 upgrade에서 `if (oldVersion < 1)`로 routines(keyPath id), sessions(keyPath id, index endedAt) 생성. 저장 시 structuredClone. DB는 첫 호출 때 지연 오픈.
- apps/app/src/storage/memoryStorage.ts (신규): `createMemoryStorage()`. 저장/반환 모두 structuredClone.
- apps/app/test/storage.test.ts (신규): describe.each로 두 구현 공통 테스트 + idb 재오픈 영속성 테스트. 테스트마다 새 IDBFactory 할당.
- apps/app/package.json, package-lock.json: 의존성 추가.

## 우려 사항
- idb는 읽을 때 구조적 복제로 새 객체가 나오므로 반환 시 별도 복사 불필요(테스트로 확인).
- 테스트가 전역 `indexedDB`를 교체하므로, idb 저장소는 DB를 지연 오픈하는 방식에 의존한다(생성 시점이 아니라 첫 호출 시점의 전역 indexedDB를 씀). 앱에서는 문제 없음.
- tsconfig의 noUncheckedIndexedAccess 때문에 테스트에 `!` 사용.
- 테스트용 Routine 픽스처의 exercises 항목은 `as` 단언 사용(Target 타입 모양 미확인).
