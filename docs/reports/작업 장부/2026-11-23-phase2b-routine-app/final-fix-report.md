# Phase 2b 최종 리뷰 반영 보고

- 브랜치: `feat/phase2b`, 커밋: `c591363 fix(app): 최종 리뷰 반영 — 음성 묶음, 준비 대기 문구, 빈 세션, 순서 재번호 외`
- 결과: app 테스트 174개(163 → 174, +11) 통과, core 329개 통과, typecheck·build 통과

## RED 출력(구현 전, 새 테스트만 실패)

```
× ko 음성이 네트워크 음성(localService false)뿐이면 'unsupported'이고 말하지 않는다
× 네트워크 ko 음성이 먼저 있어도 기기 안 ko 음성을 고른다
× 목표 도달 묶음(한 번의 push)은 speak 한 번으로 "둘, 목표 달성, 세트 끝, 쉬는 시간 60초"를 말한다
× 마지막 세트의 목표 도달은 "둘, 목표 달성, 세트 끝, 루틴 완료, 수고했어요"를 한 번에 말한다
× 반복 0으로 끝난 세트로 루틴이 끝나면(기록된 세트 0개) 중간 저장도 최종 저장도 하지 않는다
× 카메라를 켜기 전에 그만해도 빈 세션을 저장하지 않는다
× 준비 대기 중 waitingForBreak면 "자세를 풀었다가 다시 잡아 주세요"를 보여 주고, 진단 문구보다 먼저다
× 준비 대기 중 마지막 hint 진단 문구가 있으면 "준비 자세를 잡아 주세요"보다 먼저 보여 준다
× 삭제가 reject되면 오류 문구가 보이고 onDone은 호출되지 않는다
× order가 겹친 데이터에서도 위로가 동작하고, 화면 순서대로 0..n-1을 매겨 바뀐 루틴만 저장한다
× 순서를 바꾸는 중에는 위로/아래로 버튼을 막는다
Test Files  5 failed | 8 passed (13)
     Tests  11 failed | 163 passed (174)
```

주요 실패 메시지:
- `expected [ '스쿼트, 2세트', '셋', '둘', '하나', …(5) ] to include '둘, 목표 달성, 세트 끝, 쉬는 시간 60초'`
- `Expected: "둘, 목표 달성, 세트 끝, 루틴 완료, 수고했어요" / Received: "루틴 완료, 수고했어요"`
- `expected "saveSession" to not be called at all, but actually been called 1 times`
- `expected [ { id: 's1', … } ] to have a length of +0 but got 1`
- `Expected: "자세를 풀었다가 다시 잡아 주세요" / Received: "준비 자세를 잡아 주세요"`
- `Expected: "옆에서 찍어 주세요" / Received: "준비 자세를 잡아 주세요"`
- `expected '저장하지 못했어요. 다시 시도해 주세요.' to contain '삭제하지 못했어요. 다시 시도해 주세요.'`
- `expected [ Array(3) ] to deeply equal [ [ 'b', +0 ], [ 'a', 1 ], [ 'c', 2 ] ]`(겹친 order에서 swap이 아무것도 바꾸지 않음)
- `Received element is not disabled`(처리 중 순서 버튼)
- `expected 'ok' to be 'unsupported'`(네트워크 ko 음성을 씀)

## GREEN
`npm test -w apps/app` → `Test Files 13 passed (13) / Tests 174 passed (174)`
`npm run typecheck -w apps/app` 통과, `npm run build -w apps/app` 통과, `npm test -w packages/core` → `Tests 329 passed (329)`

---

## 1. I-1 음성 끊김
- 수정: `handle`에서 한 호출의 문구를 모아 `", "`로 이어 `speak` 한 번만 부른다. 문구가 없으면 부르지 않는다. 호출 사이의 Flush(빠른 반복 카운트에서 최신 숫자 우선)는 그대로다.
- 테스트(`test/engine.test.ts`)
  - 목표 도달 묶음 → `'둘, 목표 달성, 세트 끝, 쉬는 시간 60초'` 한 번, 따로 `'쉬는 시간 60초'`는 없음 — RED → GREEN
  - 마지막 세트 → `'둘, 목표 달성, 세트 끝, 루틴 완료, 수고했어요'` — RED → GREEN
  - 이벤트 없는 tick에서는 speak 안 함 — 보호용(기존 동작도 통과, RED 아님)
  - 기존 테스트 3개의 기대값을 새 동작에 맞춤: 카운트 순서 테스트는 `split(', ')`로 나눠 보기, routineEnd 테스트는 끝 문구 `endsWith`, 쉬는 시간 3초 테스트는 묶음 안 포함 여부(3초는 20초 이하라 nextUp과 같은 묶음)
- 바뀐 파일: `apps/app/src/workout/engine.ts`, `apps/app/test/engine.test.ts`

## 2. I-2 준비 대기 문구
- 수정: 우선순위 일시정지 → 카운트다운 숫자 → (waitingReady && waitingForBreak) "자세를 풀었다가 다시 잡아 주세요" → 진단 문구 → (waitingReady) "준비 자세를 잡아 주세요". active가 되면 진단 문구를 지우는 `useLastHint`는 그대로.
- 테스트(`test/WorkoutScreens.test.tsx`)
  - waitingForBreak 문구, hint가 있어도 waitingForBreak가 먼저, 일시정지가 가장 먼저 — RED → GREEN
  - 대기 중 hint 문구가 기본 문구보다 먼저, 다음 렌더에도 유지, active를 거치면 지워져 기본 문구 — RED → GREEN
- 바뀐 파일: `apps/app/src/screens/Workout.tsx`, `apps/app/test/WorkoutScreens.test.tsx`

## 3. 세트 0개 세션 저장 안 함
- 수정: routineEnd에서 `end.sets.length > 0`일 때만 저장. `ended`는 그대로 설정해 Summary는 보인다. 중간 저장은 원래 `count > 0 || heldMs > 0`인 세트가 끝날 때만 해서 세트가 있을 때만 한다(확인만 함).
- 테스트(`test/engine.test.ts`)
  - 반복 0 세트로 루틴 끝 → saveSession 0회, ended는 sets [] — RED → GREEN(기존 "routineEnd 저장 한 번" 테스트를 대체)
  - 카메라 켜기 전 stop → 저장소 비어 있음 — RED → GREEN
  - 세트 하나 뒤 stop → completed false, sets 1 저장 — 회귀 방지(통과)
- 바뀐 파일: `apps/app/src/workout/engine.ts`, `apps/app/test/engine.test.ts`

## 4. 루틴 순서 order 겹침
- 수정: 이웃과 자리를 바꾼 화면 순서대로 0..n-1을 매기고 order가 바뀐 루틴만 저장. `movingRef`로 중복 실행을 막고 `moving` 상태로 위로/아래로 버튼을 비활성화. 실패하면 기존 오류 문구.
- 테스트(`test/Home.test.tsx`)
  - order가 겹친 데이터(a=0, b=0, c=1)에서 "하체데이 위로" → b0·a1·c2, 저장은 a와 c만 — RED → GREEN
  - 저장이 끝나지 않은 동안 다른 순서 버튼 비활성, 끝나면 다시 활성 — RED → GREEN
- 바뀐 파일: `apps/app/src/screens/Home.tsx`, `apps/app/test/Home.test.tsx`

## 5. 루틴 삭제 실패 문구
- 수정: `guarded`가 실패 문구를 인자로 받는다. 저장은 "저장하지 못했어요. 다시 시도해 주세요.", 삭제는 "삭제하지 못했어요. 다시 시도해 주세요."
- 테스트(`test/RoutineEdit.test.tsx`): 삭제 reject 시 삭제 문구가 보이고 저장 문구는 없음 — RED → GREEN
- 바뀐 파일: `apps/app/src/screens/RoutineEdit.tsx`, `apps/app/test/RoutineEdit.test.tsx`

## 6. 웹 음성 기기 안 음성만
- 수정: `v.localService === true && lang ko*`인 음성만 고른다. 없으면 'unsupported'.
- 테스트(`test/platform.test.ts`, fakeSynth가 localService를 받도록 확장, 문자열은 local로 취급)
  - ko 음성이 네트워크 음성뿐 → 'unsupported', 말하지 않음 — RED → GREEN
  - 네트워크 ko 음성이 앞에 있어도 기기 안 ko 음성 사용 — RED → GREEN
- 바뀐 파일: `apps/app/src/platform/webSpeech.ts`, `apps/app/test/platform.test.ts`

## 7. Electron 스크립트
- 수정: `electron:dev`, `electron:pack` 맨 앞에 `npm run copy-wasm &&` 추가(테스트 없음, 지시대로)
- 바뀐 파일: `apps/app/package.json`

## 우려·메모
- I-1로 한 묶음 문구가 길어진다(예: 쉬는 시간 20초 이하면 "…, 쉬는 시간 15초, 다음은 스쿼트 2세트, 10회"). 실기기에서 길이가 괜찮은지 T12에서 들어 보면 좋겠다.
- 같은 묶음 안에 카운트다운 숫자와 기본값 안내가 함께 나오면 이제 "준비 자세를 잡지 못해 기본값으로 셀게요, 셋"처럼 이어 말한다. 다음 tick의 "둘"이 이 문구를 끊을 수 있다(호출 사이 Flush는 지시대로 그대로 둠).
- 0세트 세션은 Summary만 보이고 기록에는 남지 않는다. Summary 문구("지금까지 한 세트는 저장돼요" 같은 대화상자 문구)는 그대로다.
