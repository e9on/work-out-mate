"""Mendeley 스쿼트 영상 → RTMPose-m Halpe26 2D 포즈 JSON.

받은 영상은 신뢰하지 않는 데이터라 이 스크립트를 영상 폴더가 아닌 곳에 두고, 영상 경로는 인자로 받는다.
포즈 추출용 가상환경(rtmlib, onnxruntime CPU, cv2)의 python으로 실행한다. wom_ml은 import하지 않는다.

  python extract_mendeley_pose.py --out-dir ml/data/interim/mendeley_pose [--stride 2] 영상1.mp4 영상2.mp4 ...
  python extract_mendeley_pose.py --out-dir ... --video-root ml/data/raw/mendeley_mv7/squat   # 아래 mp4 전부

출력 <out-dir>/<영상이름>.json: {file, fps, stride, w, h, n_src_frames, frames:[{t(ms, 실제 프레임 시각), k|null, s|null}]}
- YOLOX-m(humanart)로 사람을 찾아 가장 큰 상자 하나를 RTMPose-m(Halpe26 256x192)에 넣는다. 못 찾으면 k=s=null.
  검출기가 프레임당 0.09초로 느려서(포즈는 0.013초), 이후 프레임은 직전 키포인트로 만든 상자(15% 여유)를 쓰고
  30프레임마다 또는 믿을 점이 8개 미만이면 다시 검출한다(영상에 사람이 한 명인 데이터라 가능).
- stride N이면 N프레임마다 하나만 처리한다(t는 실제 프레임 시각이라 시간 간격이 유지된다).
- 이미 JSON이 있으면 건너뛴다. 영상별 프레임 수·처리 시간·실패는 <out-dir>/_summary.json에 모은다.
- 모델은 ~/.cache/rtmlib/hub/checkpoints의 로컬 파일만 쓴다(없으면 다운로드하지 않고 실패한다).
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np

CKPT = Path.home() / ".cache" / "rtmlib" / "hub" / "checkpoints"
DET_ONNX = CKPT / "yolox_m_8xb8-300e_humanart-c2c7a14a.onnx"
POSE_ONNX = CKPT / "rtmpose-m_simcc-body7_pt-body7-halpe26_700e-256x192-4d3e73dd_20230605.onnx"


def build_models():
    from rtmlib import YOLOX, RTMPose
    for p in (DET_ONNX, POSE_ONNX):
        if not p.exists():
            raise FileNotFoundError(f"모델 파일 없음(다운로드하지 않음): {p}")
    det = YOLOX(str(DET_ONNX), model_input_size=(640, 640), backend="onnxruntime", device="cpu")
    pose = RTMPose(str(POSE_ONNX), model_input_size=(192, 256), to_openpose=False,
                   backend="onnxruntime", device="cpu")
    return det, pose


def pick_person(bboxes: np.ndarray):
    """가장 넓이가 큰 상자 하나. 없으면 None."""
    if bboxes is None or len(bboxes) == 0:
        return None
    b = np.asarray(bboxes)[:, :4]
    return b[int(np.argmax((b[:, 2] - b[:, 0]) * (b[:, 3] - b[:, 1])))][None]


def box_from_keypoints(kp: np.ndarray, sc: np.ndarray, w: int, h: int, thr: float = 0.3, pad: float = 0.15):
    """직전 프레임 키포인트에서 다음 프레임용 상자(추적). 믿을 만한 점이 8개 미만이면 None(→ 다시 검출)."""
    ok = sc > thr
    if ok.sum() < 8:
        return None
    x, y = kp[ok, 0], kp[ok, 1]
    x0, y0, x1, y1 = x.min(), y.min(), x.max(), y.max()
    px, py = (x1 - x0) * pad, (y1 - y0) * pad
    return np.array([[max(x0 - px, 0), max(y0 - py, 0), min(x1 + px, w - 1), min(y1 + py, h - 1)]])


REDETECT_EVERY = 30  # 처리한 프레임 기준 이 간격마다 검출기를 다시 돌려 추적이 어긋나는 것을 막는다


def extract_video(video: Path, models, stride: int) -> dict:
    import cv2
    det, pose = models
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise RuntimeError("영상을 열 수 없음")
    fps = cap.get(cv2.CAP_PROP_FPS) or 0.0
    if fps <= 0:
        raise RuntimeError("fps를 읽을 수 없음")
    frames, i, n_det = [], 0, 0
    w = h = 0
    box, since = None, 0
    while True:
        ok, img = cap.read()
        if not ok:
            break
        h, w = img.shape[:2]
        if i % stride == 0:
            if box is None or since >= REDETECT_EVERY:
                box, since = pick_person(det(img)), 0
                n_det += 1
            if box is None:
                frames.append({"t": i * 1000.0 / fps, "k": None, "s": None})
            else:
                kp, sc = pose(img, bboxes=box)
                frames.append({"t": i * 1000.0 / fps, "k": np.round(kp[0], 2).tolist(),
                               "s": np.round(sc[0], 4).tolist()})
                box = box_from_keypoints(kp[0], sc[0], w, h)  # 못 믿으면 None → 다음 프레임에 다시 검출
                since += 1
        i += 1
    cap.release()
    if i == 0:
        raise RuntimeError("프레임이 없음")
    return {"file": video.name, "fps": fps, "stride": stride, "w": w, "h": h, "n_src_frames": i, "n_detector_calls": n_det,
            "frames": frames}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("videos", nargs="*", type=Path)
    ap.add_argument("--video-root", type=Path, help="이 폴더 아래 mp4 전부(이름순)")
    ap.add_argument("--out-dir", type=Path, required=True)
    ap.add_argument("--stride", type=int, default=1, help="N프레임마다 하나만 처리(기본 1=전부)")
    args = ap.parse_args(argv)
    vids = list(args.videos)
    if args.video_root:
        vids += sorted(args.video_root.glob("**/*.mp4"), key=lambda p: p.name)
    if not vids:
        ap.error("영상이 없음")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    summary_path = args.out_dir / "_summary.json"
    summary = json.loads(summary_path.read_text(encoding="utf8")) if summary_path.exists() else {}
    models = None
    for n, v in enumerate(vids, start=1):
        out = args.out_dir / (v.stem + ".json")
        if out.exists():
            print(f"[{n}/{len(vids)}] 건너뜀(이미 있음): {v.name}", flush=True)
            continue
        if models is None:
            models = build_models()
        t0 = time.time()
        try:
            res = extract_video(v, models, args.stride)
        except Exception as e:  # 영상 하나가 실패해도 나머지는 계속
            summary[v.name] = {"status": "failed", "error": f"{type(e).__name__}: {e}"}
            print(f"[{n}/{len(vids)}] 실패 {v.name}: {e}", flush=True)
        else:
            out.write_text(json.dumps(res, separators=(",", ":")), encoding="utf8")
            missing = sum(f["k"] is None for f in res["frames"])
            summary[v.name] = {"status": "ok", "n_src_frames": res["n_src_frames"], "n_processed": len(res["frames"]),
                               "n_no_person": missing, "stride": args.stride, "fps": res["fps"],
                               "seconds": round(time.time() - t0, 1)}
            print(f"[{n}/{len(vids)}] {v.name}: {len(res['frames'])}프레임, 사람 못 찾음 {missing}, "
                  f"{time.time() - t0:.0f}초", flush=True)
        summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
