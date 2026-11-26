"""MyDeadlift(인도네시아어 폴더, 데드리프트 영상) → 반복 1회 단위 Rep.

입력
- `raw_dir/<폴더>/<접두어>_Sxx_Rnn.mp4`: 폴더 이름이 라벨이다. `.bad_hash` 등 mp4가 아닌 파일은 무시한다.
    Gerakan Benar(올바른 동작) → 정상, Lutut Lebih Jari Kaki(무릎이 발끝보다 앞) → kneeForward,
    Punggung Bungkuk(등 굽음) → roundBack.
- `pose_dir/<폴더>__<영상이름>.json`: scripts/extract_pose.py가 만든 RTMPose Halpe26 2D(영상이름은 확장자 없이).

한 영상이 반복 1회 클립이다(바닥에서 시작해 일어섰다 다시 내려놓음). 히스테리시스로 자르면 바닥 구간(무릎·등 오류가
드러나는 곳)이 잘리므로 자르지 않고, hip_angle 신호가 유효한 첫~마지막 프레임을 반복 1회로 쓴다(meta segmented=False).
참고로 굽힌 채 시작·끝나는 클립이라 hip_angle을 뒤집어 건 히스테리시스 반복 수를 meta["n_hyst_reps"]에 남긴다
(2 이상이면 반복이 섞인 클립일 수 있다). 유효 프레임이 2개 미만이면 제외한다.

subject: 파일 이름의 `_Sxx_` → "dl_Sxx"(7명). 세 폴더의 같은 Sxx는 같은 사람으로 본다.
meta: file, folder, rep(=1), start, end(유효 구간, 끝 포함), segmented=False, n_hyst_reps.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import numpy as np

from wom_ml import segment as sg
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
            ok = np.flatnonzero(np.isfinite(sg.signal_of("hip_angle", seq)))
            if len(ok) < 2:
                excluded.append({"file": v.name, "folder": folder, "reason": "hip_angle 신호를 못 구함(관절 미검출)"})
                continue
            st, en = int(ok[0]), int(ok[-1])
            n_hyst = len(cut_reps(seq, "hip_angle", sign=-1)[0])   # 참고 값
            reps.append(Rep(source="mydeadlift", exercise="deadlift", subject=parse_subject(v.name),
                            seq=seq[st:en + 1], labels=make_labels("deadlift", *on),
                            meta={"file": v.name, "folder": folder, "rep": 1, "start": st, "end": en,
                                  "segmented": False, "n_hyst_reps": n_hyst}))
    return reps, excluded


def summarize(reps: list[Rep], excluded: list[dict]) -> dict:
    """폴더별 영상·반복·제외 수와 subject 수(JSON으로 쓸 dict)."""
    out: dict = {"n_reps": {}, "n_videos": {}, "n_excluded": {}, "excluded": excluded}
    for folder in FOLDER_LABELS:
        rs = [r for r in reps if r.meta["folder"] == folder]
        out["n_reps"][folder] = len(rs)
        out["n_videos"][folder] = len({r.meta["file"] for r in rs})
        out["n_excluded"][folder] = sum(1 for e in excluded if e["folder"] == folder)
    hist: dict[str, int] = {}
    for r in reps:
        k = str(r.meta["n_hyst_reps"])
        hist[k] = hist.get(k, 0) + 1
    out["n_hyst_reps_hist"] = hist
    out["n_subjects"] = len({r.subject for r in reps})
    out["subjects"] = sorted({r.subject for r in reps})
    return out
