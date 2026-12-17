# SDD ledger — plan: docs/superpowers/plans/2026-11-23-phase2b-routine-app.md
Spec: docs/specs/2026-11-20-phase2-routine-app-design.md (2·6·10·10.1절)
Branch: feat/phase2b (feat/phase2a 위, PR #12 미병합). 시작 HEAD 091c67c

## Pre-flight scan
| 대상 | 생산 vs 소비 | 결과 |
|---|---|---|
| T1→T2 | SetConfig hintAfterMs/notReadyGraceMs / snapshot | 일치 |
| T2 자체 | snapshot.set.count·heldMs = start 이후 값 | SetRunner에 진행 중 count/heldMs getter가 없음 → Ruling: T2가 SetRunner에 `count`·`heldMs` getter 추가 허용 |
| T2→T8 | snapshot/sessionSoFar | 일치 |
| T3→T4~T9 | Storage/PoseSource/Speech/KeepAwake/CameraError | 일치 |
| T7→T8 | phraseFor(e, {routine}) | 일치 |
| T8→T9 | EngineView/WorkoutEngine | 일치 |
| T1→T8 | resume 복귀 여유(Review Focus 1) | T8 테스트가 T1 동작에 기댐, 순서 맞음 |
| T3 자체 | CSP 테스트가 빌드 산출물 필요 | 테스트 스크립트에서 build 선행 허용 |
| T12 | 사용자 실기기 | 멈춤 지점 |

## Tasks
Task 1 review: 승인 + Important 3(설계) — 수정 1회차로 처리
Ruling(T1-I1): 흐트러짐은 400ms 연속이어야 인정 — 1프레임 깜빡임으로 반복이 돌아오는 것 방지 — 틀리면 재시작이 0.4초 늦음
Ruling(T1-I2): calibrate 운동의 흐트러짐에 '신호가 rest 쪽 minBaseline 미만(스쿼트면 무릎 150° 미만)'도 포함 — 안내를 듣고 그냥 스쿼트를 시작해도 다시 시작되게 / SetRunner에 `waitingForBreak` getter 추가(앱이 '잠깐 쉬었다가 다시 자세를' 표시)
Ruling(T1-I3): ready null도 흐트러짐(400ms 연속)으로 침 — 상체가 잘린 배치에서 영원히 막히는 것 방지, 대신 기본값 보정 반복은 감수
Ruling(T1-M1,M4,M6): 죽은 visibleDiagnosis 제거·spec 문장 정정, needBreak 중 resume(사용자 버튼)은 needBreak 해제, 1프레임/400ms 경계 테스트
Task 1: minor (deferred): M-2 notVisible 깜빡임이 notReady 지속 타이머 리셋, M-3 resume 시 카운트다운 이어감·매달리기 grace 곧 종료(10.1(f)와 함께 정함), M-5 대기 중 tracker getter 표시(T2 snapshot에서)
Task 1: fix round 1/5 (5 addressed; commits 680c9e0..15db3f3)
Task 1: complete (commits 091c67c..15db3f3, review clean)
Task 1: minor (deferred): 흐트러짐 시간은 프레임 시각 차로만 잼(공백 사이 프레임 이어짐), 인정 프레임 자체가 트래커 첫 입력, BREAK_MS 상수
Ruling(T2 수정 1회차): 쉬는 시간 남은 시간 계산을 private 메서드 하나로 합치고 tick 점프 대조 테스트, 앱이 쓰기 전에 snapshot.set.phase→setPhase로 이름 정리·countdownRemainingMs 추가, sessionSoFar endedAt은 toEpoch(max(t,lastT)), backToReady 뒤 count 0 테스트, heldMs_ 이름·finish가 getter 사용, 무관한 HANG 변경 되돌림, 테스트 허용 오차 0, spec bullet 위치
Task 2: fix round 1/5 (9 addressed; commits 28a55df..bd11547)
Task 2: complete (commits 15db3f3..bd11547, review clean)
Task 2: minor (deferred): sessionSoFar JSDoc이 옛 toEpoch(t) 문구, finish heldMs가 active 아닐 때 0
Task 3 review: 수정 필요 — I1 dev 서버 CSP(Fast Refresh 프리앰블) 미확인, I2 style grep 범위 좁음
I1 컨트롤러 확인: 미리보기로 apps/app dev(5175) 띄움 — 화면 'Work Out Mate' 표시, 콘솔 CSP 위반 0건 → 해당 없음
Ruling(T3 수정 1회차): style 검사 확장(.ts/.tsx/.js/.jsx, style\s*[=:], .style 대입, setAttribute('style'), cssText, <style, 작은따옴표) + Minor: 빌드는 vite build API·한국어 실패 메시지(npx 레지스트리 조회 방지), connect-src 값만 파싱해 검사, relaxCspForDev().apply==='serve' 테스트, CameraError instanceof/kind 테스트
Task 3: minor (deferred): globalSetup watch 모드 dist 낡음, tsconfig types node 전체 적용, Storage 이름이 DOM 전역과 겹침
Task 3: fix round 1/5 (5 addressed; commits 3467690..39977d5)
Task 3: complete (commits bd11547..39977d5, review clean)
Task 3: minor (deferred): style 검사 오탐(주석·const style·data-style·.style 경로·타입 표기)과 누락('style' 키, {style}, el['style']) — 이후 작업 지시에 "변수명 style 금지" 명시, csp 테스트 빈 CSP vacuous pass 가능
Task 4: complete (commits 39977d5..5d780e2, review clean)
  minor deferred(T4): openDB 실패 promise 캐시(idbStorage.ts:65-76) 재시도 불가; 같은 endedAt/order 시 idb·memory 정렬 차이; 테스트 `as` 단언 불필요; 깊은 복사·루틴 upsert·없는 id 삭제 테스트 없음
Task 5: minor (deferred): 초 소수 허용(지시서대로); 운동 행 key=인덱스(이동 시 포커스); 같은 계열 종류 변경 값 유지·deadHang 초 범위 화면 테스트 없음; 첫 커밋 typecheck 실패 후 수정 커밋(squash 불요)
Task 5: fix round 1/5 (2 addressed, 0 open — 저장 중복 id·버튼, reject 처리; commits cafb64c..dc7a0c3)
Task 5: minor (deferred): 삭제 실패에도 "저장하지 못했어요" 문구; 처리 중 취소·삭제 버튼 미비활성; 성공 시 busy 미해제(onDone으로 화면 떠나므로 무해)
Task 5: complete (commits 5d780e2..dc7a0c3, review clean)
Ruling: 작업 6에 루틴 순서 변경(홈 목록 위/아래, order 교환 후 저장)과 App 화면 연결(home/edit/history/detail, 시작은 작업 9 전까지 자리표시) 포함 — spec 6.2-2 '순서 변경'이 계획에서 빠짐, 화면 이동 연결 담당 작업이 없음 — 틀리면 작업 9에서 App 연결 재조정
Task 6: minor (deferred): App nextOrder 옛 값; 순서 변경 잠금·원자성 없음(order 중복 시 멈춤); Home 오류에 재시도 버튼 없음; SessionDetail 오류/없음 구분 없음; formatDateTime 화면 파일 간 import; swap setError alive 미확인; 저장 실패·중복 order 테스트 없음
Task 6: complete (commits dc7a0c3..355958e, review clean)
Task 7: minor (deferred): 테스트 session `as unknown as` 캐스팅; restStart ≤5초면 카운트 문구가 바로 이어짐; koCount 도달 불가 폴백
Task 7: complete (commits 355958e..5187651, review clean)
Ruling: 작업 8 구현자는 opus — 다중 파일 통합·StrictMode·플랫폼 포팅으로 위험이 가장 큼 — 비용 증가뿐
Ruling: 작업 8에서 app에 @mediapipe/tasks-vision·@capacitor/core·keep-awake·text-to-speech를 시험용 앱과 같은 버전으로 추가(이미 모노레포에 설치되어 새 다운로드 없음), 모델 .task는 apps/spike/public/mediapipe에서 로컬 복사 — 사용자 '다운로드는 허락' 규칙 — 새 다운로드가 필요해지면 멈추고 보고
Task 8: minor (deferred): 카메라 켜기 전 stop 시 0세트 세션 저장; busy 가드 무효(무해); start 중 hidden 보강; startT 시점(생성자); 플랫폼 테스트 13개 구현 후 작성(TDD 순서 위반)
Ruling: 작업 8 이탈 수용 — visibility pause는 카메라 켜진 동안만(권한 대화상자 오작동 방지), createSpeech.ts 추가, useWorkout 반환 {view|null, engine|null} — 리뷰어도 수용 — 작업 9가 null 처리 필요
Task 8: fix round 1/5 (4 addressed, 0 open — start 뒤 ended 확인, keepAwake 대기 중 dispose, speech.cancel, play 오류 매핑; commits 2037c98..7fc390c)
Task 8: minor (deferred): pose.start 세대 불일치 시 조용히 return하면 성공 오인; 정상 종료 뒤 dispose의 speech.cancel이 종료 안내를 끊을 수 있음(작업 9: Summary는 흐름 안에 두어 홈으로 갈 때 dispose); pose.start 실패 시 pose.stop 계약 문서화
Task 8: complete (commits 5187651..7fc390c, review clean)
Task 9: 구현 완료 d9464b9 (7fc390c..d9464b9). 리뷰어 디스패치함 → 결과 task-9-review.md 확인 필요. 브라우저 확인: 홈 화면 렌더 OK(빈 루틴 안내), 루틴 만들기→운동 화면·카메라 거부 화면은 아직 미확인.
다음: task-9 리뷰 처리 → T10 Android → T11 Electron → 최종 리뷰 → T12(사용자 실기기)
Task 9: minor (deferred): getContext 스파이 미복원·그리기 경로 테스트 없음; WorkoutFlow StrictMode·언마운트 테스트 없음; 200ms tick마다 추가 렌더; Placement가 카메라 미리보기를 어둡게 가림
Ruling: 작업 9 이탈 수용 — video 상시 마운트(쉬는 시간에도 카메라), .danger 색, 오류 화면 "홈으로", SetTable·format 공용화 — 리뷰어 수용 — 배터리 소모는 실기기에서 판단
Task 9: 브라우저 확인(컨트롤러): 홈→루틴 만들기→저장→추천 '하체데이 1번째'→시작→카메라 거부 화면(한국어 안내·다시 시도·홈으로)→홈 정상. 콘솔 오류 0, 네트워크 전부 localhost. 실제 카메라 화면·오버레이는 미확인(브라우저 창이 카메라 차단)
Task 9: fix round 1/5 (1 addressed, 0 open — 일시정지 중 배치 안내 숨김; commits d9464b9..993d5f1)
Task 9: minor (deferred): stop 저장 전 Summary 표시(타당, 홈 직후 기록에 늦게 보일 수 있음); 통합 테스트 document.hidden 설명자 미복원
Task 9: complete (commits 7fc390c..993d5f1, review clean)
Task 10: minor (deferred): check-apk-perms.sh pipefail로 aapt2 없을 때 안내 전 종료(CI는 ANDROID_HOME 있어 무해, :- 기본값은 지연 확장); copy-wasm 모델 없으면 경고만 → 작업 12 전 로컬 APK 자산 확인 필요; Linux CI 실행 미확인(PR CI에서 확인)
Task 10: complete (commits 993d5f1..4c0e402, review clean)
Ruling: 작업 11 앱 Electron에는 녹화 다운로드 기능이 없으므로 will-download은 전부 cancel(디렉터리 생성 자체를 없애 mkdirSync 예외 처리 요구를 흡수) — 앱에 녹화기 없음 — 나중에 내보내기 기능이 생기면 다시 설계
Ruling: PC wake lock은 앱 origin의 화면 wake lock 하나만 권한 예외로 허용(안 되면 main powerSaveBlocker) — 운동 중 화면 꺼짐은 핵심 기능 결함, spec 'video만'은 카메라 외 권한 차단 취지 — 권한 표면이 1개 늘어남
Task 11: minor (deferred): app:// 응답 CSP 헤더 없음(워커 CSP 빈틈, 운영 코드엔 워커 없음, 후속 헤더 CSP 권장); CSP 위반 기준 3/4 느슨; 차단 기록 배열 평소에도 누적; Electron fuses 미설정; 자가 점검 CI 미실행
Task 11: fix round 1/5 (2 addressed, 0 open — screen-wake-lock 예외 허용·자가 점검 (d), 판정 전 창 닫힘 exit 1; commits 917abe7..81234c6)
Task 11: minor (deferred): 체크 핸들러 wake lock 분기 미관측·타입 우회 비교·창 URL 미확인; 판정 후 200ms 내 창 닫힘 시 종료 코드 경쟁
Task 11: complete (commits 4c0e402..81234c6, review clean)
Final review: dispatched (091c67c..81234c6)
Final review: 수정 후 병합 — I-1 음성 끊김, I-2 준비 대기 문구; 병합 전 deferred 3(0세트 세션, order 겹침, 삭제 실패 문구) + 웹 음성 localService·electron 스크립트 copy-wasm 포함해 fix wave 1회 (base 81234c6)
Final review: fix wave 1회 완료 (7 addressed, 0 open; commits 81234c6..c591363). 잔여 Minor: 묶음 문구 길이·카운트 끊김(T12 확인), 낡은 hint, swap 중간 실패 일시 겹침, ko 로컬 음성 없을 때 안내 없음, Windows SAPI localService 확인
