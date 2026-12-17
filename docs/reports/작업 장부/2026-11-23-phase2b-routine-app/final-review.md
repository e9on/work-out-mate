# Phase 2b 최종 리뷰 (091c67c..81234c6, feat/phase2b)

## 판정: 수정 후 병합

Critical은 없어요. Important 2건은 두 작업이 만나는 곳에서 생긴 문제예요(작업 7 문구 × 작업 8 엔진 × 플랫폼 Flush, 작업 1 Ruling × 작업 9 화면). 손을 대지 않는 앱의 핵심 경로인 음성 안내와 막힘 없는 진행에 영향을 주므로, 병합 전에 고치세요. 아래 "병합 전 수정"으로 고른 deferred minor 3건도 같이 고치면 좋아요. 모두 몇 줄짜리 수정이에요.

끝에서 끝까지 확인한 흐름(코드 추적):
- 홈의 시작 → WorkoutFlow(첫 렌더 때 buildDeps로 epochOffset을 한 번 계산) → useWorkout(effect에서 엔진 생성, StrictMode 안전) → engine.start(keepAwake → pose.start → 프레임 구독과 200ms tick)
- 세트가 끝나면 sessionSoFar를 같은 id로 중간 저장 → 쉬는 시간 → routineEnd에서 최종 저장, ended 설정 → Summary → 홈 → 기록과 추천
- 문제없음: Review Focus 1(숨김 → pause, 다시 시작 버튼, resume 여유 idleFrom=max), 2(CameraErrorView 3종 문구와 다시 시도. video가 늘 마운트되어 있어 재시도 가능), 3(dispose는 저장 없음, 중간 저장이 completed:false로 남음), 4(speak 결과를 기다리지 않음, reject·throw 흡수), 5(routineName 스냅샷, recommendNext가 지워진 루틴이면 첫 루틴으로)
- 시계 하나: 앱 src에서 Date.now는 WorkoutFlow.tsx:28(오프셋 1회)과 RoutineEdit(루틴 생성 시각, 운동 시계와 무관)뿐이에요. 프레임 t와 tick은 모두 performance.now를 써요. 문제없음.
- 네트워크 0건:
  - 웹: CSP meta를 빌드 산출물과 정확히 같은지 테스트로 확인해요. 텔레메트리 fetch는 차단해요.
  - Android: INTERNET 권한 없음, allowBackup=false, CI에서 aapt2로 검사해요.
  - Electron: webRequest가 app:, blob:, data: 외에는 모두 취소하고, 실제로 나간 요청 0건을 판정해요. 새 창, 이동, webview, 다운로드도 막아요.
  - 문제없음(예외는 Minor 4번 음성)

---

## Critical
없음

## Important

### I-1. 한 번의 호출에서 나온 여러 문구가 Flush로 서로 끊겨, 세트 끝 안내가 거의 들리지 않음
- 위치: `apps/app/src/workout/engine.ts:198-199`(이벤트마다 즉시 `say`), `apps/app/src/platform/webSpeech.ts:40-41`(`synth.cancel()` 뒤 speak), `apps/app/src/platform/nativeSpeech.ts:9`(`queueStrategy: 0` Flush)
- 이유: 코어는 한 프레임(한 tick)에서 이벤트를 여러 개 내요. 엔진은 이벤트마다 `speak`를 동기로 연달아 부르고, 두 음성 구현은 모두 "새 문구가 이전 문구를 끊는다"예요. 그래서 같은 묶음의 마지막 문구만 들려요.
  - 목표 도달: `rep "열"` → `goalReached "목표 달성, 세트 끝"` → `finished` → `restStart "쉬는 시간 60초"`가 같은 push에서 나와요(setRunner.ts:373-376 → routineRunner afterSet). 사용자는 "쉬는 시간 60초"만 들어요.
  - 미달 종료: `"세트를 마칠게요, 8회"`가 같은 tick의 `"쉬는 시간 60초"`에 끊겨요(spec 2절 흐름에 명시된 음성).
  - 쉬는 시간이 20초 이하이면 restStart와 nextUp이 같은 호출에서 나와(routineRunner.ts:386) "쉬는 시간 15초"가 끊겨요.
  - 마지막 세트에서는 "목표 달성, 세트 끝"이 "루틴 완료, 수고했어요"에 끊겨요. 보정이 타임아웃되면 기본값 안내와 "셋"이 겹쳐요.
- 실패 시나리오: 스쿼트 10회 3세트에서 10회째에 "열"도 "목표 달성"도 들리지 않고 바로 "쉬는 시간 60초"가 나와요. 손을 대지 않는 앱에서 세트 결과를 알려 주는 유일한 경로가 사라져요. engine 테스트는 `speak` 호출 순서만 봐서 이 문제를 잡지 못해요.
- 제안: `handle`에서 한 묶음의 문구를 모아 `speak` 한 번으로 보내세요(예: `", "`로 잇기). 숫자 세기의 "밀리지 않게" 의도는 묶음 사이의 Flush로 그대로 지켜져요. 테스트는 "목표 도달 묶음이 한 번의 speak로 '열, 목표 달성, 세트 끝, 쉬는 시간 60초'"처럼 고정하세요.

### I-2. 준비 자세 대기 중 상태 문구가 흐트러짐 대기(waitingForBreak)와 진단을 가려, 서 있기만 하면 영원히 멈춘 것처럼 보임
- 위치: `apps/app/src/screens/Workout.tsx:31-35`. `waitingForBreak`는 app의 src 어디에서도 읽지 않아요(테스트 fixture에만 있음).
- 이유:
  - Ruling(T1-I2)은 "SetRunner에 `waitingForBreak` getter 추가(앱이 '잠깐 쉬었다가 다시 자세를' 표시)"였는데, 작업 9에 반영되지 않았어요.
  - 상태 문구 우선순위가 `waitingReady` → "준비 자세를 잡아 주세요"라서, waitingReady에서 나오는 `notReady`·`notVisible` hint 문구도 화면에 보이지 않아요. Review Focus 4(음성 없음 → 화면만으로 진행)와 충돌해요.
- 실패 시나리오:
  - (a) 스쿼트 시작 뒤 20초 동안 반복이 없으면 backToReady 음성이 한 번 나와요. 사용자가 준비 자세로 서서 기다리면 아무 일도 일어나지 않아요(흐트러짐 400ms가 필요해요). 화면은 계속 "준비 자세를 잡아 주세요"인데 사용자는 이미 그 자세예요.
  - (b) TTS가 없는 PC에서 정면으로 서 있으면 "옆에서 찍어 주세요"를 들을 길이 없고, 화면도 "준비 자세를 잡아 주세요"만 보여요.
- 제안: waitingReady일 때 `set.waitingForBreak`면 "잠깐 쉬었다가 다시 자세를 잡아 주세요", hint가 있으면 hint 문구, 둘 다 없으면 "준비 자세를 잡아 주세요" 순서로 보여 주세요. 컴포넌트 테스트를 2개 추가하세요.

---

## Minor
1. `apps/app/src/workout/engine.ts:207-209`: 기록된 세트가 0개여도 그만하기를 누르면 빈 미완료 세션을 저장해요(카메라를 켜기 전 포함). 배치만 확인하고 그만둔 사용자의 기록에 빈 "미완료"가 쌓이고, 상세 화면은 빈 표를 보여 줘요(`SessionDetail.tsx:42-45`에는 Summary 같은 "기록된 세트가 없어요" 분기가 없어요). 제안: `end.sets.length === 0`이면 저장하지 않기. 0세트에서는 중간 저장도 없었으니 덮어쓸 기록도 없어요. → deferred T8과 같은 건, 병합 전 수정
2. `apps/app/src/screens/Home.tsx:37-50`, `App.tsx:24-38`: 순서 변경을 잠그지 않고 두 번에 나눠 저장해요. 빠르게 2번 "위로"와 3번 "위로"를 이어 누르면 낡은 data로 계산해 order가 겹쳐요(r0=o1, r1=o2, r2=o1). 겹친 두 루틴이 이웃하면 swap이 아무것도 바꾸지 않아 버튼이 영구히 먹통이 돼요. 저장이 중간에 실패해도 같아요. 제안: swap 중 버튼 비활성화, 그리고 정렬된 목록 전체를 0..n-1로 다시 매겨 저장(겹침 자가 치유). → deferred T6과 같은 건, 병합 전 수정
3. `apps/app/src/screens/RoutineEdit.tsx:73`: 삭제에 실패해도 "저장하지 못했어요"라고 보여 줘요. 한국어 문구가 틀려요. → deferred T5, 병합 전 수정(1줄)
4. `apps/app/src/platform/webSpeech.ts:25`: 첫 ko 음성을 고를 때 `localService`를 보지 않아요. 웹 Chrome의 "Google 한국의"나 Edge의 "Online (Natural)" 음성은 브라우저가 네트워크로 합성해요. CSP 밖이라 웹에서는 "네트워크 0건"이 깨질 수 있어요. Electron에서는 Google 음성이 없고 webRequest가 막으므로 영향이 없어요. 제안: `localService === true` 우선, 없으면 unsupported
5. `apps/app/package.json:15-16`: `electron:dev`와 `electron:pack`이 `copy-wasm`을 부르지 않아요(android:build만 불러요). 새로 clone한 뒤 PC 패키지를 만들면 wasm과 모델이 빠져 "카메라를 켜지 못했어요"가 떠요. 제안: 두 스크립트 앞에 `npm run copy-wasm` 추가
6. `apps/app/src/platform/mediapipePose.ts:149-170`: 카메라 트랙의 `ended`·`mute`를 처리하지 않아요. 앱이 live가 된 뒤에는 카메라를 다시 켤 경로도 없어요(engine.start는 `live`면 그냥 돌아와요). Android에서 백그라운드 복귀 뒤 트랙이 끝나 있으면 "다시 시작"을 눌러도 프레임이 오지 않아, 준비 자세 대기에서 멈춰요. → 판단 보류의 T12 확인 항목
7. `apps/app/src/screens/Rest.tsx:27-37`: 쉬는 시간 화면에 "그만하기"가 없어요(spec 2절은 예외용 버튼 3개). 건너뛰기를 누른 뒤 그만하기를 눌러야 해요.
8. `apps/app/src/screens/Workout.tsx:99-106`: 운동 중 hint 문구가 상황이 풀린 뒤에도 다음 단계로 바뀔 때까지 화면에 남아요. `lastEvents`는 렌더 사이에 덮어써질 수 있는 마지막 묶음뿐이라, 드물게 hint를 화면에서 놓칠 수도 있어요.
9. 한국어 문구 일관성: 오류 문구 마침표가 섞여 있어요. Home, History, validate는 "…해 주세요."이고 `CameraErrorView.tsx:6-8`은 마침표가 없어요. Home과 History는 "다시 시도해 주세요"라고 하면서 재시도 버튼이 없어요(아래 deferred).
10. 모듈 경계·중복:
    - `EXERCISE_NAMES`가 `domain/validate.ts`에 있고 phrases와 화면 4곳이 거기서 가져와요.
    - `formatDateTime`이 `screens/History.tsx`에 있고 SessionDetail이 화면 파일에서 가져와요.
    - 운동 종류 판정이 세 군데에 따로 있어요(`isBarExercise` Placement.tsx:10, `isHold` RoutineEdit.tsx:18, 코어의 def.kind·start).
    - 제안: `domain/exercises.ts`, `domain/format.ts`로 모으기
11. `engine.ts:63`: 세션 startedAt이 엔진을 만든 시각이에요. 카메라 권한, 모델 로딩, 오류 화면에서 머문 시간까지 "총 시간"에 들어가요.
12. `engine.ts:228-234`: 저장 실패는 console.warn만 남겨요. Summary는 저장에 성공했다고 가정해요. IndexedDB가 실패하면 기록이 사라졌다는 것을 사용자가 몰라요(드묾).

---

## deferred minor 분류

### 병합 전 수정
| 출처 | 항목 | 이유 |
|---|---|---|
| T8 | 카메라 켜기 전 stop 시 0세트 세션 저장(0세트 그만하기 전반으로 확장) | 기록에 빈 미완료 세션이 쌓임, 수정 2줄(Minor 1) |
| T6 | 순서 변경 잠금·원자성 없음(order 중복 시 멈춤) + App nextOrder 옛 값 | 영구적으로 먹통이 될 수 있음, 전체 재번호로 같이 해결(Minor 2) |
| T5 | 삭제 실패에도 "저장하지 못했어요" 문구 | 틀린 한국어 문구, 1줄(Minor 3) |

### 나중(병합 뒤 또는 T12 뒤)
- T1: M-2 notVisible 깜빡임이 notReady 타이머를 리셋(hint가 늦어질 뿐), M-3 resume 뒤 카운트다운 이어감·매달리기 grace(한 번 놓은 것은 released 기록이 타당), 흐트러짐 시간 측정 방식·인정 프레임 첫 입력·BREAK_MS 상수. M-5는 T2 snapshot으로 이미 해결됨
- T2: sessionSoFar JSDoc 옛 문구(routineRunner.ts:260 "toEpoch(t)", 실제는 max), finish heldMs가 active가 아닐 때 0(정상)
- T3: globalSetup watch 모드 dist 낡음, tsconfig types node, `Storage` 이름이 DOM과 겹침, style 검사 오탐과 누락. 빈 CSP vacuous pass는 현재 정확 일치 테스트라 해당 없음
- T4: openDB 실패 promise 캐시(다시 시도해도 안 됨. Minor 9·12와 함께 오류 처리 묶음으로), 같은 endedAt 정렬 차이, 테스트 정리
- T5: 초 소수 허용, 행 key=인덱스, 테스트 누락, 처리 중 취소·삭제 버튼, 성공 시 busy 미해제
- T6: Home 재시도 버튼 없음, SessionDetail 오류/없음 구분, formatDateTime 위치(Minor 10), swap alive, 테스트
- T7: 테스트 캐스팅, koCount 폴백. restStart ≤5초 연속 문구는 I-1 수정으로 같이 해결됨
- T8: pose.start 세대 불일치 시 조용히 return, dispose의 speech.cancel이 종료 안내를 끊음(홈으로를 빨리 누를 때만), busy 가드, start 중 hidden, startT 시점(Minor 11), TDD 순서
- T9: getContext 스파이, StrictMode·언마운트 테스트, 200ms 렌더, Placement가 미리보기를 가림(T12에서 판단), stop 저장 전 Summary, document.hidden 설명자
- T10: pipefail·aapt2 안내, copy-wasm 경고만(T12 전에 로컬 APK에 모델이 있는지 확인. Minor 5와 같은 뿌리), Linux CI(PR CI에서)
- T11: app:// 응답 CSP 헤더(운영 코드에는 워커 없음), CSP 위반 기준 3/4, 차단 기록 누적, Electron fuses, 자가 점검 CI 미실행, wake lock 체크 분기 미관측, 판정 뒤 200ms 종료 경쟁

---

## 판단 보류(범위 밖으로 둔 것과 이유)
- 백그라운드 복귀 뒤 카메라 프레임 재개(Android WebView, 전화나 전원 버튼 뒤): 코드만으로는 트랙이 mute인지 ended인지 알 수 없어요. T12 실기기 확인 목록에 "세트 중 홈 버튼 → 복귀 → 다시 시작 → 반복이 세어짐"을 꼭 넣으세요. 실패하면 Minor 6을 Important로 올리세요.
- visibilitychange가 Capacitor WebView에서 실제로 오는지: jsdom 테스트로만 확인했어요. T12 확인 사항이에요.
- 쉬는 시간 음성 "10초 단위"(spec 2절)와 계획 표(30초와 5~1만): 계획이 의도적으로 줄였어요. 스펙 문장과 계획 중 어느 쪽이 맞는지 사용자가 정할 일이에요.
- Android 하드웨어 뒤로 가기: 운동 중 누르면 Activity가 끝나고 진행 중 세트를 잃어요(중간 저장분은 남음). spec이 다루지 않아요. 실기기 사용감을 보고 정하세요.
- Android TTS 엔진의 네트워크 음성: OS 설정 범위라 앱 밖이에요(앱 프로세스에는 INTERNET 권한이 없어요).
- 기기가 잠들 때 단조 시계와 실제 시각이 어긋남(spec 10(e)): keepAwake로 완화했고, 스펙도 알고 받아들였어요.
- `@mediapipe/tasks-vision: "1.2"` 범위 지정: lock 파일로 고정되어 있어요. 정확한 버전으로 고정할지는 의존성 정책 문제예요.
- Placement가 카메라 미리보기를 어둡게 가림, 쉬는 시간에도 카메라를 켜 둠(배터리): Ruling에 따라 T12에서 판단해요.
