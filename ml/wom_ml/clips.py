"""영상 클립 캐시(모델 선정 영상 후보용). 반복(Rep) 하나 → (16, 224, 224, 3) uint8 RGB `.npy`.

위치: `ml/data/interim/clips/<source>/<id>.npy` (git 밖, D 드라이브 연결). 영상은 받은 데이터라 이 모듈은 읽기만 한다.

영상 입력 계약(전역 제약): 사람 상자 1.25배 자르기, 반복당 16프레임 균등 추출.
- 프레임: 반복 구간 [f0, f1](영상 프레임 번호, 끝 포함)을 np.linspace로 16개 균등 추출(반올림).
  JSON 기반 소스(mendeley·mydeadlift·mohamad)는 포즈 JSON 프레임 번호 i가 영상 프레임 i*stride이다.
- 상자: 반복 구간 전체의 상자를 합집합(min x0, min y0, max x1, max y1)해 중심 기준 1.25배로 넓힌다. 그 뒤
  - 정사각형으로 맞춰(긴 변 기준, 사람 비율을 안 찌그러뜨리려고) 이미지 안으로 밀어 넣고, 벗어나는 부분은 0(검정)으로 채워
  - 224×224로 줄인다(INTER_AREA). 색은 RGB.
- 상자를 구하는 방식(box_method, 클립마다 `_index.json`에 기록):
  1. json_box: 포즈 JSON 프레임의 `box`(그 프레임 포즈 추정에 쓴 사람 상자)의 합집합.
     기존 Mendeley 스쿼트 JSON(`interim/mendeley_pose`)에는 box가 없어, 같은 영상의 새 추출 JSON에 box가 있으면 그것을 쓴다
     (프레임 번호는 영상 프레임 번호로 바꿔 대응).
  2. joint_minmax: box가 없으면 그 반복 2D 관절(conf > 0.3)의 최소·최대 상자(REHAB과 own·own2는 처음부터 이 방식).
  3. full_frame: 관절도 없으면(예: 사람이 안 잡힌 영상) 프레임 전체.
- 영상이 반복 끝보다 짧으면 마지막으로 읽은 프레임으로 채우고 padded로 센다.

소스별 영상: mendeley(raw/<폴더>/<품질>/<시점>/<file>), mydeadlift·mohamad(raw/<폴더>/<file>),
rehab(videos.zip의 Ex*/<video_id>-Camera17-30fps.mp4, Camera18은 -transposed. 30fps라 start·end가 곧 프레임 번호),
own·own2(PRIVATE 폴더의 <json 이름>.mp4, JSON 프레임 번호 = 영상 프레임 번호). own은 영상 파일이 없으면 has_video가 False다.
"""
from __future__ import annotations

import dataclasses
import json
import math
import os
import re
import tempfile
import zipfile
from pathlib import Path

import numpy as np

from wom_ml import paths as _paths

CLIP_FRAMES = 16
CLIP_SIZE = 224
BOX_SCALE = 1.25
JOINT_THR = 0.3
VIDEO_SOURCES = ("mendeley", "mydeadlift", "mohamad", "rehab", "own", "own2")


# ---------------------------------------------------------------- 경로 묶음
@dataclasses.dataclass
class ClipPaths:
    """영상·포즈·캐시 위치. 기본값은 wom_ml.paths(호출 시점 값). 테스트는 tmp로 바꿔 만든다."""
    clips_root: Path
    mendeley_raw: Path
    mendeley_pose_dirs: list[Path]
    mydeadlift_raw: Path
    mydeadlift_pose: Path
    mohamad_raw: Path
    mohamad_pose: Path
    rehab_raw: Path
    own_dir: Path
    own2_dir: Path

    @classmethod
    def default(cls) -> "ClipPaths":
        p = _paths
        return cls(clips_root=p.DATA_INTERIM / "clips", mendeley_raw=p.MENDELEY_RAW,
                   mendeley_pose_dirs=[p.MENDELEY_POSE_MV7, p.MENDELEY_POSE],
                   mydeadlift_raw=p.MYDEADLIFT_RAW, mydeadlift_pose=p.MYDEADLIFT_POSE,
                   mohamad_raw=p.MOHAMAD_RAW, mohamad_pose=p.MOHAMAD_POSE, rehab_raw=p.REHAB_RAW,
                   own_dir=p.PRIVATE_OWN, own2_dir=p.PRIVATE_DEPTH3D)


# ---------------------------------------------------------------- id·경로
def safe_name(s: str) -> str:
    """경로에 안전한 문자(영문·숫자·._-)만 남긴다. 나머지 연속 문자는 _ 하나로."""
    return re.sub(r"[^A-Za-z0-9._-]+", "_", str(s)).strip("_")


def rep_meta(rep) -> dict:
    """Rep → clip_path·has_video에 넣는 meta. Rep.meta에 source·exercise·subject를 더한다(build_arrays의 meta와 같은 키)."""
    return {**rep.meta, "source": rep.source, "exercise": rep.exercise, "subject": rep.subject}


def rep_id(meta: dict) -> str:
    """반복을 유일하게 식별하는 경로 안전 문자열. 소스·(운동·폴더·품질)·파일·반복 번호·(카메라)."""
    src = meta["source"]
    if src == "mendeley":
        parts = [meta["exercise"], Path(meta["file"]).stem, f"r{int(meta['rep']):03d}"]
    elif src == "mydeadlift":
        parts = [meta["folder"], Path(meta["file"]).stem, f"r{int(meta['rep']):03d}"]
    elif src == "mohamad":
        parts = [meta["quality"], Path(meta["file"]).stem, f"r{int(meta['rep']):03d}"]
    elif src == "rehab":
        parts = [meta["exercise"], meta["video_id"], meta["cam"], f"r{int(meta['rep']):03d}"]
    elif src in ("own", "own2"):
        parts = [Path(meta["file"]).stem, f"r{int(meta['index']):03d}"]
    else:
        raise ValueError(f"영상 클립이 없는 소스: {src}")
    return "__".join(safe_name(p) for p in parts)


def clip_path(meta: dict, root: Path | None = None) -> Path:
    """`<root>/<source>/<id>.npy`. root 기본은 ml/data/interim/clips."""
    root = Path(_paths.DATA_INTERIM / "clips" if root is None else root)
    return root / meta["source"] / f"{rep_id(meta)}.npy"


# ---------------------------------------------------------------- 순수 함수(프레임·상자·자르기)
def uniform_frames(f0: int, f1: int, n: int = CLIP_FRAMES) -> list[int]:
    """[f0, f1](끝 포함)에서 n개 균등 추출(반올림). 짧은 구간은 같은 프레임이 반복된다."""
    return [int(x) for x in np.round(np.linspace(int(f0), int(f1), n)).astype(int)]


def union_box(boxes, scale: float = BOX_SCALE) -> list[float] | None:
    """상자들(None 무시)의 합집합을 중심 기준으로 scale배. 상자가 하나도 없으면 None."""
    bs = [b for b in boxes if b is not None]
    if not bs:
        return None
    a = np.asarray(bs, dtype=np.float64)
    x0, y0, x1, y1 = a[:, 0].min(), a[:, 1].min(), a[:, 2].max(), a[:, 3].max()
    cx, cy, hw, hh = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 * scale, (y1 - y0) / 2 * scale
    return [float(cx - hw), float(cy - hh), float(cx + hw), float(cy + hh)]


def joint_box(seq: np.ndarray, thr: float = JOINT_THR) -> list[float] | None:
    """(F,17,3) [x,y,conf]에서 conf > thr인 점의 2D 최소·최대 상자 [x0,y0,x1,y1]. 점이 없으면 None."""
    s = np.asarray(seq, dtype=np.float64)
    ok = (s[..., 2] > thr) & np.isfinite(s[..., 0]) & np.isfinite(s[..., 1])
    if not ok.any():
        return None
    x, y = s[..., 0][ok], s[..., 1][ok]
    return [float(x.min()), float(y.min()), float(x.max()), float(y.max())]


def crop_resize(frame: np.ndarray, box, size: int = CLIP_SIZE, square: bool = True) -> np.ndarray:
    """BGR 프레임 → box 영역을 잘라 size×size RGB uint8. box=None이면 프레임 전체.

    square면 긴 변 기준 정사각형(중심 유지)으로 넓히고, 이미지 안에 들어가게 밀어 넣는다. 그래도 벗어나면 0으로 채운다.
    """
    import cv2
    h, w = frame.shape[:2]
    x0, y0, x1, y1 = (0.0, 0.0, float(w), float(h)) if box is None else [float(v) for v in box]
    if square:
        side = max(x1 - x0, y1 - y0, 1.0)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        x0, x1, y0, y1 = cx - side / 2, cx + side / 2, cy - side / 2, cy + side / 2
        if side <= w:   # 이미지 안에 들어가는 축은 밀어 넣는다(못 들어가면 0으로 채움)
            sh = -x0 if x0 < 0 else (w - x1 if x1 > w else 0.0)
            x0, x1 = x0 + sh, x1 + sh
        if side <= h:
            sv = -y0 if y0 < 0 else (h - y1 if y1 > h else 0.0)
            y0, y1 = y0 + sv, y1 + sv
    ix0, iy0 = int(math.floor(x0 + 0.5)), int(math.floor(y0 + 0.5))
    ix1, iy1 = max(int(math.floor(x1 + 0.5)), ix0 + 1), max(int(math.floor(y1 + 0.5)), iy0 + 1)
    canvas = np.zeros((iy1 - iy0, ix1 - ix0, 3), dtype=np.uint8)
    sx0, sy0, sx1, sy1 = max(ix0, 0), max(iy0, 0), min(ix1, w), min(iy1, h)
    if sx1 > sx0 and sy1 > sy0:
        canvas[sy0 - iy0:sy1 - iy0, sx0 - ix0:sx1 - ix0] = frame[sy0:sy1, sx0:sx1]
    interp = cv2.INTER_AREA if max(canvas.shape[:2]) > size else cv2.INTER_LINEAR
    return cv2.cvtColor(cv2.resize(canvas, (size, size), interpolation=interp), cv2.COLOR_BGR2RGB)


# ---------------------------------------------------------------- 계획(반복 → 영상·프레임·상자)
@dataclasses.dataclass
class ClipJob:
    """클립 하나를 만들 계획. video는 영상 파일 또는 (zip 경로, 멤버 이름). frames는 영상 프레임 번호 16개."""
    source: str
    id: str
    video: Path | tuple[Path, str]
    frames: list[int]
    box: list[float] | None
    box_method: str

    def video_key(self):
        return self.video if isinstance(self.video, tuple) else Path(self.video)


@dataclasses.dataclass
class Missing:
    """만들 수 없는 반복(영상·포즈 JSON 없음 등). reason은 사람이 읽는 한국어."""
    id: str
    reason: str


@dataclasses.dataclass
class Failed:
    """계획 단계 예외(깨진 포즈 JSON 등). build_clips가 failed로 기록한다."""
    id: str
    reason: str


class PlanCache:
    """포즈 JSON·own 구간 등 계획 중 반복해서 읽는 것을 잠깐 들고 있는다(작은 FIFO)."""

    def __init__(self, limit: int = 6):
        self.limit, self._d = limit, {}
        self._zip_names: dict[Path, set[str]] = {}

    def doc(self, path: Path) -> dict:
        path = Path(path)
        if path not in self._d:
            if len(self._d) >= self.limit:
                self._d.pop(next(iter(self._d)))
            self._d[path] = json.loads(path.read_text(encoding="utf8"))
        return self._d[path]

    def memo(self, key, fn):
        if key not in self._d:
            if len(self._d) >= self.limit:
                self._d.pop(next(iter(self._d)))
            self._d[key] = fn()
        return self._d[key]

    def zip_names(self, zp: Path) -> set[str]:
        zp = Path(zp)
        if zp not in self._zip_names:
            with zipfile.ZipFile(zp) as z:
                self._zip_names[zp] = set(z.namelist())
        return self._zip_names[zp]


def _doc_box_frames(docs: list[Path], s: int, e: int, cache: PlanCache) -> tuple[list, bool]:
    """docs[0]이 로더가 쓴 JSON(프레임 번호 s..e의 기준). 첫 번째로 box 키가 있는 JSON에서 구간의 상자 목록을 돌려준다.

    (상자 목록, box 키가 있는 JSON을 찾았나). 프레임 번호는 영상 프레임(번호×stride)을 거쳐 서로 바꾼다.
    """
    primary = cache.doc(docs[0])
    src_s, src_e = s * int(primary.get("stride", 1)), e * int(primary.get("stride", 1))
    for d in docs:
        doc = cache.doc(d)
        fr = doc["frames"]
        if not fr or "box" not in fr[0]:
            continue
        st = int(doc.get("stride", 1))
        i0, i1 = math.ceil(src_s / st), min(src_e // st, len(fr) - 1)
        i0 = min(i0, len(fr) - 1)
        if i1 < i0:
            i1 = i0
        return [f.get("box") for f in fr[i0:i1 + 1]], True
    return [], False


def _json_job(rep, meta, vid: Path, docs: list[Path], cache: PlanCache) -> ClipJob | Missing:
    rid = rep_id(meta)
    if not vid.exists():
        return Missing(rid, f"영상 없음: {vid.name}")
    if not docs:
        return Missing(rid, "포즈 JSON 없음(추출 안 됨 또는 실패)")
    s, e = int(meta["start"]), int(meta["end"])
    stride = int(cache.doc(docs[0]).get("stride", 1))
    boxes, has_box = _doc_box_frames(docs, s, e, cache)
    box = union_box(boxes) if has_box else None
    method = "json_box"
    if box is None:
        box, method = _fallback_box(rep)
    return ClipJob(rep.source, rid, vid, uniform_frames(s * stride, e * stride), box, method)


def _fallback_box(rep) -> tuple[list[float] | None, str]:
    jb = joint_box(rep.seq)
    if jb is None:
        return None, "full_frame"
    return union_box([jb]), "joint_minmax"


def _mendeley_job(rep, meta, p: ClipPaths, cache: PlanCache):
    from wom_ml.sources.mendeley import FOLDER_MAP
    folder = {v: k for k, v in FOLDER_MAP.items()}[rep.exercise]
    stem = Path(meta["file"]).stem
    vid = p.mendeley_raw / folder / meta["quality"] / meta["view"] / meta["file"]
    new_names = [f"{folder}__{meta['quality']}__{meta['view']}__{stem}.json"]
    names = [f"{stem}.json"] + new_names if rep.exercise == "squat" else new_names + [f"{stem}.json"]
    # 구간(start·end) 기준 JSON = docs[0]은 로더와 같아야 한다. 스쿼트는 옛 이름 `<stem>.json`을 pose_dirs 순서로 먼저,
    # 없을 때만 새 이름(_squat_all). 나머지 운동은 _find_pose(새 이름 → 옛 이름). 뒤의 JSON은 box 전용으로만 쓰인다.
    docs = [Path(d) / n for n in names for d in p.mendeley_pose_dirs if (Path(d) / n).exists()]
    if rep.exercise != "squat":   # _find_pose는 폴더 우선(앞 폴더의 두 이름 → 다음 폴더)
        docs = [Path(d) / n for d in p.mendeley_pose_dirs for n in names if (Path(d) / n).exists()]
    return _json_job(rep, meta, vid, docs, cache)


def _mydeadlift_job(rep, meta, p: ClipPaths, cache: PlanCache):
    pf = p.mydeadlift_pose / f"{meta['folder']}__{Path(meta['file']).stem}.json"
    return _json_job(rep, meta, p.mydeadlift_raw / meta["folder"] / meta["file"], [pf] if pf.exists() else [], cache)


def _mohamad_job(rep, meta, p: ClipPaths, cache: PlanCache):
    from wom_ml.sources.mohamad import FOLDERS
    folder = {q: f for f, (q, _) in FOLDERS.items()}[meta["quality"]]
    pf = p.mohamad_pose / f"{folder}__{Path(meta['file']).stem}.json"
    return _json_job(rep, meta, p.mohamad_raw / folder / meta["file"], [pf] if pf.exists() else [], cache)


def _rehab_member(meta: dict) -> str:
    from wom_ml.sources.rehab24_6 import ALL_EXERCISES
    ex = {v: k for k, v in ALL_EXERCISES.items()}[meta["exercise"]]
    cam = "Camera17-30fps" if meta["cam"] == "c17" else "Camera18-30fps-transposed"
    return f"Ex{ex}/{meta['video_id']}-{cam}.mp4"


def _rehab_job(rep, meta, p: ClipPaths, cache: PlanCache):
    rid, zp = rep_id(meta), p.rehab_raw / "videos.zip"
    member = _rehab_member(meta)
    if not zp.exists() or member not in cache.zip_names(zp):
        return Missing(rid, f"영상 없음: {member}")
    box, method = _fallback_box(rep)
    return ClipJob("rehab", rid, (zp, member), uniform_frames(meta["start"], meta["end"]), box, method)


def _own_segments(rep, meta, p: ClipPaths, cache: PlanCache):
    """own·own2: 로더와 같은 규칙으로 구간을 다시 구한다(meta에 start·end가 없어서). 반복 번호 index는 1부터."""
    from wom_ml.sources import own as _own
    if rep.source == "own2":
        from wom_ml.sources import own2 as _own2
        path, expected = p.own2_dir / meta["file"], _own2.EXPECTED
    else:
        if meta["file"] not in _own.LITE_FILES:
            return None
        path, expected = p.own_dir / meta["file"], _own.LITE_FILES[meta["file"]]
    segs = cache.memo(("own", str(path)), lambda: _own._lite_load(path, expected)[4])
    i = int(meta["index"]) - 1
    return segs[i] if 0 <= i < len(segs) else None


def _own_job(rep, meta, p: ClipPaths, cache: PlanCache):
    rid = rep_id(meta)
    base = p.own2_dir if rep.source == "own2" else p.own_dir
    vid = base / (Path(meta["file"]).with_suffix(".mp4").name)
    if not vid.exists():
        return Missing(rid, f"영상 없음: {vid.name}")
    seg = _own_segments(rep, meta, p, cache)
    if seg is None:
        return Missing(rid, "반복 구간을 못 구함(영상 없는 own 녹화 종류 또는 번호 범위 밖)")
    box, method = _fallback_box(rep)
    return ClipJob(rep.source, rid, vid, uniform_frames(int(seg[0]), int(seg[1])), box, method)


_PLANNERS = {"mendeley": _mendeley_job, "mydeadlift": _mydeadlift_job, "mohamad": _mohamad_job,
             "rehab": _rehab_job, "own": _own_job, "own2": _own_job}


def plan_job(rep, paths: ClipPaths, cache: PlanCache) -> ClipJob | Missing | Failed:
    """Rep 하나의 클립 계획. 영상·포즈 JSON이 없으면 Missing."""
    if rep.source not in _PLANNERS:
        return Missing("", f"영상 클립이 없는 소스: {rep.source}")
    try:
        return _PLANNERS[rep.source](rep, rep_meta(rep), paths, cache)
    except Exception as ex:   # 깨진 JSON·구간 재계산 실패 하나가 전체 빌드를 멈추지 않게 한다(build_clips가 failed로 기록)
        return Failed(rep_id(rep_meta(rep)), f"계획 실패 {type(ex).__name__}: {ex}")


def has_video(meta: dict, paths: ClipPaths | None = None, cache: PlanCache | None = None) -> bool:
    """그 반복의 영상 파일이 있나(포즈 JSON은 따지지 않는다)."""
    p = paths or ClipPaths.default()
    src = meta.get("source")
    if src not in VIDEO_SOURCES:
        return False
    if src == "mendeley":
        from wom_ml.sources.mendeley import FOLDER_MAP
        folder = {v: k for k, v in FOLDER_MAP.items()}.get(meta.get("exercise"))
        return folder is not None and (p.mendeley_raw / folder / meta["quality"] / meta["view"] / meta["file"]).exists()
    if src == "mydeadlift":
        return (p.mydeadlift_raw / meta["folder"] / meta["file"]).exists()
    if src == "mohamad":
        from wom_ml.sources.mohamad import FOLDERS
        folder = {q: f for f, (q, _) in FOLDERS.items()}.get(meta.get("quality"))
        return folder is not None and (p.mohamad_raw / folder / meta["file"]).exists()
    if src == "rehab":
        zp = p.rehab_raw / "videos.zip"
        return zp.exists() and _rehab_member(meta) in (cache or PlanCache()).zip_names(zp)
    base = p.own2_dir if src == "own2" else p.own_dir
    return (base / Path(meta["file"]).with_suffix(".mp4").name).exists()


# ---------------------------------------------------------------- 그리기(영상 한 번만 훑어 여러 반복을 만든다)
def render_video(video: Path, jobs: list[ClipJob], size: int = CLIP_SIZE) -> dict[str, tuple[np.ndarray | None, str, int]]:
    """영상 하나를 앞에서부터 한 번 읽으며 jobs의 클립을 만든다. {id: (클립|None, 오류 메시지, 채운 프레임 수)}.

    영상이 요구 프레임보다 짧으면 마지막으로 읽은 프레임으로 채운다(채운 슬롯 수를 센다). 프레임을 하나도 못 읽으면 실패.
    """
    import cv2
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        return {j.id: (None, "영상을 열 수 없음", 0) for j in jobs}
    need: dict[int, list[tuple[int, int]]] = {}
    for ji, j in enumerate(jobs):
        for slot, f in enumerate(j.frames):
            need.setdefault(f, []).append((ji, slot))
    out = [np.zeros((len(j.frames), size, size, 3), dtype=np.uint8) for j in jobs]
    filled = [np.zeros(len(j.frames), dtype=bool) for j in jobs]
    last_idx, last = -1, None
    try:
        for idx in range(max(need) + 1):
            if not cap.grab():
                break
            if idx not in need:
                continue
            ok, frame = cap.retrieve()
            if not ok:
                break
            last_idx, last = idx, frame
            for ji, slot in need[idx]:
                out[ji][slot] = crop_resize(frame, jobs[ji].box, size)
                filled[ji][slot] = True
    finally:
        cap.release()
    res = {}
    for ji, j in enumerate(jobs):
        n_pad = int((~filled[ji]).sum())
        if last is None or not filled[ji].any():
            res[j.id] = (None, "프레임을 읽지 못함", 0)
            continue
        if n_pad:   # 영상 끝을 넘은 칸: 마지막 읽은 프레임(구간 안이면 그 칸 직전 값)으로 채운다
            tail = crop_resize(last, j.box, size)
            for slot in np.flatnonzero(~filled[ji]):
                out[ji][slot] = tail
        res[j.id] = (out[ji], "", n_pad)
    return res


def _atomic_save(path: Path, arr: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    with open(tmp, "wb") as f:
        np.save(f, arr)
    os.replace(tmp, path)


def _atomic_json(path: Path, doc) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf8")
    os.replace(tmp, path)


def build_clips(reps, paths: ClipPaths | None = None, progress=None, index_every: int = 25) -> dict:
    """reps(영상 있는 소스만 쓴다)의 클립을 만들어 `<clips_root>/<source>/<id>.npy`에 둔다. 이미 있는 것은 건너뛴다(이어서).

    같은 영상의 반복은 영상을 한 번만 읽는다. 소스별 `_index.json`(id → box_method, box, 영상 프레임 번호)을 갱신한다.
    반환: {made, existing, padded, missing:[{id,reason,source}], failed:[{id,reason,source}], box_methods:{방식:수}}.
    id가 겹치면 ValueError(덮어쓰기 사고 방지).
    """
    paths = paths or ClipPaths.default()
    root = Path(paths.clips_root)
    reps = [r for r in reps if r.source in VIDEO_SOURCES]
    ids = [(r.source, rep_id(rep_meta(r))) for r in reps]
    if len(set(ids)) != len(ids):
        dup = sorted({i for i in ids if ids.count(i) > 1})[:3]
        raise ValueError(f"클립 id가 겹침: {dup}")
    res = {"made": 0, "existing": 0, "padded": 0, "missing": [], "failed": [], "box_methods": {}}
    cache = PlanCache()
    index: dict[str, dict[str, dict]] = {}   # 소스 → {id: 기록}(flush마다 비운다)
    jobs_by_video: dict = {}
    order: list = []
    for r in reps:
        meta = rep_meta(r)
        rid = rep_id(meta)
        if clip_path(meta, root).exists():
            res["existing"] += 1
            continue
        job = plan_job(r, paths, cache)
        if isinstance(job, Failed):
            res["failed"].append({"source": r.source, "id": rid, "reason": job.reason})
            continue
        if isinstance(job, Missing):
            res["missing"].append({"source": r.source, "id": rid, "reason": job.reason})
            continue
        k = job.video_key()
        if k not in jobs_by_video:
            jobs_by_video[k] = []
            order.append(k)
        jobs_by_video[k].append(job)

    def flush():
        for src, new in index.items():
            ip = root / src / "_index.json"
            old = json.loads(ip.read_text(encoding="utf8")) if ip.exists() else {}
            old.update(new)
            _atomic_json(ip, old)
        index.clear()

    for n, k in enumerate(order, start=1):
        jobs = jobs_by_video[k]
        tmpdir = None
        try:
            if isinstance(k, tuple):   # zip 안 영상: 임시 폴더(클립 캐시 드라이브)에 풀어 읽고 지운다
                root.mkdir(parents=True, exist_ok=True)
                tmpdir = tempfile.TemporaryDirectory(dir=root, prefix="_zip_")
                with zipfile.ZipFile(k[0]) as z:
                    video = Path(z.extract(k[1], tmpdir.name))
            else:
                video = Path(k)
            out = render_video(video, jobs)
        except Exception as ex:   # 깨진 영상 하나가 전체를 멈추지 않게
            out = {j.id: (None, f"{type(ex).__name__}: {ex}", 0) for j in jobs}
        finally:
            if tmpdir is not None:
                tmpdir.cleanup()
        for j in jobs:
            arr, err, pad = out[j.id]
            if arr is None:
                res["failed"].append({"source": j.source, "id": j.id, "reason": err})
                continue
            _atomic_save(root / j.source / f"{j.id}.npy", arr)
            res["made"] += 1
            res["padded"] += int(pad > 0)
            res["box_methods"][j.box_method] = res["box_methods"].get(j.box_method, 0) + 1
            index.setdefault(j.source, {})[j.id] = {
                "box_method": j.box_method, "box": None if j.box is None else [round(v, 1) for v in j.box],
                "frames": [j.frames[0], j.frames[-1]], "n_padded": pad}
        if progress:
            progress(n, len(order), k)
        if n % index_every == 0:
            flush()
    if index:
        flush()
    return res


# ---------------------------------------------------------------- 읽기
def missing_clips(meta: list[dict], root: Path | None = None) -> list[int]:
    """meta 중 클립 파일이 없는 항목의 위치(0부터)."""
    return [i for i, m in enumerate(meta) if not clip_path(m, root).exists()]


def load_clips(meta: list[dict], root: Path | None = None) -> np.ndarray | None:
    """(N,16,224,224,3) uint8. 하나라도 없으면 None(어느 것이 없는지는 missing_clips). 호출한 쪽이 건너뛰거나 실패 처리한다."""
    if missing_clips(meta, root):
        return None
    if not meta:
        return np.zeros((0, CLIP_FRAMES, CLIP_SIZE, CLIP_SIZE, 3), dtype=np.uint8)
    return np.stack([np.load(clip_path(m, root)) for m in meta])
