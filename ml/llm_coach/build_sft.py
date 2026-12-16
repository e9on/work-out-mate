"""교사 답을 학습 데이터(sft_train/sft_val.jsonl)로 조립한다. 표준 라이브러리만 쓴다.

실행: python -I ml/llm_coach/build_sft.py --inputs C:/llmtrain/data/train_inputs.jsonl \
        --checked C:/llmtrain/data/checked.jsonl --judge C:/llmtrain/data/judge.jsonl --out C:/llmtrain/data

- checked.jsonl: coach-check 결과 줄 { id, key, ok, reasons, text }. text는 끝 토큰을 지운 답이고 key는 text의 sha1 앞 12자다.
- judge.jsonl: 왜곡 판정 줄 { id, key, distortion: bool, reason }. 판정은 (id, key)가 최종 답의 것과 같을 때만 쓴다(다르면 stale_judge로 제외).
  distortion이 false(불리언)일 때만 통과한다.
- --answers를 받지 않는다: checked.jsonl의 text가 이미 끝 토큰을 지운 답이라 원래 답 파일이 필요 없다.
- 한 입력에 답이 여러 개(재생성)면 검사를 통과한 것 중 마지막 하나만 쓴다.
- 빈 줄, 깨진 JSON, 모양이 틀린 줄, 입력에 없는 id는 건너뛰고 사유별 개수를 출력한다.
- val 5%: (운동, id) 순으로 정렬해 20번째마다 val로 보낸다. 결정적이고 운동이 고르게 섞인다.
- --val-inputs(v4): 따로 만든 검증 몫 입력(coach-inputs --val의 val_inputs.jsonl). 주면 그 id만 val로, 나머지는 모두 train으로 보낸다
  (20번째 규칙은 쓰지 않는다). 그 파일의 줄도 입력으로 읽으므로 --inputs에 다시 줄 필요가 없다. --inputs는 파일을 여러 개 받는다.
v4 예: python -I ml/llm_coach/build_sft.py --inputs C:/llmtrain/data/v4/train_inputs.jsonl --val-inputs C:/llmtrain/data/v4/val_inputs.jsonl \
        --checked C:/llmtrain/data/v4/checked.jsonl --judge C:/llmtrain/data/v4/audit.jsonl --out C:/llmtrain/data/v4/sft
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from prompt import SYSTEM  # noqa: E402  (system_prompt.txt = core COACH_SYSTEM)

VAL_EVERY = 20


def answer_key(text):
    """답 내용의 열쇠(coach-check의 answerKey와 같다)."""
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:12]


def read_jsonl(path, counts, shape_ok, known_ids=None):
    """줄마다 읽어 쓸 수 있는 dict만 돌려준다. 건너뛴 줄은 counts에 사유별로 센다."""
    rows = []
    with open(path, encoding="utf-8-sig") as f:
        for line in f:
            if not line.strip():
                counts["blank"] += 1
                continue
            try:
                o = json.loads(line)
            except json.JSONDecodeError:
                counts["bad_json"] += 1
                continue
            if not isinstance(o, dict) or not shape_ok(o):
                counts["bad_shape"] += 1
                continue
            if known_ids is not None and o["id"] not in known_ids:
                counts["unknown_id"] += 1
                continue
            rows.append(o)
    return rows


def new_counts(with_unknown):
    c = {"blank": 0, "bad_json": 0, "bad_shape": 0}
    if with_unknown:
        c["unknown_id"] = 0
    return c


def build(inputs_path, checked_path, judge_path, out_dir, val_inputs_path=None):
    """inputs_path는 경로 하나 또는 경로 목록. val_inputs_path를 주면 그 파일의 id가 val이다(그 줄도 입력으로 읽는다)."""
    skipped = {"inputs": new_counts(False), "checked": new_counts(True), "judge": new_counts(True)}
    inputs = {}
    paths = [inputs_path] if isinstance(inputs_path, (str, Path)) else list(inputs_path)
    input_shape = lambda o: isinstance(o.get("id"), str) and isinstance(o.get("user"), str)
    for p in paths:
        for o in read_jsonl(p, skipped["inputs"], input_shape):
            inputs[o["id"]] = o
    val_ids = None
    if val_inputs_path is not None:
        val_ids = set()
        for o in read_jsonl(val_inputs_path, skipped["inputs"], input_shape):
            if o["id"] in inputs and o["id"] not in val_ids:
                raise ValueError(f"검증 몫 id가 학습 입력에도 있습니다: {o['id']}")
            inputs[o["id"]] = o
            val_ids.add(o["id"])
    checked = read_jsonl(
        checked_path, skipped["checked"],
        lambda o: isinstance(o.get("id"), str) and isinstance(o.get("ok"), bool) and isinstance(o.get("text"), str),
        inputs,
    )
    judge = {}
    for o in read_jsonl(
        judge_path, skipped["judge"],
        lambda o: isinstance(o.get("id"), str) and isinstance(o.get("key"), str) and isinstance(o.get("distortion"), bool),
        inputs,
    ):
        judge[(o["id"], o["key"])] = o["distortion"]  # 같은 (id, key)가 또 나오면 마지막 판정
    judged_ids = {i for i, _ in judge}

    last_ok, has_answer = {}, set()
    for o in checked:
        has_answer.add(o["id"])
        if o["ok"]:
            last_ok[o["id"]] = o["text"]  # 통과한 것 중 마지막 하나

    excluded = {"check_fail": 0, "no_judge": 0, "stale_judge": 0, "distortion": 0}
    passed = []
    for id_ in has_answer:
        if id_ not in last_ok:
            excluded["check_fail"] += 1
        elif (id_, answer_key(last_ok[id_])) not in judge:
            # 판정이 아예 없거나, 다른 답(옛 답)에 대한 판정뿐이다.
            excluded["stale_judge" if id_ in judged_ids else "no_judge"] += 1
        elif judge[(id_, answer_key(last_ok[id_]))]:
            excluded["distortion"] += 1
        else:
            passed.append(id_)

    passed.sort(key=lambda i: (inputs[i].get("exercise", ""), i))
    train, val = [], []
    for n, id_ in enumerate(passed):
        row = {"messages": [
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": inputs[id_]["user"]},
            {"role": "assistant", "content": last_ok[id_]},
        ]}
        is_val = (id_ in val_ids) if val_ids is not None else (n % VAL_EVERY == VAL_EVERY - 1)
        (val if is_val else train).append(row)

    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    for name, rows in (("sft_train.jsonl", train), ("sft_val.jsonl", val)):
        with open(out / name, "w", encoding="utf-8", newline="\n") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")

    return {
        "inputs": len(inputs), "answered": len(has_answer), "pass": len(passed),
        "train": len(train), "val": len(val), "excluded": excluded, "skipped": skipped,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--inputs", required=True, nargs="+")
    ap.add_argument("--val-inputs", default=None, help="따로 둔 검증 몫 입력(그 id가 sft_val로 간다)")
    ap.add_argument("--checked", required=True)
    ap.add_argument("--judge", required=True)
    ap.add_argument("--out", default="C:/llmtrain/data")
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    s = build(a.inputs, a.checked, a.judge, a.out, a.val_inputs)
    print(f"입력 {s['inputs']}개, 답이 있는 입력 {s['answered']}개, 통과 {s['pass']}개 (train {s['train']}, val {s['val']})")
    print("제외 사유:", json.dumps(s["excluded"], ensure_ascii=False))
    for k, v in s["skipped"].items():
        print(f"건너뛴 줄 [{k}]:", json.dumps(v))
    print(f"출력 {a.out}/sft_train.jsonl, sft_val.jsonl")


if __name__ == "__main__":
    main()
