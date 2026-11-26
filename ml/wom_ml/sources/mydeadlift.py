"""MyDeadlift(인도네시아어 폴더, 데드리프트 영상) → 반복 1회 단위 Rep.

입력
- `raw_dir/<폴더>/<접두어>_Sxx_Rnn.mp4`: 폴더 이름이 라벨이다. `.bad_hash` 등 mp4가 아닌 파일은 무시한다.
    Gerakan Benar(올바른 동작) → 정상, Lutut Lebih Jari Kaki(무릎이 발끝보다 앞) → kneeForward,
    Punggung Bungkuk(등 굽음) → roundBack.
- `pose_dir/<폴더>__<영상이름>.json`: scripts/extract_pose.py가 만든 RTMPose Halpe26 2D(영상이름은 확장자 없이).

한 영상이 보통 반복 1회다(바닥에서 시작해 일어섰다 다시 내려놓음). 클립이 굽힌 자세에서 시작하고 끝나서
hip_angle(굽힐수록 큼)을 뒤집어 히스테리시스를 건다. 그러면 서는 쪽이 신호의 큰 쪽(extreme)이 된다.
자른 구간은 일어서는 동작 중심이라 바닥 자세 앞뒤 일부는 잘린다(클립의 약 40~75%).

subject: 파일 이름의 `_Sxx_` → "dl_Sxx"(7명). 세 폴더의 같은 Sxx는 같은 사람으로 본다.
meta: file, folder, view 없음(단일 시점), rep, start, end, extreme.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

from wom_ml.sources import Rep, make_labels
from wom_ml.sources.mendeley import _seq_from_doc, cut_reps

FOLDER_LABELS = {
    "Gerakan Benar": (),
    "Lutut Lebih Jari Kaki": ("kneeForward",),
    "Punggung Bungkuk": ("roundBack",),
}
_SUBJECT = re.compile(r"_(S\d+)_")


def parse_subject(name: str) -> str:
    """GB_S01_R01.mp4 → "dl_S01"."""
    m = _SUBJECT.search(name)
    if not m:
        raise ValueError(f"예상 밖 MyDeadlift 파일 이름(_Sxx_ 없음): {name}")
    return f"dl_{m.group(1)}"


def load_mydeadlift(pose_dir: Path, raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """(Rep 목록, 제외 영상 목록[{file, folder, reason}]). 영상은 폴더·이름순."""
    pose_dir, raw_dir = Path(pose_dir), Path(raw_dir)
    reps: list[Rep] = []
    excluded: list[dict] = []
    for folder, on in FOLDER_LABELS.items():
        for v in sorted((raw_dir / folder).glob("*.mp4"), key=lambda p: p.name):
            pf = pose_dir / f"{folder}__{v.stem}.json"
            if not pf.exists():
                excluded.append({"file": v.name, "folder": folder, "reason": "포즈 JSON 없음(추출 안 됨 또는 실패)"})
                continue
            seq = _seq_from_doc(json.loads(pf.read_text(encoding="utf8")))
            segs, why = cut_reps(seq, "hip_angle", sign=-1)
            if why:
                excluded.append({"file": v.name, "folder": folder, "reason": why})
                continue
            subject = parse_subject(v.name)
            for n, (s, e, x) in enumerate(segs, start=1):
                reps.append(Rep(source="mydeadlift", exercise="deadlift", subject=subject, seq=seq[s:e + 1],
                                labels=make_labels("deadlift", *on),
                                meta={"file": v.name, "folder": folder, "rep": n,
                                      "start": int(s), "end": int(e), "extreme": int(x)}))
    return reps, excluded


def summarize(reps: list[Rep], excluded: list[dict]) -> dict:
    """폴더별 영상·반복·제외 수와 subject 수(JSON으로 쓸 dict)."""
    out: dict = {"n_reps": {}, "n_videos": {}, "n_excluded": {}, "excluded": excluded}
    for folder in FOLDER_LABELS:
        rs = [r for r in reps if r.meta["folder"] == folder]
        out["n_reps"][folder] = len(rs)
        out["n_videos"][folder] = len({r.meta["file"] for r in rs})
        out["n_excluded"][folder] = sum(1 for e in excluded if e["folder"] == folder)
    out["n_subjects"] = len({r.subject for r in reps})
    out["subjects"] = sorted({r.subject for r in reps})
    return out
