# 작업 11 수정 1회차 재검토 (917abe7..81234c6)

범위: electron/main.ts, src/selftest.ts의 수정 diff, keepAwake.ts(실제 호출 확인). 코드 수정·Electron 실행 없음. 보고서의 실행 로그는 읽기만 했고 직접 재현하지 않았다.

## 지적별 판정

1. [Important] PC wake lock 거부: **ADDRESSED**
   - 요청 핸들러: `isAppOrigin(requestingUrl) && isAppOrigin(wc.getURL())`(정확 비교)에 더해 `video`(media + mediaTypes 전부 video) 또는 `screen-wake-lock`일 때만 허용. 그 외 이름은 거부.
   - 체크 핸들러: `isAppOrigin(requestingOrigin)` 이고 (media+video 또는 `screen-wake-lock`)일 때만 true.
   - 자가 점검 (d): selftest.ts의 `tryWakeLock`이 keepAwake.ts와 같은 `navigator.wakeLock.request('screen')`을 부르고 release까지 확인. main `judge`가 `wakeLock !== true`면 FAIL.
   - 보고서 로그상 RED(거부, exit 1)와 GREEN(허용, PASS, exit 0)이 갈린다. 직접 재현은 안 했다.
   - powerSaveBlocker, IPC는 안 썼다. 결정과 일치.

2. [Minor] 판정 전 창 닫힘 거짓 통과: **ADDRESSED**
   - `window-all-closed`에서 `SELFTEST && !selftestJudged`이면 `app.exit(1)`. `selftestJudged`는 `finishSelftest` 진입 즉시 true가 되므로, 정상 경로는 200ms 뒤 exit 0/1로 정상 종료한다.
   - 보고서도 밝혔듯 실제로 창을 닫아 본 실행 확인은 없다(코드 검토만으로 판단).

## 수정 diff에서 새로 생긴 문제

### Critical
없음.

### Important
없음. 권한 누수 점검 결과:
- 다른 권한으로 새는지: 아님. 허용 조건은 `media`+video 또는 문자열 `screen-wake-lock` 하나뿐. 정확 문자열 비교이고 접두사·포함 비교가 없다. `background-sync` 등은 로그에서도 deny.
- 다른 origin으로 새는지: 아님. 두 핸들러 모두 `isAppOrigin`(프로토콜+호스트 정확 비교, 계정정보 거부)을 통과해야 한다. 요청 핸들러는 요청 URL과 창 URL 둘 다 확인한다.
- 방어 이점: 새 창·이동·webview가 다 막혀 있어 앱 origin 안의 콘텐츠만 실행된다.

### Minor
- M1. 체크 핸들러의 origin 판정은 `requestingOrigin` 하나만 본다(요청 핸들러처럼 창 URL을 같이 보지 않음). 체크 핸들러는 true만으로 권한이 부여되는 게 아니라 "이미 허용됨" 질의라서 실질 위험은 낮다. 다만 "요청·체크 모두 정확 origin 비교" 결정에는 맞는다. 조치 불필요.
- M2. 체크 핸들러 로그(`[perm] check ...`)는 SELFTEST일 때만 출력된다(log가 SELFTEST 한정). 일반 실행에는 영향 없음. 단, 체크 핸들러가 실제로 `screen-wake-lock`을 받는지는 이번 실행에서 관측되지 않았다(보고서). 허용 코드는 있지만 그 분기는 검증되지 않았다. 동작은 요청 핸들러 쪽으로 이미 성립한다.
- M3. `(permission as string) === WAKE_LOCK`로 타입을 우회한다. Electron 타입 정의에 이름이 없어서인데, Electron 버전을 올렸을 때 이름이 바뀌면 조용히 거부로 돌아간다. 자가 점검 (d)가 이를 FAIL로 잡아 주므로 안전망은 있다.
- M4. 자가 점검 (d)는 `try` 안에서 `makeLandmarker` 뒤에 실행된다. 앞 단계가 예외로 끊기면 `wakeLock`이 '실행 안 됨'으로 남아 FAIL이 되는데, 이는 의도에 부합한다(거짓 통과 없음).

## 범위 밖에서 본 것
- 판정 전 창 닫힘 외에, 렌더러가 결과를 보낸 뒤 `finishSelftest` 안의 200ms 지연 동안 창이 닫혀도 `window-all-closed`는 이미 judged=true라서 `app.quit()`을 호출한다. `app.quit()` 후 setTimeout의 `app.exit(0/1)`이 먼저 끝나지 못하면 종료 코드가 판정과 달라질 수 있다(quit은 보통 0). 실패 판정(exit 1) 직후 200ms 안에 창이 닫히는 극히 드문 경우에만 해당하며, 실제 영향은 작다.
- keepAwake.ts는 `request('screen')` 실패를 조용히 삼킨다. 따라서 권한이 다시 깨져도 사용자에게는 증상(화면 꺼짐)만 보인다. 자가 점검 (d)가 그 회귀를 잡는 유일한 장치다.
