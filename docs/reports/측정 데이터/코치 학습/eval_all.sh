set -x
cd C:/Coding/work-out-mate
G=D:/work-out-mate-data/llm/gguf_coach/lora_v1
S=D:/work-out-mate-data/llm/llamacpp-win/llama-server.exe
M="f16=$G/lora_v1-F16.gguf q8_0=$G/lora_v1-Q8_0.gguf q5_k_m=$G/lora_v1-Q5_K_M.gguf q4_k_m=$G/lora_v1-Q4_K_M.gguf q4_0=$G/lora_v1-Q4_0.gguf base=D:/work-out-mate-data/llm/gguf_f16/kanana-1.5-2.1b-instruct-2505-F16.gguf"
export PYTHONIOENCODING=utf-8
run_set () { # cases out
  python ml/llm_coach/run_eval.py --server $S --models $M --cases $1 --out $2 --ref f16 || return 1
  mkdir -p $2/ts
  for f in f16 q8_0 q5_k_m q4_k_m q4_0 base; do
    npm run coach-check -w packages/core -- --inputs $1 --answers $2/$f.answers.jsonl --out $2/ts/$f.checked.jsonl
  done
  python ml/llm_coach/rescore.py $2 --cases $1 --ts-checked-dir $2/ts --ref f16
}
run_set C:/Coding/work-out-mate/ml/llm_coach/eval_cases.jsonl D:/work-out-mate-data/llm/eval_eval_cases
run_set C:/Coding/work-out-mate/ml/llm_coach/eval_cases_b.jsonl D:/work-out-mate-data/llm/eval_eval_cases_b
python ml/llm_coach/rescore.py --combine D:/work-out-mate-data/llm/eval_eval_cases D:/work-out-mate-data/llm/eval_eval_cases_b
run_set C:/llmtrain/data/eval_inputs.jsonl D:/work-out-mate-data/llm/eval_ft
echo ALLDONE
