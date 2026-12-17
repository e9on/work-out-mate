# 2b 작업 8 수정 1회차 재검토 (2037c98..7fc390c)

검토 방식: diff와 engine.ts 전체, mediapipePose.ts start 전체를 읽었다. 코드는 고치지 않았고 테스트도 돌리지 않았다.

## 지적별 판정

1. [Important] start 완료 뒤 ended 미확인: **ADDRESSED**
   - `gone()`(= disposed || ended !== null)을 도입했다.
   - pose.start 성공 직후 `gone()`이면 `pose.stop()`과 `safeOff()`를 하고 루프·구독은 시작하지 않는다(engine.ts 108~113행).
   - start 중 stop이나 마지막 skipExercise로 끝나면 `handle`의 `teardown`은 `live=false`라서 아무것도 하지 않는다. 그래서 start 쪽 사후 확인이 필요했고, 이 확인이 그 틈을 메운다.
   - 테스트는 stop과 마지막 skipExercise 두 경로에서 interval 0, 구독 0, `pose.stops` 1, 마지막 호출 `keepAwake.off`, 이후 tick에도 view 변화 없음을 확인한다.
2. [Minor] keepAwake.on 대기 중 dispose·ended인데 pose.start 호출: **ADDRESSED**
   - `keepAwake.on` 직후 `gone()`이면 `starting=false`, `safeOff()` 후 return한다(89~94행). pose.start는 부르지 않는다.
   - 테스트는 dispose와 stop 두 경로에서 `pose.starts === 0`, calls가 `['keepAwake.on','keepAwake.off']`임을 확인한다.
3. [Minor] dispose가 speech.cancel을 안 부름: **ADDRESSED**
   - dispose에서 teardown 뒤 `speech.cancel()`을 try/catch로 감싸 호출한다.
   - `disposed` 가드가 있어 한 번만 불리고, 테스트도 1회 호출을 확인한다.
4. [Minor] video.play() NotAllowedError가 denied로 변환됨: **ADDRESSED**
   - getUserMedia는 따로 try/catch 안에서 `toCameraError`를 쓴다(138~144행). 그래서 denied/notFound는 이 단계에서만 나온다.
   - play와 createLandmarker가 든 catch는 CameraError면 그대로 던지고, 그 밖은 `other`로 던진다. 트랙은 `release()`로 멈춘다.
   - 테스트는 getUserMedia의 NotAllowedError는 denied, play의 NotAllowedError는 other이고 `track.stop`이 불림을 확인한다.

## 수정 diff에서 새로 생긴 문제

- Critical: 없음
- Important: 없음
- Minor: 없음. 아래는 모두 수정 이전부터 있던 것이거나 설계 판단이다.

## 범위 밖 관찰

- `pose.start`는 세대 번호가 달라지면(`my !== gen`) 예외 없이 return한다. 이때 engine은 성공으로 보고 `live=true`와 루프를 시작할 수 있다. 같은 PoseSource를 stop 또는 재start하는 경로에서만 생기며, engine이 단독으로 쓰는 현재 흐름에서는 보이지 않는다.
- 루틴이 정상 종료된 뒤 화면이 unmount되면서 dispose가 불리면, 말하는 중인 종료 안내가 `speech.cancel`로 끊길 수 있다. 의도된 동작인지 UI 연결 단계에서 확인하면 좋다.
- `start`의 `gone()` 분기 중 pose.start가 예외를 던진 경우는 `pose.stop()`을 부르지 않는다. mediapipe 구현이 실패 시 스스로 `release`하므로 지금은 문제없지만, 다른 PoseSource 구현이 생기면 계약을 문서화하는 편이 안전하다.
