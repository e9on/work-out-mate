# 왜곡 판정 (한국어로 보고)
1. 지시서를 처음부터 끝까지 읽으십시오: C:/Coding/work-out-mate/ml/llm_coach/judge_prompt.md
2. 판정 묶음: D:/work-out-mate-data/llm/v3d_blind/xcheck/judge_in_x.jsonl (줄마다 id, key, user, answer)
3. 줄마다 답을 직접 읽고 판정해 D:/work-out-mate-data/llm/v3d_blind/xcheck/judge_out_x.jsonl 에 {"id","key","distortion":true/false,"reason"} 한 줄씩(UTF-8) 쓰십시오. key는 받은 그대로 되돌리십시오. 모든 줄에 판정이 있어야 합니다.
4. 규칙이나 키워드로 일괄 판정하는 스크립트를 쓰지 마십시오. 줄마다 user의 숫자·결론·근거와 답을 맞춰 보십시오. 중간 파일은 D:/work-out-mate-data/llm/v3d_blind/xcheck/jwork/ 에만 두십시오.
5. 다른 파일·저장소 코드는 고치지 마십시오. git·서브에이전트를 쓰지 마십시오.
6. 끝나면 3줄 안으로만 답하십시오: 판정 수, true 수와 그 id.
