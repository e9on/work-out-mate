"""1단계: PC llama.cpp(llama-server)로 GGUF 후보마다 평가 세트를 돌리고 자동 검사한다.

python ml/llm_coach/run_eval.py --server D:/.../llama-server.exe --models D:/.../gguf/*.gguf --out D:/.../eval
모델마다 서버를 띄웠다 내린다. 결과: <out>/<모델>.jsonl(답·검사), <out>/summary.json
"""
import argparse
import glob
import json
import subprocess
import time
import urllib.request
from pathlib import Path

from checks import check, clean, summarize, passes
from prompt import SYSTEM, user_message

PORT = 8089


def post(path, body, timeout=300):
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def wait_ready(proc, limit=180):
    t0 = time.time()
    while time.time() - t0 < limit:
        if proc.poll() is not None:
            raise RuntimeError("server exited")
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/health", timeout=2) as r:
                if json.loads(r.read()).get("status") == "ok":
                    return
        except Exception:
            pass
        time.sleep(1)
    raise TimeoutError("server not ready")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", required=True)
    ap.add_argument("--models", nargs="+", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--cases", default=str(Path(__file__).with_name("eval_cases.jsonl")))
    ap.add_argument("--temp", type=float, default=0.3)
    a = ap.parse_args()
    cases = [json.loads(l) for l in open(a.cases, encoding="utf-8") if l.strip()]
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    models = sorted({m for pat in a.models for m in glob.glob(pat)})
    summary_path = out / "summary.json"
    summary = json.loads(summary_path.read_text(encoding="utf-8")) if summary_path.exists() else {}
    for m in models:
        name = Path(m).stem
        if name in summary:
            print("skip", name, flush=True)
            continue
        log = open(out / f"{name}.server.log", "w", encoding="utf-8")
        proc = subprocess.Popen([a.server, "-m", m, "-ngl", "99", "-c", "4096", "--port", str(PORT), "--jinja", "--no-webui"],
                                stdout=log, stderr=subprocess.STDOUT)
        rows = []
        try:
            wait_ready(proc)
            for c in cases:
                t0 = time.time()
                r = post("/v1/chat/completions", {
                    "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user_message(c["input"])}],
                    "temperature": a.temp, "seed": 0, "max_tokens": 500,
                    "chat_template_kwargs": {"enable_thinking": False},
                })
                raw = r["choices"][0]["message"].get("content") or ""
                tim = r.get("timings", {})
                rows.append({"id": c["id"], "raw": raw, "text": clean(raw), "check": check(c, raw),
                             "sec": round(time.time() - t0, 2), "gen_tps": tim.get("predicted_per_second"),
                             "tokens": tim.get("predicted_n")})
                print(name, c["id"], "ok", flush=True)
        except Exception as e:
            print("ERROR", name, e, flush=True)
        finally:
            proc.terminate()
            try:
                proc.wait(20)
            except subprocess.TimeoutExpired:
                proc.kill()
            log.close()
        if not rows:
            continue
        with open(out / f"{name}.jsonl", "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        s = summarize(rows)
        tps = [r["gen_tps"] for r in rows if r["gen_tps"]]
        s["pc_gen_tps_median"] = round(sorted(tps)[len(tps) // 2], 1) if tps else None
        s["pass"] = passes(s)
        summary[name] = s
        summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
        print("SUMMARY", name, s, flush=True)
    print("ALL DONE", flush=True)


if __name__ == "__main__":
    main()
