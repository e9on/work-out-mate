# SDD ledger — plan: docs/superpowers/plans/2026-12-11-free-weight-exercises.md
Spec: docs/superpowers/specs/2026-12-11-free-weight-exercises-design.md
Branch: feat/free-weight (start bbe32d2)

## Pre-flight
| 대상 | 내용 | 결과 |
|---|---|---|
| T2↔T5 | T2 테스트가 기본 이름을 COACH_EXERCISE_NAMES와 비교, T5가 COACH_EXERCISE_NAMES를 기본 이름('컬' 등)으로 바꿈 | 충돌 |
| T2↔T4 | exerciseLabel/resolveEquipment 생산→T4 coachExerciseLabel 시그니처 변경, synth.ts 호출 | 맞음 |
| T3↔T4 | specFor(ex, eq?) 선택 인자→T4가 호출처에 도구 전달 | 맞음 |
| T2↔T6/T7 | equipment.ts 표에 새 운동 추가 | 맞음 |
| T6/T7↔T8 | T6·T7이 Record 표에 새 id 추가→앱 EXERCISE_IDS 길이 테스트(17)가 T6에서 깨질 수 있음, T8이 23으로 | 충돌 가능 |
| T6↔T9 | T6 최소 근거, T9 본문 근거 | 맞음 |
| T5↔T8 | 개수 테스트 17 유지→T8에서 23 | T6 충돌과 같은 건 |
| T1 자체 | 문서+PDF, 표가 T6/T7 입력 | 맞음 |
| T2 자체 | 테스트와 시그니처 일치 | 맞음(위 충돌 제외) |
| T3 자체 | specFor 새 객체, validateSpec 테스트 | 맞음 |
| T4 자체 | findLastSummary 같은 도구 거슬러 찾기 테스트·구현 일치 | 맞음 |
| T5 자체 | RoutineEdit 테스트와 구현 | 맞음 |
| T6/T7 자체 | formSpecsWave4 테스트, exercises.test 20/23 | 맞음 |
| T8 자체 | 안전 안내 테스트 | 맞음 |
| T9 자체 | coachRoute·templateAllSpecs·pytest | 맞음 |

Ruling: T2의 기본 이름 테스트는 COACH_EXERCISE_NAMES를 참조하지 않고 기대 이름 17개를 리터럴 표로 적는다 — T5가 그 표를 바꿔도 학습 이름 고정을 지키려고 — 틀리면 테스트 한 개 수정.
Ruling: T6·T7에서 새 id 때문에 앱 개수 테스트(validate·RoutineEdit 17)가 깨지면 그 작업에서 실제 개수(20, 23)로 고친다. T8은 순서(기존 17 뒤에 새 6)와 23 확인을 맡는다 — 테스트를 빨갛게 두지 않으려고 — 비용 작음.

## Tasks
Task 1: dispatched (BASE bbe32d2, implementer add74ca67eb10e4e9, opus)
Ruling(T1): 오버헤드 프레스 kneeDip은 출처를 provisional로 두고 일부만 읽은 논문을 근거로 적지 않는다 — 본문 확인 근거만 쓰는 규칙 — 틀리면 문서 한 줄.
Ruling(T1): 바벨 벤치는 depth·descent·lockout만(설계 4.3 세 항목). fatigue·bounce 제외 유지 — 설계가 세 항목을 명시 — 나중에 추가 쉬움.
Task 1: review 1 — 승인, Important 1(근거 표 '모두 본문 확인'과 Parmar·Yin 본문 일부 모순, kneeDip 근거)
Ruling(T1): PDF '만드는 사람용 표' 글자 쪼개짐은 사용자가 읽는 PDF라 Important로 올린다 — 사용자 보고는 PDF로 읽음 — 비용 작음.
Task 1: minor (deferred): 불가리안 '가벼운 무게부터' 같은 안내 줄의 자리(safetyNote 아님) 미정 → Task 7에서 Placement 안내 문구로 처리
Task 1: minor (deferred): 사람 말 절에 '벤치는 기존 등급 그대로' 한 줄 → 수정 라운드에서 같이 처리 요청
Task 1: fix round 1/5 (2 addressed, 0 open; commits 7aa9eab..d359d22)
Task 1: complete (commits bbe32d2..d359d22, review clean)
Task 2: dispatched (BASE d359d22, implementer aa2bfd7ae7ec985de, sonnet)
Task 2: minor (deferred): 덤벨 컬·해머 컬 무게 칸이 '덤벨 합계(kg)' — 사용자가 덤벨 컬을 두 손 합으로 적어 왔다고 답해 그대로 둠(규칙 일치)
Task 2: minor (deferred): equipment.test 이름 override 일부(맨몸 스쿼트·덤벨 런지·바벨 컬) 단정 없음
Task 2: complete (commits d359d22..d8c1842, review clean)
Task 3: dispatched (BASE d8c1842, implementer a7751519edf4cc34d, sonnet)
Task 3: minor (deferred): specFor가 라벨 안 바뀐 CheckSpec 객체를 원본과 공유(읽기 전용 사용이면 무해); labels 경고 어서션 없음
Task 3: complete (commits d8c1842..c6d4ffb, review clean)
Task 4: dispatched (BASE c6d4ffb, implementer af47af96134828b96, opus)
Ruling(T4): 앱 specFor 호출처는 세트 기록의 도구를 resolveEquipment로 구해 넘긴다, 판정 저장 형식에 칸이 필요하면 선택 칸만 — 바벨 벤치 항목 거르기가 분석 시점에 일어나야 함 — 틀리면 호출처 몇 곳 수정
Task 4: minor (deferred): summarizeExercise가 알 수 없는 운동 id에서 resolveEquipment 예외(지금 앱 호출처 없음, 계획 3에서 화면 연결 전 막기)
Task 4: minor (deferred): setEquipment(세트 무게) vs summarize(블록 최빈값) 해석 단위 차이 — 주석
Task 4: minor (deferred): blockEquipment가 summarizeExercise 전체 호출
Task 4: complete (commits c6d4ffb..7b70f05, review clean)
Task 5: dispatched (BASE 7b70f05, implementer a497e002ebbe9082c, opus)
Task 5: note → Task 9: exerciseFromName('바벨 컬') 등 도구 붙은 이름이 null — 코치 템플릿·답 검사에서 운동을 찾도록 Task 9에서 처리
Task 5: review 1 — 승인, Important 1(옛 런지 무게 칸이 비우는 순간 사라짐)
Ruling(T5): 도구를 바꾸면(맨몸이 아니어도) 무게 값을 지운다 — 바벨 60이 덤벨 무게로 남으면 뜻이 바뀜(설계 '뜻 바뀌지 않기') — 사용자가 무게를 다시 적어야 하는 비용
Task 5: minor (deferred): 옛 런지 '맨몸+무게' 화면 혼동 안내 문구; 옛 무게 없는 스쿼트가 '맨몸 스쿼트'로 보임 → 최종 보고에 알림
Task 5: fix round 1/5 (3 addressed, 0 open; commits 7a7071a..2b96d26)
Task 5: complete (commits 7b70f05..2b96d26, review clean)
Task 6: dispatched (BASE 2b96d26, implementer a028a9c59e2b9f9dc, opus)
Ruling(T6): synth 학습 운동 목록은 기존 17개로 한정, 새 운동은 Task 9 전까지 학습 쌍 없음 — LLM 재학습 전 범위 — vocab.json 기존 부분 불변 확인
Task 6: note → Task 8: 바벨 벤치 발 쪽 view 빈 항목 화면에서 처리
Task 6: minor (deferred) → T8: 바벨 벤치 feet view 빈 checks — 바벨이면 발 쪽 촬영 안 고르게
Task 6: minor (deferred) → T9: templateAllSpecs에 새 spec 추가; evidence.ts:143 overheadPress kneeDip 근거(논문 없음) 문장 재검토
Task 6: minor (deferred): 프레스 adaptive 쉬는 자세 보정(촬영으로 조정); 정면 숄더 프레스 depth·lockout 한쪽 팔만
Task 6: complete (commits 2b96d26..8fbf957, review clean)
Task 7: dispatched (BASE 8fbf957, implementer aed72cfcc3c4a9d0e, opus)
Task 7: note → T8: 원암 로우 당기는 팔을 카메라 쪽(한쪽 운동 방향 안내) 촬영 안내 필요
Task 7: review 1 — 승인, Important 1(oneArmRow ready=bentReady가 몸통 거의 가로 전제와 어긋남)
Task 7: minor (deferred) → T9: 불가리안 낱말에 '앉' 없음
Task 7: minor (deferred): hipThrust bentReady 촬영 확인 목록
Task 7: fix round 1/5 (2 addressed, 0 open; commits e32d081..6c52bbf)
Task 7: complete (commits 8fbf957..6c52bbf, review clean)
Task 8: dispatched (BASE 6c52bbf, implementer a2488d97692c70a1c, opus)
Task 8: minor (deferred): 다시 보지 않기가 운동 단위(덤벨 벤치 숨기면 바벨 촬영 줄도 숨음); 누운·앉은 운동에도 '허리 높이' 문구; 원암 로우 '서십시오' 표현; 안전 안내 카드는 준비 자세 잡으면 닫힘
Task 8: complete (commits 6c52bbf..6de0b56, review clean)
Task 9: dispatched (BASE 6de0b56, implementer aba8f0372fd9d02fd, opus)
Ruling(T9): synth WEIGHT_RANGES 덤벨은 두 손 합 기준으로 기존 학습 운동도 바꾼다 — 사용자 결정(덤벨 무게=두 손 합) — 재학습 데이터가 달라짐, 지금 모델엔 영향 없음
Task 9: minor (deferred): evidence 힙 쓰러스트 lockout 문장 '연구에서' 없음·관련도 약함; 트라이셉스 stretch '삼두'→'삼두 긴갈래'; route.ts 알 수 없는 운동 id 예외(앱 미연결); 런지 맨몸 synth 범위 2배 근거 약함(사용자 확인 필요)
Task 9: complete (commits 6de0b56..0c4b647, review clean)
Final review: 수정 후 병합 — Important 2(바벨 벤치 조언 '덤벨을', findLastSummary 오늘 도구가 운동 단위). 수정 한 번에 Important 2 + 값싼 Minor(덤벨 RDL 근거 바 기준, SetWeightEdit 칸 이름·맨몸 숨김, synth 주석, 근거 문장 2개, route·summarizeExercise 모르는 id 막기) 묶음. BASE 0c4b647
Final fix: 7 addressed (commits 0c4b647..726a6dc), re-review clean
