# Task 4 리뷰: 저장소 (IndexedDB + 메모리)

## 스펙 판정: ✅
- createIdbStorage(dbName='work-out-mate'), createMemoryStorage() 시그니처, v1 스키마(routines keyPath id / sessions keyPath id + endedAt 인덱스), `if (oldVersion < 1)` 모두 지시서와 일치.
- 정렬: 루틴 order 오름차순, 세션 endedAt 내림차순 (두 구현 모두).
- 테스트 6항목 모두 있음(describe.each 두 구현, 재오픈은 idb만). 추가로 세션 정렬 테스트(지시서 외, 유익).
- 컨트롤러 결정: 저장 시 structuredClone(idb·memory), 반환 시 복사(memory는 명시 복제, idb는 읽기 때 새 객체), 테스트마다 새 IDBFactory + 고유 DB명, src에 `style` 이름 없음(grep 확인). 커밋 메시지·트레일러 OK.
- 지시서 밖으로 더한 것: 없음(DB 지연 오픈은 구현 세부).

## 품질 판정: 통과 (Important 0, Minor 다수)
구현은 정확하고 단순하다. 아래는 모두 개선 권장 수준.

## 지적 사항

### Critical
없음.

### Important
없음.

### Minor
1. `apps/app/src/storage/idbStorage.ts:65-76` — `dbPromise`가 거부(reject)돼도 캐시된 채 남는다. 첫 openDB 실패(사생활 모드, 쿼터 등) 뒤 모든 호출이 영구히 같은 실패를 받고 재시도가 안 된다. `.catch(e => { dbPromise = null; throw e; })` 권장. 또 `blocked`/`terminated` 콜백이 없어 다른 탭이 버전 업그레이드할 때 대응 없음(v1 단계에선 무해).
2. `idbStorage.ts:91-92` vs `memoryStorage.ts:126` — endedAt 동률일 때 순서가 다르다. idb는 인덱스 오름차순(동률은 기본키 id 오름차순)을 reverse하므로 id 내림차순, memory는 삽입 순서 유지(안정 정렬). 두 구현이 같은 계약을 만족한다고 보기 어렵고, 동률 테스트도 없다. order 동률(루틴)도 마찬가지(idb는 id 순, memory는 삽입 순).
3. `apps/app/test/storage.test.ts:155` — `as Routine['exercises'][number]` 단언이 불필요하다. `exercise:'squat'`와 `{kind:'reps',reps:10}`은 이미 `RoutineExercise`에 맞는다(model.ts 확인). 단언은 나중에 타입이 바뀌어도 불일치를 가릴 수 있으니 제거 권장. 보고서의 "Target 타입 모양 미확인" 우려는 실제로 해소 가능.
4. `test/storage.test.ts:219-235` — 복사 검증이 최상위 필드(name, routineName)만 건드린다. 중첩(exercises[0].sets 변경, sessions.sets 배열)을 바꿔도 안 변하는지 확인하면 얕은 복사 회귀를 잡는다. sets가 빈 배열인 세션 픽스처도 중첩 복사를 못 본다.
5. 경계 테스트 부족: 루틴 같은 id 재저장(upsert)이 이름 변경으로 덮어써지는지, 없는 id `deleteRoutine`이 에러 없이 끝나는지는 테스트가 없다. 구현은 둘 다 올바르게 동작할 것으로 보인다(put / delete no-op).
6. `idbStorage.ts:85,98` — IDB `put`이 이미 구조적 복제를 하므로 `structuredClone`은 사실상 중복(컨트롤러 결정이라 유지 무방). 다만 `listRoutines`의 `getAll`+`sort`는 새 배열이라 안전.
7. `test/storage.test.ts:176-181` — `describe.each`의 idb 쪽은 `beforeEach`에서 전역 indexedDB를 갈고 DB명도 달라 이중으로 격리돼 있다(문제 아님). 반면 영속성 테스트는 `describe` 밖이라 전역 교체가 이후 파일 내 테스트에 남는다(현재 마지막이라 무해).

## ⚠️ diff만으로 확인할 수 없는 항목
- 실제 브라우저(Chrome/Safari/WebView)의 IndexedDB 동작: fake-indexeddb 기준 검증뿐이다. 특히 iOS WebView의 저장소 퇴출 정책, 사생활 모드 동작은 미검증.
- 테스트·typecheck·build 통과 여부는 구현자 보고를 신뢰했고 다시 돌리지 않았다. (tsconfig include에 test가 들어 있어 typecheck가 테스트 파일도 본다는 점은 확인함.)
- package-lock 변화 중 react/jsdom 등 범위 표기 변경은 package.json이 이미 그 범위였던 것의 동기화로 보이나, 이전 커밋과의 정합은 diff 밖이다.
- 이 저장소를 사용하는 소비 코드(Task 5 이후)가 지연 오픈과 전역 `indexedDB` 교체에 맞는지는 아직 확인 불가.
