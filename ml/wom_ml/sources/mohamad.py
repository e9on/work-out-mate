"""Kaggle mohamadashrafsalama 푸시업 영상 → 반복 1회 단위 Rep.

입력
- `raw_dir/<Correct sequence|Wrong sequence>/*.mp4`: 폴더 이름이 라벨이다(Correct → 0, Wrong → 1). `labels/`(npy)는 쓰지 않는다.
- `pose_dir/<폴더>__<영상이름>.json`: scripts/extract_pose.py가 만든 RTMPose Halpe26 2D.

영상 대부분이 반복 1회이고 드물게 2회다. shoulder_height(내려갈수록 큼) 히스테리시스로 자른다.
사람 정보가 없다: subject는 "vid:<파일 이름>"이라 영상마다 다른 사람으로 센다(같은 사람이 여러 영상에 있어도
모른다). 그래서 meta["no_person"] = True로 표시해 사람 단위 분할·통계에서 구분한다.
라벨은 영상 단위 binary_labels("pushup", bad)(종류 칸 -1, anyError만 값).
meta: file, quality(correct|wrong), rep, start, end, extreme, no_person.
"""
from __future__ import annotations

import json
from pathlib import Path

from wom_ml.sources import Rep, binary_labels
from wom_ml.sources.mendeley import _seq_from_doc, cut_reps

FOLDERS = {"Correct sequence": ("correct", 0), "Wrong sequence": ("wrong", 1)}


def load_mohamad(pose_dir: Path, raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """(Rep 목록, 제외 영상 목록[{file, folder, reason}]). 영상은 폴더·이름순."""
    pose_dir, raw_dir = Path(pose_dir), Path(raw_dir)
    reps: list[Rep] = []
    excluded: list[dict] = []
    for folder, (quality, bad) in FOLDERS.items():
        for v in sorted((raw_dir / folder).glob("*.mp4"), key=lambda p: p.name):
            pf = pose_dir / f"{folder}__{v.stem}.json"
            if not pf.exists():
                excluded.append({"file": v.name, "folder": folder, "reason": "포즈 JSON 없음(추출 안 됨 또는 실패)"})
                continue
            seq = _seq_from_doc(json.loads(pf.read_text(encoding="utf8")))
            segs, why = cut_reps(seq, "shoulder_height")
            if why:
                excluded.append({"file": v.name, "folder": folder, "reason": why})
                continue
            for n, (s, e, x) in enumerate(segs, start=1):
                reps.append(Rep(source="mohamad", exercise="pushup", subject=f"vid:{v.name}", seq=seq[s:e + 1],
                                labels=binary_labels("pushup", bad),
                                meta={"file": v.name, "quality": quality, "rep": n, "start": int(s), "end": int(e),
                                      "extreme": int(x), "no_person": True}))
    return reps, excluded


def summarize(reps: list[Rep], excluded: list[dict]) -> dict:
    """품질별 영상·반복·제외 수와 영상(=subject) 수(JSON으로 쓸 dict)."""
    out: dict = {"n_reps": {}, "n_videos": {}, "n_excluded": {}, "excluded": excluded}
    for quality, folder in (("correct", "Correct sequence"), ("wrong", "Wrong sequence")):
        rs = [r for r in reps if r.meta["quality"] == quality]
        out["n_reps"][quality] = len(rs)
        out["n_videos"][quality] = len({r.meta["file"] for r in rs})
        out["n_excluded"][quality] = sum(1 for e in excluded if e["folder"] == folder)
    out["n_excluded"]["total"] = len(excluded)
    out["n_subjects"] = len({r.subject for r in reps})
    out["reps_per_video_hist"] = {}
    per: dict[str, int] = {}
    for r in reps:
        per[r.meta["file"]] = per.get(r.meta["file"], 0) + 1
    for n in per.values():
        out["reps_per_video_hist"][str(n)] = out["reps_per_video_hist"].get(str(n), 0) + 1
    return out
