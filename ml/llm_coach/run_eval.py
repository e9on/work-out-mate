"""1단계: PC llama.cpp(llama-server)로 GGUF 후보마다 평가 세트를 돌리고 자동 검사한다.

python ml/llm_coach/run_eval.py --server D:/.../llama-server.exe --models f16=D:/.../f16.gguf q4_k_m=D:/.../q4.gguf base=D:/.../kanana.gguf \
    --cases C:/llmtrain/data/eval_inputs.jsonl --out D:/.../eval
--models는 `형식이름=경로`(형식 이름이 결과 파일 이름) 또는 경로/글롭(파일 이름 stem이 형식 이름).
모델마다 서버를 띄웠다 내린다. 결과: <out>/<형식>.jsonl(답·검사·운동·kind), <out>/summary.json,
같은 폴더에 <형식>.answers.jsonl({"id","answer"})도 쓴다. TS coach-check --answers에 바로 쓴다.
--url을 주면 서버를 띄우지 않고 이미 떠 있는 서버(예: 폰 llama-server를 adb forward로 연결)에 붙는다.
그때 --models는 `이름=아무값` 하나만 받는다(이름이 결과 파일 이름, 경로는 쓰지 않음):
python ml/llm_coach/run_eval.py --url http://127.0.0.1:8089 --models phone_kvf16=- --cases ... --out ...
끝나면 rescore로 <out>/eval_summary.json(운동별·kind별 통과율, 형식별 표, 7기준)을 낸다.
--cases는 새 형식(eval_inputs.jsonl: user·facts·mustTerms)과 옛 형식(eval_cases.jsonl: input·must) 모두 받는다.
"""
import argparse
import glob
import json
import subprocess
import time
import urllib.request
from pathlib import Path

from checks import check, clean, load_cases, summarize, passes
from prompt import SYSTEM, user_message
from rescore import rescore_dir, table

PORT = 8089
BASE = f"http://127.0.0.1:{PORT}"


def post(path, body, timeout=300):
    req = urllib.request.Request(f"{BASE}{path}", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read())


def wait_ready(proc, limit=180):
    t0 = time.time()
    while time.time() - t0 < limit:
        if proc is not None and proc.poll() is not None:
            raise RuntimeError("server exited")
        try:
            with urllib.request.urlopen(f"{BASE}/health", timeout=2) as r:
                if json.loads(r.read()).get("status") == "ok":
                    return
        except Exception:
            pass
        time.sleep(1)
    raise TimeoutError("server not ready")


def parse_models(specs: list[str]) -> list[tuple[str, str]]:
    """`이름=경로` 또는 경로/글롭 -> [(형식 이름, 경로)]. 이름이 겹치면 오류."""
    out: list[tuple[str, str]] = []
    for spec in specs:
        head, sep, tail = spec.partition("=")
        if sep and len(head) > 1 and "/" not in head and "\\" not in head:  # 'D:/..'의 드라이브 글자는 이름이 아님
            out.append((head, tail))
        else:
            out.extend((Path(m).stem, m) for m in sorted(glob.glob(spec)))
    names = [n for n, _ in out]
    if len(set(names)) != len(names):
        raise ValueError(f"형식 이름이 겹침: {names}")
    return out


def should_skip(prev, cases_key: str, n_cases: int, limit: int) -> bool:
    """이미 끝낸 형식만 건너뛴다: 같은 평가 세트 경로·같은 사례 수이고 --limit 시험이 아닐 때."""
    return bool(prev) and not limit and prev.get("cases") == cases_key and prev.get("n") == n_cases


def result_stem(name: str, limit: int) -> str:
    """결과 파일 이름 줄기. 전체 실행은 형식 이름 그대로, --limit 시험은 <형식>.limit."""
    return f"{name}.limit" if limit else name


def user_text(c: dict) -> str:
    """모델에 보낼 사용자 메시지. 새 형식은 user 그대로, 옛 형식은 입력으로 만든다."""
    return c.get("user") or user_message(c["input"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", help="llama-server 실행 파일(--url이 없을 때 필요)")
    ap.add_argument("--url", default="", help="이미 떠 있는 서버 주소(주면 서버를 띄우지 않음, 예: http://127.0.0.1:8089)")
    ap.add_argument("--models", nargs="+", required=True, help="형식이름=경로 또는 경로/글롭")
    ap.add_argument("--out", required=True)
    ap.add_argument("--cases", default=str(Path(__file__).with_name("eval_cases.jsonl")))
    ap.add_argument("--temp", type=float, default=0.3)
    ap.add_argument("--ref", default="f16", help="점수 차이의 기준 형식")
    ap.add_argument("--limit", type=int, default=0, help="앞에서 n개만(시험용)")
    ap.add_argument("--server-args", default="", help='llama-server에 덧붙일 인자(예: "-ctk q8_0 -ctv q8_0 -fa on")')
    a = ap.parse_args()
    global BASE
    if a.url:
        BASE = a.url.rstrip("/")
    elif not a.server:
        ap.error("--server나 --url 중 하나가 필요함")
    cases = load_cases(a.cases)
    if a.limit:
        cases = cases[:a.limit]
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    models = parse_models(a.models)
    if a.url and len(models) != 1:
        ap.error("--url에는 --models 하나(이름=아무값)만 줌: 떠 있는 서버는 모델 하나뿐")
    summary_path = out / "summary.json"
    summary = json.loads(summary_path.read_text(encoding="utf-8")) if summary_path.exists() else {}
    cases_key = str(Path(a.cases).resolve())
    for name, m in models:
        # 건너뛰기: 같은 평가 세트로 전체를 끝낸 형식만(사례 수·경로가 같을 때)
        if should_skip(summary.get(name), cases_key, len(cases), a.limit):
            print("skip", name, flush=True)
            continue
        log = None if a.url else open(out / f"{name}.server.log", "w", encoding="utf-8")
        proc = None if a.url else subprocess.Popen(
            [a.server, "-m", m, "-ngl", "99", "-c", "4096", "--port", str(PORT), "--jinja", "--no-webui", *a.server_args.split()],
            stdout=log, stderr=subprocess.STDOUT)
        rows = []
        try:
            wait_ready(proc)
            for c in cases:
                t0 = time.time()
                r = post("/v1/chat/completions", {
                    "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": user_text(c)}],
                    "temperature": a.temp, "seed": 0, "max_tokens": 500,
                    "chat_template_kwargs": {"enable_thinking": False},
                })
                raw = r["choices"][0]["message"].get("content") or ""
                tim = r.get("timings", {})
                rows.append({"id": c["id"], "exercise": c.get("exercise"), "kind": c.get("kind"), "raw": raw, "text": clean(raw), "check": check(c, raw),
                             "sec": round(time.time() - t0, 2), "gen_tps": tim.get("predicted_per_second"),
                             "tokens": tim.get("predicted_n")})
                print(name, c["id"], "ok", flush=True)
        except Exception as e:
            print("ERROR", name, e, flush=True)
        finally:
            if proc is not None:
                proc.terminate()
                try:
                    proc.wait(20)
                except subprocess.TimeoutExpired:
                    proc.kill()
            if log is not None:
                log.close()
        if not rows:
            continue
        # --limit 시험은 <형식>.limit.jsonl 등 다른 이름으로 써서 전체 결과를 덮어쓰지 않는다
        stem = result_stem(name, a.limit)
        with open(out / f"{stem}.jsonl", "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        with open(out / f"{stem}.answers.jsonl", "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps({"id": r["id"], "answer": r["text"]}, ensure_ascii=False) + "\n")
        if a.limit:  # 일부만 돌린 시험은 완료 기록·전체 결과를 건드리지 않는다
            print("LIMIT run, not recorded:", stem, flush=True)
            continue
        s = summarize(rows)
        s["cases"] = cases_key
        tps = [r["gen_tps"] for r in rows if r["gen_tps"]]
        s["pc_gen_tps_median"] = round(sorted(tps)[len(tps) // 2], 1) if tps else None
        s["python_prelim_pass"] = passes(s)
        summary[name] = s
        summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
        print("SUMMARY", name, s, flush=True)
    if a.limit:  # 시험 실행은 다시 채점하지 않는다(전체 결과의 요약을 바꾸지 않는다)
        print("ALL DONE (limit)", flush=True)
        return
    res = rescore_dir(out, a.cases, a.ref)
    print(table(res), flush=True)
    print("ALL DONE", flush=True)


if __name__ == "__main__":
    main()
