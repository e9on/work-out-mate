"""2차 실험의 규칙 판정 기준선(run_all v2 rules 단계): 새 test 분할에 앱 규칙(core judgeSquat)을 돌린다.

분할별 입력(run_rules.ts 입력 형식 {sets:[{file, kind, frames, reps}]})
- test_own: 1차와 같다(own.raw_sets, mediapipe·halpe).
- test_own2: 오늘 폰 녹화(MediaPipe lite) → mediapipe 경로. 반복 경계는 own2.load_own2와 같다(own._lite_load, 마지막 반복 제외).
- test_mendeley: RTMPose Halpe26 원 키포인트(ml/data/interim/mendeley_pose/*.json)를 그대로 halpe 경로로.
  반복 구간·번호는 Mendeley 로더가 정한 것(meta start·end·bottom = 포즈 JSON 프레임 번호)과 같다. 영상 하나 = 세트 하나.
- test_rehab(스쿼트만, 규칙은 스쿼트 규칙): 모캡을 투영한 2D(26점, Halpe와 다른 골격)의 엉덩이·무릎·발목만
  Halpe 자리(11~16)에 옮긴다(점수 1, NaN이면 0). 발 점(엄지발가락·뒤꿈치)은 없으므로 점수 0 → 뒤꿈치는 판정하지 않는다
  (규칙 출력에도 뒤꿈치 칸은 없다). 시각은 30fps 프레임 번호 × 1000/30 ms. (영상, 카메라) 하나 = 세트 하나.

지표(split_metrics): 규칙 anyError = kneeIn 또는 shallow 지적(설계 7.1절, 판정 못 한 반복은 지적 안 함).
종류 칸(kneeIn·shallow)을 아는 분할(test_own·test_own2)은 그 칸 F1·앱 방식도. 규칙은 점수가 없어 AUC는 None.
결과 파일에는 집계만 쓴다(좌표는 input.json에만, git 밖).
"""
from __future__ import annotations

import io
import json
import zipfile
from collections.abc import Callable
from pathlib import Path

import numpy as np

from wom_ml import metrics as mt
from wom_ml.sources import ANY, HEAD_LABELS

RULE_COLUMNS = ["kneeIn", "shallow"]
REHAB_FPS = 30.0
# REHAB24-6 26점 → Halpe 자리: 왼/오른 엉덩이 16/21 → 11/12, 무릎 17/22 → 13/14, 발목 18/23 → 15/16
REHAB_TO_HALPE = ((16, 11), (21, 12), (17, 13), (22, 14), (18, 15), (23, 16))
SPLITS = ("test_own", "test_own2", "test_mendeley", "test_rehab")


# ---------------------------------------------------------------- 입력 만들기
def own_inputs(private_dir: Path) -> tuple[list[dict], list[tuple[tuple, dict]]]:
    """test_own(1차와 같은 44회) → (세트, [((파일, 번호), 라벨)])."""
    from wom_ml.sources import own

    reps = own.load_own(private_dir)
    return own.raw_sets(private_dir), [((r.meta["file"], r.meta["index"]), r.labels) for r in reps]


def own2_inputs(private_dir: Path) -> tuple[list[dict], list[tuple[tuple, dict]]]:
    """test_own2 → (세트, 라벨). 반복 경계·번호는 own2.load_own2와 같다(마지막 반복 제외)."""
    from wom_ml.sources import own, own2

    private_dir = Path(private_dir)
    sets = []
    for name in own2.FILES:
        frames, px, vis, knee, segs = own._lite_load(private_dir / name, own2.EXPECTED)
        sets.append(own.lite_raw_set(name, frames, px, vis, knee, segs[:-1]))
    reps = own2.load_own2(private_dir)
    return sets, [((r.meta["file"], r.meta["index"]), r.labels) for r in reps]


def mendeley_sets(reps, pose_dir: Path) -> list[dict]:
    """Mendeley Rep(meta file·rep·start·end·bottom) → 영상별 halpe 세트. 프레임은 포즈 JSON 그대로(26점, 점수 s)."""
    by: dict[str, list] = {}
    for r in reps:
        by.setdefault(r.meta["file"], []).append(r)
    out = []
    for name in sorted(by):
        doc = json.loads((Path(pose_dir) / (Path(name).stem + ".json")).read_text(encoding="utf8"))
        frames = doc["frames"]
        fr = [{"t": float(f["t"]), "kps": None if f["k"] is None or f["s"] is None else
               [[float(p[0]), float(p[1]), float(c)] for p, c in zip(f["k"], f["s"])]} for f in frames]
        reps_out = [{"index": int(r.meta["rep"]), "startT": fr[r.meta["start"]]["t"],
                     "bottomT": fr[r.meta["bottom"]]["t"], "endT": fr[r.meta["end"]]["t"]}
                    for r in sorted(by[name], key=lambda x: x.meta["rep"])]
        out.append({"file": name, "kind": "halpe", "frames": fr, "reps": reps_out})
    return out


def rehab_set_name(meta: dict) -> str:
    return f"{meta['video_id']}-{meta['cam']}"


def rehab_sets(reps, load: Callable[[int, str, str], np.ndarray]) -> list[dict]:
    """REHAB Rep(스쿼트) → (영상, 카메라)별 halpe 세트. load(운동 번호, video_id, cam) → (F,26,2) 30fps 배열."""
    by: dict[str, list] = {}
    for r in reps:
        if r.exercise != "squat":
            raise ValueError("규칙 기준선은 스쿼트만")
        by.setdefault(rehab_set_name(r.meta), []).append(r)
    out = []
    for name in sorted(by):
        m0 = by[name][0].meta
        arr = np.asarray(load(6, m0["video_id"], m0["cam"]), dtype=np.float64)
        fr = []
        for i in range(len(arr)):
            kps = [[0.0, 0.0, 0.0] for _ in range(26)]
            for src, dst in REHAB_TO_HALPE:
                x, y = arr[i, src]
                if np.isfinite(x) and np.isfinite(y):
                    kps[dst] = [float(x), float(y), 1.0]
            fr.append({"t": i * 1000.0 / REHAB_FPS, "kps": kps})
        reps_out = [{"index": int(r.meta["rep"]), "startT": r.meta["start"] * 1000.0 / REHAB_FPS,
                     "bottomT": r.meta["bottom"] * 1000.0 / REHAB_FPS, "endT": r.meta["end"] * 1000.0 / REHAB_FPS}
                    for r in sorted(by[name], key=lambda x: x.meta["rep"])]
        out.append({"file": name, "kind": "halpe", "frames": fr, "reps": reps_out})
    return out


def rehab_loader(zf: zipfile.ZipFile) -> Callable[[int, str, str], np.ndarray]:
    def load(ex: int, vid: str, cam: str) -> np.ndarray:
        return np.load(io.BytesIO(zf.read(f"Ex{ex}/{vid}-{cam}-30fps.npy")), allow_pickle=False)
    return load


# ---------------------------------------------------------------- 지표
def split_metrics(labels: list[dict], outputs: list[dict]) -> dict:
    """반복별 정답 라벨(스쿼트 HEAD_LABELS dict)과 규칙 출력({kneeIn, shallow, skipped}) → 집계."""
    if len(labels) != len(outputs):
        raise ValueError("라벨과 규칙 출력 개수가 다름")
    yt = np.array([[lab[c] for c in RULE_COLUMNS] for lab in labels], dtype=np.int8).reshape(-1, 2)
    yp = np.array([[int(o[c]) for c in RULE_COLUMNS] for o in outputs], dtype=np.int8).reshape(-1, 2)
    y_any = np.array([lab[ANY] for lab in labels], dtype=np.int8)
    p_any = yp.max(axis=1) if len(yp) else np.zeros(0, np.int8)
    known = (yt >= 0).any()
    return {"n": len(labels),
            "per_error": mt.per_error(yt, yp, RULE_COLUMNS) if known else None,
            "app_style_rule_columns": mt.app_style(yt, yp, RULE_COLUMNS) if known else None,
            "any_error": mt.any_error(y_any, None, p_any),
            "skipped": {k: sum(1 for o in outputs if o.get("skipped") == k) for k in ("noPerson", "oneLeg")},
            "columns_with_rules": RULE_COLUMNS,
            "columns_without_rules": [c for c in HEAD_LABELS["squat"] if c not in RULE_COLUMNS and c != ANY]}


def collect(inputs: dict[str, tuple[list[dict], list[tuple[tuple, dict]]]], output: dict) -> dict:
    """분할별 (세트, 라벨) + 합친 run_rules 출력(파일 이름 앞에 '분할|') → {분할: split_metrics}. 반복 집합이 다르면 ValueError."""
    pred = {}
    for s in output["sets"]:
        split, f = s["file"].split("|", 1)
        for r in s["reps"]:
            pred[(split, f, r["index"])] = r
    res = {}
    for split, (_, items) in inputs.items():
        keys = [(split, *k) for k, _ in items]
        if len(set(keys)) != len(keys) or not set(keys) <= set(pred):
            raise ValueError(f"{split}: 규칙 출력의 반복 집합이 정답 반복과 다름")
        res[split] = split_metrics([lab for _, lab in items], [pred[k] for k in keys])
    n_out = sum(len(s["reps"]) for s in output["sets"])
    if n_out != sum(len(items) for _, items in inputs.values()):
        raise ValueError("규칙 출력에 정답이 없는 반복이 있음")
    return res


def combined_input(inputs: dict) -> dict:
    return {"sets": [{**s, "file": f"{split}|{s['file']}"} for split, (sets, _) in inputs.items() for s in sets]}
