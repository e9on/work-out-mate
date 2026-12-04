"""2차 보고서 절(report-v2 표식) 시험 — 가짜 metrics만(실제 결과·개인 녹화 없음)."""
import json
from pathlib import Path

import pytest

from wom_ml import report as rp
from wom_ml.sources import HEAD_LABELS

SECRET = [987.654321, 123.456789]
TESTS = ("test_ec3d", "test_own", "test_own2", "test_mendeley", "test_rehab")


def _app(caught, total, flagged, clean):
    return {"errors_total": total, "errors_caught": caught, "errors_caught_rate": caught / total if total else None,
            "clean_total": clean, "clean_flagged": flagged, "clean_flagged_rate": flagged / clean if clean else None}


def _ae(auc, f1, caught, total, flagged, clean):
    return {"n": total + clean, "n_pos": total, "n_neg": clean, "auc": auc, "f1": f1, "precision": f1, "recall": f1,
            "tp": caught, "fp": flagged, "fn": total - caught, **_app(caught, total, flagged, clean)}


def _pe(cols, f):
    return {c: {"precision": f, "recall": f, "f1": f, "tp": 1, "fp": 0, "fn": 0} for c in cols}


def _block(ex, split, f, app_rule=None):
    cols = HEAD_LABELS[ex]
    known = cols if split in ("test_ec3d", "test_own", "test_own2", "val") else ["anyError"]
    d = {"n": 10, "per_error": _pe(cols, f), "app_style": _app(3, 4, 1, 6),
         "auc": {c: (0.8 if c in known else None) for c in cols},
         "any_error": _ae(0.8, f, 3, 4, 1, 6), "any_error_by_source": {"x": _ae(0.7, f, 1, 2, 0, 3)},
         "frames": [{"t": SECRET[0], "kps": [[SECRET[1], 1.0]]}]}
    if ex == "squat":
        d["app_style_rule_columns"] = app_rule or _app(2, 4, 1, 6)
    return d


def _seed(stage, seed, f, batch=64, rule_own=None, extra=None):
    exs = {}
    for ex in ("squat", "lunge", "plank"):
        e = {"exercise": ex, "seed": seed, "thresholds": {c: 0.5 for c in HEAD_LABELS[ex]},
             "train_info": {"best_epoch": 3 + seed, "stopped_by": "early_stop", "select_used": "auc",
                            "select_fallback": None, "history": [{"epoch": 1}]},
             "val": _block(ex, "val", f)}
        for t in TESTS:
            has = t == "test_ec3d" or (ex == "squat") or (t == "test_rehab" and ex == "lunge")
            e[t] = _block(ex, t, f, rule_own if t == "test_own" else None) if has else None
        exs[ex] = e
    rec = {"stage": stage, "seed": seed, "batch_size": batch, "lr": 1e-3, "seconds": 12.5,
           "vram": {"peak_allocated_gib": 1.2, "peak_reserved_gib": 1.5}, "exercises": exs}
    rec.update(extra or {})
    return rec


def _w(p: Path, obj):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(obj), encoding="utf8")


def _put(runs, stage, seeds, f=0.5, **kw):
    for s in seeds:
        _w(runs / stage / f"seed{s}" / "metrics.json", _seed(stage, s, f, **kw))
        _w(runs / stage / f"seed{s}" / "done.json", {"stage": stage, "seed": s})


@pytest.fixture
def runs(tmp_path):
    v2 = tmp_path / "v2"
    rules = {}
    for t in ("test_own", "test_own2", "test_mendeley", "test_rehab"):
        known = t in ("test_own", "test_own2")
        rules[t] = {"n": 10, "per_error": _pe(["kneeIn", "shallow"], 0.4) if known else None,
                    "app_style_rule_columns": _app(2, 4, 1, 6) if known else None,
                    "any_error": _ae(None, 0.4, 2, 4, 1, 6), "skipped": {"noPerson": 1, "oneLeg": 0}}
    _w(v2 / "rules" / "metrics.json", rules)
    _put(v2, "small", (0, 1, 2), 0.5)
    _put(v2, "raw_lr", (0,), 0.45)
    # mb2_probe: 시드 0이 본인 녹화에서 '전부 지적'으로 무너짐
    _w(v2 / "mb2_probe" / "seed0" / "metrics.json", _seed("mb2_probe", 0, 0.6, rule_own=_app(4, 4, 6, 6)))
    _w(v2 / "mb2_probe" / "seed0" / "done.json", {})
    _put(v2, "mb2_probe", (1, 2), 0.6)
    _w(v2 / "run_all_status.json", {"rules": {"status": "done", "seconds": 3.0},
                                    "small": {"status": "done", "seconds_total": 30.0},
                                    "mb2_full": {"status": "failed"}})
    # 1차 결과(본인 녹화 붕괴 비교용)
    v1 = tmp_path / "v1"
    for st in ("small", "mb_probe", "mb_full"):
        for s in (0, 1, 2):
            app = _app(0, 16, 0, 28) if st == "mb_full" else _app(5, 16, 3, 28)
            _w(v1 / st / f"seed{s}" / "metrics.json",
               {"stage": st, "seed": s, "exercises": {"squat": {"test_own": {"app_style_rule_columns": app}}}})
            _w(v1 / st / f"seed{s}" / "done.json", {})
    return v2, v1


def test_v2_표_다섯_개가_나온다(runs):
    v2, v1 = runs
    md = rp.render_report_v2(v2, v1)
    for title in ("anyError", "앱 규칙과 비교", "EC3D 피험자 4", "단계 실행 상태", "붕괴"):
        assert title in md
    assert rp.STAGE_NAMES_V2["raw_lr"] in md and rp.STAGE_NAMES_V2["mb2_probe"] in md
    assert "test_mendeley" in md and "test_rehab" in md and "test_own2" in md
    assert "0.80±0.00" in md  # anyError AUC 시드 평균±표준편차
    assert "select" in md or "선택" in md


def test_v2_붕괴_판정(runs):
    v2, v1 = runs
    md = rp.render_report_v2(v2, v1)
    assert "전부 지적" in md  # mb2_probe 시드 0
    assert "아무것도 지적 안 함" in md  # 1차 mb_full
    assert rp.collapse(_app(4, 4, 6, 6)) == "전부 지적"
    assert rp.collapse(_app(0, 4, 0, 6)) == "아무것도 지적 안 함"
    assert rp.collapse(_app(2, 4, 0, 6)).startswith("경계")
    assert rp.collapse(_app(2, 4, 1, 6)) == "정상"
    assert rp.collapse(_app(0, 0, 1, 6)) == "판단 불가"


def test_v2_없는_단계와_실패_상태(runs):
    v2, v1 = runs
    md = rp.render_report_v2(v2, v1)
    assert "결과 없음(실행 상태: failed)" in md  # mb2_full
    assert rp.NOT_RUN in rp.render_report_v2(v2.parent / "empty", v1)


def test_v2_개인_값은_옮기지_않는다(runs):
    v2, v1 = runs
    md = rp.render_report_v2(v2, v1)
    for s in SECRET:
        assert str(s) not in md and f"{s:.2f}" not in md


def _doc():
    return ("# 결과\n\n사람이 쓴 머리말\n\n" + rp.START + "\n\n1차 표 그대로\n\n" + rp.END
            + "\n\n## 해석\n\n사람이 쓴 1차 해석\n")


def test_update_doc_v2는_표식이_없으면_끝에_붙이고_1차는_그대로():
    doc = _doc()
    new = rp.update_doc_v2(doc, "2차 표")
    assert new.startswith(doc.rstrip("\n"))  # 앞부분(1차 절 포함) 글자 하나 안 바뀜
    assert rp.START_V2 in new and rp.END_V2 in new and "2차 표" in new
    # 다시 돌리면 표식 사이만 바뀐다
    again = rp.update_doc_v2(new + "\n2차 해석(사람)\n", "2차 표 새 값")
    assert "2차 표 새 값" in again and "2차 표\n" not in again.split(rp.START_V2)[1].split(rp.END_V2)[0] + "\n"
    assert again.split(rp.START_V2)[0] == new.split(rp.START_V2)[0]
    assert again.endswith("\n2차 해석(사람)\n")
    i, j = again.index(rp.START), again.index(rp.END)
    assert again[i:j] == doc[doc.index(rp.START):doc.index(rp.END)]


def test_update_doc_v2_표식이_반쪽이면_멈춘다():
    with pytest.raises(ValueError):
        rp.update_doc_v2(_doc() + rp.START_V2 + "\n표\n", "x")


def test_main_기본은_v2_절만_고친다(runs, tmp_path):
    v2, v1 = runs
    doc = tmp_path / "doc.md"
    doc.write_text(_doc(), encoding="utf8")
    assert rp.main(["--runs-v2", str(v2), "--runs", str(v1), "--doc", str(doc)]) == 0
    text = doc.read_text(encoding="utf8")
    assert "1차 표 그대로" in text and "사람이 쓴 1차 해석" in text and rp.START_V2 in text
    assert text.index(rp.END) < text.index(rp.START_V2)


# ---------------------------------------------------------------- 수정 1회차: Youden 주 지표, 1차 anyError, 4분할 붕괴, 시점별
def _youden_files(v2, stage, seeds, ae_main, ae_aux, nd=()):
    for s in seeds:
        for ex in ("squat", "lunge", "plank"):
            base = json.loads((v2 / stage / f"seed{s}" / "metrics.json").read_text(encoding="utf8"))["exercises"][ex]
            for name, ae in (("metrics_youden.json", ae_main), ("metrics_f1.json", ae_aux)):
                blk = json.loads(json.dumps(base))
                for t in TESTS:
                    if blk.get(t):
                        blk[t]["any_error"] = ae
                        if t == "test_rehab":
                            blk[t]["any_error_by_view"] = {"rehab/front": ae, "rehab/profile": ae}
                blk["no_discrimination"] = list(nd)
                _w(v2 / stage / f"seed{s}" / ex / name, blk)


def test_v2_주_지표는_Youden_파일이고_F1은_보조_표(runs):
    v2, v1 = runs
    _youden_files(v2, "small", (0, 1, 2), _ae(0.91, 0.66, 1, 4, 0, 6), _ae(0.92, 0.77, 4, 4, 6, 6))
    md = rp.render_report_v2(v2, v1)
    main, aux = md.split("2-표 1-2")[0], md.split("2-표 1-2")[1].split("2-표 1-1")[0]
    assert "0.91±0.00" in main and "0.66±0.00" in main  # 주 지표 = metrics_youden.json
    assert "0.77±0.00" in aux  # 보조 = metrics_f1.json
    # 재조정 결과가 없는 단계는 표시
    assert "Youden 재조정 전" in md  # raw_lr·mb2_probe는 youden 파일 없음
    assert f"{rp.STAGE_NAMES_V2['small']} [F1" not in md
    # 시점별 표(M4)
    assert "2-표 1-3" in md and "rehab/front" in md


def test_v2_판별력_없음_표시(runs):
    v2, v1 = runs
    _youden_files(v2, "small", (0, 1, 2), _ae(0.51, 0.5, 2, 4, 3, 6), _ae(0.51, 0.5, 2, 4, 3, 6), nd=("anyError",))
    md = rp.render_report_v2(v2, v1)
    assert f"{rp.STAGE_NAMES_V2['small']} [{rp.NO_DISC}]" in md


def test_v2_종류_칸_판별력_없음은_칸_F1에_표시(runs):
    v2, v1 = runs
    _youden_files(v2, "small", (0, 1, 2), _ae(0.8, 0.6, 2, 4, 1, 6), _ae(0.8, 0.6, 2, 4, 1, 6), nd=("trunkLean", "kneeIn"))
    md = rp.render_report_v2(v2, v1)
    ec3d = md.split("2-표 3")[1].split("#### 런지")[0]
    row = next(line for line in ec3d.splitlines() if line.startswith(f"| {rp.STAGE_NAMES_V2['small']} |"))
    cells = [c.strip() for c in row.strip("|").split("|")]
    # 스쿼트 칸 순서: kneeIn, shallow, feetWide, trunkLean, anyError
    assert cells[1].endswith(f"[{rp.NO_DISC}]") and cells[4].endswith(f"[{rp.NO_DISC}]")
    assert rp.NO_DISC not in cells[2] and rp.NO_DISC not in cells[0]  # anyError는 판별력 있음 → 이름에 표시 없음
    own = md.split("2-표 2")[1].split("2-표 3")[0]
    own_row = next(line for line in own.splitlines() if f"| {rp.STAGE_NAMES_V2['small']} |" in line)
    assert f"[{rp.NO_DISC}]" in own_row.split("|")[3]  # kneeIn F1 칸
    # 다른 단계(재조정 파일 없음)에는 표시 없음
    assert all(rp.NO_DISC not in line for line in ec3d.splitlines() if rp.STAGE_NAMES_V2["mb2_probe"] in line)


def _v1_ae(v2, stage, seeds, own_app, own2_app):
    for s in seeds:
        blocks = {}
        for t, app in (("test_own", own_app), ("test_own2", own2_app)):
            blocks[t] = {"n": 10, "per_error": _pe(["kneeIn", "shallow", "feetWide", "trunkLean"], 0.3),
                         "app_style": app, "app_style_rule_columns": app,
                         "any_error": _ae(0.6, 0.3, app["errors_caught"], app["errors_total"],
                                          app["clean_flagged"], app["clean_total"])}
        _w(v2 / "v1_anyerror" / stage / f"seed{s}.json", {"stage": stage, "seed": s, "exercises": {"squat": blocks}})


def test_v2_1차_anyError_행이_표_1·2·5에(runs):
    v2, v1 = runs
    _v1_ae(v2, "mb_full", (0, 1, 2), _app(1, 16, 4, 28), _app(0, 10, 0, 10))
    md = rp.render_report_v2(v2, v1)
    name = rp.V1_NAMES["mb_full"]
    t1 = md.split("2-표 1-2")[0]
    assert f"{name} (임계값 0.5, 종류 칸 OR)" in t1
    t2 = md.split("2-표 2.")[1].split("2-표 3.")[0]
    assert f"{name} (임계값 0.5)" in t2
    t51 = md.split("2-표 5-1")[1].split("2-표 5-2")[0]
    row = next(l for l in t51.splitlines() if l.startswith(f"| 1차 | {name}"))
    # test_own 정상(1/16, 4/28), test_own2 아무것도 지적 안 함, Mendeley·REHAB은 1차 평가 없음(—)
    assert "정상 3/3" in row and "아무것도 지적 안 함" in row and row.rstrip(" |").endswith("—")


def test_v2_표5_1은_4개_분할을_시드별로(runs):
    v2, v1 = runs
    # small: Mendeley에서 anyError '전부 지적'
    _youden_files(v2, "small", (0, 1, 2), _ae(0.6, 0.6, 4, 4, 6, 6), _ae(0.6, 0.6, 4, 4, 6, 6))
    md = rp.render_report_v2(v2, v1)
    t51 = md.split("2-표 5-1")[1].split("2-표 5-2")[0]
    header = next(l for l in t51.splitlines() if l.startswith("| 차수"))
    for t in ("test_own", "test_own2", "test_mendeley", "test_rehab"):
        assert t in header
    row = next(l for l in t51.splitlines() if l.startswith(f"| 2차 | {rp.STAGE_NAMES_V2['small']}"))
    assert row.count("1번째 시드 전부 지적") == 4
    rules = next(l for l in t51.splitlines() if l.startswith(f"| 2차 | {rp.STAGE_NAMES_V2['rules']}"))
    assert rules.count("정상") == 4


def test_note_std는_실제_시드_수():
    assert "시드 3개" in rp.note_std(3) and "시드 2개" in rp.note_std(2)
    assert "±" not in rp.note_std(1).split("없다")[0].replace("±(표준편차)", "")


def test_f1_v2는_양성이_있는데_지적이_없는_시드를_0으로():
    def blk(tp, fp, fn, f1):
        return {"per_error": {"shallow": {"tp": tp, "fp": fp, "fn": fn, "f1": f1}}}
    # 시드 3개 중 2개는 양성 4개를 하나도 못 지적(f1=None) → 0으로 센다
    assert rp._f1_v2([blk(4, 0, 0, 1.0), blk(0, 0, 4, None), blk(0, 0, 4, None)], "shallow") == "0.33±0.47"
    # 양성이 없으면(정상만) 판단 불가 그대로
    assert rp._f1_v2([blk(0, 3, 0, None), blk(0, 0, 0, None)], "shallow") == "—"
    # 1차 _f1은 그대로(None 제외)
    assert rp._f1([blk(4, 0, 0, 1.0), blk(0, 0, 4, None)], "shallow") == "1.00"

