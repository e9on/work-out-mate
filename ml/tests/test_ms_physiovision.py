"""PhysioVision 컬 로더 테스트. CSV는 팔꿈치가 굽혔다 펴지는 가짜 MediaPipe 월드 좌표로 만든다."""
import numpy as np
import pandas as pd

from wom_ml.sources import make_labels
from wom_ml.sources import physiovision as pv


def _video(video_id, label, cycles=1, n=60, lo=0.0, hi=140.0):
    """팔꿈치 안쪽각이 180-lo ~ 180-hi 도를 사인으로 오간다(미터 단위, 골반 중심, y는 아래)."""
    rows = []
    for i in range(n):
        a = np.radians(lo + (hi - lo) * (1 - np.cos(2 * np.pi * cycles * i / n)) / 2)
        p = np.zeros((33, 3))
        p[11], p[12] = (0.1, -0.4, 0), (-0.1, -0.4, 0)         # 어깨
        p[13], p[14] = (0.1, -0.1, 0), (-0.1, -0.1, 0)         # 팔꿈치
        for w, e in ((15, 13), (16, 14)):                      # 손목: 팔꿈치 둘레로 a만큼 굽힘
            p[w] = p[e] + 0.3 * np.array([np.sin(a), np.cos(a), 0])
        p[23], p[24] = (0.05, 0.0, 0), (-0.05, 0.0, 0)         # 엉덩이
        p[25], p[26] = (0.05, 0.4, 0), (-0.05, 0.4, 0)
        p[27], p[28] = (0.05, 0.8, 0), (-0.05, 0.8, 0)
        p[0], p[2], p[5] = (0, -0.55, 0), (0.02, -0.57, 0), (-0.02, -0.57, 0)
        row = {"video_id": video_id, "class_label": label, "frame_number": i}
        for j in range(33):
            row.update({f"x{j}": p[j, 0], f"y{j}": p[j, 1], f"z{j}": p[j, 2]})
        rows.append(row)
    return rows


def _csv(tmp_path, videos):
    rows = [r for v in videos for r in v]
    p = tmp_path / "pv.csv"
    pd.DataFrame(rows).to_csv(p, index=False)
    return p


def test_label_columns(tmp_path):
    names = {"Perfect": (), "Drag": ("drag",), "Half": ("half",), "Heave": ("heave",), "Swing": ("swing",)}
    vids = [_video(f"vid_{i:04d}_orig", c) for i, c in enumerate(names, start=1)]
    reps, excl = pv.load_physiovision(_csv(tmp_path, vids))
    assert excl == []
    by = {r.meta["class_label"]: r for r in reps}
    for c, on in names.items():
        assert by[c].labels == make_labels("curl", *on)
        assert by[c].exercise == "curl" and by[c].source == "physiovision"
    assert by["Perfect"].labels["anyError"] == 0 and by["Swing"].labels["anyError"] == 1


def test_mediapipe_to_h36m_shape(tmp_path):
    reps, _ = pv.load_physiovision(_csv(tmp_path, [_video("vid_0001_orig", "Perfect", n=60)]))
    assert len(reps) == 1
    seq = reps[0].seq
    assert seq.ndim == 3 and seq.shape[1:] == (17, 3) and 2 <= seq.shape[0] <= 60
    assert np.isfinite(seq).all()
    assert (seq[..., 2] == 1.0).all()          # conf는 모두 1(원본에 visibility 열이 없다)
    assert reps[0].meta["no_person"] is True
    assert reps[0].subject == "vid:0001"


def test_multi_rep_cut(tmp_path):
    reps, _ = pv.load_physiovision(_csv(tmp_path, [_video("vid_0001_orig", "Perfect", cycles=3, n=180)]))
    assert [r.meta["rep"] for r in reps] == [1, 2, 3]
    assert all(r.meta["segmented"] is True and r.meta["n_hyst_reps"] == 3 for r in reps)
    assert {r.meta["video_id"] for r in reps} == {"vid_0001_orig"}


def test_single_partial_rep_kept_whole(tmp_path):
    """실데이터 클립은 72프레임 안에 올라가기만 하거나 폭이 작다(Half). 반복이 2회 미만이면 자르지 않고 영상 전체를 1회로 쓴다."""
    vids = [_video("vid_0001_orig", "Half", hi=20.0),                 # 폭 20도: 최소 움직임 30도 미만이지만 Half라 버리지 않는다
            _video("vid_0002_orig", "Perfect", cycles=0.5, n=60)]     # 올라가기만 하고 돌아오지 않음
    reps, excl = pv.load_physiovision(_csv(tmp_path, vids))
    assert excl == [] and len(reps) == 2
    for r in reps:
        assert len(r.seq) == 60 and r.meta["segmented"] is False and r.meta["rep"] == 1


def test_undetected_joints_excluded(tmp_path):
    v = _video("vid_0001_orig", "Perfect")
    for r in v:                      # 팔 관절이 전부 같은 점이라 각도를 못 구하는 영상
        for j in (11, 12, 13, 14, 15, 16):
            r[f"x{j}"] = r[f"y{j}"] = r[f"z{j}"] = float("nan")
    reps, excl = pv.load_physiovision(_csv(tmp_path, [v]))
    assert reps == [] and [e["video_id"] for e in excl] == ["vid_0001_orig"]


def test_synthetic_from_video_id(tmp_path):
    vids = [_video("vid_0001_orig", "Drag"), _video("vid_0001_aug_0", "Drag")]
    reps, _ = pv.load_physiovision(_csv(tmp_path, vids))
    by = {r.meta["video_id"]: r for r in reps}
    assert by["vid_0001_orig"].meta["synthetic"] is False
    assert by["vid_0001_aug_0"].meta["synthetic"] is True
    assert by["vid_0001_orig"].subject == by["vid_0001_aug_0"].subject == "vid:0001"   # 증강은 원본과 같은 묶음
    assert pv.is_scorable(by["vid_0001_orig"]) and not pv.is_scorable(by["vid_0001_aug_0"])


def test_unknown_synthetic_excluded_from_scoring(tmp_path):
    """실/합성을 구분할 수 없는 id(패턴 밖)면 synthetic=None이고 채점에서 뺀다."""
    reps, _ = pv.load_physiovision(_csv(tmp_path, [_video("clipA", "Swing"), _video("clipB", "Perfect")]))
    assert len(reps) == 2
    assert all(r.meta["synthetic"] is None for r in reps)
    assert not any(pv.is_scorable(r) for r in reps)
    assert {r.subject for r in reps} == {"vid:clipA", "vid:clipB"}


def test_summarize(tmp_path):
    vids = [_video("vid_0001_orig", "Drag", cycles=2, n=120), _video("vid_0001_aug_0", "Drag"),
            _video("vid_0002_orig", "Perfect")]
    reps, excl = pv.load_physiovision(_csv(tmp_path, vids))
    s = pv.summarize(reps, excl)
    assert s["Drag"] == {"n_videos": 2, "n_reps": 3, "n_scorable_videos": 1, "n_scorable_reps": 2, "n_excluded": 0}
    assert s["Perfect"]["n_scorable_reps"] == 1
