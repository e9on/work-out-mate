"""quant_loss.py·export_gguf.py 테스트: 출력 파싱과 명령 조립만 본다(실제 모델·GPU는 쓰지 않는다)."""
import json
from pathlib import Path

import pytest

import export_gguf
import quant_loss

# llama.cpp tools/perplexity/perplexity.cpp의 kl_divergence 끝부분 출력 형식(LOG 문자열을 그대로 옮겼다).
KL_OUTPUT = """\
kl_divergence: 1.52 seconds per pass - ETA 0.10 minutes

chunk             PPL               ln(PPL(Q)/PPL(base))          KL Divergence              Δp RMS            Same top p
   1       4.1234 ±    0.5000       0.00512 ±    0.00300      0.00321 ±    0.00050    2.345 ±  0.200 %    97.255 ±  0.800 %
   2       3.9876 ±    0.3000       0.00433 ±    0.00200      0.00298 ±    0.00030    2.100 ±  0.100 %    97.549 ±  0.500 %

====== Perplexity statistics ======
Mean PPL(Q)                   :   3.987600 ±   0.300000
Mean PPL(base)                :   3.970000 ±   0.298000
Cor(ln(PPL(Q)), ln(PPL(base))):  99.80%
Mean ln(PPL(Q)/PPL(base))     :   0.004424 ±   0.001000
Mean PPL(Q)/PPL(base)         :   1.004434 ±   0.001000
Mean PPL(Q)-PPL(base)         :   0.017600 ±   0.004000

====== KL divergence statistics ======
Mean    KLD:   0.002980 ±   0.000300
Maximum KLD:   1.234567
99.9%   KLD:   0.500000
Median  KLD:   0.000500
Minimum KLD:  -0.000001

====== Token probability statistics ======
Mean    Δp: -0.012 ± 0.020 %
Maximum Δp: 45.000%
RMS Δp    :  2.100 ± 0.100 %
Same top p: 97.549 ± 0.500 %
"""

BASE_OUTPUT = """\
perplexity: calculating perplexity over 40 chunks, n_ctx=512, batch_size=2048, n_seq=4
perplexity: 0.52 seconds per pass - ETA 0.05 minutes
[1]4.1,[2]4.0,
Final estimate: PPL = 3.9700 +/- 0.29800
"""


def test_parse_kl_output():
    r = quant_loss.parse_kl_output(KL_OUTPUT)
    assert r["kld_mean"] == pytest.approx(0.00298)
    assert r["same_top_p"] == pytest.approx(97.549)
    assert r["ppl"] == pytest.approx(3.9876)
    assert r["ppl_base"] == pytest.approx(3.97)
    assert r["ppl_increase_pct"] == pytest.approx(0.4434, abs=1e-3)


def test_parse_kl_output_broken_is_none():
    assert quant_loss.parse_kl_output("") is None
    assert quant_loss.parse_kl_output("Mean    KLD:   abc") is None
    # 세 값 중 하나라도 없으면 None
    assert quant_loss.parse_kl_output(KL_OUTPUT.replace("Same top p", "Same top q")) is None
    assert quant_loss.parse_kl_output(KL_OUTPUT.replace("Mean    KLD:", "Mean KLD :")) is None
    assert quant_loss.parse_kl_output(KL_OUTPUT.replace("Mean PPL(Q)  ", "Mean PPL(X)  ")) is None


def test_parse_base_ppl():
    assert quant_loss.parse_base_ppl(BASE_OUTPUT) == pytest.approx(3.97)
    assert quant_loss.parse_base_ppl("nothing") is None


def test_commands_use_cpu_and_kl_flags(tmp_path):
    base_cmd = quant_loss.base_command("pp.exe", "f16.gguf", "t.txt", "b.kld", 512)
    assert base_cmd[0] == "pp.exe" and "--kl-divergence-base" in base_cmd
    assert base_cmd[base_cmd.index("-ngl") + 1] == "0"
    assert "--kl-divergence" not in base_cmd
    q_cmd = quant_loss.quant_command("pp.exe", "q.gguf", "t.txt", "b.kld", 512)
    assert "--kl-divergence" in q_cmd and "--kl-divergence-base" in q_cmd
    assert q_cmd[q_cmd.index("-ngl") + 1] == "0"


def test_run_all_with_fake_runner(tmp_path):
    f16 = tmp_path / "m-F16.gguf"; f16.write_bytes(b"x")
    q8 = tmp_path / "m-Q8_0.gguf"; q8.write_bytes(b"x")
    text = tmp_path / "t.txt"; text.write_text("가나다", encoding="utf-8")
    calls = []

    def runner(cmd):
        calls.append(cmd)
        if "--kl-divergence" not in cmd:
            Path(cmd[cmd.index("--kl-divergence-base") + 1]).write_bytes(b"x")
        return 0, (KL_OUTPUT if "--kl-divergence" in cmd else BASE_OUTPUT)

    out = tmp_path / "quant_loss.json"
    res = quant_loss.run_all("pp.exe", f16, {"Q8_0": q8, "Q4_0": tmp_path / "없음.gguf"}, text, out, runner=runner)
    assert len(calls) == 2  # 기준 1번 + 있는 양자화 1번
    assert res["quants"]["Q8_0"]["same_top_p"] == pytest.approx(97.549)
    assert "error" in res["quants"]["Q4_0"]
    saved = json.loads(out.read_text(encoding="utf-8"))
    assert saved["ppl_f16"] == pytest.approx(3.97)


def test_run_all_marks_unparsable(tmp_path):
    f16 = tmp_path / "a.gguf"; f16.write_bytes(b"x")
    q = tmp_path / "b.gguf"; q.write_bytes(b"x")
    text = tmp_path / "t.txt"; text.write_text("가", encoding="utf-8")
    def runner(cmd):
        if "--kl-divergence" not in cmd:
            Path(cmd[cmd.index("--kl-divergence-base") + 1]).write_bytes(b"x")
            return 0, BASE_OUTPUT
        return 0, "깨진 출력"

    res = quant_loss.run_all("pp.exe", f16, {"Q8_0": q}, text, tmp_path / "o.json", runner=runner)
    assert "error" in res["quants"]["Q8_0"]


def test_quantize_and_convert_commands():
    q = export_gguf.quantize_command("q.exe", "in.gguf", "out.gguf", "Q4_K_M")
    assert q == ["q.exe", "in.gguf", "out.gguf", "Q4_K_M"]
    assert export_gguf.QUANTS == ["Q8_0", "Q5_K_M", "Q4_K_M", "Q4_0"]
    c = export_gguf.convert_command("py.exe", "conv.py", "merged", "o.gguf")
    assert c[0] == "py.exe" and "--convert-worker" in c
    assert c[-3:] == ["conv.py", "merged", "o.gguf"]


def test_export_runs_steps_in_order(tmp_path, monkeypatch):
    calls = []
    monkeypatch.setattr(export_gguf, "merge_lora", lambda base, adapter, out: calls.append(("merge", str(out))))

    def runner(cmd):
        calls.append(("run", [str(c) for c in cmd]))
        Path(cmd[-1] if "quantize" not in str(cmd[0]) else cmd[2]).write_bytes(b"x")
        return 0

    out = tmp_path / "coach"
    res = export_gguf.export("base", "adapter", out, runner=runner,
                             quantize_exe="llama-quantize.exe", python="py.exe", convert_script="conv.py")
    kinds = [c[0] for c in calls]
    assert kinds[0] == "merge" and kinds.count("run") == 5  # 변환 1 + 양자화 4
    assert set(res["quants"]) == set(export_gguf.QUANTS)


def test_base_failure_with_exit_code_0_raises(tmp_path):
    f16 = tmp_path / "a.gguf"; f16.write_bytes(b"x")
    text = tmp_path / "t.txt"; text.write_text("가", encoding="utf-8")
    out = tmp_path / "o.json"
    msg = "perplexity: you need at least 1024 tokens to evaluate perplexity with a context of 512\n"
    with pytest.raises(RuntimeError, match="you need at least"):
        quant_loss.run_all("pp.exe", f16, {}, text, out, runner=lambda cmd: (0, msg))
    assert "you need at least" in (tmp_path / "o.log").read_text(encoding="utf-8")


def test_base_without_kld_file_raises(tmp_path):
    f16 = tmp_path / "a.gguf"; f16.write_bytes(b"x")
    text = tmp_path / "t.txt"; text.write_text("가", encoding="utf-8")
    with pytest.raises(RuntimeError):  # PPL은 나왔지만 기준 파일이 없다
        quant_loss.run_all("pp.exe", f16, {}, text, tmp_path / "o.json", runner=lambda cmd: (0, BASE_OUTPUT))


def test_convert_worker_sets_argv(tmp_path, monkeypatch):
    seen = {}
    monkeypatch.setattr(export_gguf, "allow_explicit_head_dim", lambda d: seen.setdefault("dir", d))
    monkeypatch.setattr(export_gguf.runpy, "run_path",
                        lambda path, run_name: seen.update(path=path, run_name=run_name, argv=list(export_gguf.sys.argv)))
    monkeypatch.setattr(export_gguf.sys, "argv", ["x"])
    export_gguf.main(["--convert-worker", "conv.py", "merged", "o.gguf"])
    assert seen["run_name"] == "__main__" and seen["dir"] == "merged"
    assert seen["argv"] == ["conv.py", "merged", "--outfile", "o.gguf", "--outtype", "f16"]
