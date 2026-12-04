"""extract_pose.py 이름 규칙·건너뛰기 검사. 모델은 실행하지 않는다(실제 추출만 slow 표시)."""
import importlib.util
from pathlib import Path

import pytest

_SPEC = importlib.util.spec_from_file_location(
    "extract_pose", Path(__file__).resolve().parents[1] / "scripts" / "extract_pose.py")
ep = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(ep)


def test_output_name_unique_across_folders():
    root = Path("raw")
    a = ep.output_name(root / "squat/good/front/a.mp4", root)
    b = ep.output_name(root / "curl/good/front/a.mp4", root)
    assert a != b
    assert a == "squat__good__front__a.json"


def test_output_name_outside_root_uses_file_name():
    assert ep.output_name(Path("x/y/a.mp4"), Path("raw")) == "a.json"
    assert ep.output_name(Path("x/y/a.mp4"), None) == "a.json"


def test_existing_json_skipped(tmp_path):
    out = tmp_path / "out"
    out.mkdir()
    v = Path("raw/squat/a.mp4")
    name = ep.output_name(v, Path("raw"))
    assert not ep.should_skip(out, name, v)
    (out / name).write_text("{}")
    assert ep.should_skip(out, name, v)


def test_legacy_json_skipped(tmp_path):
    out, legacy = tmp_path / "out", tmp_path / "legacy"
    out.mkdir()
    legacy.mkdir()
    v = Path("raw/squat/a.mp4")
    (legacy / "a.json").write_text("{}")
    assert ep.should_skip(out, "squat__a.json", v, legacy)
    assert not ep.should_skip(out, "squat__a.json", v, None)


def test_find_videos_filters_ext(tmp_path):
    for n in ["a.mp4", "b.MOV", "c.mp4.bad_hash", "d.csv"]:
        (tmp_path / n).write_text("x")
    (tmp_path / "sub").mkdir()
    (tmp_path / "sub" / "e.mp4").write_text("x")
    got = [p.relative_to(tmp_path).as_posix() for p in ep.find_videos(tmp_path)]
    assert got == ["a.mp4", "b.MOV", "sub/e.mp4"]


def test_main_skips_without_loading_models(tmp_path, monkeypatch):
    root, out = tmp_path / "raw", tmp_path / "out"
    (root / "squat").mkdir(parents=True)
    (root / "squat" / "a.mp4").write_text("x")
    out.mkdir()
    (out / "squat__a.json").write_text("{}")
    monkeypatch.setattr(ep, "build_models", lambda: pytest.fail("모델을 불러오면 안 됨"))
    assert ep.main(["--video-root", str(root), "--out-dir", str(out)]) == 0


@pytest.mark.slow
def test_real_extract_has_box():
    pytest.importorskip("rtmlib")
    raw = Path(__file__).resolve().parents[1] / "data" / "raw" / "mendeley_mv7" / "bicep_curl"
    vids = ep.find_videos(raw) if raw.exists() else []
    if not vids:
        pytest.skip("영상 없음")
    res = ep.extract_video(vids[0], ep.build_models(), 30)
    f = next(f for f in res["frames"] if f["k"] is not None)
    assert len(f["box"]) == 4 and len(f["k"]) == 26
