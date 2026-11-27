"""모델 선정 비교용 데이터 묶기(설계 6.1절): 모든 소스 로드(+디스크 캐시) → split_ms → 모델 입력 배열.

흐름: default_specs()의 소스별 로더 → load_all_ms() → split_ms → build_data_ms() → dataset.build_arrays(ALL_HEAD_LABELS).

- load_all_ms: 소스마다 (Rep 목록, 제외 목록). 로딩이 느려(FMS 약 3분) 소스별로 `ml/data/interim/cache_ms/<소스>.pkl`에 둔다.
  캐시 키 = 입력 파일(목록·크기·수정시각) + 로더 코드(관련 .py 해시) + 태그. 어느 하나라도 바뀌면 그 소스만 다시 읽는다.
  출처 불명 소스(kodaliyash, jeremydeane)와 ramesh 사진은 여기 넣지 않는다(Task 20의 참고 평가가 따로 읽는다).
- build_data_ms: 분할을 만들고 배열로 바꾼다. 평가 오염 방지를 위해 기본은 train·val·test만 돌려주고,
  final·본인 녹화는 `include_final=True`일 때만 준다(Task 21 전에는 쓰지 않는다).
- 요약 CLI: `python -m wom_ml.data_ms --summary` → runs/ms/dataset_summary.json(+ split_ms.json 확정). 개수·라벨 분포만 내고
  개인 녹화의 좌표·사람 이름은 내지 않는다.

scorable(meta): 채점에 쓸 수 있는 반복. train_only, physiovision의 synthetic이 False가 아닌 것(합성·모름), 알려진 소스가 아닌 것은 False.
"""
from __future__ import annotations

import argparse
import collections
import dataclasses
import hashlib
import json
import os
import pickle
import tempfile
import warnings
from pathlib import Path
from typing import Callable

import numpy as np

from wom_ml import paths
from wom_ml.dataset import DEFAULT_YAWS, build_arrays
from wom_ml.sources import ALL_HEAD_LABELS, Rep
from wom_ml.split_ms import SPLITS_MS, check_split_ms, is_scorable, is_train_only, split_ms

CACHE_VERSION = 1  # 캐시 형식을 바꾸면 올린다
# build_arrays가 meta에 직접 넣는 키 + 여기서 넣는 키. Rep.meta가 같은 키를 쓰면 덮어써 정체가 바뀌므로 거부한다.
RESERVED_META = frozenset({"source", "exercise", "subject", "yaw", "flip", "aug_id", "scorable", "split"})
SPLIT_SEED = 0  # 분할 시드는 상수. data_seed(증강 시드)와 분리해 시드마다 final이 달라지지 않게 한다
KNOWN_SOURCES = ("ec3d", "zenodo", "own", "own2", "mendeley", "mydeadlift", "mohamad", "physiovision",
                 "fms", "rehab", "attentiveskel")
LOADER_CODE_DIRS = (Path(__file__).parent / "sources",)
LOADER_CODE_FILES = tuple(Path(__file__).parent / n for n in ("segment.py", "skeleton.py", "exercises.py"))


# ---------------------------------------------------------------- 소스 목록·캐시
@dataclasses.dataclass
class SourceSpec:
    """name: Rep.source 이름. load: 인자 없이 (Rep 목록, 제외 목록). inputs: 로더가 읽는 파일·폴더(캐시 키).
    code_files: 로더 코드 파일(바뀌면 캐시 무효). tag: 로더 인자 등 코드 밖 설정(바뀌면 캐시 무효)."""
    name: str
    load: Callable[[], tuple[list[Rep], list[dict]]]
    inputs: list[Path]
    code_files: list[Path]
    tag: str = ""


def fingerprint(inputs: list[Path]) -> str:
    """입력 파일·폴더의 (경로, 크기, 수정시각) 해시. 폴더는 아래 모든 파일. 없는 경로는 MISSING으로 기록."""
    h = hashlib.sha1()
    for p in inputs:
        p = Path(p)
        if p.is_dir():
            for root, dirs, files in os.walk(p):
                dirs.sort()
                for f in sorted(files):
                    fp = Path(root) / f
                    st = fp.stat()
                    h.update(f"{fp.relative_to(p).as_posix()}|{st.st_size}|{st.st_mtime_ns}\n".encode())
        elif p.is_file():
            st = p.stat()
            h.update(f"{p.name}|{st.st_size}|{st.st_mtime_ns}\n".encode())
        else:
            h.update(f"MISSING|{p}\n".encode())
        h.update(f"--{p}--\n".encode())
    return h.hexdigest()


def code_hash(code_files: list[Path], tag: str = "") -> str:
    h = hashlib.sha1(f"v{CACHE_VERSION}|{tag}".encode())
    for p in sorted(Path(c) for c in code_files):
        h.update(p.name.encode())
        h.update(p.read_bytes() if p.is_file() else b"MISSING")
    return h.hexdigest()


def _cache_key(spec: SourceSpec) -> str:
    return f"{fingerprint(spec.inputs)}:{code_hash(spec.code_files, spec.tag)}"


def _read_cache(path: Path, key: str):
    if not path.exists():
        return None
    try:
        with open(path, "rb") as f:
            doc = pickle.load(f)
        if doc.get("key") == key:
            return doc["reps"], doc["excluded"]
    except Exception:  # 깨진 캐시는 없는 것으로 본다
        pass
    return None


def _write_cache(path: Path, key: str, reps: list[Rep], excluded: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    with open(tmp, "wb") as f:
        pickle.dump({"key": key, "reps": reps, "excluded": excluded}, f, protocol=pickle.HIGHEST_PROTOCOL)
    os.replace(tmp, path)


def check_meta(reps: list[Rep]) -> None:
    """Rep.meta가 예약 키를 쓰면 ValueError(build_arrays가 meta를 덮어써 소스·운동·사람이 바뀌는 사고 방지)."""
    for r in reps:
        bad = RESERVED_META & set(r.meta)
        if bad:
            raise ValueError(f"Rep.meta가 예약 키를 씀: {sorted(bad)} ({r.source}/{r.exercise}/{r.subject})")


def default_specs() -> dict[str, SourceSpec]:
    """실데이터 소스 11개. 경로는 paths.py. 호출 시점의 paths 값을 쓴다."""
    from wom_ml.sources import attentiveskel as att
    from wom_ml.sources import mydeadlift as myd
    from wom_ml.sources.ec3d import load_ec3d
    from wom_ml.sources.fms import load_fms
    from wom_ml.sources.mendeley import load_mendeley_all
    from wom_ml.sources.mohamad import FOLDERS as MH_FOLDERS, load_mohamad
    from wom_ml.sources.own import load_own
    from wom_ml.sources.own2 import load_own2
    from wom_ml.sources.physiovision import load_physiovision
    from wom_ml.sources.rehab24_6 import load_rehab_all
    from wom_ml.sources.zenodo import load_zenodo

    code = sorted(p for d in LOADER_CODE_DIRS for p in d.glob("*.py")) + list(LOADER_CODE_FILES)
    ec3d_root, zen_root = paths.DATA_RAW / "ec3d", paths.DATA_RAW / "zenodo"
    mend_pose = [paths.MENDELEY_POSE_MV7, paths.MENDELEY_POSE]
    att_root = paths.ATTENTIVESKEL_ROOT
    specs = [
        SourceSpec("ec3d", lambda: (load_ec3d(ec3d_root, plank_windows=True), []), [ec3d_root / "data_3D.pickle"],
                   code, "plank_windows=True"),
        SourceSpec("zenodo", lambda: (load_zenodo(zen_root), []), [zen_root], code),
        SourceSpec("own", lambda: (load_own(paths.PRIVATE_OWN), []), [paths.PRIVATE_OWN], code),
        SourceSpec("own2", lambda: (load_own2(paths.PRIVATE_DEPTH3D), []), [paths.PRIVATE_DEPTH3D], code),
        SourceSpec("mendeley", lambda: load_mendeley_all(mend_pose, paths.MENDELEY_RAW), mend_pose + [paths.MENDELEY_RAW], code),
        SourceSpec("mydeadlift", lambda: myd.load_mydeadlift(paths.MYDEADLIFT_POSE, paths.MYDEADLIFT_RAW),
                   [paths.MYDEADLIFT_POSE] + [paths.MYDEADLIFT_RAW / f for f in myd.FOLDER_LABELS], code),
        SourceSpec("mohamad", lambda: load_mohamad(paths.MOHAMAD_POSE, paths.MOHAMAD_RAW),
                   [paths.MOHAMAD_POSE] + [paths.MOHAMAD_RAW / f for f in MH_FOLDERS], code),
        SourceSpec("physiovision", lambda: load_physiovision(paths.PHYSIOVISION_CSV), [paths.PHYSIOVISION_CSV], code),
        SourceSpec("fms", lambda: load_fms(paths.FMS_RAW),
                   [paths.FMS_RAW / "Experts_score.json", paths.FMS_RAW / "Skeleton data"], code),
        SourceSpec("rehab", lambda: load_rehab_all(paths.REHAB_RAW),
                   [paths.REHAB_RAW / "Segmentation.csv", paths.REHAB_RAW / "2d_joints.zip"], code),
        SourceSpec("attentiveskel", lambda: att.load_attentiveskel(att_root),
                   [att_root / att.CSV_NAME, att_root / att.TENSOR_DIR], code),
    ]
    assert tuple(s.name for s in specs) == KNOWN_SOURCES
    return {s.name: s for s in specs}


def load_all_ms(specs: dict[str, SourceSpec] | None = None, cache_dir: Path | None = None,
                use_cache: bool = True) -> tuple[list[Rep], list[dict]]:
    """모든 소스의 (Rep 목록, 제외 목록). 제외 항목에는 "source"를 붙인다. 소스 순서는 specs 순서.

    use_cache=True면 cache_dir(기본 paths.CACHE_MS)/<소스>.pkl을 쓴다. 키가 다르거나 파일이 깨졌으면 다시 읽어 덮어쓴다.
    use_cache=False면 캐시를 읽지도 쓰지도 않는다. 로더 예외는 그대로 올린다(조용한 축소 금지).
    """
    specs = default_specs() if specs is None else specs
    cache_dir = Path(paths.CACHE_MS if cache_dir is None else cache_dir)
    reps: list[Rep] = []
    excluded: list[dict] = []
    for name, spec in specs.items():
        got = None
        key = None
        if use_cache:
            key = _cache_key(spec)
            got = _read_cache(cache_dir / f"{name}.pkl", key)
        if got is None:
            rs, ex = spec.load()
            check_meta(rs)
            got = (rs, [{"source": name, **e} for e in ex])
            if use_cache:
                _write_cache(cache_dir / f"{name}.pkl", key, *got)
        reps += got[0]
        excluded += got[1]
    return reps, excluded


# ---------------------------------------------------------------- scorable·개수
def is_scorable_rep(r: Rep) -> bool:
    """채점 가능한 반복. 알려진 소스가 아니거나 train_only면 False. physiovision은 synthetic이 정확히 False여야 True."""
    if r.source not in KNOWN_SOURCES or is_train_only(r):
        return False
    if r.source == "physiovision":
        return r.meta.get("synthetic") is False
    return is_scorable(r)


def _n_views(r: Rep) -> int:
    """build_arrays가 그 반복에서 만드는 (반전 전) 샘플 수: EC3D는 yaw 방향 수, 나머지 1, 3프레임 미만은 0."""
    if len(r.seq) < 3:
        return 0
    return len(DEFAULT_YAWS) if r.source == "ec3d" else 1


def n_samples(reps: list[Rep], train: bool) -> int:
    """build_arrays(reps, train, 기본 yaws)가 만들 샘플 수(배열을 만들지 않고 센다). train이면 반전 짝으로 2배."""
    return sum(_n_views(r) for r in reps) * (2 if train else 1)


# ---------------------------------------------------------------- 묶기
def _arrays(reps: list[Rep], train: bool, seed: int):
    return build_arrays(reps, train=train, seed=seed, heads=ALL_HEAD_LABELS)


def split_fixed(reps: list[Rep], assign: dict[str, dict[str, list[str]]]) -> dict[str, list[Rep]]:
    """고정 분할 파일의 사람 배정(assign: 소스 → 분할 → [subject])을 그대로 적용한다. 조건 탐색은 다시 하지 않는다.

    지금 데이터의 (source, subject) 집합이 배정과 다르면 ValueError(새 사람·사라진 사람 목록 포함).
    """
    where: dict[tuple[str, str], str] = {}
    for src, parts in assign.items():
        for k, names in parts.items():
            if k not in SPLITS_MS:
                raise ValueError(f"고정 분할 파일에 알 수 없는 분할 이름: {k}")
            for n in names:
                if (src, n) in where:   # 같은 사람을 두 번 적으면 뒤 배정이 조용히 덮으므로 거부
                    raise ValueError(f"고정 분할 파일에 같은 사람이 두 번 있음: (source={src}, subject={n}) — "
                                     f"{where[(src, n)]}와 {k}")
                where[(src, n)] = k
    have = {(r.source, r.subject) for r in reps}
    new, gone = sorted(have - where.keys()), sorted(where.keys() - have)
    if new or gone:
        raise ValueError(f"데이터가 고정 분할과 다름. 고정 파일에 없는 새 사람 {len(new)}명: {new[:20]}, "
                         f"데이터에 없는 고정 파일의 사람 {len(gone)}명: {gone[:20]}")
    out: dict[str, list[Rep]] = {k: [] for k in SPLITS_MS}
    for r in reps:
        out[where[(r.source, r.subject)]].append(r)
    check_split_ms(out)
    return out


def build_data_ms(data_seed: int = 0, sources_out: set[str] | frozenset[str] = frozenset(), refit: bool = False,
                  include_final: bool = False, reps: list[Rep] | None = None,
                  split_file: Path | None = None) -> dict[str, tuple[np.ndarray, dict[str, np.ndarray], list[dict]]]:
    """분할 → {분할: (X, Y, meta)}. Y는 ALL_HEAD_LABELS 19개 운동 전부.

    분할: split_file(기본 paths.SPLIT_MS_JSON, 고정 파일)이 있으면 그 사람 배정을 그대로 쓰고 데이터와 어긋나면
    ValueError. 없으면 split_ms(시드 SPLIT_SEED=0)로 계산하고 warnings.warn을 낸다. 분할 JSON은 여기서 쓰지 않는다.
    **data_seed는 build_arrays의 증강 시드로만 쓰이고 분할에는 영향이 없다**(final이 시드마다 달라지지 않는다).

    기본 키: train(증강), val, test. include_final=True면 final, test_own, test_own2도(Task 21 전에는 쓰지 않는다).
    - sources_out: 그 소스의 train·val·test 사람은 학습에서 빠져 `loso_test` 키로 간다(증강 없음). 그 소스의 final은
      어디에도 넣지 않는다. 이름이 데이터에 없거나 own·own2면 ValueError.
    - refit=True: train에 val·test를 합친다(최종 관문용). **val·test 키는 결과에서 빠진다**(빈 배열이 아니라 키 자체가 없음).
      final·본인 녹화는 합치지 않는다. sources_out과 같이 쓰면 그 소스는 먼저 loso_test로 빠진 뒤에 합친다.
    - meta: 기존 키(source, exercise, subject, yaw, flip, aug_id)+Rep.meta(view 등)+scorable(bool)
      +split(그 사람의 원래 분할 이름: train·val·test·final·test_own·test_own2. refit·loso로 옮겨도 원래 이름).
    reps를 주지 않으면 load_all_ms()로 읽는다.
    """
    reps = load_all_ms()[0] if reps is None else reps
    check_meta(reps)
    sources_out = set(sources_out)
    present = {r.source for r in reps}
    if sources_out - present:
        raise ValueError(f"sources_out에 데이터에 없는 소스: {sorted(sources_out - present)}")
    if sources_out & {"own", "own2"}:
        raise ValueError("본인 녹화(own, own2)는 학습·LOSO에 쓰지 않는다")
    flagged = [dataclasses.replace(r, meta={**r.meta, "scorable": is_scorable_rep(r)}) for r in reps]
    split_file = Path(paths.SPLIT_MS_JSON if split_file is None else split_file)
    if split_file.exists():
        sp = split_fixed(flagged, json.loads(split_file.read_text(encoding="utf8"))["assign"])
    else:
        warnings.warn(f"고정 분할 파일이 없어 분할을 새로 계산한다(시드 {SPLIT_SEED}): {split_file}", stacklevel=2)
        sp = split_ms(flagged, seed=SPLIT_SEED, save_to=None)
    # 원래 분할 이름을 meta["split"]에 남긴다(refit·loso로 합쳐져도 그대로). select_train의 오염 검사가 쓴다.
    sp = {k: [dataclasses.replace(r, meta={**r.meta, "split": k}) for r in rs] for k, rs in sp.items()}

    parts = {k: [r for r in sp[k] if r.source not in sources_out] for k in ("train", "val", "test")}
    loso = [r for k in ("train", "val", "test") for r in sp[k] if r.source in sources_out]
    if refit:
        parts = {"train": parts["train"] + parts["val"] + parts["test"]}
    out = {k: _arrays(rs, k == "train", data_seed) for k, rs in parts.items()}
    if sources_out:
        out["loso_test"] = _arrays(loso, False, data_seed)
    if include_final:
        for k in ("final", "test_own", "test_own2"):
            out[k] = _arrays([r for r in sp[k] if r.source not in sources_out], False, data_seed)
    return out


# ---------------------------------------------------------------- 요약
def label_counts_all(reps: list[Rep]) -> dict:
    """운동별 {n, 칸: {pos, neg, unknown}} (ALL_HEAD_LABELS 전체)."""
    out = {}
    for ex, cols in ALL_HEAD_LABELS.items():
        rs = [r for r in reps if r.exercise == ex]
        if rs:
            out[ex] = {"n": len(rs), **{c: {"pos": sum(1 for r in rs if r.labels.get(c) == 1),
                                            "neg": sum(1 for r in rs if r.labels.get(c) == 0),
                                            "unknown": sum(1 for r in rs if r.labels.get(c, -1) < 0)} for c in cols}}
    return out


def _by_ex(reps: list[Rep]) -> dict:
    return dict(sorted(collections.Counter(f"{r.source}/{r.exercise}" for r in reps).items()))


def summarize_ms(reps: list[Rep], excluded: list[dict], split_out: Path | None = None, seed: int = SPLIT_SEED) -> dict:
    """새로 계산한 분할(split_out을 주면 JSON도 기록)·소스·운동별 개수와 라벨 분포. 좌표·개인 녹화 사람 이름은 넣지 않는다.

    결과의 "split_json"에 분할 JSON 내용 전체가 들어간다(--freeze가 이것을 쓴다)."""
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td) / "split_ms.json"
        sp = split_ms(reps, seed=seed, save_to=tmp)
        split_js = json.loads(tmp.read_text(encoding="utf8"))
    if split_out is not None:
        split_out = Path(split_out)
        split_out.parent.mkdir(parents=True, exist_ok=True)
        split_out.write_text(json.dumps(split_js, ensure_ascii=False, indent=2), encoding="utf8")
    private = {"own", "own2"}
    res: dict = {
        "seed": seed,
        "n_reps": len(reps),
        "sources": {s: {"reps": sum(1 for r in reps if r.source == s),
                        "scorable_reps": sum(1 for r in reps if r.source == s and is_scorable_rep(r)),
                        **({} if s in private else {"people": len({r.subject for r in reps if r.source == s})})}
                    for s in sorted({r.source for r in reps})},
        "excluded": {s: {"n": sum(1 for e in excluded if e.get("source") == s),
                         "reasons": dict(collections.Counter(str(e.get("reason")) for e in excluded if e.get("source") == s))}
                     for s in sorted({e.get("source") for e in excluded if e.get("source")})},
        "unmet": split_js["unmet"],
        "split_attempts": split_js["attempts"],
        "splits": {},
    }
    res["split_json"] = split_js
    for k in SPLITS_MS:
        rs = sp[k]
        train = k == "train"
        res["splits"][k] = {
            "reps": _by_ex(rs),
            "scorable_reps": sum(1 for r in rs if is_scorable_rep(r)),
            "labels": label_counts_all(rs),
            "people": {s: len({r.subject for r in rs if r.source == s}) for s in sorted({r.source for r in rs})
                       if s not in private},
            "samples": n_samples(rs, train),
            "samples_by_exercise": {ex: n_samples([r for r in rs if r.exercise == ex], train)
                                    for ex in sorted({r.exercise for r in rs})},
        }
    fin: dict = {}
    for r in sp["final"]:
        if not is_scorable_rep(r):
            continue
        a = r.labels.get("anyError", -1)
        d = fin.setdefault(r.exercise, {"normal": 0, "error": 0, "unknown": 0})
        d["normal" if a == 0 else "error" if a == 1 else "unknown"] += 1
    res["final_by_exercise"] = dict(sorted(fin.items()))
    return res


def freeze_split(split_js: dict, target: Path, force: bool = False) -> bool:
    """분할 JSON을 고정 파일(target)에 쓴다. 이미 있고 내용이 다르면 force 없이는 ValueError. 썼으면 True, 같아서 그대로면 False."""
    target = Path(target)
    if target.exists():
        if json.loads(target.read_text(encoding="utf8")) == split_js:
            return False
        if not force:
            raise ValueError(f"{target}에 다른 고정 분할이 이미 있다. 덮어쓰려면 --force")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(split_js, ensure_ascii=False, indent=2), encoding="utf8")
    return True


def main(argv=None):
    ap = argparse.ArgumentParser(description="모델 선정 데이터 묶기·요약")
    ap.add_argument("--summary", action="store_true", help="개수·라벨 분포를 --out에 저장(분할 파일은 쓰지 않음)")
    ap.add_argument("--out", type=Path, default=paths.RUNS_MS / "dataset_summary.json")
    ap.add_argument("--split-out", type=Path, default=None, help="새로 계산한 분할을 시험용으로 이 경로에 저장(선택)")
    ap.add_argument("--freeze", action="store_true", help="분할을 고정 파일(configs/split_ms.json)에 쓴다")
    ap.add_argument("--force", action="store_true", help="--freeze가 내용이 다른 기존 고정 파일을 덮어쓰게 한다")
    ap.add_argument("--no-cache", action="store_true", help="로더 캐시를 쓰지 않는다")
    a = ap.parse_args(argv)
    if not a.summary:
        ap.print_help()
        return
    reps, excluded = load_all_ms(use_cache=not a.no_cache)
    res = summarize_ms(reps, excluded, a.split_out)
    wrote = [str(a.out)]
    if a.freeze and freeze_split(res["split_json"], paths.SPLIT_MS_JSON, force=a.force):
        wrote.append(str(paths.SPLIT_MS_JSON))
    a.out.parent.mkdir(parents=True, exist_ok=True)
    summary = {k: v for k, v in res.items() if k != "split_json"}  # 사람 배정 전체는 요약에 넣지 않는다
    a.out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf8")
    if a.split_out:
        wrote.append(str(a.split_out))
    print(json.dumps({"n_reps": res["n_reps"], "sources": res["sources"], "final_by_exercise": res["final_by_exercise"],
                      "unmet": res["unmet"], "wrote": wrote}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
