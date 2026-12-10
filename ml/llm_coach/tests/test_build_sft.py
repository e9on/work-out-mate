"""build_sft: 통과분만 학습 데이터로, 깨진 줄은 사유별로 세고, val 5%."""
import json
from pathlib import Path

import build_sft
from prompt import SYSTEM


def write(p: Path, lines):
    p.write_text("\n".join(l if isinstance(l, str) else json.dumps(l, ensure_ascii=False) for l in lines) + "\n", encoding="utf-8")


def make(tmp: Path, n=40, exercises=("squat", "pushup")):
    inputs, checked, judge = [], [], []
    for i in range(n):
        id_ = f"t-{i:04d}"
        inputs.append({"id": id_, "exercise": exercises[i % len(exercises)], "kind": "k", "user": f"입력 {i}"})
        checked.append({"id": id_, "ok": True, "reasons": [], "text": f"답 {i}"})
        judge.append({"id": id_, "distortion": False, "reason": "일치"})
    return inputs, checked, judge


def run(tmp, inputs, checked, judge):
    write(tmp / "in.jsonl", inputs)
    write(tmp / "chk.jsonl", checked)
    write(tmp / "jdg.jsonl", judge)
    return build_sft.build(tmp / "in.jsonl", tmp / "chk.jsonl", tmp / "jdg.jsonl", tmp / "out")


def read(p):
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l]


def test_system_is_system_prompt_file():
    assert build_sft.SYSTEM == (Path(build_sft.__file__).parent / "system_prompt.txt").read_text(encoding="utf-8").rstrip() == SYSTEM


def test_val_is_5_percent_and_mixed(tmp_path):
    inputs, checked, judge = make(tmp_path, n=100)
    stats = run(tmp_path, inputs, checked, judge)
    train, val = read(tmp_path / "out" / "sft_train.jsonl"), read(tmp_path / "out" / "sft_val.jsonl")
    assert (len(train), len(val)) == (95, 5)
    assert stats["pass"] == 100
    m = train[0]["messages"]
    assert [x["role"] for x in m] == ["system", "user", "assistant"] and m[0]["content"] == SYSTEM
    # 두 운동이 val에 같이 있다
    users = {x["messages"][1]["content"] for x in val}
    assert len({int(u.split()[1]) % 2 for u in users}) == 2


def test_skips_and_reasons_counted(tmp_path):
    inputs, checked, judge = make(tmp_path, n=10)
    checked[0]["ok"] = False  # 검사 실패
    judge[1]["distortion"] = True  # 왜곡
    del judge[4], judge[2]  # 판정 없음
    checked += ["", "{잘린", json.dumps({"id": "없는id", "ok": True, "text": "x"}), json.dumps({"id": "t-0003"})]
    judge += ["{잘린", json.dumps({"id": "t-0004", "distortion": "false"})]  # 문자열 "false"는 통과 아님
    stats = run(tmp_path, inputs, checked, judge)
    assert stats["pass"] == 6
    assert stats["excluded"] == {"check_fail": 1, "distortion": 1, "no_judge": 2}
    assert stats["skipped"]["checked"] == {"blank": 1, "bad_json": 1, "bad_shape": 1, "unknown_id": 1}
    assert stats["skipped"]["judge"]["bad_json"] == 1 and stats["skipped"]["judge"]["bad_shape"] == 1
    out = read(tmp_path / "out" / "sft_train.jsonl") + read(tmp_path / "out" / "sft_val.jsonl")
    assert len(out) == 6


def test_regenerated_keeps_last_passing_only(tmp_path):
    inputs, checked, judge = make(tmp_path, n=1)
    checked = [
        {"id": "t-0000", "ok": True, "reasons": [], "text": "첫 답"},
        {"id": "t-0000", "ok": True, "reasons": [], "text": "둘째 답"},
        {"id": "t-0000", "ok": False, "reasons": ["length"], "text": "실패한 마지막"},
    ]
    stats = run(tmp_path, inputs, checked, judge)
    rows = read(tmp_path / "out" / "sft_train.jsonl") + read(tmp_path / "out" / "sft_val.jsonl")
    assert [r["messages"][2]["content"] for r in rows] == ["둘째 답"]
    assert stats["pass"] == 1
