# 작업 5 리뷰: 루틴 편집 화면과 입력 검증

## 판정
- 스펙: ✅ (지시서 항목 모두 구현. 빠진 것 없음. 더해진 것도 편집 취소 버튼 정도로 무해)
- 품질: 조건부 통과 (Important 1건 수정 권장)

## 스펙 대조
- validateRoutine/newRoutine 시그니처, 운동 한국어 이름 6종: 일치
- 경계값: 이름 1~20(trim), 세트 1~10 정수, 횟수 1~100 정수, 초 5~600, 쉬는 시간 0~600 정수, deadHang은 seconds만/나머지는 reps만: 모두 맞음. NaN, 소수, 빈칸은 Number.isFinite/isInteger로 걸림
- 컨트롤러 결정(props, 기본값 3/60/10/30, 종류 변경 시 kind 연동, 삭제 확인 role="dialog" "삭제"/"취소", fireEvent만 사용, App 미연결): 일치
- 지시서 테스트 항목(저장, 잘못된 값, 순서 이동, 삭제 확인, 매달리기 초 전환): 모두 있음

## 품질 확인 결과
- 검증 실패 시 storage 불변: save()가 errs 있으면 saveRoutine 전에 return. 테스트가 listRoutines()==[]로 확인. OK
- 순서 이동 끝 경계: 버튼 disabled + move()의 범위 검사 이중 방어. 테스트 있음. OK
- 운동 삭제: filter로 제거, 번호 재매김과 값 보존 테스트 있음. OK
- 기존 루틴 편집: base=routine 스프레드라 id/order/createdAt 유지, updatedAt만 now(). 테스트 있음. OK
- 상태: 입력은 문자열 상태이고 행 key가 인덱스여도 값은 모두 controlled라 값이 섞이는 버그는 없음

## 지적 사항

### Critical
없음

### Important
1. apps/app/src/screens/RoutineEdit.tsx:129-147 (save) - 저장 중복 실행 가능. 새 루틴일 때 저장을 누를 때마다 makeId()로 새 id를 만들고, await 동안 버튼이 비활성화되지 않는다. 저장을 두 번 누르면 id가 다른 루틴이 2개 생긴다(터치 앱이라 더블탭 현실적). 수정: id를 useRef/useState로 한 번만 만들거나 저장 중 플래그로 버튼 비활성화. 삭제(remove)도 같은 구조지만 id가 같아서 무해.

### Minor
1. RoutineEdit.tsx:145,151 - storage.saveRoutine/deleteRoutine이 reject되면 try/catch가 없어 처리되지 않은 Promise 거부가 되고 화면에는 아무 안내가 없다. 저장 안 됨(storage 불변)과 onDone 미호출은 맞지만 사용자는 실패를 모른다. 오류 문구 표시 권장. 이 경로 테스트도 없음.
2. validate.ts:53 - 초는 소수 허용(5.5초). 지시서에 정수 조건이 없어 위반은 아님. 그래도 화면 step=1과 어긋나니 다음 작업 전에 의도 확인 정도.
3. validate.ts:45 - 이름 길이를 UTF-16 .length로 센다. 이모지는 2로 센다. 현재 요구에는 문제 없음.
4. RoutineEdit.tsx:106,224 - 오류 목록이 입력을 고쳐도 다음 저장 전까지 남는다. 사용성 사소.
5. RoutineEdit.tsx:246-258 - 대화상자에 포커스 이동, Esc 닫기가 없다. 접근성 보강 여지(aria-modal은 선언돼 있어 실제 동작과 불일치).
6. RoutineEdit.tsx:102 - 기본 makeId의 crypto.randomUUID는 비보안 컨텍스트(http)에서 없다. 배포가 https/localhost면 무관.
7. test/RoutineEdit.test.tsx - 화면에서 deadHang의 초 범위 오류(예: 4초), 같은 계열 종류 변경 시 값 유지, 기존 매달리기 루틴 불러오기(seconds 표시)는 테스트가 없다. 순서 이동 저장 테스트는 waitFor(length 1)가 기존 루틴이 이미 없을 때만 의미가 있어 약간 느슨하다(결과는 맞게 검증).
8. 프로세스: 첫 커밋 0d0321a이 typecheck 실패 상태였고 cafb64c로 고침. RED 증거는 "모듈 없음"뿐이라 약한 RED(허용 범위). 필요하면 squash.

## ⚠️ diff만으로 확인할 수 없는 항목
- 브라우저 실제 렌더링과 모바일 터치 크기(구현자도 jsdom만 확인). type=number 입력에서 빈칸/잘못된 문자 입력 시 실제 브라우저가 ''를 주는지
- CSP/인라인 style 검사 스크립트를 이 변경이 통과하는지(`style` 문자열 grep 결과는 diff상 문제 없어 보이나 검사 스크립트 실행 결과는 안 봄)
- 스펙 6.2-2의 "루틴 순서 변경"(목록 화면 기능)은 이 화면 범위가 아니다. 작업 6 이후에 구현되는지 계획 확인 필요(order 필드는 보존만 함)
- 테스트/typecheck/build 통과는 구현자 보고를 그대로 믿음(재실행 안 함)
