"""영상 → RTMPose-m Halpe26 2D 포즈 JSON (extract_mendeley_pose.py 일반화판, 사람 상자도 저장).

받은 영상은 신뢰하지 않는 데이터라 이 스크립트를 영상 폴더가 아닌 곳에 두고, 영상 경로는 인자로 받는다.
포즈 추출용 가상환경(rtmlib, onnxruntime CPU, cv2)의 python으로 실행한다. wom_ml은 import하지 않는다.

  python extract_pose.py --video-root ml/data/raw/mendeley_mv7 --out-dir ml/data/interim/pose/mendeley_mv7 [--stride 1]
  python extract_pose.py --out-dir ... [--glob "**/*.mp4"] [--legacy-dir ml/data/interim/mendeley_pose] 영상1.mp4 ...

출력 <out-dir>/<원본 상대경로를 __로 이은 이름>.json
  {file, fps, stride, w, h, n_src_frames, n_detector_calls, frames:[{t(ms), k|null, s|null, box|null}]}
- box [x0,y0,x1,y1]은 그 프레임 포즈 추정에 쓴 사람 상자(클립 자르기용). 사람을 못 찾으면 null.
- 검출·추적 로직은 extract_mendeley_pose.py와 같다(YOLOX-m 가장 큰 상자 -> RTMPose-m, 30프레임마다 재검출).
- 이미 JSON이 있으면 건너뛴다. --legacy-dir에 <영상 stem>.json이 있어도 건너뛴다(기존 Mendeley 스쿼트 재사용).
- 확장자 .mp4/.mov(대소문자 무시)만 쓰고 .bad_hash 같은 파일은 무시한다.
- 영상별 처리 시간·실패는 <out-dir>/_summary.json에 모은다.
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
VIDEO_EXTS = {".mp4", ".mov"}
REDETECT_EVERY = 30  # 처리한 프레임 기준 이 간격마다 검출기를 다시 돌려 추적이 어긋나는 것을 막는다


def output_name(video: Path, root: Path | None) -> str:
    """원본 상대경로(root 기준)를 __로 이은 JSON 이름. root가 없거나 밖이면 파일 이름만 쓴다."""
    parts = (video.name,)
    if root is not None:
        try:
            parts = video.relative_to(root).parts
        except ValueError:
            pass
    parts = parts[:-1] + (Path(parts[-1]).stem,)
    return "__".join(parts) + ".json"


def is_video(p: Path) -> bool:
    return p.is_file() and p.suffix.lower() in VIDEO_EXTS


def find_videos(root: Path, pattern: str = "**/*") -> list[Path]:
    """root 아래 mp4/mov(대소문자 무시)를 경로순으로. .bad_hash 등 다른 확장자는 제외."""
    return sorted((p for p in root.glob(pattern) if is_video(p)), key=lambda p: p.as_posix())


def should_skip(out_dir: Path, name: str, video: Path, legacy_dir: Path | None = None) -> bool:
    if (out_dir / name).exists():
        return True
    return legacy_dir is not None and (legacy_dir / (video.stem + ".json")).exists()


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
    """직전 프레임 키포인트에서 다음 프레임용 상자(추적). 믿을 만한 점이 8개 미만이면 None(-> 다시 검출)."""
    ok = sc > thr
    if ok.sum() < 8:
        return None
    x, y = kp[ok, 0], kp[ok, 1]
    x0, y0, x1, y1 = x.min(), y.min(), x.max(), y.max()
    px, py = (x1 - x0) * pad, (y1 - y0) * pad
    return np.array([[max(x0 - px, 0), max(y0 - py, 0), min(x1 + px, w - 1), min(y1 + py, h - 1)]])


def extract_video(video: Path, models, stride: int, f0: int | None = None, f1: int | None = None) -> dict:
    """f0·f1(영상 프레임 번호, f1 포함)을 주면 그 구간만 처리한다(MM-Fit처럼 긴 영상의 운동 구간). 이때 JSON의 프레임 i는
    영상 프레임 f0 + i*stride이고 t(ms)는 구간 시작 기준이다."""
    import cv2
    det, pose = models
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise RuntimeError("영상을 열 수 없음")
    fps = cap.get(cv2.CAP_PROP_FPS) or 0.0
    if fps <= 0:
        raise RuntimeError("fps를 읽을 수 없음")
    if f0:
        cap.set(cv2.CAP_PROP_POS_FRAMES, int(f0))
    limit = None if f1 is None else int(f1) - int(f0 or 0) + 1
    frames, i, n_det = [], 0, 0
    w = h = 0
    box, since = None, 0
    while limit is None or i < limit:
        ok, img = cap.read()
        if not ok:
            break
        h, w = img.shape[:2]
        if i % stride == 0:
            if box is None or since >= REDETECT_EVERY:
                box, since = pick_person(det(img)), 0
                n_det += 1
            if box is None:
                frames.append({"t": i * 1000.0 / fps, "k": None, "s": None, "box": None})
            else:
                used = np.round(box[0], 1).tolist()  # 이 프레임에 쓴 상자
                kp, sc = pose(img, bboxes=box)
                frames.append({"t": i * 1000.0 / fps, "k": np.round(kp[0], 2).tolist(),
                               "s": np.round(sc[0], 4).tolist(), "box": used})
                box = box_from_keypoints(kp[0], sc[0], w, h)  # 못 믿으면 None -> 다음 프레임에 다시 검출
                since += 1
        i += 1
    cap.release()
    if i == 0:
        raise RuntimeError("프레임이 없음")
    return {"file": video.name, "fps": fps, "stride": stride, "w": w, "h": h, "n_src_frames": i,
            "n_detector_calls": n_det, "frame0": int(f0 or 0), "frames": frames}


def extract_images(items: list[dict], root: Path, out_file: Path, models, save_every: int = 200) -> dict:
    """사진(참고 평가용)마다 RTMPose 관절. items: [{rel, ...}]. out_file: {rel: {k, s, box} | null(사람 못 찾음) | {"error"}}.
    있는 항목은 건너뛰고 save_every장마다 저장한다."""
    import cv2
    det, pose = models
    res = json.loads(out_file.read_text(encoding="utf8")) if out_file.exists() else {}
    t0 = time.time()
    for n, it in enumerate(items, start=1):
        rel = it["rel"]
        if rel in res:
            continue
        img = cv2.imread(str(root / rel))
        if img is None:
            res[rel] = {"error": "읽을 수 없음"}
            continue
        box = pick_person(det(img))
        if box is None:
            res[rel] = None
        else:
            kp, sc = pose(img, bboxes=box)
            res[rel] = {"k": np.round(kp[0], 2).tolist(), "s": np.round(sc[0], 4).tolist(),
                        "box": np.round(box[0], 1).tolist()}
        if n % save_every == 0:
            out_file.write_text(json.dumps(res, separators=(",", ":")), encoding="utf8")
            print(f"[{n}/{len(items)}] 사진 {time.time() - t0:.0f}초", flush=True)
    out_file.write_text(json.dumps(res, separators=(",", ":")), encoding="utf8")
    return res


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("videos", nargs="*", type=Path)
    ap.add_argument("--video-root", type=Path, help="이 폴더 아래 영상 전부(경로순). 출력 이름은 이 폴더 기준 상대경로")
    ap.add_argument("--glob", default="**/*", help="--video-root 아래 패턴(기본 **/*, mp4·mov만 남김)")
    ap.add_argument("--out-dir", type=Path, required=True)
    ap.add_argument("--stride", type=int, default=1, help="N프레임마다 하나만 처리(기본 1=전부)")
    ap.add_argument("--segments", type=Path,
                    help="추출 계획 JSON([{video, name, f0, f1}], f0·f1 없으면 영상 전체). 출력 이름은 name")
    ap.add_argument("--images", type=Path, help="참고 평가 사진 목록 JSON([{rel}]). --images-root 기준. 결과는 <out-dir>/ref_pose.json")
    ap.add_argument("--images-root", type=Path)
    ap.add_argument("--legacy-dir", type=Path, help="여기에 <영상 stem>.json이 있으면 건너뜀(기존 mendeley_pose)")
    args = ap.parse_args(argv)
    args.out_dir.mkdir(parents=True, exist_ok=True)
    if args.images:
        items = json.loads(args.images.read_text(encoding="utf8"))
        extract_images(items, args.images_root, args.out_dir / "ref_pose.json", build_models())
        return 0
    vids = [(v, args.video_root, None, None, None) for v in args.videos]
    if args.video_root:
        vids += [(v, args.video_root, None, None, None) for v in find_videos(args.video_root, args.glob)]
    if args.segments:
        for it in json.loads(args.segments.read_text(encoding="utf8")):
            vids.append((Path(it["video"]), None, it["name"], it.get("f0"), it.get("f1")))
    if not vids:
        ap.error("영상이 없음")
    summary_path = args.out_dir / "_summary.json"
    summary = json.loads(summary_path.read_text(encoding="utf8")) if summary_path.exists() else {}
    models = None
    for n, (v, root, seg_name, f0, f1) in enumerate(vids, start=1):
        name = seg_name or output_name(v, root)
        if should_skip(args.out_dir, name, v, args.legacy_dir):
            print(f"[{n}/{len(vids)}] 건너뜀(이미 있음): {name}", flush=True)
            continue
        if models is None:
            models = build_models()
        t0 = time.time()
        try:
            res = extract_video(v, models, args.stride, f0, f1)
        except Exception as e:  # 영상 하나가 실패해도 나머지는 계속
            summary[name] = {"status": "failed", "error": f"{type(e).__name__}: {e}"}
            print(f"[{n}/{len(vids)}] 실패 {name}: {e}", flush=True)
        else:
            (args.out_dir / name).write_text(json.dumps(res, separators=(",", ":")), encoding="utf8")
            missing = sum(f["k"] is None for f in res["frames"])
            summary[name] = {"status": "ok", "n_src_frames": res["n_src_frames"], "n_processed": len(res["frames"]),
                             "n_no_person": missing, "stride": args.stride, "fps": res["fps"],
                             "seconds": round(time.time() - t0, 1)}
            print(f"[{n}/{len(vids)}] {name}: {len(res['frames'])}프레임, 사람 못 찾음 {missing}, "
                  f"{time.time() - t0:.0f}초", flush=True)
        summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
