# 작업 6 보고: 홈·기록 화면

## 상태
완료. 테스트 88개 통과(기존 77 + 신규 11), typecheck·build 통과.

## 변경
- 추가: `src/screens/Home.tsx`, `History.tsx`, `SessionDetail.tsx`, `test/Home.test.tsx`, `test/History.test.tsx`
- 수정: `src/App.tsx`(screen 상태 하나로 home/edit/history/detail/workout 전환, storage prop, useState 초기화 함수로 IDB 저장소 한 번만 생성), `src/style.css`, `test/App.test.tsx`(메모리 저장소 주입, 통합 테스트 추가)
- 순서 변경(Ruling): 각 줄에 "위로/아래로"(aria-label에 루틴 이름), 이웃과 order를 맞바꿔 둘 다 saveRoutine 후 재조회, 끝 줄은 disabled.
- 날짜는 Date getter로 `YYYY. M. D. HH:mm` 생성. 인라인 스타일·`style` 단어 없음.

## RED (구현 전)
`Test Files 3 failed | 6 passed (9)`, `Tests 3 failed | 76 passed (79)`
(Home/History 테스트 파일은 `../src/screens/*` import 실패, App 통합 테스트는 "루틴 만들기" 버튼을 찾지 못해 실패)

## GREEN
첫 실행에서 2건 실패: 버튼 접근 이름(sr-only span 방식)이 "상체데이 시작"과 맞지 않았음. aria-label로 바꿔 해결.
최종: `Test Files 9 passed (9)`, `Tests 88 passed (88)`; `npm run typecheck -w apps/app`, `npm run build -w apps/app` 통과.

## 우려 사항
- 편집 화면의 nextOrder는 편집 진입 시 비동기로 읽는다. 읽기가 끝나기 전에 저장하면 0이 쓰일 수 있으나 실제로는 거의 불가능.
- order가 같은 루틴끼리는 위로/아래로가 값을 바꿔도 순서가 안 바뀔 수 있음(현재 앱 흐름에서는 order가 항상 유일).
- 홈의 루틴 목록은 추천 루틴도 포함(순서 변경 대상이므로).
