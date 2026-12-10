"""train_lora.py 테스트: 아주 작은 무작위 Llama 모델과 Kanana 토크나이저로 1스텝을 돌린다.

라벨 테스트는 기존 파이썬에서도 돈다. 학습 테스트는 peft가 있는 가상환경
(C:/llmtrain/venv)에서만 돈다.
"""
import json
import shutil
from pathlib import Path

import pytest

KANANA = Path("D:/work-out-mate-data/llm/hf/kanana-1.5-2.1b-instruct-2505")
TOK_FILES = ["tokenizer.json", "tokenizer_config.json", "special_tokens_map.json"]

pytestmark = pytest.mark.skipif(not KANANA.exists(), reason="Kanana 토크나이저가 없습니다")


def _msgs(sys_text, user_text, answer):
    return {"messages": [
        {"role": "system", "content": sys_text},
        {"role": "user", "content": user_text},
        {"role": "assistant", "content": answer},
    ]}


EX1 = _msgs("당신은 운동 앱의 코치입니다.", "오늘 스쿼트 3세트를 했습니다.", "무릎 각도가 좋아졌습니다. 다음에도 이대로 하십시오.")
EX2 = _msgs("당신은 운동 앱의 코치입니다.", "푸시업 2세트를 했습니다.", "허리가 처졌습니다. 다음에는 몸통을 곧게 유지하십시오.")


@pytest.fixture(scope="module")
def tok_dir(tmp_path_factory):
    """Kanana 토크나이저 파일만 임시 폴더로 복사한다(원본은 읽기만)."""
    d = tmp_path_factory.mktemp("tok")
    for f in TOK_FILES:
        shutil.copy(KANANA / f, d / f)
    return d


@pytest.fixture(scope="module")
def tokenizer(tok_dir):
    from transformers import AutoTokenizer
    return AutoTokenizer.from_pretrained(str(tok_dir))


def test_chat_template_exists(tokenizer):
    assert tokenizer.chat_template, "토크나이저에 채팅 템플릿이 있어야 합니다"


def test_labels_only_on_assistant(tokenizer):
    import train_lora
    ex = train_lora.build_example(tokenizer, EX1["messages"])
    ids, labels = ex["input_ids"], ex["labels"]
    assert len(ids) == len(labels)
    # 앞부분(system·user·assistant 머리말)은 전부 -100
    first = next(i for i, l in enumerate(labels) if l != -100)
    assert first > 0
    assert all(l == -100 for l in labels[:first])
    # 뒤는 전부 손실 대상이고 입력과 같다
    assert all(l == i for l, i in zip(labels[first:], ids[first:]))
    # 손실이 걸린 글자는 assistant 답 + 끝 토큰뿐이다
    learned = tokenizer.decode(ids[first:])
    assert learned == EX1["messages"][2]["content"] + "<|eot_id|>"
    # system·user 글은 손실 부분에 없다
    assert "스쿼트 3세트" not in learned
    assert "코치입니다" not in learned


def test_load_skips_long_and_broken(tokenizer, tmp_path):
    import train_lora
    long_ex = _msgs("시스템", "사용자", "아주 긴 답입니다. " * 400)
    p = tmp_path / "d.jsonl"
    p.write_text(
        "\n".join([json.dumps(EX1, ensure_ascii=False), "", json.dumps(long_ex, ensure_ascii=False),
                   '{"messages": [잘린', json.dumps(EX2, ensure_ascii=False)]) + "\n",
        encoding="utf-8",
    )
    examples, stats = train_lora.load_examples(p, tokenizer, max_len=1024)
    assert len(examples) == 2
    assert stats == {"lines": 4, "used": 2, "skipped_too_long": 1, "skipped_broken": 1}


def test_one_step_writes_adapter_and_log(tok_dir, tmp_path):
    pytest.importorskip("peft")
    import torch
    from transformers import LlamaConfig, LlamaForCausalLM, AutoTokenizer
    import train_lora

    tok = AutoTokenizer.from_pretrained(str(tok_dir))
    base = tmp_path / "base"
    torch.manual_seed(0)
    # Kanana처럼 hidden_size가 머리 수로 나누어떨어지지 않고 head_dim이 따로 적힌 모양(64, 머리 3, head_dim 16)
    train_lora.allow_explicit_head_dim()
    cfg = LlamaConfig(vocab_size=len(tok), hidden_size=64, intermediate_size=128, num_hidden_layers=2,
                      num_attention_heads=3, num_key_value_heads=1, head_dim=16,
                      bos_token_id=tok.bos_token_id, eos_token_id=tok.eos_token_id,
                      pad_token_id=tok.pad_token_id, tie_word_embeddings=True)
    LlamaForCausalLM(cfg).to(torch.bfloat16).save_pretrained(str(base))
    tok.save_pretrained(str(base))
    # 검사를 원래대로 돌려 둔다. main이 토크나이저·모델을 불러오기 전에 스스로 풀어야 한다.
    LlamaConfig.__class_validators__[:] = [getattr(v, "_orig", v) for v in LlamaConfig.__class_validators__]

    data = tmp_path / "train.jsonl"
    data.write_text("\n".join(json.dumps(e, ensure_ascii=False) for e in [EX1, EX2]) + "\n", encoding="utf-8")
    out = tmp_path / "out"
    train_lora.main(["--base", str(base), "--train", str(data), "--val", str(data), "--out", str(out),
                     "--max-steps", "1"])

    for sub in ("best", "last"):
        assert (out / sub / "adapter_config.json").exists()
        assert (out / sub / "adapter_model.safetensors").exists()
    acfg = json.loads((out / "last" / "adapter_config.json").read_text(encoding="utf-8"))
    assert acfg["r"] == 16 and acfg["lora_alpha"] == 32
    assert set(acfg["target_modules"]) == {"q_proj", "k_proj", "v_proj", "o_proj", "gate_proj", "up_proj", "down_proj"}

    log = json.loads((out / "train_log.json").read_text(encoding="utf-8"))
    assert log["steps_done"] == 1
    assert len(log["epochs"]) == 1
    ep = log["epochs"][0]
    assert ep["val_loss"] > 0 and ep["train_loss"] > 0
    assert log["best_epoch"] == 1
    assert log["train_data"]["used"] == 2 and log["train_data"]["skipped_too_long"] == 0
    assert "max_memory_gb" in log and "seconds_total" in log and "seconds_per_step" in log
    assert log["config"]["lr"] == 2e-4 and log["config"]["grad_accum"] == 8


def test_answer_only_loss_matches_full_loss(tokenizer):
    """메모리를 아끼려고 답 위치에서만 logits를 만드는 손실이 transformers 기본 손실과 같다."""
    import torch
    from transformers import LlamaConfig, LlamaForCausalLM
    import train_lora
    torch.manual_seed(0)
    cfg = LlamaConfig(vocab_size=len(tokenizer), hidden_size=32, intermediate_size=64, num_hidden_layers=1,
                      num_attention_heads=2, num_key_value_heads=1, head_dim=16, pad_token_id=tokenizer.pad_token_id)
    model = LlamaForCausalLM(cfg).eval()
    b = train_lora.collate([train_lora.build_example(tokenizer, EX1["messages"]),
                            train_lora.build_example(tokenizer, EX2["messages"])], tokenizer.pad_token_id)
    with torch.no_grad():
        want = model(**b).loss
        got, n = train_lora.batch_loss(model, b, torch.device("cpu"))
    assert n == int((b["labels"][:, 1:] != -100).sum())
    assert abs(float(got) - float(want)) < 2e-2


def test_kanana_shape_config_loads():
    """Kanana 원본 config(hidden 1792, 머리 24, head_dim 128)를 transformers가 받아들인다."""
    from transformers import AutoConfig
    import train_lora
    train_lora.allow_explicit_head_dim()
    cfg = AutoConfig.from_pretrained(str(KANANA))
    assert cfg.hidden_size == 1792 and cfg.num_attention_heads == 24 and cfg.head_dim == 128


def test_qlora_without_bitsandbytes_fails_clearly(monkeypatch):
    import train_lora
    monkeypatch.setattr(train_lora, "_bnb_ok", lambda: (False, "가짜 실패"))
    with pytest.raises(SystemExit) as e:
        train_lora.check_qlora()
    assert "bitsandbytes" in str(e.value)
