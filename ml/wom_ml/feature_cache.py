"""고정 몸통(probe) 특징 캐시 — 설계 3절 #5.

probe 단계는 몸통이 바뀌지 않으므로 몸통 출력(시간 평균, 관절 유지 (N,17,512))을 한 번만 계산해
ml/data/interim/feat_cache/<key>.npy(git 밖)에 두고 다시 쓴다. 증강은 build_arrays가 미리 만든 고정 배열이라
같은 입력 배열이면 같은 특징이다.

key = <가중치 해시 16자>_<입력 배열 해시 16자>_joint
- 가중치 해시: 가중치 파일의 sha256 앞 16자(weights=None인 테스트 모델은 몸통 값의 sha256).
  모델이 읽은 뒤 몸통이 바뀌었으면(지문이 다르면) 파일 해시가 몸통을 대표하지 못하므로 ValueError.
- 입력 해시: 배열 모양·dtype·바이트의 sha256 앞 16자.
"""
from __future__ import annotations

import hashlib
import os
from pathlib import Path

import numpy as np
import torch

from wom_ml import paths

CACHE_DIR = paths.DATA_INTERIM / "feat_cache"
_FILE_SHA: dict[tuple[str, int, int], str] = {}  # (경로, 크기, 수정 시각) -> sha256 16자


def _file_sha16(path: Path) -> str:
    st = path.stat()
    k = (str(path.resolve()), st.st_size, st.st_mtime_ns)
    if k not in _FILE_SHA:
        h = hashlib.sha256()
        with open(path, "rb") as f:
            for chunk in iter(lambda: f.read(1 << 20), b""):
                h.update(chunk)
        _FILE_SHA[k] = h.hexdigest()[:16]
    return _FILE_SHA[k]


def array_sha16(X: np.ndarray) -> str:
    a = np.ascontiguousarray(X)
    h = hashlib.sha256()
    h.update(f"{a.shape}|{a.dtype.str}".encode("utf8"))
    h.update(a.tobytes())
    return h.hexdigest()[:16]


def weights_sha16(model) -> str:
    """가중치 해시. 읽은 뒤 몸통이 바뀌었으면 ValueError(캐시가 다른 몸통의 특징을 돌려주지 않게)."""
    if model.backbone_fingerprint() != model.loaded_fingerprint:
        raise ValueError("가중치를 읽은 뒤 몸통 값이 바뀌어 가중치 파일 해시로 특징 캐시를 쓸 수 없음")
    if model.weights_path is None:
        return model.loaded_fingerprint
    return _file_sha16(Path(model.weights_path))


def feature_key(model, X: np.ndarray) -> str:
    return f"{weights_sha16(model)}_{array_sha16(X)}_joint"


@torch.no_grad()
def _compute(model, X: np.ndarray, device, batch_size: int) -> np.ndarray:
    was_training = model.training
    model.eval()
    out = []
    try:
        for i in range(0, len(X), batch_size):
            xb = torch.as_tensor(X[i:i + batch_size], device=device)
            out.append(model.features_joint(xb).float().cpu().numpy())
    finally:
        model.train(was_training)
    if not out:
        return np.zeros((0, 17, 512), np.float32)
    return np.concatenate(out).astype(np.float32)


def cached_features(model, X: np.ndarray, key: str, device=None, batch_size: int = 256,
                    cache_dir: Path | None = None) -> np.ndarray:
    """고정 몸통 특징 (N,17,512) float32. <cache_dir>/<key>.npy가 있으면 읽고, 없으면 계산해 저장한다.

    probe(몸통 고정) 모델만 받는다. device를 주지 않으면 모델 파라미터가 있는 장치에서 배치로 계산한다.
    """
    if getattr(model, "freeze", None) != "probe":
        raise ValueError(f"특징 캐시는 몸통이 고정된 probe 모델만(받은 freeze={getattr(model, 'freeze', None)})")
    d = Path(cache_dir) if cache_dir is not None else CACHE_DIR
    path = d / f"{key}.npy"
    want = (len(X), 17, 512)
    if path.is_file():
        F = np.load(path, allow_pickle=False)
        if F.shape != want or F.dtype != np.float32:
            raise ValueError(f"캐시 파일 모양이 맞지 않음: {path} {F.shape} {F.dtype}, 기대 {want}")
        return F
    if device is None:
        device = next(model.parameters()).device
    F = _compute(model, X, torch.device(device), batch_size)
    d.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.stem + f".tmp{os.getpid()}.npy")
    np.save(tmp, F)
    os.replace(tmp, path)  # 다 쓴 뒤에만 이름을 바꿔 반쯤 쓴 캐시를 읽지 않게
    return F
