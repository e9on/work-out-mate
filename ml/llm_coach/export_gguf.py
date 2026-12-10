"""학습한 LoRA 어댑터를 기본 모델에 합쳐 F16 GGUF로 바꾸고 4가지 양자화를 만든다.

가상환경(C:/llmtrain/venv) 파이썬으로 실행한다. 합치기는 CPU에서 한다(GPU를 쓰지 않는다).

    C:/llmtrain/venv/Scripts/python.exe ml/llm_coach/export_gguf.py \
        --base C:/llmtrain/base \
        --adapter C:/llmtrain/runs/<이름>/best \
        --out D:/work-out-mate-data/llm/gguf_coach/<이름>

산출(--out 아래)
- _merged_hf/: 합친 F16 HF 모델(토크나이저 포함). 끝나면 기본으로 지운다(--keep-merged로 남김, 예외로 멈추면 남는다)
- <이름>-F16.gguf, <이름>-Q8_0.gguf, -Q5_K_M.gguf, -Q4_K_M.gguf, -Q4_0.gguf
- export.json: 만든 파일 목록

Kanana 변환 주의점(docs/reports/LLM 코치 모델 성능 평가.md 5절)
- 토크나이저 지문은 D:/work-out-mate-data/llm/src의 수정본 변환기에 llama-bpe로 이미 등록돼 있다.
- transformers 5의 설정 검사(hidden 1792 / 머리 24)는 변환기를 같은 프로세스에서 돌리며
  kanana_compat.allow_explicit_head_dim으로 우회한다(--convert-worker 모드).
"""
import argparse
import json
import os
import runpy
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kanana_compat import allow_explicit_head_dim  # noqa: E402

QUANTS = ["Q8_0", "Q5_K_M", "Q4_K_M", "Q4_0"]
LLAMACPP = Path("D:/work-out-mate-data/llm/llamacpp-win")
SRC = Path("D:/work-out-mate-data/llm/src/ggml-org-llama.cpp-8c447d5")
CONVERT_SCRIPT = SRC / "convert_hf_to_gguf.py"


def merge_lora(base, adapter, out):
    """LoRA를 합쳐 F16 HF 모델로 저장한다(CPU, 합칠 때는 float32로 계산)."""
    import torch
    from peft import PeftModel
    from transformers import AutoModelForCausalLM, AutoTokenizer

    allow_explicit_head_dim(base)
    model = AutoModelForCausalLM.from_pretrained(str(base), dtype=torch.float32, device_map={"": "cpu"})
    model = PeftModel.from_pretrained(model, str(adapter))
    model = model.merge_and_unload()
    model = model.to(torch.float16)
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    model.save_pretrained(str(out), safe_serialization=True)
    AutoTokenizer.from_pretrained(str(base)).save_pretrained(str(out))


def convert_command(python, script, model_dir, outfile):
    """변환기를 호환 처리와 함께 돌리는 명령(이 파일의 --convert-worker 모드를 거친다)."""
    return [str(python), str(Path(__file__).resolve()), "--convert-worker",
            str(script), str(model_dir), str(outfile)]


def quantize_command(quantize_exe, f16, out, kind):
    return [str(quantize_exe), str(f16), str(out), kind]


def _run(cmd):
    env = dict(os.environ)
    gguf_py = SRC / "gguf-py"
    if gguf_py.exists():
        env["PYTHONPATH"] = str(gguf_py) + os.pathsep + env.get("PYTHONPATH", "")
    return subprocess.run([str(c) for c in cmd], env=env).returncode


def _convert_worker(script, model_dir, outfile):
    allow_explicit_head_dim(model_dir)
    sys.argv = [str(script), str(model_dir), "--outfile", str(outfile), "--outtype", "f16"]
    sys.path.insert(0, str(Path(script).resolve().parent))
    runpy.run_path(str(script), run_name="__main__")


def export(base, adapter, out, runner=_run, quantize_exe=None, python=None, convert_script=None):
    out = Path(out)
    name = out.name
    quantize_exe = quantize_exe or LLAMACPP / "llama-quantize.exe"
    python = python or sys.executable
    convert_script = convert_script or CONVERT_SCRIPT
    out.mkdir(parents=True, exist_ok=True)
    merged = out / "_merged_hf"
    merge_lora(base, adapter, merged)
    f16 = out / f"{name}-F16.gguf"
    rc = runner(convert_command(python, convert_script, merged, f16))
    if rc != 0 or not f16.exists():
        raise RuntimeError(f"GGUF 변환 실패(종료 코드 {rc})")
    result = {"f16": str(f16), "quants": {}}
    for kind in QUANTS:
        q = out / f"{name}-{kind}.gguf"
        rc = runner(quantize_command(quantize_exe, f16, q, kind))
        if rc != 0 or not q.exists():
            raise RuntimeError(f"{kind} 양자화 실패(종료 코드 {rc})")
        result["quants"][kind] = str(q)
    (out / "export.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] == "--convert-worker":
        _convert_worker(*argv[1:4])
        return 0
    ap = argparse.ArgumentParser(description="LoRA 합치기 → F16 GGUF → 양자화 4종")
    ap.add_argument("--base", required=True)
    ap.add_argument("--adapter", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--keep-merged", action="store_true", help="합친 HF 모델 폴더를 지우지 않는다")
    a = ap.parse_args(argv)
    res = export(a.base, a.adapter, a.out)
    if not a.keep_merged:
        shutil.rmtree(Path(a.out) / "_merged_hf", ignore_errors=True)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
