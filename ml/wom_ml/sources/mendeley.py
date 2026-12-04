"""Mendeley 다시점 스쿼트 영상(MV7) → 반복 1회 단위 Rep. 스쿼트만 다룬다.

입력
- `raw_dir/squat/{good,bad}/{front,side,diagonal}/subject_XXX_squat_{good,bad}_{view}.mp4` (영상 목록·라벨·시점의 근거)
- `pose_dir/<영상이름>.json`: scripts/extract_mendeley_pose.py가 만든 RTMPose Halpe26 2D.
  {file, fps, stride, frames:[{t(ms, 실제 프레임 시각), k:[[x,y]×26]|null, s:[26]|null}]}

반복 구간: 골반(엉덩이 중점) 높이 기반 히스테리시스. 골반 y를 다리 길이(엉덩이-무릎-발목 길이, 중앙값)로 나누고
`own._median5`로 평활한 뒤, 영상별 5·95퍼센타일 범위에서 0.35 아래(서 있음)·0.65 위(앉음)를 넘나드는 한 번을 반복 1회로 센다.
무릎 각도 규칙은 정면에서 굽힘이 투영으로 줄고 얕은 반복(나쁜 자세 영상에 많음)이 구조적으로 빠져서
good/bad 비율이 시점마다 달라지는 편향이 생기므로 쓰지 않는다(깊이 조건 없음).
- 골반 높이 변화가 다리 길이의 0.15 미만인 영상은 이유와 함께 제외(MIN_RANGE).
- 4초(MAX_REP_SEC, 영상 fps와 stride에서 프레임 수로 환산)보다 긴 반복은 제외하고 영상별 개수를 기록한다.
- 영상별 반복 수가 10 미만 또는 20 초과면 요약에 needs_check 표시.

meta: file, view, quality, rep, start·end·bottom(포즈 JSON 프레임 번호, bottom = 평활 골반이 가장 낮은 프레임).

7종 확장은 파일 아래쪽 `load_mendeley_all`이 맡는다. 스쿼트는 기존 함수(옛 이름 JSON)를 그대로 쓰고,
옛 이름 JSON이 없고 새 이름 JSON만 있는 영상은 같은 골반 규칙으로 직접 자른다.

라벨: good → binary_labels("squat", 0), bad → binary_labels("squat", 1)(종류 칸 -1, anyError만 값). 반복 단위 라벨이 아니라 영상 단위 라벨이다
(bad 영상 안의 반복이 전부 나쁘다고 가정).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from wom_ml import segment as sg
from wom_ml import skeleton as sk
from wom_ml.exercises import EXERCISES
from wom_ml.sources import Rep, binary_labels
from wom_ml.sources.own import _median5

_I = {n: i for i, n in enumerate(sk.H36M)}
_LEGS = (("r_hip", "r_knee", "r_ankle"), ("l_hip", "l_knee", "l_ankle"))


MIN_RANGE = 0.15       # 골반 높이 변화(다리 길이 단위) 최소
STAND_FRAC, SQUAT_FRAC = 0.35, 0.65
MAX_REP_SEC = 4.0
CHECK_RANGE = (10, 20)  # 영상별 반복 수가 이 범위 밖이면 확인 필요


def pelvis_height(seq: np.ndarray) -> np.ndarray | None:
    """(F,17,3) → 프레임별 골반 y/다리 길이(아래가 +). 못 본 프레임은 가까운 유효 프레임 값으로 메운다. 못 구하면 None."""
    pel_ok = seq[:, _I["pelvis"], 2] > 0
    legs = []
    for h, k, a in _LEGS:
        ok = (seq[:, [_I[h], _I[k], _I[a]], 2] > 0).all(axis=1)
        d = (np.linalg.norm(seq[:, _I[h], :2] - seq[:, _I[k], :2], axis=-1)
             + np.linalg.norm(seq[:, _I[k], :2] - seq[:, _I[a], :2], axis=-1))
        legs.append(d[ok])
    legs = np.concatenate(legs)
    if not pel_ok.any() or len(legs) == 0 or np.median(legs) < 1e-6:
        return None
    idx = np.arange(len(seq))
    y = np.interp(idx, idx[pel_ok], seq[pel_ok, _I["pelvis"], 1])
    return y / float(np.median(legs))


def find_reps_by_pelvis(h: np.ndarray) -> tuple[list[tuple[int, int]], float]:
    """골반 높이 → ([(시작, 끝)] 끝 포함, 범위). 범위는 5·95퍼센타일 차이(다리 길이 단위)."""
    h = _median5(np.asarray(h, dtype=np.float64))
    lo, hi = np.percentile(h, [5, 95])
    rng = float(hi - lo)
    if rng < MIN_RANGE:
        return [], rng
    up, down = lo + STAND_FRAC * rng, lo + SQUAT_FRAC * rng
    reps, i, prev_end, armed, n = [], 0, 0, False, len(h)
    while i < n:
        if h[i] <= up:
            armed = True
        if armed and h[i] >= down:
            s = i
            while s - 1 >= prev_end and h[s - 1] > up:
                s -= 1
            s = max(s - 1, prev_end)  # 마지막으로 서 있던 프레임
            j = i
            while j < n and h[j] > up:
                j += 1
            if j >= n:
                break  # 끝까지 올라오지 않음
            reps.append((s, j))
            prev_end = j
            i = j
        else:
            i += 1
    return reps, rng


def _parse_name(name: str) -> tuple[str, str, str]:
    """subject_005_squat_good_front.mp4 → ("m005", "good", "front")."""
    parts = Path(name).stem.split("_")
    if len(parts) != 5 or parts[0] != "subject" or parts[2] != "squat":
        raise ValueError(f"예상 밖 Mendeley 파일 이름: {name}")
    return f"m{parts[1]}", parts[3], parts[4]


def load_mendeley_report(pose_dir: Path, raw_dir: Path) -> tuple[list[Rep], list[dict], dict]:
    """(Rep 목록, 제외 영상 목록[{file, reason}], 정보). 정보 = {videos:{파일:{n_reps, n_too_long, needs_check}},
    table:{"시점/품질": 반복 수}, n_too_long, max_rep_sec}. 영상 목록은 raw_dir에서 이름순."""
    pose_dir, raw_dir = Path(pose_dir), Path(raw_dir)
    videos = sorted((p for p in (raw_dir / "squat").glob("*/*/*.mp4")), key=lambda p: p.name)
    reps: list[Rep] = []
    excluded: list[dict] = []
    info: dict = {"videos": {}, "table": {}, "n_too_long": 0, "max_rep_sec": MAX_REP_SEC}
    for v in videos:
        subject, quality, view = _parse_name(v.name)
        pf = pose_dir / (v.stem + ".json")
        if not pf.exists():
            excluded.append({"file": v.name, "reason": "포즈 JSON 없음(추출 안 됨 또는 실패)"})
            continue
        doc = json.loads(pf.read_text(encoding="utf8"))
        frames = doc["frames"]
        xy = np.zeros((len(frames), 26, 2))
        sc = np.zeros((len(frames), 26))
        for i, f in enumerate(frames):
            if f["k"] is not None and f["s"] is not None:
                xy[i] = f["k"]
                sc[i] = f["s"]
        seq = sk.from_halpe26(xy, sc)
        h = pelvis_height(seq)
        if h is None:
            excluded.append({"file": v.name, "reason": "골반·다리가 검출되지 않아 높이를 못 구함"})
            continue
        segs, rng = find_reps_by_pelvis(h)
        if rng < MIN_RANGE:
            excluded.append({"file": v.name, "reason": f"골반 높이 변화 {rng:.2f} 다리 길이 < {MIN_RANGE}(움직임 없음)"})
            continue
        eff_fps = float(doc.get("fps", 15.0)) / int(doc.get("stride", 1))
        max_len = int(MAX_REP_SEC * eff_fps)
        kept = [(s, e) for s, e in segs if e - s + 1 <= max_len]
        n_long = len(segs) - len(kept)
        if not kept:
            excluded.append({"file": v.name, "reason": f"반복 0회(찾은 {len(segs)}개 모두 {MAX_REP_SEC}초 초과)"
                             if segs else "반복 0회"})
            continue
        hs = _median5(np.asarray(h, dtype=np.float64))
        for n, (s, e) in enumerate(kept, start=1):
            # start·end·bottom: 포즈 JSON frames의 번호(끝 포함). 규칙 기준선(rules_v2)이 같은 경계를 쓰려고 남긴다.
            reps.append(Rep(source="mendeley", exercise="squat", subject=subject, seq=seq[s:e + 1],
                            labels=binary_labels("squat", 1 if quality == "bad" else 0),
                            meta={"file": v.name, "view": view, "quality": quality, "rep": n,
                                  "start": int(s), "end": int(e), "bottom": int(s + np.argmax(hs[s:e + 1]))}))
        info["videos"][v.name] = {"n_reps": len(kept), "n_too_long": n_long,
                                  "needs_check": not CHECK_RANGE[0] <= len(kept) <= CHECK_RANGE[1]}
        info["n_too_long"] += n_long
        key = f"{view}/{quality}"
        info["table"][key] = info["table"].get(key, 0) + len(kept)
    return reps, excluded, info


def load_mendeley_with_excluded(pose_dir: Path, raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """load_mendeley_report의 (Rep, 제외 목록)."""
    return load_mendeley_report(pose_dir, raw_dir)[:2]


def load_mendeley(pose_dir: Path, raw_dir: Path) -> list[Rep]:
    """load_mendeley_report의 Rep만."""
    return load_mendeley_report(pose_dir, raw_dir)[0]


def write_summary(pose_dir: Path, info: dict, excluded: list[dict]) -> None:
    """반복 수 정보를 pose_dir/_summary.json에 합친다(영상별 reps 항목, 최상위 _reps_table·_excluded)."""
    path = Path(pose_dir) / "_summary.json"
    s = json.loads(path.read_text(encoding="utf8")) if path.exists() else {}
    for name, v in info["videos"].items():
        s.setdefault(name, {})["reps"] = v
    for e in excluded:
        s.setdefault(e["file"], {})["reps"] = {"n_reps": 0, "excluded": e["reason"]}
    s["_reps_table"] = info["table"]
    s["_reps_info"] = {"n_too_long": info["n_too_long"], "max_rep_sec": info["max_rep_sec"],
                       "n_excluded_videos": len(excluded),
                       "needs_check": sorted(n for n, v in info["videos"].items() if v["needs_check"])}
    path.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf8")


# ------------------------------------------------------------------ 7종 확장

# 원본 폴더 이름 -> 운동 키. raw_dir/<폴더>/<good|bad>/<front|side|diagonal>/subject_XXX_<폴더>_<품질>_<시점>.mp4
FOLDER_MAP = {"abs": "abs", "back": "row", "bicep_curl": "curl", "push_up": "pushup",
              "shoulder": "shoulderPress", "squat": "squat", "tricep": "triceps"}

# 신호별 최소 움직임 폭(5~95퍼센타일, 신호 단위). 이보다 작으면 "움직임 없음"으로 영상을 제외한다.
# 각도는 도, 높이는 몸 길이(다리 또는 몸통) 비. 새 6종은 추출 전이라 잠정값이며 실데이터 요약을 보고 조정한다.
MIN_RANGE_BY_SIGNAL = {
    "pelvis_height": 0.15,    # v2 스쿼트와 같다
    "shoulder_height": 0.10,  # 푸시업: 어깨가 몸통 길이의 10% 이상 오르내림
    "elbow_angle": 30.0,      # 컬·로우·트라이셉스: 팔꿈치 각도 30도 이상 변화
    "wrist_height": 0.30,     # 숄더프레스: 손목이 몸통 길이의 30% 이상 오르내림
    "trunk_angle": 15.0,      # 복근: 상체 기울기 15도 이상 변화(크런치는 작은 동작)
    "hip_angle": 20.0,
    "ankle_spread": 0.15,
    "ankle_height": 0.15,
}
NEEDS_CHECK_RANGE = (3, 30)   # 영상당 반복 수가 이 범위 밖이면 확인 필요


def needs_check(n_reps: int) -> bool:
    return not NEEDS_CHECK_RANGE[0] <= n_reps <= NEEDS_CHECK_RANGE[1]


def cut_reps(seq: np.ndarray, signal_name: str, sign: int = 1) -> tuple[list[tuple[int, int, int]], str | None]:
    """관절 (F,17,3)을 signal_name 신호의 히스테리시스로 자른다. ([(start, end, extreme)], 제외 사유|None).

    sign=-1이면 신호 부호를 뒤집는다(굽힌 채 시작하는 클립처럼 쉬는 쪽이 신호의 큰 쪽일 때). 최소 움직임 폭은
    MIN_RANGE_BY_SIGNAL을 쓴다. 사유는 신호를 못 구했거나 반복이 0회일 때만 있고, 정상이면 None이다.
    새 소스(MyDeadlift, mohamad)가 쓴다. load_mendeley_all은 이 함수를 쓰지 않고 기존 코드를 그대로 둔다."""
    sig = sign * sg.signal_of(signal_name, seq)
    if np.isfinite(sig).sum() < 2:
        return [], f"{signal_name} 신호를 못 구함(관절 미검출)"
    segs = sg.hysteresis_reps(sig, min_range=MIN_RANGE_BY_SIGNAL[signal_name])
    if not segs:
        return [], (f"반복 0회(또는 {signal_name} 변화가 {MIN_RANGE_BY_SIGNAL[signal_name]} 미만으로 움직임 없음)")
    return segs, None


def _parse_video(p: Path, raw_dir: Path) -> tuple[str, str, str, str]:
    """raw_dir/<폴더>/<품질>/<시점>/subject_XXX_*.mp4 -> (운동 키, subject "mXXX", 품질, 시점)."""
    folder, quality, view = p.relative_to(raw_dir).parts[:3]
    parts = p.stem.split("_")
    if folder not in FOLDER_MAP or parts[0] != "subject" or quality not in ("good", "bad"):
        raise ValueError(f"예상 밖 Mendeley 경로: {p}")
    return FOLDER_MAP[folder], f"m{parts[1]}", quality, view


def _find_pose(pose_dirs: list[Path], folder: str, quality: str, view: str, stem: str) -> Path | None:
    """pose_dirs를 앞에서부터 보며 <폴더>__<품질>__<시점>__<stem>.json, 없으면 <stem>.json."""
    for d in pose_dirs:
        for name in (f"{folder}__{quality}__{view}__{stem}.json", f"{stem}.json"):
            if (d / name).exists():
                return d / name
    return None


def _seq_from_doc(doc: dict) -> np.ndarray:
    frames = doc["frames"]
    xy = np.zeros((len(frames), 26, 2))
    sc = np.zeros((len(frames), 26))
    for i, f in enumerate(frames):
        if f["k"] is not None and f["s"] is not None:
            xy[i] = f["k"]
            sc[i] = f["s"]
    return sk.from_halpe26(xy, sc)


def _squat_from_new_pose(pf: Path, v: Path) -> tuple[list[Rep], str | None]:
    """새 이름 JSON만 있는 스쿼트 영상 하나를 기존 골반 히스테리시스 함수(pelvis_height, find_reps_by_pelvis)와
    같은 규칙(MIN_RANGE, MAX_REP_SEC)으로 자른다. load_mendeley_report 본문과 같은 처리다. (반복, 제외 사유|None)."""
    subject, quality, view = _parse_name(v.name)
    doc = json.loads(pf.read_text(encoding="utf8"))
    seq = _seq_from_doc(doc)
    h = pelvis_height(seq)
    if h is None:
        return [], "골반·다리가 검출되지 않아 높이를 못 구함"
    segs, rng = find_reps_by_pelvis(h)
    if rng < MIN_RANGE:
        return [], f"골반 높이 변화 {rng:.2f} 다리 길이 < {MIN_RANGE}(움직임 없음)"
    max_len = int(MAX_REP_SEC * float(doc.get("fps", 15.0)) / int(doc.get("stride", 1)))
    kept = [(s, e) for s, e in segs if e - s + 1 <= max_len]
    if not kept:
        return [], "반복 0회"
    hs = _median5(np.asarray(h, dtype=np.float64))
    return [Rep(source="mendeley", exercise="squat", subject=subject, seq=seq[s:e + 1],
                labels=binary_labels("squat", 1 if quality == "bad" else 0),
                meta={"file": v.name, "view": view, "quality": quality, "rep": n, "start": int(s), "end": int(e),
                      "bottom": int(s + np.argmax(hs[s:e + 1]))})
            for n, (s, e) in enumerate(kept, start=1)], None


def _squat_all(pose_dirs: list[Path], raw_dir: Path) -> tuple[list[Rep], list[dict], dict[str, int]]:
    """스쿼트: 기존 load_mendeley_report를 pose_dirs 순서로 돌려(폴더 안 `<stem>.json`만 찾는다), 영상마다
    처음 처리된 결과를 쓴다. 어느 폴더에도 옛 이름 JSON이 없고 새 이름(`squat__품질__시점__<stem>.json`)만 있는
    영상은 같은 골반 규칙으로 직접 자른다(`_squat_from_new_pose`). 둘 다 없으면 "포즈 JSON 없음"으로 제외.
    반환: (반복, 제외 목록, {파일: 반복 수})."""
    reps: list[Rep] = []
    n_by: dict[str, int] = {}
    excl: dict[str, dict] = {}
    for d in pose_dirs:
        r, ex, inf = load_mendeley_report(d, raw_dir)
        for name, v in inf["videos"].items():
            if name not in n_by:
                n_by[name] = v["n_reps"]
                reps += [x for x in r if x.meta["file"] == name]
        for e in ex:   # 폴더마다 같은 영상이 나올 수 있어 먼저 나온 사유를 둔다("JSON 없음"은 다른 폴더에 있을 수 있음)
            if e["file"] not in excl or excl[e["file"]]["reason"].startswith("포즈 JSON 없음"):
                excl[e["file"]] = e
    for name in [n for n, e in excl.items() if n not in n_by and e["reason"].startswith("포즈 JSON 없음")]:
        v = next(iter((Path(raw_dir) / "squat").glob(f"*/*/{name}")))
        _, quality, view = _parse_name(name)
        pf = _find_pose(pose_dirs, "squat", quality, view, v.stem)
        if pf is None:
            continue
        got, why = _squat_from_new_pose(pf, v)
        if why is None:
            reps += got
            n_by[name] = len(got)
        else:
            excl[name] = {"file": name, "reason": why}
    return reps, [e for n, e in excl.items() if n not in n_by], n_by


def load_mendeley_all_report(pose_dirs: list[Path], raw_dir: Path) -> tuple[list[Rep], list[dict], dict]:
    """7종 전체 (Rep 목록, 제외 영상 목록[{file, reason}], 정보).

    제외 항목 = {file, exercise, reason}. 정보 = {videos:{파일:{exercise, n_reps, needs_check}}}. 영상 목록은 raw_dir에서 폴더·이름순.
    스쿼트 외 6종: 포즈 JSON을 pose_dirs 앞에서부터 `<폴더>__<품질>__<시점>__<stem>.json`, 없으면 `<stem>.json`으로 찾는다.
    스쿼트: 기존 로더가 `<stem>.json`만 찾으므로 그 이름을 pose_dirs에서 먼저 쓰고, 없을 때만 새 이름 JSON으로 대체한다.
    스쿼트는 기존 골반 신호 로더를 그대로 쓰고, 나머지는 EXERCISES[운동].signal 신호에 히스테리시스를 건다.
    라벨은 영상 단위 binary_labels(good=0, bad=1). meta: file, view, quality, rep, start, end, needs_check.
    """
    pose_dirs = [Path(d) for d in pose_dirs]
    raw_dir = Path(raw_dir)
    reps: list[Rep] = []
    excluded: list[dict] = []
    info: dict = {"videos": {}}

    def add_info(name: str, ex: str, n: int):
        info["videos"][name] = {"exercise": ex, "n_reps": n, "needs_check": needs_check(n)}

    sq, sq_excl, sq_n = _squat_all(pose_dirs, raw_dir)
    for r in sq:
        r.meta["needs_check"] = needs_check(sq_n[r.meta["file"]])
    reps += sq
    excluded += [{**e, "exercise": "squat"} for e in sq_excl]
    for name, n in sq_n.items():
        add_info(name, "squat", n)

    videos = sorted((p for folder in FOLDER_MAP if folder != "squat"
                     for p in (raw_dir / folder).glob("*/*/*.mp4")), key=lambda p: (p.parts[-4], p.name))
    for v in videos:
        ex, subject, quality, view = _parse_video(v, raw_dir)
        pf = _find_pose(pose_dirs, v.relative_to(raw_dir).parts[0], quality, view, v.stem)
        if pf is None:
            excluded.append({"file": v.name, "exercise": ex, "reason": "포즈 JSON 없음(추출 안 됨 또는 실패)"})
            continue
        seq = _seq_from_doc(json.loads(pf.read_text(encoding="utf8")))
        sig_name = EXERCISES[ex].signal
        sig = sg.signal_of(sig_name, seq)
        if np.isfinite(sig).sum() < 2:
            excluded.append({"file": v.name, "exercise": ex, "reason": f"{sig_name} 신호를 못 구함(관절 미검출)"})
            continue
        segs = sg.hysteresis_reps(sig, min_range=MIN_RANGE_BY_SIGNAL[sig_name])
        if not segs:
            excluded.append({"file": v.name, "exercise": ex, "reason": f"반복 0회(또는 {sig_name} 변화가 "
                             f"{MIN_RANGE_BY_SIGNAL[sig_name]} 미만으로 움직임 없음)"})
            continue
        chk = needs_check(len(segs))
        for n, (s, e, x) in enumerate(segs, start=1):
            reps.append(Rep(source="mendeley", exercise=ex, subject=subject, seq=seq[s:e + 1],
                            labels=binary_labels(ex, 1 if quality == "bad" else 0),
                            meta={"file": v.name, "view": view, "quality": quality, "rep": n,
                                  "start": int(s), "end": int(e), "extreme": int(x), "needs_check": chk}))
        add_info(v.name, ex, len(segs))
    return reps, excluded, info


def load_mendeley_all(pose_dirs: list[Path], raw_dir: Path) -> tuple[list[Rep], list[dict]]:
    """load_mendeley_all_report의 (Rep, 제외 목록)."""
    return load_mendeley_all_report(pose_dirs, raw_dir)[:2]


def summarize_all(reps: list[Rep], excluded: list[dict], info: dict) -> dict:
    """운동·시점·품질별 반복 수와 제외 수 요약(JSON으로 쓸 dict)."""
    table: dict[str, dict[str, int]] = {}
    for r in reps:
        k = f'{r.meta["view"]}/{r.meta["quality"]}'
        t = table.setdefault(r.exercise, {})
        t[k] = t.get(k, 0) + 1
    excl_by: dict[str, int] = {}
    for e in excluded:
        excl_by[e["exercise"]] = excl_by.get(e["exercise"], 0) + 1
    videos = info["videos"]
    return {"reps": table, "n_reps": {ex: sum(t.values()) for ex, t in table.items()},
            "n_videos_with_reps": {ex: sum(1 for v in videos.values() if v["exercise"] == ex)
                                   for ex in sorted({v["exercise"] for v in videos.values()})},
            "n_excluded_videos": excl_by, "excluded": excluded,
            "needs_check": sorted(n for n, v in videos.items() if v["needs_check"]),
            "min_range_by_signal": MIN_RANGE_BY_SIGNAL, "needs_check_range": list(NEEDS_CHECK_RANGE)}
