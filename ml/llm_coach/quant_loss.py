"""양자화 형식마다 F16 대비 손실을 llama-perplexity로 잰다.

    python ml/llm_coach/quant_loss.py --f16 <F16.gguf> \
        --quants Q8_0=<..Q8_0.gguf> Q5_K_M=<..> Q4_K_M=<..> Q4_0=<..> \
        --text <평가 정답 문장 모음.txt> --out quant_loss.json

--quants는 "이름=경로"(이름 생략하고 경로만 주면 파일명에서 뒤쪽 이름을 쓴다) 목록이다.
먼저 F16의 확률 분포를 한 번 저장하고(--kl-divergence-base), 형식마다 그것과 비교한다(--kl-divergence).
GPU는 쓰지 않는다(-ngl 0). 텍스트는 컨텍스트 길이의 2배 이상 토큰이 필요하다.

형식마다 내는 값
- kld_mean: KL 발산 평균
- same_top_p: 첫 순위 토큰 일치율(%)
- ppl, ppl_base, ppl_increase_pct: 퍼플렉시티와 F16 대비 증가율(%)
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

PERPLEXITY = Path("D:/work-out-mate-data/llm/llamacpp-win/llama-perplexity.exe")
NUM = r"([-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)"


def _find(pattern, text):
    m = re.search(pattern, text, re.M)
    if not m:
        return None
    try:
        return float(m.group(1))
    except ValueError:
        return None


def parse_kl_output(text):
    """--kl-divergence 실행 출력에서 KL 평균·첫 순위 일치율·퍼플렉시티를 뽑는다. 하나라도 없으면 None."""
    kld = _find(r"^Mean\s+KLD:\s*" + NUM, text)
    top = _find(r"^Same top p:\s*" + NUM, text)
    ppl = _find(r"^Mean PPL\(Q\)\s*:\s*" + NUM, text)
    base = _find(r"^Mean PPL\(base\)\s*:\s*" + NUM, text)
    if None in (kld, top, ppl, base) or base <= 0:
        return None
    return {"kld_mean": kld, "same_top_p": top, "ppl": ppl, "ppl_base": base,
            "ppl_increase_pct": (ppl / base - 1.0) * 100.0}


def parse_base_ppl(text):
    """F16 기준 실행 출력의 'Final estimate: PPL = x'를 뽑는다."""
    return _find(r"Final estimate: PPL = " + NUM, text)


def _common(exe, model, text, kld_file, ctx):
    return [str(exe), "-m", str(model), "-f", str(text), "-c", str(ctx), "-ngl", "0",
            "--kl-divergence-base", str(kld_file)]


def base_command(exe, f16, text, kld_file, ctx):
    return _common(exe, f16, text, kld_file, ctx)


def quant_command(exe, quant, text, kld_file, ctx):
    return _common(exe, quant, text, kld_file, ctx) + ["--kl-divergence"]


def _run(cmd):
    p = subprocess.run([str(c) for c in cmd], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    return p.returncode, p.stdout.decode("utf-8", errors="replace")


ERR_PAT = re.compile(r"error|you need|failed|unable|cannot|invalid", re.I)


def error_lines(log, limit=600):
    """로그에서 오류로 보이는 줄만 모은다(없으면 마지막 줄들)."""
    lines = [l.strip() for l in log.splitlines() if ERR_PAT.search(l)]
    msg = " | ".join(lines) if lines else " | ".join(l.strip() for l in log.splitlines()[-3:])
    return msg[-limit:]


def run_all(exe, f16, quants, text, out, ctx=512, kld_file=None, runner=_run):
    """F16 기준을 한 번 만들고 형식마다 잰다. 결과를 out(JSON)에 쓰고 전체 로그는 out 옆 .log에 쓴다.

    llama-perplexity는 실패해도 종료 코드 0이므로 값과 기준 파일로 성공을 판단한다.
    기준 실행이 실패하면 RuntimeError를 낸다.
    """
    out = Path(out)
    log_path = out.with_suffix(".log")
    log_path.write_text("", encoding="utf-8")

    def logged(title, cmd):
        rc, log = runner(cmd)
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(f"===== {title} (종료 코드 {rc}) =====\n{log}\n")
        return rc, log

    own_tmp = None
    if kld_file is None:
        own_tmp = tempfile.TemporaryDirectory()
        kld_file = Path(own_tmp.name) / "f16_base.kld"
    kld_file = Path(kld_file)
    try:
        rc, log = logged("F16 기준", base_command(exe, f16, text, kld_file, ctx))
        ppl_f16 = parse_base_ppl(log)
        if rc != 0 or ppl_f16 is None or not kld_file.exists() or kld_file.stat().st_size == 0:
            raise RuntimeError(f"F16 기준 실행 실패(종료 코드 {rc}): {error_lines(log)} (전체 로그: {log_path})")
        result = {"f16": str(f16), "text": str(text), "ctx": ctx, "ppl_f16": ppl_f16,
                  "kld_file": str(kld_file), "quants": {}}
        for name, path in quants.items():
            if not Path(path).exists():
                result["quants"][name] = {"error": f"파일이 없습니다: {path}"}
                continue
            rc, log = logged(name, quant_command(exe, path, text, kld_file, ctx))
            parsed = parse_kl_output(log) if rc == 0 else None
            if parsed:
                parsed["size_bytes"] = Path(path).stat().st_size
            result["quants"][name] = parsed or {"error": f"실패(종료 코드 {rc}): {error_lines(log)}"}
        out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        return result
    finally:
        if own_tmp:
            own_tmp.cleanup()


def _parse_quants(items):
    d = {}
    for it in items:
        if "=" in it:
            name, path = it.split("=", 1)
        else:
            path = it
            name = Path(it).stem.rsplit("-", 1)[-1]
        d[name] = path
    return d


def main(argv=None):
    ap = argparse.ArgumentParser(description="양자화 손실(KL 발산·첫 순위 일치율·퍼플렉시티) 측정")
    ap.add_argument("--f16", required=True)
    ap.add_argument("--quants", nargs="+", required=True)
    ap.add_argument("--text", required=True, help="평가 정답 문장 모음(텍스트 파일)")
    ap.add_argument("--out", default="quant_loss.json")
    ap.add_argument("--ctx", type=int, default=512)
    ap.add_argument("--kld-file", default=None,
                    help="F16 기준 분포 파일 경로(없으면 임시 폴더). 크기는 입력 토큰 수 x 약 128KB이다"
                         "(예: 2만 토큰이면 약 2.5GB). 디스크 여유를 확인할 것")
    ap.add_argument("--perplexity", default=str(PERPLEXITY))
    a = ap.parse_args(argv)
    res = run_all(a.perplexity, a.f16, _parse_quants(a.quants), a.text, a.out, ctx=a.ctx, kld_file=a.kld_file)
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 1 if any("error" in v for v in res["quants"].values()) else 0


if __name__ == "__main__":
    sys.exit(main())
