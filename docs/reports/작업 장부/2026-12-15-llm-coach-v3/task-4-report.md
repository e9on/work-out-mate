# Task 4 보고

- 구현: 교사 지시서 규칙 12(얼터네이트 컬)·13(무게 그대로)·14(사이드 플랭크 양쪽 합)·15(도구 이름) 추가. 규칙 10의 사이드 플랭크 문장은 14로 옮기고 "M세트를 했다" 금지를 더함(같은 뜻 중복 방지). 규칙 9에 버티기 운동은 "N세트를 판정하지 못했습니다"로 쓰는 예시 추가. 판정 지시서 경계 사례에 네 가지 추가.
- 테스트: 새 `ml/llm_coach/tests/test_prompts_v3.py`(2개).
- TDD: RED `python -m pytest ml/llm_coach/tests -q -k v3` -> 2 failed. GREEN 전체 `50 passed, 1 skipped`.
- export_check_fixture.py는 지시서를 읽지 않고 추가한 예시는 답 문장이 아니라 규칙 설명이라 재실행 불필요(전체 pytest 통과).
- 바꾼 파일: teacher_prompt.md, judge_prompt.md, tests/test_prompts_v3.py. core 변경 없음.

## 수정 보고 (Ruling 5)
- 판정 지시서: "(양쪽 합)" 괄호 삭제. 무게 항목을 "나누거나 두 배로 바꾼 숫자만 true, 같은 숫자를 그대로 풀어 쓴 표현만으로는 true 아님"으로 좁힘(교사 규칙 13 유지).
- 테스트: 교사 needle에 `바벨 컬`, `M세트를 했다` 추가. 판정 needle은 `덤벨 하나에`를 빼고(좁힌 문구에 없음) `바벨 컬` 추가.
- 명령: `python -m pytest ml/llm_coach/tests -q` 결과는 위 실행 출력 참조.
