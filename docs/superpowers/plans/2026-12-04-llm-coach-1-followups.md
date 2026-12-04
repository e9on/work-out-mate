# LLM 코치 계획 1 — 남은 일과 결정 기록

계획 1(앱 안 NPU 확인 + 코치 core) 진행 기록에서 옮겼다. 계획 2·3을 쓸 때 이 목록을 확인한다.

## 계획 2 시작 전 필수
- ml/llm_coach/cases.py 입력 형식을 buildCoachFacts 출력과 맞춘다(뒤꿈치 "N회 중 M회", 총 반복 문장, allBetter 새 결론 문장 등). 학습·앱 입력이 어긋나지 않게.

## 계획 3(앱 연결) 전 필수
- llama.cpp .so를 16KB 페이지 정렬로 다시 빌드(안드로이드 16 경고).
- 세션 저장소가 SetResult.weightKg를 저장하는지(필드 화이트리스트 복사 여부) 확인.
- 모델 파일 넣는 절차: 앱이 Android/data/<앱>/files/models 폴더를 먼저 만든 뒤 넣어야 읽힘.

## 미뤄 둔 Minor와 parked
- Task 1: minor (deferred): LlmPlugin static nativeLoaded를 인스턴스 synchronized로 보호(native g_mutex가 직렬화)
- Task 1: minor (deferred): App 수준 LLM 확인 화면 진입 시험 없음
- Task 1: minor (deferred): libOpenCL.so uses-native-library는 요청 밖 추가(required=false)
- Task 1: minor (deferred): maxTokens<=0 방어 없음, UTF-8 중간 끊김 가능(확인 화면 한정)
- Task 1: minor (deferred): 안드로이드 16 '16KB 페이지 호환' 경고 — prebuilt .so가 16KB 정렬 아님. S23은 4KB라 동작 문제 없음. 계획 3(앱 연결)에서 16KB 정렬 빌드 필요
- Task 2: minor (deferred): evidence 테스트가 문장 포함만 확인(키 대응 미확인), cwd 상대 경로(루트 vitest 실행 시 깨짐)
- Task 2: minor (deferred): 스쿼트 외 운동은 weightUp 등 kind에도 failure만 반환 — Task 3~6이 기대지 않도록
- Task 2: minor (deferred): pullup·negative·pushup condition·스쿼트 12 kind 전체 테스트 없음
- Task 3: minor (deferred): '지어낸 숫자 없음' 무작위 테스트의 허용 집합이 넓음(정확 일치 단언이 보완)
- Task 3: minor (deferred): weightUpOk mustTerms [today kg]은 요약 밖 추가(컨트롤러 결정, 해 없음)
- Task 2b: minor (deferred): EV_SOURCES와 EVIDENCE_SOURCES 일치 테스트 없음
- Task 4: minor (deferred): 픽스처 CRLF 위험(.gitattributes 없음) — 최종 검토에서 판단
- Task 4: minor (deferred): 빈 배열·null 지난번 전체 비교 픽스처 없음; 테스트 상대 경로 cwd 의존
- Task 5: minor (deferred): 한글 수사("일곱 번")는 지어낸 숫자 검사 우회 — 알려진 한계
- Task 5: minor (deferred): 공백 없는 문장 경계에서 다나까체 비율 부풀 수 있음(말투만)
- Task 5: parked — 안전한 쪽 오거절("해 보면", "있으면") — Ruling: 틀린 사실 노출이 아니라 대체 문장 틀로 떨어짐, 계획 2 학습 후 실제 답으로 오거절률을 재고 필요하면 조정.
- Task 5: complete (commits 2d6d3b4..572b0e9, 1 parked)
- Task 6: minor (deferred): 괄호 끝 풀기("…무너졌습니다. 3°에서 11°입니다.")가 상태처럼 읽힘 — "(3°에서 11°로)" 결합 권장
- Task 6: minor (deferred): 길이 채우기 근거가 결론과 무관할 수 있고 모르는 운동은 squat 근거 폴백
- Task 6: minor (deferred): 문장 순서·빈 목록 입력 테스트 없음
- Task 7: minor (deferred): 세션 저장소가 SetResult 필드를 화이트리스트로 복사하는지 미확인 — 계획 3에서 확인
- Task 8: minor (deferred): uncertain 반복의 heel finding도 제외(무릎 모임 판정 재활성 시 heel total 감소)

## 컨트롤러 결정(Ruling)
- Ruling 1: 평가 세트 사례 → CoachFacts 변환은 `{...case.input, mustTerms: case.must, forbidden: case.forbidden, kind: 'keepGoing'}`로 한다(T5 픽스처·T6 테스트 공통 도우미 `packages/core/test/coach/evalCases.ts`) — 평가 세트에는 kind가 없고 검사는 kind를 쓰지 않음 — 틀리면 도우미만 고치면 됨.
- Ruling 2: T1은 구현자가 Step 1~5(NDK 설치·플러그인·확인 화면·APK 빌드)까지 하고 보고한다. Step 6~7(폰 연결 요청·설치·측정·관문 판정)은 컨트롤러가 사용자와 함께 한다 — 구현자는 사용자와 대화할 수 없음 — 비용: 컨트롤러 컨텍스트 조금 사용.
- Ruling 3: 리뷰 Minor 3(화면 이탈 시 unload)은 수정 1회차에 포함 — 폰 측정에서 모델 4번 바꿔 불러오면 메모리 부족 위험 — 비용 작음.
- Ruling 4: 관문 통과로 판정 — 계획 기준 "둘 중 하나라도 10초 이하"를 Q4_K_M이 충족, Q4_0 초과는 답 길이(272토큰) 때문 — 틀리면 계획 2에서 길이 제한으로 보완.
- Ruling 5: Task 3 결론 문장 13종·자세 나빠짐/유지/좋아짐 정의·mustTerms 추가·숫자 서식을 컨트롤러가 정해 dispatch에 넣음 — 계획이 문장 틀만 예시로 줌 — 틀리면 문장만 고치면 됨
- Ruling 6 (사용자 요청 2026-12-04): 코치 말에 논문 이름·저자·연도 금지. Task 3 끝난 뒤 Task 2b 수정 — EVIDENCE는 출처 뗀 내용만, EVIDENCE_SOURCES 별도, ml/llm_coach/cases.py EV도 같이 바꿈(평가 세트 다시 생성). Task 4 SYSTEM에 출처 금지 문장 추가. Task 5 checkAnswer에 'citation' 사유(영문 저자명·4자리 연도·'외 20xx' 패턴) 추가. 설계 문서 5-2·5-4 반영함.
- Task 3: implementer DONE_WITH_CONCERNS (4fea341). Ruling 7: 내려가는 시간은 "0.3초 이상 빨라지고 오늘 <2.0초"일 때만 나빠짐 — 2초 이상이면 근거상 문제 없음 — 틀리면 compare 두 줄.
- Task 3: review 1 — 명세 ✅, 품질 수정 필요(중간: '판정한 반복' 키·값 뜻 반대). Ruling 8: 키를 '판정 못 한 반복', 값 "N회 중 M회"로 — cases.py도 Task 2b에서 같은 이름으로. 반올림 판정 일치(낮음)도 함께 수정.
- Ruling 9: LlmProbe.tsx의 하드코딩 근거 문장(옛 출처 포함)은 Task 4에서 COACH_SYSTEM·coachUserMessage를 쓰도록 바꿈 — 확인 화면도 같은 지시문을 써야 측정이 실제와 같음 — 비용 작음.
- Ruling 10: Task 5 checkAnswer에 'citation' 사유 추가 — 입력에 없는 4자리 연도(19xx/20xx) 또는 입력에 없는 영문 단어 → 거절. ml/llm_coach/checks.py에도 같은 검사 추가(계획 2 학습 데이터 거르기용). Ruling 1(evalCases 도우미)을 여기서 만듦.
- Ruling 11: 평가어 검사(reversedJudgement) 추가와 rescore --cases 옵션을 검토 전 보강으로 넣음 — 설계 반목표(틀린 사실 노출 금지)에 직결 — 오거절이 늘 수 있음(대체 문장 틀로 안전하게 떨어짐).
- Task 5: parked — 안전한 쪽 오거절("해 보면", "있으면") — Ruling: 틀린 사실 노출이 아니라 대체 문장 틀로 떨어짐, 계획 2 학습 후 실제 답으로 오거절률을 재고 필요하면 조정.
- Ruling 12: condition 결론 '충분히 쉰 뒤'와 mustTerms '쉬'가 안 맞는 Task 3 버그 — mustTerms ['쉬','쉰']로, cases.py sq_only_worse must도 같게(평가 기준 오류 수정이지 기준 완화가 아님). 틀의 결론 우회 제거. Task 6 안에서 처리.
- Task 8: review 1 — 명세 ✅, 품질 수정 필요(높음: shallow total 정의 혼합·옛 세트 거짓 0%; 중간: 테스트가 결함 고정; 낮음~중간: findLastSummary 첫 블록). Ruling 13: shallow는 metrics depth3d로 직접 셈(노트와 같은 정의), total 0이면 null; findLastSummary는 같은 라벨 블록 우선.
- Ruling 14: 최종 수정 1회 — Important 1·2·3 + 맨몸(무게 null)에 "무게는 같은데/무게 때문이 아니라" 문구 제거 + 120자 미만 1건. Important 4는 계획 2 첫 작업으로 넘김. 나머지 Minor는 나중.
