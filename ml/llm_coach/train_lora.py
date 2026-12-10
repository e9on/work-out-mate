"""코치 답 문장으로 Kanana 1.5 2.1B instruct를 LoRA 미세조정한다.

가상환경(C:/llmtrain/venv, setup_venv.ps1로 만든다) 파이썬으로 실행한다.

    C:/llmtrain/venv/Scripts/python.exe ml/llm_coach/train_lora.py \
        --base C:/llmtrain/base/kanana-1.5-2.1b-instruct-2505 \
        --train C:/llmtrain/data/sft_train.jsonl --val C:/llmtrain/data/sft_val.jsonl \
        --out C:/llmtrain/runs/<이름> [--qlora] [--max-steps N]

입력 파일은 줄마다 {"messages": [system, user, assistant]}이다.
손실은 assistant 답 토큰(끝 토큰 <|eot_id|> 포함)에만 건다. 채팅 템플릿은 모델 토크나이저의 것
(Kanana 공식 Jinja, 맨 앞 빈 system 블록 포함)을 그대로 쓴다(컨트롤러 결정 Ruling 13).
앱 추론도 이 템플릿 문자열과 토큰이 같아야 한다(llama_chat_apply_template의 LLAMA_3 형식은 빈 system 블록이 없어 다르다).
최대 길이를 넘는 예시는 잘라내지 않고 건너뛰고 개수와 줄 번호·운동별 개수를 기록한다.

산출(--out 아래)
- best/: val 손실이 가장 낮은 에폭의 어댑터
- last/: 마지막 어댑터
- train_log.json: 설정, 데이터 개수, 에폭별 train·val 손실, 걸린 시간, 최대 GPU 메모리
  (에폭이 끝날 때마다 다시 쓴다. 긴 학습 중에도 진행을 볼 수 있다.)
"""
import argparse
import json
import math
import random
import re
import sys
import time
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kanana_compat import allow_explicit_head_dim  # noqa: E402  (병합·변환 스크립트와 같이 쓴다)

IGNORE = -100

# 고정 값(계획 2 Task 6)
LORA_TARGETS = ["q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"]
LORA_R = 16
LORA_ALPHA = 32
LORA_DROPOUT = 0.05
LR = 2e-4
WARMUP_RATIO = 0.03
EPOCHS = 3
# 질문 부분이 최대 914토큰이라 1024이면 컬 운동 예시가 많이 빠진다. 1280은 최악 배치에서도 5.9GB(Ruling 11).
MAX_LEN = 1280
BATCH = 2
GRAD_ACCUM = 8
SEED = 42


# ---------- 데이터 ----------

def build_example(tokenizer, messages):
    """메시지 목록을 input_ids와 labels로 바꾼다. assistant 답 앞부분의 라벨은 전부 -100이다."""
    roles = [m.get("role") for m in messages]
    if len(messages) < 2 or roles[-1] != "assistant" or "assistant" in roles[:-1]:
        raise ValueError(f"마지막 하나만 assistant여야 합니다: {roles}")
    if not messages[-1].get("content"):
        raise ValueError("assistant 답이 비어 있습니다")
    prompt_text = tokenizer.apply_chat_template(messages[:-1], tokenize=False, add_generation_prompt=True)
    full_text = tokenizer.apply_chat_template(messages, tokenize=False)
    if not full_text.startswith(prompt_text):
        raise ValueError("채팅 템플릿의 질문 부분이 전체 글의 앞부분과 다릅니다")
    # 템플릿에 bos가 들어 있으므로 특수 토큰을 더 붙이지 않는다.
    prompt_ids = tokenizer(prompt_text, add_special_tokens=False)["input_ids"]
    full_ids = tokenizer(full_text, add_special_tokens=False)["input_ids"]
    if full_ids[: len(prompt_ids)] != prompt_ids:
        raise ValueError("질문 부분 토큰이 전체 토큰의 앞부분과 다릅니다")
    labels = [IGNORE] * len(prompt_ids) + full_ids[len(prompt_ids):]
    return {"input_ids": full_ids, "labels": labels}


_EXERCISE_RE = re.compile(r'"운동"\s*:\s*"([^"]+)"')


def exercise_name(messages):
    """사용자 메시지의 운동 기록 JSON에서 "운동" 이름을 꺼낸다. sft 줄에는 운동 정보가 따로 없다."""
    for m in messages:
        if m.get("role") == "user":
            found = _EXERCISE_RE.search(m.get("content") or "")
            if found:
                return found.group(1)
    return "알 수 없음"


def load_examples(path, tokenizer, max_len=MAX_LEN):
    """jsonl을 읽어 예시 목록과 개수 통계를 돌려준다. 깨진 줄과 너무 긴 예시는 건너뛴다."""
    examples = []
    stats = {"lines": 0, "used": 0, "skipped_too_long": 0, "skipped_broken": 0}
    too_long_lines, too_long_by_exercise = [], {}
    with open(path, encoding="utf-8-sig") as f:
        for line in f:
            if not line.strip():
                continue
            stats["lines"] += 1
            try:
                messages = json.loads(line)["messages"]
                ex = build_example(tokenizer, messages)
            except (ValueError, KeyError, TypeError, AttributeError) as e:  # JSONDecodeError는 ValueError
                stats["skipped_broken"] += 1
                print(f"[건너뜀] {path} {stats['lines']}번째 줄: {e}", file=sys.stderr)
                continue
            if len(ex["input_ids"]) > max_len:
                stats["skipped_too_long"] += 1
                too_long_lines.append(stats["lines"])
                name = exercise_name(messages)
                too_long_by_exercise[name] = too_long_by_exercise.get(name, 0) + 1
                continue
            examples.append(ex)
    stats["used"] = len(examples)
    # 줄 번호는 빈 줄을 빼고 센 번호다(1부터).
    stats["too_long_lines"] = too_long_lines
    stats["too_long_by_exercise"] = too_long_by_exercise
    return examples, stats


def collate(batch, pad_id):
    """오른쪽을 채운다. 채운 자리는 attention 0, 라벨 -100."""
    n = max(len(e["input_ids"]) for e in batch)
    ids, labels, mask = [], [], []
    for e in batch:
        k = n - len(e["input_ids"])
        ids.append(e["input_ids"] + [pad_id] * k)
        labels.append(e["labels"] + [IGNORE] * k)
        mask.append([1] * len(e["input_ids"]) + [0] * k)
    return {"input_ids": torch.tensor(ids), "labels": torch.tensor(labels), "attention_mask": torch.tensor(mask)}


def batches(examples, size, pad_id, shuffle, rng):
    order = list(range(len(examples)))
    if shuffle:
        rng.shuffle(order)
    for i in range(0, len(order), size):
        yield collate([examples[j] for j in order[i:i + size]], pad_id)


# ---------- 모델 ----------

def _bnb_ok():
    """bitsandbytes 4비트가 이 컴퓨터에서 쓸 수 있는지 본다."""
    if not torch.cuda.is_available():
        return False, "CUDA가 없습니다"
    try:
        import bitsandbytes  # noqa: F401
        from bitsandbytes.functional import quantize_4bit
        quantize_4bit(torch.randn(8, 8, device="cuda", dtype=torch.bfloat16), quant_type="nf4")
    except Exception as e:  # noqa: BLE001 — 어떤 실패든 qlora를 못 쓴다는 뜻이다
        return False, repr(e)
    return True, ""


def check_qlora():
    ok, why = _bnb_ok()
    if not ok:
        raise SystemExit(f"--qlora를 쓸 수 없습니다: bitsandbytes 4비트 불러오기가 동작하지 않습니다({why}). "
                         "--qlora 없이 bf16 LoRA로 실행하십시오.")


def load_model(base, qlora, device):
    from peft import LoraConfig, get_peft_model
    from transformers import AutoModelForCausalLM

    if qlora:
        from peft import prepare_model_for_kbit_training
        from transformers import BitsAndBytesConfig
        q = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                               bnb_4bit_compute_dtype=torch.bfloat16, bnb_4bit_use_double_quant=True)
        model = AutoModelForCausalLM.from_pretrained(base, quantization_config=q, dtype=torch.bfloat16,
                                                     device_map={"": 0})
        model = prepare_model_for_kbit_training(
            model, use_gradient_checkpointing=True, gradient_checkpointing_kwargs={"use_reentrant": False})
    else:
        model = AutoModelForCausalLM.from_pretrained(base, dtype=torch.bfloat16).to(device)
        # transformers 5.24에서는 사용 중단 경고가 나오지만 그대로 동작한다(v6에서 이름이 바뀐다).
        model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
        model.enable_input_require_grads()
    model.config.use_cache = False
    lcfg = LoraConfig(r=LORA_R, lora_alpha=LORA_ALPHA, lora_dropout=LORA_DROPOUT,
                      target_modules=LORA_TARGETS, bias="none", task_type="CAUSAL_LM")
    return get_peft_model(model, lcfg)


def _causal_lm(model):
    """peft로 감싼 모델이면 안쪽 LlamaForCausalLM(LoRA 층이 들어간 것)을 꺼낸다."""
    return model.get_base_model() if hasattr(model, "get_base_model") else model


def batch_loss(model, b, device):
    """토큰 평균 손실과 손실 토큰 수.

    transformers 기본 손실은 모든 위치에서 어휘 128,259개짜리 logits를 만들어 메모리를 많이 쓴다
    (배치 2 × 1024토큰이면 fp32로 1GB 넘음). 손실은 답 토큰에만 걸리므로 답 위치의 숨은 상태만
    골라 lm_head에 넣는다. 값은 기본 손실(라벨 -100 제외 토큰 평균)과 같다.
    """
    b = {k: v.to(device) for k, v in b.items()}
    lm = _causal_lm(model)
    with torch.autocast(device_type=device.type, dtype=torch.bfloat16):
        hidden = lm.model(input_ids=b["input_ids"], attention_mask=b["attention_mask"]).last_hidden_state
        target = b["labels"][:, 1:]
        keep = target != IGNORE
        logits = lm.lm_head(hidden[:, :-1][keep])
    loss = torch.nn.functional.cross_entropy(logits.float(), target[keep])
    return loss, int(keep.sum())


@torch.no_grad()
def evaluate(model, examples, pad_id, device):
    model.eval()
    total, count = 0.0, 0
    for b in batches(examples, BATCH, pad_id, False, None):
        loss, n = batch_loss(model, b, device)
        total += float(loss) * n
        count += n
    model.train()
    return total / max(count, 1)


# ---------- 학습 ----------

def parse_args(argv):
    p = argparse.ArgumentParser(description="코치 답 LoRA 학습")
    p.add_argument("--base", required=True, help="원본 모델 폴더")
    p.add_argument("--train", required=True)
    p.add_argument("--val", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--qlora", action="store_true", help="bitsandbytes 4비트(nf4)로 불러온다")
    p.add_argument("--max-steps", type=int, default=None,
                   help="최적화 스텝 수 상한(시험용). 주면 에폭 수와 관계없이 이 수만큼 돌고 멈춘다")
    p.add_argument("--max-len", type=int, default=MAX_LEN)
    p.add_argument("--epochs", type=int, default=EPOCHS)
    return p.parse_args(argv)


def write_log(path, log):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(log, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def main(argv=None):
    args = parse_args(argv)
    if args.qlora:
        check_qlora()
    allow_explicit_head_dim(args.base)  # 토크나이저도 config를 읽으므로 무엇이든 불러오기 전에 푼다
    from transformers import AutoTokenizer, get_cosine_schedule_with_warmup

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    random.seed(SEED)
    torch.manual_seed(SEED)
    rng = random.Random(SEED)

    tokenizer = AutoTokenizer.from_pretrained(args.base)
    if not tokenizer.chat_template:
        raise SystemExit(f"토크나이저에 채팅 템플릿이 없습니다: {args.base}")
    pad_id = tokenizer.pad_token_id if tokenizer.pad_token_id is not None else tokenizer.eos_token_id

    train, train_stats = load_examples(args.train, tokenizer, args.max_len)
    val, val_stats = load_examples(args.val, tokenizer, args.max_len)
    if not train or not val:
        raise SystemExit(f"학습·검증 예시가 비었습니다: train {train_stats}, val {val_stats}")

    micro_per_epoch = math.ceil(len(train) / BATCH)
    steps_per_epoch = math.ceil(micro_per_epoch / GRAD_ACCUM)
    if args.max_steps:
        total_steps = args.max_steps
        epochs = math.ceil(args.max_steps / steps_per_epoch)
    else:
        total_steps = steps_per_epoch * args.epochs
        epochs = args.epochs

    if device.type == "cuda":
        torch.cuda.reset_peak_memory_stats()
    model = load_model(args.base, args.qlora, device)
    params = [p for p in model.parameters() if p.requires_grad]
    opt = torch.optim.AdamW(params, lr=LR, weight_decay=0.0)
    sched = get_cosine_schedule_with_warmup(opt, math.ceil(total_steps * WARMUP_RATIO), total_steps)

    log = {
        "base": str(args.base), "qlora": args.qlora, "device": str(device),
        "gpu": torch.cuda.get_device_name(0) if device.type == "cuda" else None,
        "config": {"lora_targets": LORA_TARGETS, "r": LORA_R, "alpha": LORA_ALPHA, "dropout": LORA_DROPOUT,
                   "lr": LR, "schedule": "cosine", "warmup_ratio": WARMUP_RATIO, "epochs": epochs,
                   "max_len": args.max_len, "batch": BATCH, "grad_accum": GRAD_ACCUM, "bf16": True,
                   "gradient_checkpointing": True, "seed": SEED, "max_steps": args.max_steps},
        "trainable_params": sum(p.numel() for p in params),
        "train_data": train_stats, "val_data": val_stats,
        "steps_per_epoch": steps_per_epoch, "total_steps": total_steps,
        "epochs": [], "steps_done": 0, "best_epoch": None, "best_val_loss": None,
        "seconds_total": 0.0, "val_seconds_total": 0.0, "seconds_per_step": None, "max_memory_gb": 0.0, "finished": False,
    }
    log_path = out / "train_log.json"
    write_log(log_path, log)

    t0 = time.time()
    train_seconds = 0.0
    step = 0
    model.train()
    for epoch in range(1, epochs + 1):
        if step >= total_steps:
            break
        ep_t0 = time.time()
        run_loss, run_n, micro = 0.0, 0, 0
        opt.zero_grad(set_to_none=True)
        for b in batches(train, BATCH, pad_id, True, rng):
            loss, n = batch_loss(model, b, device)
            (loss / GRAD_ACCUM).backward()
            run_loss += float(loss.detach()) * n
            run_n += n
            micro += 1
            last_micro = micro == micro_per_epoch
            if micro % GRAD_ACCUM == 0 or last_micro:
                torch.nn.utils.clip_grad_norm_(params, 1.0)
                opt.step()
                sched.step()
                opt.zero_grad(set_to_none=True)
                step += 1
                print(f"epoch {epoch} step {step}/{total_steps} loss {run_loss / max(run_n, 1):.4f} "
                      f"{time.time() - t0:.0f}s", flush=True)
                if step >= total_steps:
                    break
        train_seconds += time.time() - ep_t0
        val_t0 = time.time()
        val_loss = evaluate(model, val, pad_id, device)
        log["val_seconds_total"] += time.time() - val_t0
        rec = {"epoch": epoch, "steps": step, "train_loss": run_loss / max(run_n, 1), "val_loss": val_loss,
               "seconds": time.time() - ep_t0}
        log["epochs"].append(rec)
        print(f"epoch {epoch} val_loss {val_loss:.4f}", flush=True)
        if log["best_val_loss"] is None or val_loss < log["best_val_loss"]:
            log["best_val_loss"] = val_loss
            log["best_epoch"] = epoch
            model.save_pretrained(str(out / "best"))
        log["steps_done"] = step
        log["seconds_total"] = time.time() - t0
        # 스텝당 시간은 검증 시간을 빼고 잰다(최적화 스텝 1번 = 미니배치 GRAD_ACCUM개).
        log["seconds_per_step"] = train_seconds / max(step, 1)
        if device.type == "cuda":
            log["max_memory_gb"] = torch.cuda.max_memory_allocated() / 1024 ** 3
        write_log(log_path, log)

    model.save_pretrained(str(out / "last"))
    log["finished"] = True
    write_log(log_path, log)
    print(f"끝: best epoch {log['best_epoch']} val {log['best_val_loss']:.4f}, "
          f"{log['seconds_total']:.0f}s, 최대 메모리 {log['max_memory_gb']:.2f}GB", flush=True)
    return log


if __name__ == "__main__":
    main()
