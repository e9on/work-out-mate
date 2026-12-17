# 작업 7 리뷰: 음성 문구

## 스펙 판정: ✅
- 표의 모든 행(countdown, start, rep, hold, goalReached 2종, finished 4종, restStart, restTick 30·5~1·기타, nextUp, hint 3종, backToReady, exerciseStart, routineEnd 2종, restEnd)이 구현과 문구 모두 한 글자까지 같아요.
- 컨트롤러 결정도 지켰어요. 숫자 표기, hold 10초 배수, goalReached의 루틴 조회, finished의 null 조건, exerciseStart의 세트 수, nextUp의 이벤트 target, 루틴 조회 실패 시 null, never 검사까지 다 맞아요.
- exerciseIndex·setIndex +1: nextUp은 setIndex+1을 하고, exerciseStart는 세트 수를 그대로 써서 +1이 필요 없어요.

## 품질 판정: 양호
- 코어 대조: hold 이벤트는 setRunner.ts:387-389에서 holdSecs를 1씩 올리며 하나도 건너뛰지 않고 낸다. 그래서 10, 20, ...이 반드시 온다. 일시정지 뒤에 값이 한꺼번에 늘어도 while 루프가 각 초를 모두 내서 10초 배수가 빠지지 않는다.
- SetEvent 8종과 RoutineEvent 7종을 모두 다루고, hint의 diagnosis에도 never 검사가 있다.
- 테스트 11개가 표의 모든 행과 경계(hold 0·15, released 400ms·1400ms, 범위 밖 exerciseIndex)를 다룬다.

## Critical
없음

## Important
없음

## Minor
- phrases.test.ts:154 `session`을 `as unknown as WorkoutSession`으로 캐스팅했다. 실제 필드가 바뀌어도 타입 오류가 나지 않는다. 문구는 completed만 쓰므로 영향은 작다.
- phrases.ts:101-102 restTick은 remaining이 30과 1~5일 때만 문구를 낸다. 표와는 같다. 다만 restStart.seconds가 5 이하일 때 restStart 문구 뒤에 곧바로 카운트가 이어질 수 있다. 표에 없는 동작이라 지적만 한다.
- phrases.ts:50 hold의 seconds가 정수가 아니면(예: 10.5) null이 된다. 코어는 정수만 내므로 문제없다.
- koNumbers.ts:23 `?? String(n)` 폴백은 도달할 수 없는 분기다. 타입 검사 때문에 넣은 것이라 괜찮다.
- 테스트에 koCount(0)과 koCount(1.5) 같은 경계가 없다. 실제로 쓰일 일은 없다.

## ⚠️ 확인할 수 없는 항목
- 테스트·typecheck 재실행은 지시에 따라 하지 않았다. 보고서의 99개 통과와 RED 출력은 믿고 읽기만 했다.
- spec 6.3 원문은 읽지 않았다. 지시서의 표를 기준으로 판정했다.
- 커밋 메시지 마지막 줄(`Co-Authored-By: Claude Opus 5.5 ...`)은 diff 묶음에 본문이 없어 확인하지 못했다. `git log -1 --format=%B 5187651`로 확인하면 된다.
