"""실험 결과 보고서의 표 부분을 `ml/runs/` 결과에서 만든다.

- `render_report(runs)`: 마크다운 문자열(표 1 본인 녹화, 규칙 판정 부가 지표(R10), 표 2 EC3D 피험자 4 + yaw별(R11),
  데이터 개수, 단계 상태). 결과가 없는 MotionBERT 단계는 오류가 아니라 '가중치 받은 뒤 실행' 행으로 둔다(R22).
- `update_doc(doc, generated)`: 보고서 파일에서 START~END 표식 사이만 바꾼다(사람이 쓴 해석은 그대로).

개인 데이터: 결과 파일에서 **정해진 집계 키만** 골라 읽는다(F1, tp/fp/fn, 잡음·오탐 수, 반복 수, 판정 못 한 이유).
좌표·프레임·시각 같은 다른 필드는 읽지도 옮기지도 않는다. 규칙 입력(rules/input.json, 원본 프레임)은 열지 않는다.

실행(ml 폴더에서): python -m wom_ml.report            → docs/finetune-experiment-results.md의 2차 절(report-v2 표식)만 갱신
                  python -m wom_ml.report --version 1 → 1차 절(report 표식)만 갱신(예전 기본)
                  python -m wom_ml.report --stdout   → 화면에만
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

from wom_ml import metrics as mt
from wom_ml import paths
from wom_ml.sources import HEAD_LABELS

PENDING = "가중치 받은 뒤 실행"
NOT_RUN = "아직 실행 안 함"
START = "<!-- report:start — 이 아래 표는 `python -m wom_ml.report`가 자동으로 다시 쓴다. 손으로 고치지 말 것 -->"
END = "<!-- report:end -->"
DOC = paths.REPO_ROOT / "docs" / "finetune-experiment-results.md"

MB_STAGES = ("mb_probe", "mb_partial", "mb_full", "mb_full_lunge_plank")
STAGE_NAMES = {
    "rules": "규칙 판정(지금 앱)",
    "small": "방식 A: 작은 GRU(처음부터)",
    "mb_probe": "MotionBERT ① 머리만",
    "mb_partial": "MotionBERT ② 뒤 2블록+머리",
    "mb_full": "MotionBERT ③ 전체",
    "mb_full_lunge_plank": "MotionBERT ③ 몸통 + 런지·플랭크 머리",
}
SQUAT_STAGES = ("small", "mb_probe", "mb_partial", "mb_full")
LP_STAGES = ("small", "mb_full_lunge_plank")  # 런지·플랭크 머리를 가진 단계
YAWS = ("0", "30", "45", "60", "90")
RULE_COLUMNS = ("kneeIn", "shallow")
VIEW_NAMES = {
    "diag45-12.json": "45도 12회 (MediaPipe lite)",
    "diag45.json": "45도 6회 (MediaPipe lite)",
    "side.json": "옆 6회 (MediaPipe lite)",
    "front.json": "정면 6회 (MediaPipe lite)",
    "rtm-litebox-1.0.json": "영상 20회 (RTMPose, 45도 근처)",
}
GROUP_NAMES = {"normal": "정상", "kneeForward": "무릎 앞으로", "heel": "뒤꿈치 들기", "fast": "빨리 내려가기"}
NOTE_STD = ("±는 시드 3개의 모표준편차(ddof=0, 시드 수로 나눔. 표본 표준편차보다 약 18% 작게 나온다). "
            "비율(%) 옆의 ±는 %p(퍼센트포인트) 단위.")
# 1차 절은 1차 머리 칸(anyError 추가 전)으로 그린다. 2차 HEAD_LABELS(anyError 포함)를 쓰면 1차 결과의
# per_error에 anyError가 없어 KeyError가 나고, 데이터 개수 표에 'anyError 0'이 끼어 문서와 달라진다.
V1_HEAD_LABELS: dict[str, list[str]] = {ex: [c for c in cols if c != "anyError"] for ex, cols in HEAD_LABELS.items()}
SKIP_NAMES = {"noPerson": "사람 못 찾음(noPerson)", "oneLeg": "한쪽 다리만 보임(oneLeg)"}


# ---------------------------------------------------------------- 읽기
def _read(p: Path):
    return json.loads(Path(p).read_text(encoding="utf8"))


def load_seeds(runs: Path, stage: str) -> list[dict]:
    """끝난 시드(done.json 있음)의 seed<k>/metrics.json, 시드 번호순. 중단된 시드는 넣지 않는다."""
    d = Path(runs) / stage
    if not d.is_dir():
        return []
    out = []
    for s in d.glob("seed*"):
        if (s / "done.json").is_file() and (s / "metrics.json").is_file() and s.name[4:].isdigit():
            out.append((int(s.name[4:]), _read(s / "metrics.json")))
    return [m for _, m in sorted(out, key=lambda t: t[0])]


def _status(runs: Path) -> dict:
    p = Path(runs) / "run_all_status.json"
    return _read(p) if p.is_file() else {}


def _missing(stage: str, status: dict) -> str:
    st = (status.get(stage) or {}).get("status")
    if stage in MB_STAGES and st in (None, "skipped_no_weights"):
        return PENDING
    if st is None:
        return NOT_RUN
    return f"결과 없음(실행 상태: {st})"  # failed 등을 가리지 않는다


def _view_names(files) -> dict[str, str]:
    """녹화 파일명 → 보고서 이름. VIEW_NAMES에 없는 파일명은 그대로 내보내지 않고 '녹화 N'으로."""
    out, k = {}, 0
    for f in files:
        if f in out:
            continue
        if f in VIEW_NAMES:
            out[f] = VIEW_NAMES[f]
        else:
            k += 1
            out[f] = f"녹화 {k}"
    return out


def _clean_composition(ds: dict | None) -> str | None:
    """test_own의 '앱이 지적할 오류가 없는 반복' 구성(group별 반복 수). own_groups 키는 '파일:group'."""
    groups = (((ds or {}).get("splits") or {}).get("test_own") or {}).get("own_groups") or {}
    agg = {}
    for key, n in groups.items():
        g = key.rsplit(":", 1)[-1]
        if g in GROUP_NAMES:
            agg[g] = agg.get(g, 0) + n
    if not agg:
        return None
    parts = [f"{GROUP_NAMES[g]} {agg[g]}" for g in GROUP_NAMES if g in agg]
    return f"{sum(agg.values())}회 = " + ", ".join(parts)


# ---------------------------------------------------------------- 숫자 모양
def mean_std(vals) -> tuple[float, float]:
    """시드 평균과 모표준편차(ddof=0, run_all summary와 같은 정의)."""
    a = np.asarray(list(vals), dtype=float)
    return float(a.mean()), float(a.std(ddof=0))


def fmt_ms(vals, pct: bool = False) -> str:
    vals = [v for v in vals if v is not None]  # None = 판단 불가(분모 0)
    if not vals:
        return "—"
    m, s = mean_std(vals)
    if pct:
        return f"{m * 100:.0f}%" if len(vals) == 1 else f"{m * 100:.0f}%±{s * 100:.0f}"
    return f"{m:.2f}" if len(vals) == 1 else f"{m:.2f}±{s:.2f}"


def _count(a: dict, kind: str) -> str:
    """앱 방식 한 칸: 'caught/total (비율)'."""
    if kind == "caught":
        n, d = a["errors_caught"], a["errors_total"]
    else:
        n, d = a["clean_flagged"], a["clean_total"]
    return f"{n}/{d} ({(n / d * 100) if d else 0:.0f}%)"


def _app_seeds(blocks: list[dict], key: str, kind: str) -> str:
    """시드별 앱 방식 값 → '평균%±편차 (시드별 n/d)'."""
    rate = "errors_caught_rate" if kind == "caught" else "clean_flagged_rate"
    vals = [b[key][rate] for b in blocks]
    if kind == "caught":
        counts = "·".join(f"{b[key]['errors_caught']}/{b[key]['errors_total']}" for b in blocks)
    else:
        counts = "·".join(f"{b[key]['clean_flagged']}/{b[key]['clean_total']}" for b in blocks)
    return f"{fmt_ms(vals, pct=True)} ({counts})"


def _f1(blocks: list[dict], col: str) -> str:
    return fmt_ms(b["per_error"][col]["f1"] for b in blocks)


def _row(cells) -> str:
    return "| " + " | ".join(str(c) for c in cells) + " |"


def _table(header, rows) -> list[str]:
    return [_row(header), _row(["---"] * len(header)), *[_row(r) for r in rows]]


def _blocks(seeds: list[dict], ex: str, split: str) -> list[dict]:
    return [m["exercises"][ex][split] for m in seeds if ex in m.get("exercises", {}) and m["exercises"][ex].get(split)]


# ---------------------------------------------------------------- 규칙 판정 부가 지표(R10)
def rules_judged_only(output: dict) -> dict:
    """규칙 출력(rules/output.json)에서 판정 못 한 반복 수와 '판정한 반복만'의 지표.

    정답은 own.lite_label/video_label(파일 이름·반복 번호만으로 정해지는 순수 함수)로 다시 붙인다 — 개인 녹화를 열지 않는다.
    출력에서 쓰는 필드는 file, index, kneeIn, shallow, skipped뿐이다.
    """
    from wom_ml.sources import own  # 순수 라벨 함수만 쓴다

    yt, yp = [], []
    by_file, by_reason = {}, {}
    for s in output["sets"]:
        f = s["file"]
        bf = by_file.setdefault(f, {"n": 0, "skipped": 0})
        for r in s["reps"]:
            bf["n"] += 1
            if r.get("skipped"):
                bf["skipped"] += 1
                by_reason[r["skipped"]] = by_reason.get(r["skipped"], 0) + 1
                continue
            lab, _ = own.video_label(r["index"]) if f == own.VIDEO_FILE else own.lite_label(f, r["index"])
            yt.append([lab[c] for c in RULE_COLUMNS])
            yp.append([int(r[c]) for c in RULE_COLUMNS])
    yt = np.asarray(yt, dtype=np.int8).reshape(-1, len(RULE_COLUMNS))
    yp = np.asarray(yp, dtype=np.int8).reshape(-1, len(RULE_COLUMNS))
    n_skip = sum(v["skipped"] for v in by_file.values())
    return {"n_judged": int(len(yt)), "n_skipped": n_skip, "skipped_by_file": by_file, "skipped_by_reason": by_reason,
            "per_error": mt.per_error(yt, yp, list(RULE_COLUMNS)), "app_style": mt.app_style(yt, yp, list(RULE_COLUMNS))}


# ---------------------------------------------------------------- 표
def _table_own(runs: Path, status: dict, ds: dict | None = None) -> list[str]:
    comp = _clean_composition(ds)
    out = ["### 표 1. 스쿼트 — 본인 녹화(test_own, 평가 전용)", "",
           "앱이 지적하는 두 오류(kneeIn 무릎 모임, shallow 깊이 부족)의 F1과, 사용자가 느끼는 방식의 두 수치.",
           "'오류 없는 반복'은 바른 자세만이 아니라 **앱이 지적할 오류가 없는 반복** 전체다"
           + (f"({comp}). " if comp else ". ")
           + "무릎 앞으로·뒤꿈치 들기는 일부러 다르게 한 자세지만 앱 라벨에 없는 오류라 여기에 들어간다.",
           "모델 행은 시드 3개의 평균±표준편차(괄호는 시드별 개수). " + NOTE_STD,
           "'모든 칸'은 모델이 feetWide·trunkLean까지 지적한 경우도 오탐으로 센 값"
           "(본인 녹화에는 그 오류가 없으므로 잘못 지적하지 않는지만 본다).", ""]
    header = ["방법", "kneeIn F1", "shallow F1", "일부러 만든 오류 잡음", "오류 없는 반복 잘못 지적", "잘못 지적(모든 칸)"]
    rows = []
    rp = Path(runs) / "rules" / "metrics.json"
    if rp.is_file():
        r = _read(rp)
        rows.append([STAGE_NAMES["rules"], fmt_ms([r['per_error']['kneeIn']['f1']]), fmt_ms([r['per_error']['shallow']['f1']]),
                     _count(r["app_style"], "caught"), _count(r["app_style"], "flagged"), "— (규칙은 두 칸만 판정)"])
    else:
        rows.append([STAGE_NAMES["rules"], NOT_RUN, "", "", "", ""])
    for st in SQUAT_STAGES:
        b = _blocks(load_seeds(runs, st), "squat", "test_own")
        if not b:
            rows.append([STAGE_NAMES[st], _missing(st, status), "", "", "", ""])
            continue
        rows.append([STAGE_NAMES[st], _f1(b, "kneeIn"), _f1(b, "shallow"),
                     _app_seeds(b, "app_style_rule_columns", "caught"), _app_seeds(b, "app_style_rule_columns", "flagged"),
                     _app_seeds(b, "app_style", "flagged")])
    return out + _table(header, rows)


def _table_rules_extra(runs: Path) -> list[str]:
    op = Path(runs) / "rules" / "output.json"
    if not op.is_file():
        return []
    j = rules_judged_only(_read(op))
    total = j["n_judged"] + j["n_skipped"]
    out = ["", "#### 표 1-1. 규칙 판정이 판정하지 못한 반복(R10)", "",
           f"앱 규칙은 {total}회 중 **{j['n_skipped']}회를 판정하지 못했다**(이유: "
           + ", ".join(f"{SKIP_NAMES.get(k, k)} {v}회" for k, v in sorted(j["skipped_by_reason"].items())) + "). "
           "표 1의 규칙 행은 앱이 실제로 하는 것처럼 이 반복을 '지적 안 함(놓침)'으로 센 값이다. "
           "아래는 녹화별 판정 못 한 수와, 판정한 반복만 남겨 다시 센 값(규칙에 유리한 비교).", ""]
    vn = _view_names(j["skipped_by_file"])
    rows = [[vn[f], v["n"], v["skipped"]] for f, v in j["skipped_by_file"].items()]
    out += _table(["녹화", "반복 수", "판정 못 함"], rows)
    pe, a = j["per_error"], j["app_style"]
    out += ["", *_table(["규칙 판정, 판정한 반복만", "반복 수", "kneeIn F1", "shallow F1", "일부러 만든 오류 잡음",
                          "오류 없는 반복 잘못 지적"],
                         [["판정한 반복만", j["n_judged"], fmt_ms([pe['kneeIn']['f1']]), fmt_ms([pe['shallow']['f1']]),
                           _count(a, "caught"), _count(a, "flagged")]])]
    return out


def _lp_rows(runs: Path, status: dict, ex: str) -> list[list]:
    cols = V1_HEAD_LABELS[ex]
    rows = [[STAGE_NAMES["rules"], "— (규칙 판정은 EC3D에 돌리지 않음)", *[""] * (len(cols) + 1)]]
    stages = SQUAT_STAGES if ex == "squat" else LP_STAGES
    for st in stages:
        b = _blocks(load_seeds(runs, st), ex, "test_ec3d")
        if not b:
            rows.append([STAGE_NAMES[st], _missing(st, status), *[""] * (len(cols) + 1)])
            continue
        rows.append([STAGE_NAMES[st], *[_f1(b, c) for c in cols], _app_seeds(b, "app_style", "caught"),
                     _app_seeds(b, "app_style", "flagged")])
    return rows


def _table_ec3d(runs: Path, status: dict, ds: dict | None) -> list[str]:
    reps = ((ds or {}).get("splits", {}).get("test_ec3d", {}) or {})
    n_reps = sum(reps.get("reps", {}).values()) if reps else None
    out = ["", "### 표 2. EC3D 피험자 4(test_ec3d, 학습에 안 쓴 사람)", "",
           "EC3D는 3D 좌표라 가상 카메라 5방향(0·30·45·60·90°)으로 2D에 투영해 평가한다. "
           + (f"샘플 {reps.get('samples')}개는 **독립된 반복 {n_reps}개 × 5방향**이다"
              f"(같은 반복을 다른 각도에서 본 것이므로, 실제로 서로 다른 반복은 {n_reps}개뿐). " if n_reps else "")
           + "아래는 5방향 전체를 합친 값. 일부러 만든 오류 잡음/오류 없는데 지적은 그 운동의 모든 오류 칸 기준이고, "
           "괄호의 n/d는 **샘플 수**(반복 수 × 5방향)다. " + NOTE_STD, ""]
    for ex, title in (("squat", "스쿼트"), ("lunge", "런지"), ("plank", "플랭크")):
        cols = V1_HEAD_LABELS[ex]
        out += [f"#### 표 2-{'123'[['squat', 'lunge', 'plank'].index(ex)]}. {title}", ""]
        out += _table(["방법", *[f"{c} F1" for c in cols], "오류 잡음", "오류 없는데 지적"], _lp_rows(runs, status, ex))
        out.append("")
    out += ["#### 표 2-4. 투영 방향(yaw)별", "",
            "칸 = 그 운동 오류 칸들의 평균 F1(시드 평균±표준편차) / 오류 없는 반복을 잘못 지적한 비율(시드 평균). "
            "앱 촬영 조건은 45°에 가깝다. 방향마다 반복 수가 작아(스쿼트 약 30개) 칸 사이 차이는 크게 믿지 말 것.", ""]
    rows = []
    for ex, title in (("squat", "스쿼트"), ("lunge", "런지"), ("plank", "플랭크")):
        stages = SQUAT_STAGES if ex == "squat" else LP_STAGES
        for st in stages:
            b = _blocks(load_seeds(runs, st), ex, "test_ec3d")
            if not b:
                rows.append([title, STAGE_NAMES[st], _missing(st, status), *[""] * (len(YAWS) - 1)])
                continue
            cells = []
            for y in YAWS:
                yb = [x["by_yaw"][y] for x in b if y in x.get("by_yaw", {})]
                if not yb:
                    cells.append("—")
                    continue
                macro = [float(np.mean([f for c in V1_HEAD_LABELS[ex] if (f := v["per_error"][c]["f1"]) is not None] or [np.nan]))
                         for v in yb]
                macro = [m for m in macro if not np.isnan(m)]
                flags = [f for v in yb if (f := v["app_style"]["clean_flagged_rate"]) is not None]
                flag = f"{float(np.mean(flags)) * 100:.0f}%" if flags else "—"
                cells.append(f"{fmt_ms(macro)} / {flag}")
            rows.append([title, STAGE_NAMES[st], *cells])
    out += _table(["운동", "방법", *[f"{y}°" for y in YAWS]], rows)
    return out


def _table_data(ds: dict | None) -> list[str]:
    out = ["", "### 데이터 개수(소스·분할별)", ""]
    if not ds:
        return out + ["(`python -m wom_ml.dataset --summary`를 먼저 실행)"]
    names = {"train": "학습(train)", "val": "검증(val, 조기 종료용)", "test_ec3d": "평가: EC3D 피험자 4",
             "test_own": "평가: 본인 녹화"}
    rows = []
    for sp, v in ds.get("splits", {}).items():
        for k, n in sorted(v.get("reps", {}).items()):
            rows.append([names.get(sp, sp), k, n, ""])
        rows.append([names.get(sp, sp), "**합계**", sum(v.get("reps", {}).values()), v.get("samples", "")])
    out += ["반복 수 = 서로 다른 반복. 샘플 수 = 모델이 실제로 본 개수(EC3D는 5방향 투영, train은 좌우 반전·증강 포함).", ""]
    out += _table(["분할", "소스/운동", "반복 수", "샘플 수"], rows)
    lab_rows = []
    for sp, v in ds.get("splits", {}).items():
        for ex, lab in v.get("labels", {}).items():
            cols = ", ".join(f"{c} {lab.get(c, 0)}" for c in V1_HEAD_LABELS[ex])
            lab_rows.append([names.get(sp, sp), ex, lab.get("n", ""), lab.get("none", ""), cols])
    if lab_rows:
        out += ["", "오류별 반복 수(한 반복에 오류는 하나):", ""]
        out += _table(["분할", "운동", "반복", "오류 없음", "오류별"], lab_rows)
    extra = []
    if ds.get("own_excluded"):
        extra.append("본인 녹화에서 뺀 것: " + ", ".join(f"{_view_names(ds['own_excluded'])[k]} — {v}" for k, v in ds["own_excluded"].items()))
    if ds.get("ec3d_excluded"):
        extra.append("EC3D에서 뺀 것: " + ", ".join(f"{k} {v}개(논문 표에 없는 클래스)" for k, v in ds["ec3d_excluded"].items()))
    if ds.get("zenodo_duplicates_removed") is not None:
        extra.append(f"Zenodo 중복 사본 제거: {ds['zenodo_duplicates_removed']}개")
    if extra:
        out += [""] + [f"- {e}" for e in extra]
    return out


def _table_stages(runs: Path, status: dict) -> list[str]:
    out = ["", "### 단계 실행 상태", ""]
    rows = []
    for st in STAGE_NAMES:
        info = status.get(st) or {}
        if st == "rules":
            done = (Path(runs) / "rules" / "metrics.json").is_file()
            rows.append([STAGE_NAMES[st], "끝남" if done else NOT_RUN, "—", "—", "—", "—", info.get("seconds", "")])
            continue
        seeds = load_seeds(runs, st)
        if not seeds:
            rows.append([STAGE_NAMES[st], _missing(st, status), "", "", "", "", ""])
            continue
        batches = sorted({m.get("batch_size") for m in seeds}, key=str)
        lrs = sorted({m.get("lr") for m in seeds}, key=str)
        ep = []
        for m in seeds:
            exs = m.get("exercises", {})
            ex = "squat" if "squat" in exs else next(iter(exs), None)
            ti = (exs.get(ex) or {}).get("train_info", {}) if ex else {}
            ep.append(f"{ti.get('best_epoch', '?')}" + ("" if ti.get("stopped_by") != "fixed_epochs" else "(고정)"))
        rows.append([STAGE_NAMES[st], "끝남", ", ".join(str(m.get("seed")) for m in seeds),
                     ", ".join(str(b) for b in batches), ", ".join(str(x) for x in lrs), ", ".join(ep),
                     info.get("seconds_total", "")])
    out += _table(["단계", "상태", "시드", "배치", "학습률", "고른 epoch(시드별)", "시간(초)"], rows)
    out += ["", "고른 epoch: 스쿼트가 있는 단계는 스쿼트 val 손실로 조기 종료한 epoch, 런지·플랭크만 있는 단계는 고정 epoch."]
    return out


def render_report(runs: Path) -> str:
    """runs 폴더의 집계 결과 → 마크다운(표 부분)."""
    runs = Path(runs)
    status = _status(runs)
    dsp = runs / "dataset_summary.json"
    ds = _read(dsp) if dsp.is_file() else None
    lines = ["> 이 절은 `ml/runs/`의 집계 결과로 자동 생성된다. MotionBERT 단계에 결과가 없으면 "
             f"'{PENDING}'으로 표시하고, 가중치를 넣고 `run_all` → `report`를 다시 돌리면 채워진다.", ""]
    lines += _table_own(runs, status, ds)
    lines += _table_rules_extra(runs)
    lines += _table_ec3d(runs, status, ds)
    lines += _table_data(ds)
    lines += _table_stages(runs, status)
    return "\n".join(lines) + "\n"


# ---------------------------------------------------------------- 보고서 파일
def update_doc(doc: str | None, generated: str) -> str:
    """START~END 사이를 generated로 바꾼다. doc이 None이면 새 틀. 표식이 없으면 ValueError(사람 글을 덮지 않게)."""
    block = f"{START}\n\n{generated.strip()}\n\n{END}"
    if doc is None:
        return f"# 파인튜닝 실험 결과\n\n{block}\n\n## 해석\n\n(사람이 쓴다)\n"
    i = doc.find(START)
    j = doc.find(END, i + len(START)) if i >= 0 else -1
    if i < 0 or j < 0 or j < i:
        raise ValueError("보고서에 자동 생성 표식(START/END)이 없음 — 사람 글을 덮지 않으려고 멈춤")
    return doc[:i] + block + doc[j + len(END):]


# ================================================================ 2차 실험 절(report-v2 표식)
# 1차 절(START~END)은 건드리지 않는다. 2차 절은 별도 표식 START_V2~END_V2 사이만 다시 쓴다.
# 읽는 파일(집계 키만)
# - runs/v2/<단계>/seed<k>/metrics.json(done.json 있는 시드), 그리고 운동 폴더의 사후 재임계값 결과
#   metrics_youden.json(주 지표: anyError 소스 균형 Youden, 설계 7.4절)·metrics_f1.json(보조: 모든 칸 F1).
#   재임계값 결과가 없으면 metrics.json으로 대신하고 행에 '재조정 전'을 표시한다.
# - runs/v2/rules/metrics.json, runs/v2/run_all_status.json
# - runs/v2/v1_anyerror/<단계>/seed<k>.json(scripts/v1_anyerror.py: 1차 체크포인트를 2차 본인 녹화 test로 평가)
# - 1차 runs/<단계>/seed<k>/metrics.json의 test_own 앱 방식 값(2-표 5-2)
START_V2 = "<!-- report-v2:start — 이 아래 2차 표는 `python -m wom_ml.report`가 자동으로 다시 쓴다. 손으로 고치지 말 것 -->"
END_V2 = "<!-- report-v2:end -->"
RUNS_V2 = paths.RUNS / "v2"
V2_MODEL_STAGES = ("small", "raw_lr", "mb2_probe", "mb2_full")
STAGE_NAMES_V2 = {
    "rules": "규칙 판정(지금 앱)",
    "small": "작은 GRU(처음부터)",
    "raw_lr": "원본 좌표 + 로지스틱 회귀",
    "mb2_probe": "MotionBERT ① 고정 몸통 + 관절 MLP 머리",
    "mb2_full": "MotionBERT ② 전체 학습(①에서 시작)",
}
V1_COMPARE = ("small", "mb_probe", "mb_partial", "mb_full")
V1_NAMES = {st: f"1차 {STAGE_NAMES[st]}" for st in V1_COMPARE}
TEST_V2 = ("test_ec3d", "test_own", "test_own2", "test_mendeley", "test_rehab")
COLLAPSE_SPLITS = ("test_own", "test_own2", "test_mendeley", "test_rehab")
TEST_V2_NAMES = {
    "test_ec3d": "EC3D 피험자 4 (test_ec3d, 3D 투영 5방향)",
    "test_own": "본인 녹화 1차 44회 (test_own)",
    "test_own2": "본인 폰 녹화 2차 20회 (test_own2)",
    "test_mendeley": "Mendeley 4명 (test_mendeley, RTMPose, 영상 단위 약한 라벨)",
    "test_rehab": "REHAB24-6 2명 (test_rehab, 모캡 투영 2D)",
}
EX_NAMES = {"squat": "스쿼트", "lunge": "런지", "plank": "플랭크"}
RULE_FILES = {"youden": "metrics_youden.json", "f1": "metrics_f1.json"}
NO_DISC = "판별력 없음"
NOTE_M1 = ("참고(한계): 소스 균형 가중치(balance_sources)는 운동별 **샘플 행**(증강·좌우 반전·EC3D 5방향 투영 포함) 수 기준으로 "
           "소스별 손실 가중치 합을 같게 했다. pos_weight는 가중치 없이 센 칸별 양성 비율로 정했고, 관절 MLP 머리의 "
           "BatchNorm 통계에는 가중치가 반영되지 않는다(가중치 0 행도 배치 통계에 들어감).")


def note_std(n: int) -> str:
    """± 설명(실제 시드 수 반영). 1차 절의 NOTE_STD는 바꾸지 않는다."""
    if n <= 1:
        return "시드가 1개라 ±(표준편차)가 없다."
    return (f"±는 시드 {n}개의 모표준편차(ddof=0, 시드 수로 나눔. 표본 표준편차보다 작게 나온다). "
            "비율(%) 옆의 ±는 %p(퍼센트포인트) 단위. 원본 좌표 로지스틱 회귀는 결정적이라 시드 1개(± 없음).")


def collapse(app: dict | None) -> str:
    """앱 방식 두 비율로 붕괴 판정(설계 5절). 전부 지적 / 아무것도 지적 안 함 / 경계(0%·100%가 하나라도) / 정상."""
    if not app:
        return "판단 불가"
    c, f = app.get("errors_caught_rate"), app.get("clean_flagged_rate")
    if c is None or f is None:
        return "판단 불가"
    if c >= 1.0 and f >= 1.0:
        return "전부 지적"
    if c <= 0.0 and f <= 0.0:
        return "아무것도 지적 안 함"
    if c in (0.0, 1.0) or f in (0.0, 1.0):
        return "경계(0%·100% 있음)"
    return "정상"


def _status_v2(runs: Path) -> dict:
    p = Path(runs) / "run_all_status.json"
    return _read(p) if p.is_file() else {}


def _missing_v2(stage: str, status: dict) -> str:
    st = (status.get(stage) or {}).get("status")
    if st is None:
        return NOT_RUN
    if st == "skipped_no_weights":
        return PENDING
    return f"결과 없음(실행 상태: {st})"


def load_seeds_v2(runs: Path, stage: str, rule: str = "youden") -> list[dict]:
    """끝난 시드의 metrics.json, 운동 블록은 rule에 맞는 사후 재임계값 파일로 바꾼다(없으면 metrics.json 그대로).

    바꾸지 못한 운동이 있으면 그 시드에 "_fallback": True.
    """
    out = []
    for m in load_seeds(runs, stage):
        m = {**m, "exercises": dict(m.get("exercises", {})), "_fallback": False}
        for ex in list(m["exercises"]):
            p = Path(runs) / stage / f"seed{m['seed']}" / ex / RULE_FILES[rule]
            if p.is_file():
                m["exercises"][ex] = _read(p)
            else:
                m["_fallback"] = True
        out.append(m)
    return out


def _v2_blocks(runs: Path, stage: str, ex: str, split: str, rule: str = "youden") -> tuple[list[dict], bool, bool]:
    """(블록 목록, 재조정 전으로 대신했는지, anyError val 판별력 없음인지(한 시드라도))."""
    seeds = load_seeds_v2(runs, stage, rule)
    fb = any(m["_fallback"] for m in seeds)
    nd = any("anyError" in (m["exercises"].get(ex) or {}).get("no_discrimination", []) for m in seeds)
    return _blocks(seeds, ex, split), fb, nd


def _nd_cols(runs: Path, stage: str, ex: str) -> set[str]:
    """val AUC가 0.55 미만이라 '판별력 없음'인 칸(한 시드라도). 사후 재임계값 파일(Youden)의 no_discrimination 기준."""
    return {c for m in load_seeds_v2(runs, stage, "youden")
            for c in (m["exercises"].get(ex) or {}).get("no_discrimination", [])}


def _f1_v2(blocks: list[dict], col: str) -> str:
    """2차 표의 칸 F1. 양성이 있는데 하나도 지적하지 않은 시드(tp+fp=0 → 정밀도 분모 0이라 f1=None)는 0으로 센다.

    None을 빼고 평균하면 '하나도 못 잡은 시드'가 사라져 F1이 부풀려 보인다. 양성이 없으면(tp+fn=0) 그대로 '판단 불가'.
    """
    vals = []
    for b in blocks:
        e = b["per_error"][col]
        f = e.get("f1")
        if f is None and e.get("tp", 0) + e.get("fp", 0) == 0 and e.get("tp", 0) + e.get("fn", 0) > 0:
            f = 0.0
        vals.append(f)
    return fmt_ms(vals)


def _f1_nd(blocks: list[dict], col: str, nd: set[str]) -> str:
    """종류 칸 F1(_f1_v2), 그 칸이 val에서 판별력 없음이면 표시를 붙인다(m3)."""
    cell = _f1_v2(blocks, col)
    return f"{cell} [{NO_DISC}]" if col in nd else cell


def _label(stage: str, fb: bool, nd: bool = False) -> str:
    return STAGE_NAMES_V2[stage] + (" [F1 규칙 — Youden 재조정 전]" if fb else "") + (f" [{NO_DISC}]" if nd else "")


def _rules_v2(runs: Path) -> dict:
    p = Path(runs) / "rules" / "metrics.json"
    return {k: v for k, v in _read(p).items() if not k.startswith("_")} if p.is_file() else {}


def load_v1_anyerror(runs: Path, stage: str) -> list[dict]:
    d = Path(runs) / "v1_anyerror" / stage
    if not d.is_dir():
        return []
    files = sorted((p for p in d.glob("seed*.json") if p.stem[4:].isdigit()), key=lambda p: int(p.stem[4:]))
    return [_read(p) for p in files]


def _n_seeds(runs: Path) -> int:
    return max([len(load_seeds(runs, st)) for st in V2_MODEL_STAGES] or [0])


def _ae_cells(ae: list[dict]) -> list[str]:
    """anyError 칸들: AUC, F1, 잡은 오류, 오지적(시드 평균±표준편차, 괄호는 시드별 n/d)."""
    wrap = [{"x": a} for a in ae]
    return [fmt_ms([a["auc"] for a in ae]), fmt_ms([a["f1"] for a in ae]),
            _app_seeds(wrap, "x", "caught"), _app_seeds(wrap, "x", "flagged")]


def _any_rows(runs: Path, rule: str, with_rules_v1: bool) -> list[list]:
    rules = _rules_v2(runs) if with_rules_v1 else {}
    rows = []
    for ex in ("squat", "lunge", "plank"):
        for split in TEST_V2:
            if ex == "squat" and with_rules_v1:
                if split in rules:
                    r = rules[split]["any_error"]
                    rows.append([EX_NAMES[ex], TEST_V2_NAMES[split], STAGE_NAMES_V2["rules"],
                                 f"{r['n_pos']}/{r['n_neg']}", "—", fmt_ms([r["f1"]]), _count(r, "caught"),
                                 _count(r, "flagged")])
                for st in V1_COMPARE:
                    b = [m["exercises"]["squat"][split]["any_error"] for m in load_v1_anyerror(runs, st)
                         if (m.get("exercises", {}).get("squat") or {}).get(split)]
                    if b:
                        rows.append([EX_NAMES[ex], TEST_V2_NAMES[split], V1_NAMES[st] + " (임계값 0.5, 종류 칸 OR)",
                                     f"{b[0]['n_pos']}/{b[0]['n_neg']}", *_ae_cells(b)])
            for st in V2_MODEL_STAGES:
                blocks, fb, nd = _v2_blocks(runs, st, ex, split, rule)
                b = [x["any_error"] for x in blocks if x.get("any_error")]
                if b:
                    rows.append([EX_NAMES[ex], TEST_V2_NAMES[split], _label(st, fb and rule == "youden", nd),
                                 f"{b[0]['n_pos']}/{b[0]['n_neg']}", *_ae_cells(b)])
    return rows


def _table_v2_any(runs: Path, status: dict) -> list[str]:
    header = ["운동", "test 분할(소스)", "방법", "양성/음성", "AUC", "F1", "잡은 오류", "오지적"]
    out = ["### 2-표 1. anyError(오류 있음) — test 분할·소스별 (주 지표: 소스 균형 Youden 임계값)", "",
           "anyError = 그 반복에 오류가 하나라도 있음. 모델의 anyError 판정 기준값은 val의 소스 균형 Youden J(소스마다 "
           "TPR−FPR 평균) 최대(설계 7.4절, 모델 test 지표 파일을 열기 전 등록 — 일부 파일은 이미 생성돼 있었음). 종류 칸은 val F1 최대. "
           f"val에서 anyError AUC가 0.55 미만이면 [{NO_DISC}]. 규칙은 kneeIn 또는 shallow 지적이면 1(점수가 없어 AUC 없음). "
           "1차 행은 1차 체크포인트(anyError 칸 없음)를 임계값 0.5로 돌려 종류 칸 지적의 OR을 anyError로 본 값(AUC 점수는 종류 칸 "
           "확률 최댓값). Mendeley는 영상 단위 good/bad 라벨(나쁜 영상의 반복을 모두 '오류'로 둔 약한 라벨), REHAB24-6은 "
           "반복 단위 바름/틀림이다. 잡은 오류·오지적 괄호는 시드별 n/d. " + note_std(_n_seeds(runs)), ""]
    rows = _any_rows(runs, "youden", True)
    out += _table(header, rows) if rows else ["(아직 결과 없음)"]
    aux = _any_rows(runs, "f1", False)
    if aux:
        out += ["", "#### 2-표 1-2. 보조 지표: anyError 임계값도 val F1 최대(미리 정한 보조, 설계 7.4절)", "",
                "결과를 본 뒤 둘 중 하나를 고르지 않는다. F1 규칙은 양성 비율이 높으면 '전부 지적'을 고르기 쉽다.", ""]
        out += _table(header, aux)
    vrows = []
    for st in V2_MODEL_STAGES:
        seeds = load_seeds_v2(runs, st, "youden")
        for ex in ("squat", "lunge", "plank"):
            vb = _blocks(seeds, ex, "val")
            if not vb or not vb[0].get("any_error_by_source"):
                continue
            for src in sorted(vb[0]["any_error_by_source"]):
                bb = [x["any_error_by_source"][src] for x in vb if src in x.get("any_error_by_source", {})]
                vrows.append([STAGE_NAMES_V2[st], EX_NAMES[ex], src, *_ae_cells(bb)])
    if vrows:
        out += ["", "#### 2-표 1-1. 참고: val(선택에 쓴 분할)의 소스별 anyError", "",
                "val은 epoch·C·임계값을 고르는 데 썼으므로 낙관적이다. 소스별로 어디서 맞고 틀리는지만 본다.", ""]
        out += _table(["방법", "운동", "소스", "AUC", "F1", "잡은 오류", "오지적"], vrows)
    return out


def _table_v2_views(runs: Path) -> list[str]:
    """M4: Mendeley 시점(view)·REHAB 시점(orientation)별 anyError(test, 주 지표)."""
    rows = []
    for split in ("test_mendeley", "test_rehab"):
        for ex in ("squat", "lunge"):
            for st in V2_MODEL_STAGES:
                blocks, fb, _ = _v2_blocks(runs, st, ex, split)
                if not blocks or not blocks[0].get("any_error_by_view"):
                    continue
                for v in sorted(blocks[0]["any_error_by_view"]):
                    bb = [x["any_error_by_view"][v] for x in blocks if v in x.get("any_error_by_view", {})]
                    rows.append([TEST_V2_NAMES[split], EX_NAMES[ex], _label(st, fb), v,
                                 f"{bb[0]['n_pos']}/{bb[0]['n_neg']}", *_ae_cells(bb)])
    if not rows:
        return []
    out = ["", "#### 2-표 1-3. 시점별 anyError(Mendeley view, REHAB24-6 orientation)", "",
           "REHAB24-6 c18 카메라의 시점은 c17과 직교로 바꿔 적었다(front↔profile). 시점마다 반복 수가 작으니 크게 믿지 말 것.", ""]
    return out + _table(["test 분할", "운동", "방법", "소스/시점", "양성/음성", "AUC", "F1", "잡은 오류", "오지적"], rows)


def _table_v2_own(runs: Path, status: dict) -> list[str]:
    rules = _rules_v2(runs)
    out = ["", "### 2-표 2. 스쿼트 — 본인 녹화에서 앱 규칙과 비교", "",
           "1차 표 1과 같은 모양(kneeIn·shallow 두 칸 기준, 종류 칸 임계값은 val F1). 본인 폰 녹화 2차(test_own2)는 정상 10 + "
           "하프(shallow) 10이라 kneeIn 양성이 없다(F1 '—'). '모든 칸'은 feetWide·trunkLean·anyError 지적까지 오지적으로 센 값"
           "(1차 모델은 anyError 칸이 없어 종류 칸 4개). "
           f"칸 F1 옆 [{NO_DISC}]은 그 칸의 val AUC가 0.55 미만(한 시드라도)이라는 뜻이다. "
           "모델 행의 칸 F1은 양성이 있는데 하나도 지적하지 않은 시드를 0으로 센다(그런 시드를 빼고 평균하지 않음). " + note_std(_n_seeds(runs)), ""]
    header = ["test 분할", "방법", "kneeIn F1", "shallow F1", "일부러 만든 오류 잡음", "오류 없는 반복 잘못 지적",
              "잘못 지적(모든 칸)"]
    rows = []
    for split in ("test_own", "test_own2"):
        name = TEST_V2_NAMES[split]
        r = rules.get(split)
        if r and r.get("per_error"):
            rows.append([name, STAGE_NAMES_V2["rules"], fmt_ms([r["per_error"]["kneeIn"]["f1"]]),
                         fmt_ms([r["per_error"]["shallow"]["f1"]]), _count(r["app_style_rule_columns"], "caught"),
                         _count(r["app_style_rule_columns"], "flagged"), "— (규칙은 두 칸만 판정)"])
        else:
            rows.append([name, STAGE_NAMES_V2["rules"], _missing_v2("rules", status), "", "", "", ""])
        for st in V1_COMPARE:
            b = [m["exercises"]["squat"][split] for m in load_v1_anyerror(runs, st)
                 if (m.get("exercises", {}).get("squat") or {}).get(split)]
            if b:
                rows.append([name, V1_NAMES[st] + " (임계값 0.5)", _f1_v2(b, "kneeIn"), _f1_v2(b, "shallow"),
                             _app_seeds(b, "app_style_rule_columns", "caught"),
                             _app_seeds(b, "app_style_rule_columns", "flagged"), _app_seeds(b, "app_style", "flagged")])
        for st in V2_MODEL_STAGES:
            b, fb, _ = _v2_blocks(runs, st, "squat", split)
            if not b:
                rows.append([name, STAGE_NAMES_V2[st], _missing_v2(st, status), "", "", "", ""])
                continue
            nd = _nd_cols(runs, st, "squat")
            rows.append([name, _label(st, fb), _f1_nd(b, "kneeIn", nd), _f1_nd(b, "shallow", nd),
                         _app_seeds(b, "app_style_rule_columns", "caught"),
                         _app_seeds(b, "app_style_rule_columns", "flagged"), _app_seeds(b, "app_style", "flagged")])
    return out + _table(header, rows)


def _table_v2_ec3d(runs: Path, status: dict) -> list[str]:
    out = ["", "### 2-표 3. EC3D 피험자 4(test_ec3d) — 오류 종류 칸 F1", "",
           "5방향 투영 전체. 종류 칸은 val F1, anyError는 소스 균형 Youden 임계값. "
           f"칸 F1 옆 [{NO_DISC}]은 그 칸의 val AUC가 0.55 미만(한 시드라도). 방법 이름 옆 [{NO_DISC}]은 anyError 칸. "
           "해당하는 칸이 없으면 표시도 없다. 칸 F1은 양성이 있는데 하나도 지적하지 않은 시드를 0으로 센다. " + note_std(_n_seeds(runs)), ""]
    for ex in ("squat", "lunge", "plank"):
        cols = HEAD_LABELS[ex]
        rows = []
        for st in V2_MODEL_STAGES:
            b, fb, nd = _v2_blocks(runs, st, ex, "test_ec3d")
            if not b:
                rows.append([_label(st, False), _missing_v2(st, status), *[""] * len(cols)])
                continue
            ndc = _nd_cols(runs, st, ex)
            rows.append([_label(st, fb, nd), *[_f1_nd(b, c, ndc) for c in cols], _app_seeds(b, "app_style", "flagged")])
        out += [f"#### {EX_NAMES[ex]}", ""]
        out += _table(["방법", *[f"{c} F1" for c in cols], "오류 없는데 지적"], rows)
        out.append("")
    return out


def _table_v2_stages(runs: Path, status: dict) -> list[str]:
    out = ["### 2-표 4. 단계 실행 상태", ""]
    r = status.get("rules") or {}
    rows = [[STAGE_NAMES_V2["rules"], "끝남" if (Path(runs) / "rules" / "metrics.json").is_file() else
             _missing_v2("rules", status), "—", "—", r.get("seconds", ""), "—", "—", "—", "—"]]
    for st in V2_MODEL_STAGES:
        seeds = load_seeds(runs, st)
        if not seeds:
            rows.append([STAGE_NAMES_V2[st], _missing_v2(st, status), "", "", "", "", "", "", ""])
            continue
        batch = ", ".join("—" if b is None else str(b) for b in sorted({m.get("batch_size") for m in seeds}, key=str))
        oom = [o for m in seeds for o in m.get("oom_retries") or []]
        if oom:
            batch += " (OOM " + ", ".join(f"{o['from']}→{o['to']}" for o in oom) + ")"
        secs = sum(m.get("seconds") or 0 for m in seeds)
        vram = max([(m.get("vram") or {}).get("peak_allocated_gib") or 0 for m in seeds]) or "—"
        ep, sel = [], set()
        for ex in ("squat", "lunge", "plank"):
            tis = [t for t in ((m.get("exercises", {}).get(ex) or {}).get("train_info") for m in seeds) if t]
            if not tis:
                continue
            if st == "raw_lr":
                ep.append(f"{EX_NAMES[ex]} C={'·'.join(str(t.get('C')) for t in tis)}")
            else:
                ep.append(f"{EX_NAMES[ex]} {'·'.join(str(t.get('best_epoch')) for t in tis)}")
            for t in tis:
                sel.add(f"{t.get('select_used')}" + (f"/대체 {t['select_fallback']}" if t.get("select_fallback") else ""))
        ys = load_seeds_v2(runs, st, "youden")
        retuned = "끝남" if ys and not any(m["_fallback"] for m in ys) else "안 함"
        smoke = " (smoke)" if any(m.get("smoke") for m in seeds) else ""
        rows.append([STAGE_NAMES_V2[st], "끝남" + smoke, ", ".join(str(m.get("seed")) for m in seeds), batch,
                     round(secs, 1), vram, "; ".join(ep), ", ".join(sorted(sel)), retuned])
    out += _table(["단계", "상태", "시드", "배치", "시간(초, 시드 합)", "VRAM 최대(GiB)", "고른 epoch(시드별)/C",
                   "select_used/대체", "Youden 재조정"], rows)
    out += ["", "고른 epoch: val AUC 평균(양성·음성이 있는 칸)이 가장 높은 epoch. select_used가 loss면 AUC를 낼 칸이 없어 "
            "val 손실로 대신 고른 것(대체 no_auc_columns), 대체 no_val은 val이 없어 고정 epoch. "
            "Youden 재조정: scripts/retune_v2.py로 anyError 임계값을 사후에 다시 정했는지(다시 학습하지 않음)."]
    return out


def _collapse_cell(apps: list[dict | None]) -> str:
    if not apps:
        return "—"
    j = [collapse(a) for a in apps]
    bad = [f"{k + 1}번째 시드 {v}" for k, v in enumerate(j) if v != "정상"]
    return f"정상 {j.count('정상')}/{len(j)}" + (f" — {', '.join(bad)}" if bad else "")


def _table_v2_collapse(runs: Path, runs_v1: Path) -> list[str]:
    out = ["", "### 2-표 5. 붕괴했는가(1차 대비)", "",
           "설계 5절·7.3절 성공 기준: '전부 지적'(잡은 오류·오지적 모두 100%)이나 '아무것도 지적 안 함'(둘 다 0%)으로 "
           "무너지지 않아야 한다. 시드마다 판정한다. '경계'는 붕괴는 아니지만 두 비율 중 하나가 0%나 100%인 경우(성공 기준 미달).", "",
           "#### 2-표 5-1. anyError 기준(4개 test 분할, 주 지표 Youden 임계값)", "",
           "1차 행은 1차 체크포인트를 임계값 0.5로 돌려 종류 칸 지적의 OR을 anyError로 본 값(본인 녹화만 평가).", ""]
    rows = []
    rules = _rules_v2(runs)
    for st in V1_COMPARE:
        seeds = load_v1_anyerror(runs, st)
        if seeds:
            cells = [_collapse_cell([((m["exercises"]["squat"].get(sp)) or {}).get("any_error") for m in seeds])
                     if sp in ("test_own", "test_own2") else "—" for sp in COLLAPSE_SPLITS]
            rows.append(["1차", V1_NAMES[st], *cells])
    if rules:
        rows.append(["2차", STAGE_NAMES_V2["rules"],
                     *[collapse((rules.get(sp) or {}).get("any_error")) if sp in rules else "—" for sp in COLLAPSE_SPLITS]])
    for st in V2_MODEL_STAGES:
        cells, any_b, fb_all = [], False, False
        for sp in COLLAPSE_SPLITS:
            b, fb, _ = _v2_blocks(runs, st, "squat", sp)
            any_b, fb_all = any_b or bool(b), fb_all or fb
            cells.append(_collapse_cell([x.get("any_error") for x in b]))
        if any_b:
            rows.append(["2차", _label(st, fb_all), *cells])
    out += _table(["차수", "방법", *[TEST_V2_NAMES[s] for s in COLLAPSE_SPLITS]], rows) if rows else ["(아직 결과 없음)"]
    out += ["", "#### 2-표 5-2. kneeIn·shallow 두 칸 기준(1차 표 1과 같은 기준, 본인 녹화)", "",
            "1차 test_own 값은 1차 실행 기록, 1차 test_own2 값은 1차 체크포인트를 다시 돌린 값.", ""]
    rows2 = []
    for st in V1_COMPARE:
        b = _blocks(load_seeds(runs_v1, st), "squat", "test_own")
        b2 = [((m["exercises"]["squat"].get("test_own2")) or {}).get("app_style_rule_columns")
              for m in load_v1_anyerror(runs, st)]
        if b or b2:
            rows2.append(["1차", V1_NAMES[st], _collapse_cell([x.get("app_style_rule_columns") for x in b]),
                          _collapse_cell(b2)])
    if rules:
        rows2.append(["2차", STAGE_NAMES_V2["rules"],
                      collapse((rules.get("test_own") or {}).get("app_style_rule_columns")),
                      collapse((rules.get("test_own2") or {}).get("app_style_rule_columns"))])
    for st in V2_MODEL_STAGES:
        b1, fb1, _ = _v2_blocks(runs, st, "squat", "test_own")
        b2, fb2, _ = _v2_blocks(runs, st, "squat", "test_own2")
        if b1 or b2:
            rows2.append(["2차", _label(st, fb1 or fb2), _collapse_cell([x.get("app_style_rule_columns") for x in b1]),
                          _collapse_cell([x.get("app_style_rule_columns") for x in b2])])
    out += _table(["차수", "방법", TEST_V2_NAMES["test_own"], TEST_V2_NAMES["test_own2"]], rows2) if rows2 \
        else ["(아직 결과 없음)"]
    return out


def render_report_v2(runs_v2: Path, runs_v1: Path | None = None) -> str:
    """runs/v2 집계 결과 → 2차 절 마크다운. runs_v1(1차 결과)은 붕괴 비교 표(5-2)에만 읽는다."""
    runs = Path(runs_v2)
    runs_v1 = Path(runs_v1) if runs_v1 is not None else paths.RUNS
    status = _status_v2(runs)
    smoke = any((status.get(s) or {}).get("smoke") for s in V2_MODEL_STAGES)
    lines = ["> 이 절은 `ml/runs/v2/`의 집계 결과로 자동 생성된다(`python -m wom_ml.report`). 1차 절은 위에 그대로 있다.",
             "> test 분할은 학습·epoch·임계값·C 선택에 쓰지 않았다(학습은 train, 선택은 val).",
             "> " + NOTE_M1]
    if smoke:
        lines.append("> **주의: smoke(연기 시험, epoch을 크게 줄인 실행) 결과다. 성능 해석에 쓰지 말 것.**")
    lines.append("")
    lines += _table_v2_any(runs, status)
    lines += _table_v2_views(runs)
    lines += _table_v2_own(runs, status)
    lines += _table_v2_ec3d(runs, status)
    lines += _table_v2_stages(runs, status)
    lines += _table_v2_collapse(runs, runs_v1)
    return "\n".join(lines) + "\n"


def update_doc_v2(doc: str | None, generated: str) -> str:
    """START_V2~END_V2 사이만 바꾼다. 표식이 없으면 문서 끝에 새 절로 붙인다(1차 절·사람 글은 그대로).

    표식이 반쪽이거나 순서가 뒤집혔으면 ValueError(사람 글을 덮지 않게).
    """
    block = f"{START_V2}\n\n{generated.strip()}\n\n{END_V2}"
    if doc is None:
        return f"# 파인튜닝 실험 결과\n\n## 2차 실험 결과(자동 생성)\n\n{block}\n"
    i, j = doc.find(START_V2), doc.find(END_V2)
    if i < 0 and j < 0:
        return doc.rstrip("\n") + f"\n\n## 2차 실험 결과(자동 생성)\n\n{block}\n"
    if i < 0 or j < 0 or j < i:
        raise ValueError("보고서의 2차 표식(START_V2/END_V2)이 반쪽이거나 순서가 틀림 — 사람 글을 덮지 않으려고 멈춤")
    return doc[:i] + block + doc[j + len(END_V2):]


def main(argv=None) -> int:
    """기본은 2차 절(report-v2 표식)만 다시 쓴다. --version 1이면 1차 절(report 표식)만(예전 동작)."""
    ap = argparse.ArgumentParser(description="실험 결과 보고서 표 생성")
    ap.add_argument("--version", type=int, choices=(1, 2), default=2, help="2(기본): 2차 절만, 1: 1차 절만")
    ap.add_argument("--runs", type=Path, default=paths.RUNS, help="1차 결과 폴더(2차 붕괴 비교에도 읽음)")
    ap.add_argument("--runs-v2", type=Path, default=RUNS_V2, help="2차 결과 폴더")
    ap.add_argument("--doc", type=Path, default=DOC)
    ap.add_argument("--stdout", action="store_true", help="파일을 고치지 않고 화면에만")
    a = ap.parse_args(argv)
    gen = render_report(a.runs) if a.version == 1 else render_report_v2(a.runs_v2, a.runs)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # 윈도우 콘솔(cp949)에서 한글이 깨지지 않게
    if a.stdout:
        print(gen)
        return 0
    old = a.doc.read_text(encoding="utf8") if a.doc.is_file() else None
    new = update_doc(old, gen) if a.version == 1 else update_doc_v2(old, gen)
    a.doc.write_text(new, encoding="utf8")
    print(f"갱신({a.version}차 절): {a.doc}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
