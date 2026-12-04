"""영상 클립 캐시(wom_ml.clips) 테스트. 가짜 영상은 cv2로 tmp에 30프레임을 만든다(실제 영상·사람 데이터 없음)."""
import json
import zipfile
from pathlib import Path

import cv2
import numpy as np
import pytest

from wom_ml import clips as cl
from wom_ml.sources import Rep

W, H = 64, 48


def make_video(path: Path, n=30, w=W, h=H, fps=30.0):
    """프레임 i는 파랑 채널 = 8*i인 단색(BGR). 압축 손실이 있어 값은 근사로만 본다."""
    path.parent.mkdir(parents=True, exist_ok=True)
    vw = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (w, h))
    assert vw.isOpened()
    for i in range(n):
        img = np.zeros((h, w, 3), np.uint8)
        img[..., 0] = 8 * i
        vw.write(img)
    vw.release()
    return path


def pose_doc(n=30, stride=1, box=(10, 5, 30, 25), with_box=True):
    fr = []
    for i in range(n):
        f = {"t": i * 33.3, "k": [[20.0, 15.0]] * 26, "s": [1.0] * 26}
        if with_box:
            f["box"] = list(box) if box is not None else None
        fr.append(f)
    return {"file": "x.mp4", "fps": 30.0, "stride": stride, "w": W, "h": H, "n_src_frames": n * stride, "frames": fr}


def joints_seq(n, x0=12.0, y0=6.0, x1=36.0, y1=30.0):
    """(n,17,3): 점 0 = (x0,y0), 점 1 = (x1,y1), 나머지는 상자 안쪽. conf 1."""
    s = np.zeros((n, 17, 3))
    s[..., 0], s[..., 1], s[..., 2] = (x0 + x1) / 2, (y0 + y1) / 2, 1.0
    s[:, 0, :2] = (x0, y0)
    s[:, 1, :2] = (x1, y1)
    return s


# ---------------------------------------------------------------- 순수 함수
def test_box_union_scaled_125():
    b = cl.union_box([[10, 20, 50, 60], [30, 10, 70, 80], None])
    # 합집합 [10,10,70,80] = 가로 60, 세로 70, 중심 (40,45) → 1.25배
    assert b == pytest.approx([40 - 37.5, 45 - 43.75, 40 + 37.5, 45 + 43.75])
    assert cl.union_box([None, None]) is None
    assert cl.union_box([]) is None


def test_uniform_frames_16_and_short_segment():
    assert cl.uniform_frames(0, 29) == [int(round(x)) for x in np.linspace(0, 29, 16)]
    assert cl.uniform_frames(5, 5) == [5] * 16          # 한 프레임짜리도 16칸
    assert len(cl.uniform_frames(0, 3)) == 16


def test_joint_box_minmax_and_low_conf():
    s = joints_seq(5)
    s[0, 2] = (999.0, 999.0, 0.0)                        # conf 0인 점은 무시
    assert cl.joint_box(s) == pytest.approx([12.0, 6.0, 36.0, 30.0])
    assert cl.joint_box(np.zeros((3, 17, 3))) is None


def test_crop_resize_square_and_shift_inside():
    frame = np.zeros((H, W, 3), np.uint8)
    frame[5:25, 10:30] = (0, 200, 0)                     # 박스 안쪽만 초록
    out = cl.crop_resize(frame, [10, 5, 30, 25], size=32, square=True)
    assert out.shape == (32, 32, 3) and out.dtype == np.uint8
    assert out[8:24, 8:24, 1].mean() > 150               # 가운데는 초록
    wide = cl.crop_resize(frame, [-20, -10, 80, 10], size=32, square=True)   # 이미지 밖은 0으로 채움
    assert wide.shape == (32, 32, 3)
    assert cl.crop_resize(frame, None, size=16).shape == (16, 16, 3)


def test_rep_id_is_path_safe_and_unique_per_cam():
    m = {"source": "rehab", "exercise": "squat", "video_id": "PM_008", "cam": "c17", "rep": 3}
    n = dict(m, cam="c18")
    assert cl.rep_id(m) != cl.rep_id(n)
    mm = {"source": "mohamad", "quality": "correct", "file": "Copy of push up 1.mp4", "rep": 2}
    i = cl.rep_id(mm)
    assert all(c.isalnum() or c in "._-" for c in i), i
    assert cl.clip_path(mm, root=Path("R")) == Path("R") / "mohamad" / f"{i}.npy"


# ---------------------------------------------------------------- 영상 → 클립
def _mend_paths(tmp_path):
    return cl.ClipPaths(clips_root=tmp_path / "clips", mendeley_raw=tmp_path / "raw",
                        mendeley_pose_dirs=[tmp_path / "pose_new", tmp_path / "pose_old"],
                        mydeadlift_raw=tmp_path / "x1", mydeadlift_pose=tmp_path / "x2",
                        mohamad_raw=tmp_path / "x3", mohamad_pose=tmp_path / "x4",
                        rehab_raw=tmp_path / "rehab", own_dir=tmp_path / "own", own2_dir=tmp_path / "own2")


def _mend_rep(rep=1, start=2, end=27, seq=None, stem="subject_001_squat_good_front"):
    seq = joints_seq(end - start + 1) if seq is None else seq
    return Rep(source="mendeley", exercise="squat", subject="m001", seq=seq, labels={"anyError": 0},
               meta={"file": stem + ".mp4", "view": "front", "quality": "good", "rep": rep,
                     "start": start, "end": end})


def _put_mend(tmp_path, stem="subject_001_squat_good_front", new_doc=None, old_doc=None, video=True):
    if video:
        make_video(tmp_path / "raw" / "squat" / "good" / "front" / f"{stem}.mp4")
    if new_doc is not None:
        d = tmp_path / "pose_new"
        d.mkdir(exist_ok=True)
        (d / f"squat__good__front__{stem}.json").write_text(json.dumps(new_doc), encoding="utf8")
    if old_doc is not None:
        d = tmp_path / "pose_old"
        d.mkdir(exist_ok=True)
        (d / f"{stem}.json").write_text(json.dumps(old_doc), encoding="utf8")


def test_clip_shape_uint8(tmp_path):
    _put_mend(tmp_path, new_doc=pose_doc())
    paths = _mend_paths(tmp_path)
    rep = _mend_rep()
    res = cl.build_clips([rep], paths)
    p = cl.clip_path(cl.rep_meta(rep), root=paths.clips_root)
    a = np.load(p)
    assert a.shape == (16, 224, 224, 3) and a.dtype == np.uint8
    assert res["made"] == 1 and res["missing"] == [] and res["failed"] == []
    assert res["box_methods"] == {"json_box": 1}
    # 프레임 순서: 파랑 채널은 시간에 따라 커지고(RGB로 저장했으니 마지막 채널 = 원래 파랑), 첫·끝 프레임 차이가 크다
    assert a[-1, ..., 2].mean() > a[0, ..., 2].mean() + 100
    got = cl.load_clips([cl.rep_meta(rep)], root=paths.clips_root)
    assert got.shape == (1, 16, 224, 224, 3)
    # 재실행은 이어서(이미 있으면 건너뜀)
    res2 = cl.build_clips([rep], paths)
    assert res2["made"] == 0 and res2["existing"] == 1


def test_missing_clip_reported(tmp_path):
    paths = _mend_paths(tmp_path)
    # 영상 없음
    r1 = _mend_rep(stem="subject_001_squat_good_front")
    # 영상은 있으나 포즈 JSON이 아예 없음
    r2 = _mend_rep(rep=1, stem="subject_002_squat_good_front")
    make_video(tmp_path / "raw" / "squat" / "good" / "front" / "subject_002_squat_good_front.mp4")
    res = cl.build_clips([r1, r2], paths)
    assert res["made"] == 0
    reasons = {m["reason"] for m in res["missing"]}
    assert any("영상 없음" in x for x in reasons) and any("포즈 JSON 없음" in x for x in reasons)
    assert {m["id"] for m in res["missing"]} == {cl.rep_id(cl.rep_meta(r1)), cl.rep_id(cl.rep_meta(r2))}
    metas = [cl.rep_meta(r1), cl.rep_meta(r2)]
    assert cl.load_clips(metas, root=paths.clips_root) is None      # 하나라도 없으면 None
    assert cl.missing_clips(metas, root=paths.clips_root) == [0, 1]
    assert not cl.has_video(cl.rep_meta(r1), paths)
    assert cl.has_video(cl.rep_meta(r2), paths)


def test_stride_maps_json_frames_to_video_frames(tmp_path):
    _put_mend(tmp_path, new_doc=pose_doc(n=15, stride=2))
    paths = _mend_paths(tmp_path)
    rep = _mend_rep(start=1, end=13)                      # JSON 프레임 1..13 → 영상 프레임 2..26
    job = cl.plan_job(rep, paths, cl.PlanCache())
    assert isinstance(job, cl.ClipJob)
    assert job.frames[0] == 2 and job.frames[-1] == 26 and len(job.frames) == 16


def test_legacy_json_uses_new_json_box_else_joint_minmax(tmp_path):
    old = pose_doc(with_box=False)
    new = pose_doc(box=(0, 0, 20, 20))
    stem_a, stem_b = "subject_001_squat_good_front", "subject_002_squat_good_front"
    _put_mend(tmp_path, stem=stem_a, new_doc=None, old_doc=old)                  # 새 JSON 없음 → 관절 상자
    _put_mend(tmp_path, stem=stem_b, new_doc=new, old_doc=old)                   # 새 JSON 있음 → 그 box
    paths = _mend_paths(tmp_path)
    ja = cl.plan_job(_mend_rep(stem=stem_a), paths, cl.PlanCache())
    assert ja.box_method == "joint_minmax"
    assert ja.box == pytest.approx(cl.union_box([[12.0, 6.0, 36.0, 30.0]]))
    jb = cl.plan_job(_mend_rep(stem=stem_b), paths, cl.PlanCache())
    assert jb.box_method == "json_box"
    assert jb.box == pytest.approx(cl.union_box([[0, 0, 20, 20]]))


def test_squat_segment_follows_old_json_stride_box_from_new(tmp_path):
    """스쿼트: 로더는 옛 이름 JSON(stride 1)을 구간 기준으로 쓴다. 새 JSON(stride 2, 프레임 수 절반)이 있어도 프레임은 옛 기준,
    상자만 새 JSON에서 온다(새 JSON 프레임은 영상 프레임으로 환산해 대응)."""
    new = pose_doc(n=15, stride=2, box=(0, 0, 20, 20))
    _put_mend(tmp_path, new_doc=new, old_doc=pose_doc(n=30, stride=1, with_box=False))
    job = cl.plan_job(_mend_rep(start=4, end=24), _mend_paths(tmp_path), cl.PlanCache())
    assert job.frames[0] == 4 and job.frames[-1] == 24          # 옛 stride 1 기준(새 stride 2였다면 8..48)
    assert job.box_method == "json_box"
    assert job.box == pytest.approx(cl.union_box([[0, 0, 20, 20]]))


def test_squat_only_new_json_uses_new_json_stride(tmp_path):
    _put_mend(tmp_path, new_doc=pose_doc(n=15, stride=2))
    job = cl.plan_job(_mend_rep(start=1, end=13), _mend_paths(tmp_path), cl.PlanCache())
    assert job.frames[0] == 2 and job.frames[-1] == 26


def test_plan_exception_recorded_as_failed_and_build_continues(tmp_path):
    bad, good = "subject_001_squat_good_front", "subject_002_squat_good_front"
    _put_mend(tmp_path, stem=bad, new_doc=pose_doc())
    (tmp_path / "pose_new" / f"squat__good__front__{bad}.json").write_text("{깨진", encoding="utf8")
    _put_mend(tmp_path, stem=good, new_doc=pose_doc())
    res = cl.build_clips([_mend_rep(stem=bad), _mend_rep(stem=good)], _mend_paths(tmp_path))
    assert res["made"] == 1 and len(res["failed"]) == 1 and "계획 실패" in res["failed"][0]["reason"]


def test_no_box_no_joints_falls_back_to_full_frame(tmp_path):
    _put_mend(tmp_path, new_doc=pose_doc(box=None))
    rep = _mend_rep(seq=np.zeros((26, 17, 3)))
    job = cl.plan_job(rep, _mend_paths(tmp_path), cl.PlanCache())
    assert job.box_method == "full_frame" and job.box is None


def test_rehab_from_zip_uses_joint_box(tmp_path):
    rehab = tmp_path / "rehab"
    rehab.mkdir()
    v = make_video(tmp_path / "v" / "PM_008-Camera17-30fps.mp4")
    with zipfile.ZipFile(rehab / "videos.zip", "w") as z:
        z.writestr("Ex6/", b"")
        z.write(v, "Ex6/PM_008-Camera17-30fps.mp4")
    paths = _mend_paths(tmp_path)
    rep = Rep(source="rehab", exercise="squat", subject="r1", seq=joints_seq(23), labels={"anyError": 0},
              meta={"video_id": "PM_008", "cam": "c17", "rep": 1, "start": 3, "end": 25})
    assert cl.has_video(cl.rep_meta(rep), paths)
    res = cl.build_clips([rep], paths)
    assert res["made"] == 1 and res["box_methods"] == {"joint_minmax": 1}
    a = np.load(cl.clip_path(cl.rep_meta(rep), root=paths.clips_root))
    assert a.shape == (16, 224, 224, 3) and a.dtype == np.uint8
    gone = Rep(source="rehab", exercise="squat", subject="r1", seq=joints_seq(5), labels={"anyError": 0},
               meta={"video_id": "PM_999", "cam": "c18", "rep": 1, "start": 0, "end": 4})
    assert not cl.has_video(cl.rep_meta(gone), paths)


def test_video_shorter_than_segment_pads_with_last_frame(tmp_path):
    _put_mend(tmp_path, new_doc=pose_doc(n=40))
    rep = _mend_rep(start=20, end=39)                     # 영상은 30프레임뿐
    res = cl.build_clips([rep], _mend_paths(tmp_path))
    assert res["made"] == 1 and res["padded"] == 1


def test_duplicate_ids_rejected(tmp_path):
    rep = _mend_rep()
    with pytest.raises(ValueError):
        cl.build_clips([rep, _mend_rep()], _mend_paths(tmp_path))
