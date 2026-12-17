# 작업 6 리뷰: 홈·기록 화면 (dc7a0c3..355958e)

## 스펙 판정: ✅
- 홈: 제목, 추천 루틴 이름 + "N번째"(completedCount+1), 시작 버튼(루틴 전달), 루틴 목록(시작/편집), 루틴 만들기·기록 버튼, 루틴이 없을 때 안내와 만들기 버튼이 모두 있다.
- 순서 변경: 위로/아래로가 이웃과 order를 맞바꾸고, 끝에서는 disabled다.
- 기록: endedAt 내림차순, 날짜(로컬 getter, `YYYY. M. D. HH:mm`), `routineName`(저장 당시 이름), 완료/미완료가 맞다.
- 상세: 세트 +1, 목표 "10회"/"30초", 매달리기 실제값 round(heldMs/1000)초, 쉰 시간 null이면 "-", 종료 사유 한국어, 세션이 없으면 안내가 맞다.
- Review Focus 5: History는 `s.routineName`만 쓰므로 지워진 루틴도 저장 당시 이름으로 보인다. `recommendNext`는 지워진 루틴이면 첫 루틴으로 간다. 두 경우 모두 테스트가 있다.
- 인라인 스타일과 `style` 식별자는 없다. `src/main.tsx`의 `./style.css` import만 있고 이건 파일명이다.
- TDD 증거(RED 출력)가 보고서에 있다.
- 사소한 차이: 지침은 "다른 루틴 목록"인데 목록에 추천 루틴도 들어 있다. 순서 변경 때문이라는 설명이 있어 수용한다.

## 품질 판정: 승인(Critical/Important 없음)
- 비동기 로딩 정리(언마운트 뒤 setState 방지)는 Home·History·SessionDetail·App 모두 alive 플래그로 처리돼 있다.
- 화면을 바꾸면 각 화면이 새로 마운트되고 매번 새로 읽으므로, 화면 전환 뒤 낡은 데이터가 남지 않는다.
- 추천과 N번째 계산은 core 함수를 그대로 쓴다.
- 테스트는 실제 동작(저장소 재조회, order 교체 결과, 표 셀 값)을 검증한다.

## 지적 사항

### Critical
- 없음

### Important
- 없음

### Minor
1. `apps/app/src/App.tsx:57-71` — `nextOrder`가 이전 편집 때의 값을 들고 있다가 비동기 읽기가 끝나야 갱신된다. 새 루틴을 연속으로 만들면 읽기가 끝나기 전 짧은 순간 옛 값이 쓰일 수 있다(구현자가 우려로 적은 항목). 편집 진입 때 `setNextOrder`를 미리 비우거나, 저장 시점에 읽는 편이 더 견고하다. 실제로 사람 손이 닿을 시간은 아니다.
2. `apps/app/src/screens/Home.tsx:216-229` — 순서 변경에 진행 중 잠금이 없고 saveRoutine 두 번이 원자적이지 않다. 두 번째 저장이 실패하거나 낡은 `data`로 다른 쌍을 빠르게 연달아 누르면 order가 겹칠 수 있다. 겹치면 이후 위로/아래로가 효과 없이 멈춘다. busy 상태로 버튼을 잠그면 간단히 막힌다.
3. `apps/app/src/screens/Home.tsx:222-228` — `swap`의 `setError`는 `alive` 확인이 없다. React 18에서는 경고가 없어 무해하다.
4. `apps/app/src/screens/Home.tsx:203` — 로딩 실패 메시지에 "다시 시도해 주세요"라고 하지만 재시도 버튼이 없다. 홈 화면을 다시 열어야 한다.
5. `apps/app/src/screens/SessionDetail.tsx:343` — 읽기 오류도 "기록을 찾을 수 없어요"로 보인다. 오류와 없음이 구분되지 않는다.
6. `apps/app/src/screens/SessionDetail.tsx:5` — 화면이 다른 화면 파일의 `formatDateTime`을 가져다 쓴다. 공용 유틸로 옮기는 편이 낫다.
7. `apps/app/test/Home.test.tsx` — 중복 order에서 순서 변경이 동작하지 않는 경우, 저장 실패 경로, 언마운트 뒤 응답 도착은 테스트가 없다. 날짜 형식 테스트는 로컬 getter와 비교하므로 시간대와 무관하게 통과한다(좋다).

## ⚠️ 확인 불가
- 테스트 88개 통과, typecheck, build는 지시대로 다시 돌리지 않았다. 구현자 보고만 믿었다.
- 실제 브라우저 화면과 CSS 모양(모바일 폭에서 줄바꿈, 터치 크기)은 보지 않았다.
- IndexedDB 저장소 쪽(`createIdbStorage`) 동작은 이번 diff 범위 밖이라 보지 않았다.
