set -x
cd C:/Coding/work-out-mate
G=D:/work-out-mate-data/llm/gguf_coach
S=D:/work-out-mate-data/llm/llamacpp-win/llama-server.exe
M="v4_f16=$G/lora_v4/lora_v4-F16.gguf v4_q8_0=$G/lora_v4/lora_v4-Q8_0.gguf v4_q4_k_m=$G/lora_v4/lora_v4-Q4_K_M.gguf v3e_q4_k_m=$G/lora_v3e/lora_v3e-Q4_K_M.gguf"
export PYTHONIOENCODING=utf-8
run_set () { # cases out
  python ml/llm_coach/run_eval.py --server $S --models $M --cases $1 --out $2 --ref v4_f16 || return 1
  mkdir -p $2/ts
  for f in v4_f16 v4_q8_0 v4_q4_k_m v3e_q4_k_m; do
    npm run -s coach-check -w packages/core -- --inputs $1 --answers $2/$f.answers.jsonl --out $2/ts/$f.checked.jsonl
  done
  python ml/llm_coach/rescore.py $2 --cases $1 --ts-checked-dir $2/ts --ref v4_f16
}
L=C:/Coding/work-out-mate/ml/llm_coach
O=D:/work-out-mate-data/llm/v4_eval
for s in v4a v4b v4c v4d; do run_set $L/eval_cases_$s.jsonl ${O}_$s; done
run_set $L/eval_cases.jsonl ${O}_oldA
run_set $L/eval_cases_b.jsonl ${O}_oldB
run_set $L/eval_cases_c.jsonl ${O}_oldC
echo ALLDONE
