"""보조 평가(설계 6.4, Task 20): 흔들림(반전·자르기·밝기·프레임 건너뛰기) 판정 바뀜 비율, 추출·반복 자르기 실패율,
CPU 1스레드 ONNX 처리 시간, 참고 평가 점수. 순위·선정에는 쓰지 않고 보고서의 보조 표로만 쓴다.

입력 모양으로 관절/영상을 가른다: 관절 (...,T,17,3), 영상 (...,16,3,H,W) uint8. 샘플 하나(ndim 작음)도 받는다.
"""
from __future__ import annotations

import importlib.util
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Callable, Literal

import numpy as np

from wom_ml import skeleton as sk

Kind = Literal["flip", "crop5", "bright20", "skip1"]
KINDS = ("flip", "crop5", "bright20", "skip1")
CROP = 0.05
BRIGHT = 0.20
CHUNK = 64
_BENCH_PY = Path(__file__).resolve().parents[1] / "scripts" / "ort_bench.py"


def is_joint(x: np.ndarray) -> bool:
    return x.ndim >= 3 and x.shape[-1] == 3 and x.shape[-2] == 17


def perturb(x, kind: str, rng: np.random.Generator):
    """흔들림 하나를 입력에 더한다(원본은 건드리지 않는다).
    flip: 좌우 반전(두 번 하면 원본). crop5: 화면 가장자리 5% 자르기 - 관절은 [-1,1] 정규화 좌표에서 5% 작은 창을
    무작위 위치에 두고 창 밖 관절을 conf 0으로(잘려 안 보임), 영상은 95% 창을 무작위로 잘라 다시 키운다.
    bright20: 밝기 x1.2 또는 x0.8(샘플마다 무작위), **영상만**. skip1: 프레임 하나를 빼고 뒤를 당긴 뒤 마지막 프레임을
    되풀이해 길이를 유지(프레임 유실)."""
    if kind not in KINDS:
        raise ValueError(f"알 수 없는 흔들림: {kind}")
    x = np.asarray(x)
    joint = is_joint(x)
    if kind == "bright20" and joint:
        raise ValueError("밝기는 영상만 바꾼다")
    single = x.ndim == (3 if joint else 4)
    b = x[None] if single else x
    b = np.array(b, copy=True)
    n = len(b)
    if kind == "flip":
        if joint:
            b[..., 0] *= -1
            for a, c in sk.FLIP_PAIRS:
                b[..., [a, c], :] = b[..., [c, a], :]
            b[..., 0] += 0.0   # -0.0 -> 0.0
        else:
            b = np.ascontiguousarray(b[..., ::-1])
    elif kind == "skip1":
        T = b.shape[1]
        for i in range(n):
            k = int(rng.integers(0, T - 1))
            b[i] = np.concatenate([b[i, :k], b[i, k + 1:], b[i, -1:]], axis=0)
    elif kind == "crop5" and joint:
        o = rng.uniform(-CROP, CROP, (n, 1, 1, 2))
        xy = (b[..., :2] - o) / (1.0 - CROP)
        out = (np.abs(xy) > 1.0).any(axis=-1)
        b[..., :2] = np.where(out[..., None], 0.0, xy)
        b[..., 2] = np.where(out, 0.0, b[..., 2])
    elif kind == "crop5":
        import torch
        import torch.nn.functional as F
        H, W = b.shape[-2:]
        h, w = int(round(H * (1 - CROP))), int(round(W * (1 - CROP)))
        for i in range(n):
            y0, x0 = int(rng.integers(0, H - h + 1)), int(rng.integers(0, W - w + 1))
            t = torch.from_numpy(b[i, ..., y0:y0 + h, x0:x0 + w].astype(np.float32))
            t = F.interpolate(t, size=(H, W), mode="bilinear", align_corners=False)
            b[i] = t.round().clamp(0, 255).numpy().astype(np.uint8)
    else:  # bright20
        f = rng.choice([1 - BRIGHT, 1 + BRIGHT], size=n).reshape((n,) + (1,) * (b.ndim - 1))
        b = np.clip(b.astype(np.float32) * f, 0, 255).round().astype(np.uint8)
    return b[0] if single else b


def _sample(X: dict, exercises, n: int, seed: int) -> dict[str, np.ndarray]:
    """운동 합쳐 최대 n행을 비복원 추출(시드 고정). {운동: 정렬된 행 번호}."""
    pairs = [(ex, i) for ex in exercises for i in range(len(X[ex]))]
    if len(pairs) > n:
        sel = np.random.default_rng(seed).choice(len(pairs), size=n, replace=False)
        pairs = [pairs[j] for j in sorted(sel)]
    out: dict[str, list[int]] = {}
    for ex, i in pairs:
        out.setdefault(ex, []).append(i)
    return {ex: np.asarray(v) for ex, v in out.items()}


def flip_rate_detail(model, X: dict, kinds, n: int = 2000, seed: int = 0) -> dict:
    """{흔들림: {운동: {"changed", "n"}}}. model.predict_any(운동, 입력 배치) -> bool 배열(anyError 판정),
    model.exercises가 머리 있는 운동. 모델에 머리가 없는 운동은 뺀다. 배치 64씩 처리(영상 메모리)."""
    have = set(model.exercises)
    exs = [e for e in X if e in have and len(X[e])]
    rows = _sample(X, exs, n, seed)
    rngs = {k: np.random.default_rng([seed, i]) for i, k in enumerate(kinds)}
    res = {k: {ex: {"changed": 0, "n": 0} for ex in rows} for k in kinds}
    for ex, idx in rows.items():
        for a in range(0, len(idx), CHUNK):
            xb = np.asarray(X[ex][idx[a:a + CHUNK]])
            base = np.asarray(model.predict_any(ex, xb), dtype=bool)
            for k in kinds:
                new = np.asarray(model.predict_any(ex, perturb(xb, k, rngs[k])), dtype=bool)
                res[k][ex]["changed"] += int((new != base).sum())
                res[k][ex]["n"] += len(xb)
    return res


def flip_rate(model, X: dict, kinds, n: int = 2000, seed: int = 0) -> dict[str, float | None]:
    """anyError 판정이 바뀌는 비율 {흔들림: 비율}. 행이 없으면 None."""
    d = flip_rate_detail(model, X, kinds, n, seed)
    out = {}
    for k, per in d.items():
        tot = sum(v["n"] for v in per.values())
        out[k] = sum(v["changed"] for v in per.values()) / tot if tot else None
    return out


class DecisionModel:
    """채점 closure(predict(split) -> {운동: 확률})와 임계값을 flip_rate가 쓰는 모양으로 감싼다."""

    def __init__(self, predict: Callable, thresholds: dict, exercises, heads: dict[str, list[str]]):
        self.predict, self.thresholds, self.exercises, self.heads = predict, thresholds, list(exercises), heads

    def predict_any(self, ex: str, X) -> np.ndarray:
        cols = self.heads[ex]
        j = cols.index("anyError")
        split = (X, {ex: np.zeros((len(X), len(cols)), np.int8)}, [{} for _ in range(len(X))])
        p = np.asarray(self.predict(split)[ex])[:, j]
        return p >= float(self.thresholds[ex]["anyError"])


def failure_rate(extract_summary: dict, segment_excluded: list[dict]) -> dict:
    """추출 요약(extract_pose의 _summary.json: 영상 -> {status, n_processed, n_no_person})과 반복 자르기 제외 목록
    ([{file, reason}])으로 실패율을 낸다. 영상 단위: 추출 실패, 사람 못 찾은 프레임 비율, 반복 0이라 제외된 영상,
    끝까지 쓸 수 있는 영상. overall_fail_rate = 1 - 쓸 수 있는 영상/전체."""
    n = len(extract_summary)
    failed = [k for k, v in extract_summary.items() if v.get("status") != "ok"]
    ok = {k: v for k, v in extract_summary.items() if v.get("status") == "ok"}
    excl_files = {e["file"] for e in segment_excluded if e["file"] in ok}
    reasons: dict[str, int] = {}
    if failed:
        reasons["추출 실패"] = len(failed)
    for e in segment_excluded:
        if e["file"] in ok:
            reasons[e["reason"]] = reasons.get(e["reason"], 0) + 1
    frames = sum(v.get("n_processed", 0) for v in ok.values())
    nop = sum(v.get("n_no_person", 0) for v in ok.values())
    usable = len(ok) - len(excl_files)
    return {"n_videos": n, "n_extract_failed": len(failed), "extract_fail_rate": len(failed) / n if n else None,
            "no_person_frame_rate": nop / frames if frames else None,
            "n_segment_excluded": len(excl_files), "n_usable": usable,
            "overall_fail_rate": 1 - usable / n if n else None, "reasons": reasons}


def _pct(a, q):
    return float(np.percentile(np.asarray(a, dtype=np.float64), q))


def find_ort_python() -> str | None:
    """onnxruntime이 있는 파이썬: 지금 것이면 현재 인터프리터, 아니면 환경변수 WOM_ORT_PYTHON."""
    if importlib.util.find_spec("onnxruntime") is not None:
        return sys.executable
    return os.environ.get("WOM_ORT_PYTHON") or None


def _default_bench(path: Path, inputs: dict, threads: int, n: int) -> list[float]:
    py = find_ort_python()
    if py is None:
        raise RuntimeError("onnxruntime이 없음 - pip install onnxruntime 하거나 WOM_ORT_PYTHON에 "
                           "onnxruntime이 든 파이썬 경로를 줄 것")
    with tempfile.TemporaryDirectory() as td:
        npz = Path(td) / "in.npz"
        np.savez(npz, **inputs)
        try:
            r = subprocess.run([py, "-I", str(_BENCH_PY), str(path), str(npz), str(threads), str(n)],
                               capture_output=True, text=True, timeout=1800)
        except subprocess.TimeoutExpired as e:   # 호출자가 RuntimeError를 받아 torch 대체로 간다
            raise RuntimeError("ort_bench 시간 초과(1800초)") from e
    if r.returncode:
        raise RuntimeError(f"ort_bench 실패: {r.stderr[-400:]}")
    return json.loads(r.stdout.strip().splitlines()[-1])


def onnx_latency(model, example, threads: int = 1, n: int = 50, bench: Callable | None = None) -> dict:
    """모델(nn.Module, forward(x) -> 로짓)을 ONNX로 내보내 CPU 1스레드로 n번 돌린 시간(ms)과 파일 크기(MB).
    example은 배치 1짜리 입력 텐서(반복 1회). 시간에는 **모델 forward만** 들어간다: 영상은 uint8->실수 정규화가
    forward 안에 있으면 포함, 프레임 읽기·자르기·RTMPose는 제외. PoseC3D 열 지도는 forward 안이면 포함.
    ONNX로 못 내보내면 backend "export_failed"와 error를 돌려준다(호출자가 torch 대체 측정을 결정)."""
    import torch
    model = model.eval().cpu()
    ex = tuple(example) if isinstance(example, (tuple, list)) else (example,)
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "m.onnx"
        try:
            with torch.no_grad():
                torch.onnx.export(model, ex, str(p), input_names=[f"x{i}" for i in range(len(ex))],
                                  opset_version=17, dynamo=False)
        except Exception as e:  # 지원 안 되는 연산 등
            msg = str(e).splitlines()[0] if str(e) else ""
            return {"backend": "export_failed", "ms_p50": None, "ms_p90": None, "size_mb": None,
                    "error": f"{type(e).__name__}: {msg}"}
        size = p.stat().st_size / 2**20
        inputs = {f"x{i}": t.detach().cpu().numpy() for i, t in enumerate(ex)}
        ms = (bench or _default_bench)(p, inputs, threads, n)
    return {"backend": "onnxruntime", "threads": threads, "n": len(ms), "ms_p50": _pct(ms, 50),
            "ms_p90": _pct(ms, 90), "size_mb": size}


class torch_threads:
    """with 안에서만 torch 스레드 수를 바꾸고 나올 때 원래대로 되돌린다(재학습·perturb가 느려지지 않게)."""

    def __init__(self, n: int):
        self.n = n

    def __enter__(self):
        import torch
        self.old = torch.get_num_threads()
        torch.set_num_threads(self.n)
        return self

    def __exit__(self, *exc):
        import torch
        torch.set_num_threads(self.old)
        return False


def torch_latency(model, example, threads: int = 1, n: int = 50) -> dict:
    """ONNX를 못 쓸 때의 대체: torch CPU 1스레드. size_mb는 파라미터 바이트(ONNX 크기와 다름을 backend로 표시)."""
    import time

    import torch
    model = model.eval().cpu()
    ex = tuple(example) if isinstance(example, (tuple, list)) else (example,)
    ms = []
    with torch_threads(threads), torch.no_grad():
        for i in range(n + 3):
            t = time.perf_counter()
            model(*ex)
            if i >= 3:
                ms.append((time.perf_counter() - t) * 1000)
    size = sum(p.numel() * p.element_size() for p in model.parameters()) / 2**20
    return {"backend": "torch_cpu", "threads": threads, "n": n, "ms_p50": _pct(ms, 50), "ms_p90": _pct(ms, 90),
            "size_mb": size}


def reference_scores(y, p, thr: float) -> dict:
    """참고 평가 한 묶음(사진): anyError AUC·재현율·정상 헛경보율. 한쪽 클래스만 있으면 AUC None."""
    from sklearn.metrics import roc_auc_score
    y, p = np.asarray(y).astype(int), np.asarray(p, dtype=np.float64)
    pred = p >= thr
    pos, neg = y == 1, y == 0
    return {"n": int(len(y)), "n_pos": int(pos.sum()), "n_neg": int(neg.sum()),
            "auc": float(roc_auc_score(y, p)) if pos.any() and neg.any() else None,
            "recall": float(pred[pos].mean()) if pos.any() else None,
            "normal_false_alarm_rate": float(pred[neg].mean()) if neg.any() else None}
