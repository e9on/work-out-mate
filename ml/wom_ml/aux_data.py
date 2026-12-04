"""보조 평가용 정답 없는 데이터(MM-Fit 영상 21개, hasyim 22종 영상)와 참고 평가 사진의 준비(Task 20).

- 운동 대응표: 대응이 분명한 운동만 우리 운동 머리에 넣고, 나머지는 None(흔들림 평가에서 뺀다. 가장 가까운 머리에 억지로 넣지 않음).
- 계획(plan): 어떤 영상(구간)을 추출할지. scripts/extract_pose.py --segments가 읽는다.
- 포즈 JSON -> 반복(Task 3 신호·히스테리시스, 버티기는 hold_segment) -> (64,17,3) 입력 X.
- 영상 모델용 클립: 학습 클립(ml/data/interim/clips)과 섞이지 않게 별도 폴더(clips_aux)에 만든다.
"""
from __future__ import annotations

import json
import re
import zipfile
from pathlib import Path

import numpy as np

from wom_ml import clips
from wom_ml import dataset as ds
from wom_ml import segment as sg
from wom_ml import skeleton as sk
from wom_ml.exercises import EXERCISES
from wom_ml.sources.mendeley import MIN_RANGE_BY_SIGNAL, _seq_from_doc, cut_reps

T = 64

# hasyim 22종 폴더 -> 우리 운동 머리. None = 대응 없음(제외).
# 대응 근거: 같은 동작이 분명한 것만. 변형(로마니안 데드리프트·해머컬 등)은 아래 주석처럼 정했다.
HASYIM_MAP: dict[str, str | None] = {
    "squat": "squat",
    "push-up": "pushup",
    "deadlift": "deadlift",
    "romanian deadlift": None,        # 힙 힌지 변형이지만 무릎 각도 규칙이 다름: 제외(필요하면 deadlift로 바꿀 수 있음)
    "barbell biceps curl": "curl",
    "hammer curl": "curl",            # 팔꿈치 굽힘 동작이 같다(손목 방향만 다름)
    "shoulder press": "shoulderPress",
    "t bar row": "row",
    "tricep Pushdown": "triceps",
    "tricep dips": None,              # 몸 전체가 내려가는 동작: 팔꿈치 신호만으로는 다른 운동
    "plank": "plank",
    "bench press": None,              # bench는 AttentiveSkel 학습 전용 머리(평가 머리 없음)
    "incline bench press": None,
    "decline bench press": None,
    "chest fly machine": None,
    "hip thrust": None,
    "lat pulldown": None,
    "lateral raise": None,
    "leg extension": None,
    "leg raises": None,
    "pull Up": None,
    "russian twist": None,
}

# MM-Fit 운동 이름(wNN_labels.csv 넷째 칸) -> 우리 운동 머리.
MMFIT_MAP: dict[str, str | None] = {
    "squats": "squat",
    "lunges": "lunge",
    "pushups": "pushup",
    "bicep_curls": "curl",
    "dumbbell_shoulder_press": "shoulderPress",
    "dumbbell_rows": "row",
    "tricep_extensions": "triceps",
    "situps": "abs",
    "lateral_raise": None,
    "jumping_jacks": None,
}


def exercise_map() -> dict:
    return {"hasyim": dict(HASYIM_MAP), "mmfit": dict(MMFIT_MAP)}


# ---------------------------------------------------------------- MM-Fit 구간
def mmfit_sets(zip_path: Path) -> list[dict]:
    """mm-fit.zip의 wNN_labels.csv(시작 프레임, 끝 프레임, 반복 수, 운동 이름) -> 세트 목록(영상 순, 파일 순서).
    프레임 번호는 30fps 영상 프레임이다(MM-Fit 공개 설명). 번호가 영상과 맞는지는 소량 추출로 확인한다."""
    out = []
    with zipfile.ZipFile(zip_path) as z:
        names = sorted(n for n in z.namelist() if re.search(r"/w\d+_labels\.csv$", n))
        for n in names:
            w = re.search(r"(w\d+)_labels\.csv$", n).group(1)
            seen: dict[str, int] = {}
            for line in z.read(n).decode("utf8").splitlines():
                p = [c.strip() for c in line.split(",")]
                if len(p) < 4 or not p[0].isdigit():
                    continue
                lab = p[3]
                seen[lab] = seen.get(lab, 0) + 1
                out.append({"video": f"{w}_rgb.mp4", "w": w, "label": lab, "ours": MMFIT_MAP.get(lab),
                            "set": seen[lab], "f0": int(p[0]), "f1": int(p[1]), "n_reps": int(p[2]) if p[2].isdigit() else None})
    return out


def pick_sets(sets: list[dict], per_exercise: int = 1) -> list[dict]:
    """대응 있는 운동만, (영상, 운동)마다 앞의 per_exercise개 세트."""
    cnt: dict[tuple, int] = {}
    out = []
    for s in sets:
        if s["ours"] is None:
            continue
        k = (s["video"], s["ours"])
        if cnt.get(k, 0) < per_exercise:
            cnt[k] = cnt.get(k, 0) + 1
            out.append(s)
    return out


def make_plan(mmfit_zip: Path, mmfit_videos: Path, hasyim_root: Path, per_exercise: int = 1) -> list[dict]:
    """추출할 영상(구간) 목록. 항목: {video(절대 경로), name(출력 JSON 이름), f0, f1(없으면 영상 전체), source, ours, label}."""
    plan = []
    for s in pick_sets(mmfit_sets(mmfit_zip), per_exercise):
        plan.append({"video": str((Path(mmfit_videos) / s["video"]).resolve()), "f0": s["f0"], "f1": s["f1"], "source": "mmfit",
                     "ours": s["ours"], "label": s["label"],
                     "name": f"mmfit__{Path(s['video']).stem}__{s['label']}_s{s['set']}.json"})
    for folder, ours in HASYIM_MAP.items():
        if ours is None:
            continue
        d = Path(hasyim_root) / folder
        for v in sorted(d.glob("*"), key=lambda p: p.name):
            if v.suffix.lower() in (".mp4", ".mov"):
                plan.append({"video": str(v.resolve()), "f0": None, "f1": None, "source": "hasyim", "ours": ours,
                             "label": folder, "name": f"hasyim__{folder}__{v.stem}.json"})
    return plan


# ---------------------------------------------------------------- 포즈 -> 입력
def _to_input(seq: np.ndarray) -> np.ndarray | None:
    r = ds.resample(ds.clip_conf(seq), T)
    if r is None:
        return None
    return ds.fill_empty_frames(ds.crop_scale(r)).astype(np.float32)


def reps_from_doc(doc: dict, ex: str) -> tuple[list[dict], str | None]:
    """포즈 JSON 하나 -> ([{"X", "start", "end"}], 제외 사유|None). 운동 신호로 반복을 자르고, 신호가 없는 버티기(plank)는
    hold_segment 구간 하나를 쓴다."""
    seq = _seq_from_doc(doc)
    sig = EXERCISES[ex].signal
    if sig is None:
        h = sg.hold_segment(seq, float(doc.get("fps", 30.0)) / int(doc.get("stride", 1)))
        if h is None:
            return [], "버티는 구간을 못 찾음"
        segs = [(h[0], h[1] - 1)]
    else:
        segs, why = cut_reps(seq, sig)
        if why:
            return [], why
        segs = [(s, e) for s, e, _ in segs]
    out = []
    for s, e in segs:
        x = _to_input(seq[s:e + 1])
        if x is not None:
            out.append({"X": x, "start": int(s), "end": int(e)})
    return (out, None) if out else ([], "프레임이 너무 짧음")


def load_unlabeled(pose_dir: Path, plan: list[dict]) -> dict:
    """추출된 JSON(pose_dir/<name>)에서 반복을 자른다. 반환: {"X": {운동: (N,64,17,3)}, "meta": {운동: [메타]},
    "excluded": [{file, reason}], "summary": _summary.json 내용}. 추출이 안 된 계획 항목은 summary에서 failed로 센다."""
    pose_dir = Path(pose_dir)
    sp = pose_dir / "_summary.json"
    summary = json.loads(sp.read_text(encoding="utf8")) if sp.is_file() else {}
    xs: dict[str, list] = {}
    metas: dict[str, list] = {}
    excluded = []
    for it in plan:
        f = pose_dir / it["name"]
        if not f.is_file():
            summary.setdefault(it["name"], {"status": "failed", "error": "포즈 JSON 없음"})
            continue
        doc = json.loads(f.read_text(encoding="utf8"))
        reps, why = reps_from_doc(doc, it["ours"])
        if why:
            excluded.append({"file": it["name"], "reason": why})
            continue
        for n, r in enumerate(reps, start=1):
            xs.setdefault(it["ours"], []).append(r["X"])
            metas.setdefault(it["ours"], []).append(
                {"id": f"{Path(it['name']).stem}_r{n}", "name": it["name"], "source": it["source"], "label": it["label"],
                 "start": r["start"], "end": r["end"], "rep": n})
    names = {it["name"] for it in plan}   # 요약 JSON에는 이전 계획 항목도 있을 수 있어 지금 계획만 센다
    summary = {k: v for k, v in summary.items() if k in names}
    return {"X": {ex: np.stack(v) for ex, v in xs.items()}, "meta": metas, "excluded": excluded, "summary": summary}


# ---------------------------------------------------------------- 영상 클립(별도 폴더)
class AuxClips:
    """보조 평가 클립 X: X[idx] -> (B,16,3,224,224) uint8(LazyClips와 같은 축). 클립 파일은 clips_aux 아래 <id>.npy."""

    def __init__(self, ids: list[str], root: Path):
        self.ids, self.root = list(ids), Path(root)

    def __len__(self) -> int:
        return len(self.ids)

    def __getitem__(self, idx):
        idx = np.asarray(idx).reshape(-1)
        a = np.stack([np.load(self.root / f"{self.ids[int(i)]}.npy", allow_pickle=False) for i in idx])
        return np.ascontiguousarray(a.transpose(0, 1, 4, 2, 3))


def build_aux_clips(plan: list[dict], data: dict, pose_dir: Path, out_dir: Path) -> dict:
    """data(load_unlabeled 결과)의 반복마다 16프레임 클립을 out_dir에 만든다(이미 있으면 건너뜀). 영상 하나를 한 번만 읽는다.
    영상 프레임 = frame0 + 포즈 JSON 프레임 번호 x stride. 상자 = 반복 구간 JSON 상자의 합집합 x1.25(없으면 프레임 전체)."""
    by_name = {it["name"]: it for it in plan}
    jobs_by_video: dict[str, list] = {}
    n_exist = 0
    for ex, metas in data["meta"].items():
        for m in metas:
            if (Path(out_dir) / f"{m['id']}.npy").is_file():
                n_exist += 1
                continue
            it = by_name[m["name"]]
            doc = json.loads((Path(pose_dir) / m["name"]).read_text(encoding="utf8"))
            st, f0 = int(doc.get("stride", 1)), int(it["f0"] or 0)
            fr = doc["frames"][m["start"]:m["end"] + 1]
            box = clips.union_box([f.get("box") for f in fr])
            frames = clips.uniform_frames(f0 + m["start"] * st, f0 + m["end"] * st)
            jobs_by_video.setdefault(it["video"], []).append(
                clips.ClipJob("aux", m["id"], Path(it["video"]), frames, box, "json_box" if box else "full_frame"))
    n_new, n_fail = 0, 0
    for v, jobs in jobs_by_video.items():
        for jid, (arr, err, _pad) in clips.render_video(Path(v), jobs).items():
            if arr is None:
                n_fail += 1
                continue
            clips._atomic_save(Path(out_dir) / f"{jid}.npy", arr)
            n_new += 1
    return {"existing": n_exist, "built": n_new, "failed": n_fail}


def video_inputs(data: dict, clip_dir: Path) -> dict[str, AuxClips]:
    """클립 파일이 있는 반복만으로 {운동: AuxClips}."""
    out = {}
    for ex, metas in data["meta"].items():
        ids = [m["id"] for m in metas if (Path(clip_dir) / f"{m['id']}.npy").is_file()]
        if ids:
            out[ex] = AuxClips(ids, clip_dir)
    return out


# ---------------------------------------------------------------- 참고 평가(사진)
def photo_sequence(k, s) -> np.ndarray | None:
    """사진 한 장의 Halpe26 점 k (26,2), 신뢰도 s (26,) -> 한 프레임을 64번 반복한 (64,17,3). 사람이 없으면(None) None."""
    if k is None or s is None:
        return None
    seq = sk.from_halpe26(np.asarray(k, dtype=np.float64)[None], np.asarray(s, dtype=np.float64)[None])
    x = ds.crop_scale(np.repeat(seq, T, axis=0))
    if not (x[..., 2] > 0).any():
        return None
    return x.astype(np.float32)


REFERENCE_SETS = {
    # 이름: (루트 아래 상대 경로, 폴더 -> anyError 라벨(1=나쁨))
    "kodaliyash": ("kodaliyashchowdary__posture-correction/train_test_val/train_test_val",
                   {"good": 0, "bad": 1}),     # {train,val,test}/{good,bad}, 바벨 스쿼트
    "jeremydeane": ("jeremydeane__ru-ai-team-3-squat-frames/Team 3 Squat Frames", {"CORRECT": 0, "INCORRECT": 1}),
    "ramesh": ("rameshkenchappanavar__real-time-gym-posture-detection/gym dataset",
               {"Good": 0, "Bad Back": 1, "Bad Heel": 1}),   # {train,val}/{...}, 스쿼트 옆모습
}


def reference_images(kaggle_root: Path, name: str, per_class: int = 300, seed: int = 0) -> list[dict]:
    """참고 사진 목록 [{rel(kaggle_root 기준), label(0|1), cls}]. 클래스 폴더마다 시드 고정으로 per_class장(분할 폴더는 합침)."""
    rel_root, mp = REFERENCE_SETS[name]
    root = Path(kaggle_root) / rel_root
    rng = np.random.default_rng(seed)
    out = []
    for cls, y in mp.items():
        files = sorted(p for p in root.rglob("*.jpg") if p.parent.name == cls)
        if len(files) > per_class:
            files = [files[i] for i in sorted(rng.choice(len(files), per_class, replace=False))]
        out += [{"rel": p.relative_to(kaggle_root).as_posix(), "label": y, "cls": cls, "dataset": name} for p in files]
    return out
