# 작업 7 보고: 음성 문구

## 상태
완료. 지시서 표의 모든 행과 결정 2·4·7의 경계를 테스트로 확인했어요.

## 변경 파일
- apps/app/src/domain/koNumbers.ts (koCount)
- apps/app/src/domain/phrases.ts (phraseFor, switch 끝에 never 검사)
- apps/app/test/phrases.test.ts (11개 테스트)

## RED 출력
Error: Failed to resolve import "../src/domain/phrases" from "test/phrases.test.ts". Does the file exist?
(Test Files 1 failed, no tests)

## GREEN
npm test -w apps/app: 10개 파일, 99개 통과 (기존 88 + 신규 11)
npm run typecheck -w apps/app: 오류 없음

## 참고
- 첫 typecheck에서 koCount의 배열 인덱스가 undefined 가능으로 잡혀 `?? String(n)` 폴백을 넣었어요.
- exerciseStart·nextUp의 운동 이름은 이벤트의 exercise로 EXERCISE_NAMES를 조회해요. 루틴 조회는 sets(exerciseStart)와 목표 종류(goalReached)에만 써요.
- 'style' 이름은 src에 쓰지 않았고 새 패키지도 없어요.
