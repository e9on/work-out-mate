"""모델 선정 비교 결과 보고서(Task 22). runs/ms의 결과 파일(집계)만 읽어 마크다운을 만든다.

- 단계가 끝난 만큼만 채우고, 아직 안 돈 절은 "아직 실행 전"으로 표시한다(중간 보고서를 여러 번 만들 수 있다).
- 읽는 것: 1단계 stage1_rank.json(해시 검증된 순위, 있으면 우선) + val.json·done.json(val만), 2단계 loso_test.json,
  aux_eval, full_pick.json, full/full_rank.json,
  final/recommendation.json, final/final_summary.json(LOCK이 done일 때만). **1단계 test.json은 읽지 않는다**(선정에 안 쓴다).
- 본인 녹화의 좌표·프레임·파일 경로는 넣지 않는다. 결과 파일에서도 집계 수치(개수·AUC·재현율 등)만 꺼낸다.
"""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

import numpy as np

NOT_YET = "아직 실행 전"
OWN_SPLITS = (("test_own", "본인 녹화 1"), ("test_own2", "본인 녹화 2"))
CAND_RE = re.compile(r"^(\d+)_(.+)$")


# ---------------------------------------------------------------- 읽기·서식
def _read(p: Path):
    return json.loads(Path(p).read_text(encoding="utf-8"))


def _opt(p: Path):
    p = Path(p)
    if not p.is_file():
        return None
    try:
        return _read(p)
    except (OSError, ValueError):
        return None


def _f(v, nd: int = 3) -> str:
    if v is None:
        return "-"
    if isinstance(v, bool):
        return "예" if v else "아니오"
    if isinstance(v, (int, np.integer)):
        return str(int(v))
    return f"{float(v):.{nd}f}"


def _pm(m, s, nd: int = 3, n=None) -> str:
    """평균 ± 표준편차. 표본(시드) 수 n이 2보다 작으면 표준편차를 낼 수 없어 "± -"로 둔다(0.000으로 보이지 않게)."""
    if m is None:
        return "-"
    if s is None or (n is not None and int(n) < 2):
        return f"{float(m):.{nd}f} ± -"
    return f"{float(m):.{nd}f} ± {float(s):.{nd}f}"


def _cell(x) -> str:
    return str(x).replace("|", "/").replace("\n", " ")


def _table(header: list, rows: list[list]) -> list[str]:
    out = ["| " + " | ".join(_cell(h) for h in header) + " |", "|" + "|".join("---" for _ in header) + "|"]
    out += ["| " + " | ".join(_cell(c) for c in r) + " |" for r in rows]
    return out + [""]


def _mean(vals):
    v = [float(x) for x in vals if x is not None]
    return float(np.mean(v)) if v else None


def _catalog() -> dict[int, tuple[str, str]]:
    """후보 번호 -> (이름, 묶음). 설정 파일에서 읽고, 안 되면 빈 표(결과 폴더 이름만 쓴다)."""
    try:
        import yaml

        from wom_ml import candidates as cd
        cfg = cd.apply_profile(yaml.safe_load(cd.CONFIG.read_text(encoding="utf8")))
        return {k: (v.name, v.family()) for k, v in cd.load_candidates(cfg).items()}
    except Exception:  # noqa: BLE001 - 보고서는 설정이 없어도 만들어져야 한다
        return {}


def _label(cid: int, name: str | None = None) -> str:
    return f"{int(cid):02d} {name}" if name else f"{int(cid):02d}"


def _dirs(root: Path) -> list[tuple[int, str, Path]]:
    out = []
    if Path(root).is_dir():
        for d in sorted(Path(root).iterdir()):
            m = CAND_RE.match(d.name)
            if d.is_dir() and m:
                out.append((int(m.group(1)), m.group(2), d))
    return out


# ---------------------------------------------------------------- 1단계 수집(val만)
def _best_info(info: dict, gid: int, rank_entry: dict | None = None) -> dict:
    """고른 설정 gid의 실행들로 표에 쓸 값을 만든다. rank_entry(stage1_rank.json, 해시 검증됨)가 있으면 val 평균·표준편차·
    시드 수·종류 칸 F1·best epoch는 그 값을 쓰고, 운동별 값·실행 epoch·시간만 실행 파일에서 꺼낸다."""
    runs = info["configs"].get(gid) or []
    vals = [float(r["val"]["mean_any_auc"]) for r in runs]
    exs: dict[str, dict] = {}
    for r in runs:
        sc = (r["val"].get("score") or {}).get("exercises") or {}
        for ex, d in sc.items():
            e = exs.setdefault(ex, {"auc": [], "recall": [], "far": [], "n": d.get("n"),
                                    "n_pos": d.get("n_pos"), "n_neg": d.get("n_neg")})
            e["auc"].append(d.get("any_auc"))
            e["recall"].append(d.get("recall"))
            e["far"].append(d.get("normal_false_alarm_rate"))
    b = {"config_index": gid, "conf": runs[0]["val"].get("conf") if runs else None,
         "val_mean": float(np.mean(vals)) if vals else None, "val_std": float(np.std(vals)) if vals else None,
         "n_seeds": len(runs), "kind_f1": _mean([r["val"].get("kind_f1_mean") for r in runs]),
         "best_epochs": [r["done"].get("best_epoch") for r in runs],
         "epochs_run": [r["done"].get("epochs_run") for r in runs],
         "seconds": _mean([r["done"].get("seconds") for r in runs]),
         "n_configs_done": len(info["configs"]),
         "profile": runs[0]["val"].get("profile") if runs else None,
         "by_ex": {ex: {"auc": _mean(e["auc"]), "recall": _mean(e["recall"]), "far": _mean(e["far"]),
                        "n_pos": e["n_pos"], "n_neg": e["n_neg"]} for ex, e in exs.items()}}
    if rank_entry is not None:
        b.update(val_mean=float(rank_entry["val_mean"]), val_std=rank_entry.get("val_std"),
                 n_seeds=int(rank_entry.get("n_seeds") or b["n_seeds"]), conf=rank_entry.get("conf", b["conf"]),
                 kind_f1=rank_entry.get("val_kind_f1_mean", b["kind_f1"]),
                 best_epochs=rank_entry.get("best_epochs") or b["best_epochs"])
    return b


def collect_stage1(root: Path, cat: dict) -> dict:
    """후보마다 끝난 실행(done.json ok + val.json)을 모은다. test.json은 읽지 않는다.
    stage1_rank.json(실행기가 conf·해시를 검증해 쓴 순위)이 있으면 그 후보의 고른 설정·val 값은 그 파일을 우선 쓴다
    (validated=True). 그 파일에 없는 후보(아직 순위 파일이 다시 쓰이기 전)는 실행 파일로 직접 집계하고 validated=False."""
    res: dict[int, dict] = {}
    for cid, name, cdir in _dirs(root):
        if cid == 0:
            continue
        info = {"id": cid, "name": name, "family": cat.get(cid, (name, "joint"))[1], "configs": {}, "pending": 0,
                "skipped": []}
        if (cdir / "skipped_clips.json").is_file():
            d = _opt(cdir / "skipped_clips.json") or {}
            info["skipped"].append(f"{d.get('status')}: 클립 부족 소스 {d.get('below')}")
        for cfg_dir in sorted(cdir.glob("c*")):
            gid = int(cfg_dir.name[1:]) if cfg_dir.name[1:].isdigit() else None
            for sd in sorted(cfg_dir.glob("seed*")):
                done = _opt(sd / "done.json")
                val = _opt(sd / "val.json")
                if done and done.get("status") == "ok" and val:
                    info["configs"].setdefault(gid, []).append({"done": done, "val": val})
                elif (sd / "skipped.json").is_file():
                    d = _opt(sd / "skipped.json") or {}
                    info["skipped"].append(f"{d.get('status')}: {(val or {}).get('reason') or ''}".strip(": "))
                else:
                    info["pending"] += 1
        res[cid] = info
    rank = _opt(Path(root) / "stage1_rank.json")
    by_rank = {int(e["id"]): e for e in (rank or {}).get("ranking", []) if e.get("val_mean") is not None}
    for cid, info in res.items():
        info["validated"] = cid in by_rank
        if cid in by_rank:
            info["best"] = _best_info(info, int(by_rank[cid]["config_index"]), by_rank[cid])
            continue
        best = None
        for gid, runs in info["configs"].items():
            m = float(np.mean([r["val"]["mean_any_auc"] for r in runs]))
            if best is None or (m, -gid) > (best[0], -best[1]):
                best = (m, gid)
        if best is not None:
            info["best"] = _best_info(info, best[1])
    return res


def stage1_rank_state(root: Path) -> dict:
    """stage1_rank.json의 있음·완료 여부(보고서 표시용)."""
    rank = _opt(Path(root) / "stage1_rank.json")
    return {"exists": rank is not None, "complete": bool((rank or {}).get("complete"))}


# ---------------------------------------------------------------- 2단계 수집
def collect_stage2(root: Path, cat: dict) -> dict:
    s2 = Path(root) / "stage2"
    out = {"pick": _opt(s2 / "stage2_pick.json"), "cands": {}, "rules": {}}
    for cid, name, cdir in _dirs(s2):
        if cid == 0:
            for fd in sorted(cdir.glob("fold_*")):
                r = _opt(fd / "loso_test.json")
                ae = ((r or {}).get("squat") or {}).get("any_error") or {}
                if r:
                    out["rules"][fd.name[5:]] = {"n": ae.get("n"), "recall": ae.get("recall"),
                                                 "far": ae.get("clean_flagged_rate"), "status": r.get("status")}
            continue
        fam = "ensemble" if cid == 16 else cat.get(cid, (name, "joint"))[1]
        c = {"id": cid, "name": name, "family": fam, "folds": {}, "video_rows": {}, "views": {}, "pairs": {}}
        for fd in sorted(cdir.glob("fold_*")):
            fold = fd.name[5:]
            for sd in sorted(fd.glob("seed*")):
                r = _opt(sd / "loso_test.json")
                if r:
                    exs = r.get("exercises") or {}
                    aucs = [d.get("any_auc") for d in exs.values() if d.get("any_auc") is not None]
                    c["folds"].setdefault(fold, {})[sd.name] = _mean([r.get("mean_any_auc")] if r.get("mean_any_auc")
                                                                     is not None else aucs)
                    c["pairs"].setdefault(sd.name, []).extend(aucs)
                    for ex, d in exs.items():
                        for vname, vd in (d.get("by_view") or {}).items():
                            if vname.startswith("mendeley/"):
                                c["views"].setdefault(vname.split("/", 1)[1], {}).setdefault(sd.name, []).append(vd.get("auc"))
                    if fam in ("video", "ensemble"):   # 영상·합치기의 loso는 이미 클립 있는 행
                        c["video_rows"].setdefault(fold, {})[sd.name] = c["folds"][fold][sd.name]
                rv = _opt(sd / "loso_test_video.json")
                if rv and fam == "joint":
                    exs = rv.get("exercises") or {}
                    aucs = [d.get("any_auc") for d in exs.values() if d.get("any_auc") is not None]
                    c["video_rows"].setdefault(fold, {})[sd.name] = _mean([rv.get("mean_any_auc")]
                                                                         if rv.get("mean_any_auc") is not None else aucs)
        if c["folds"]:
            c["loso"] = _mean([_mean(v) for v in c["pairs"].values()])
            out["cands"][cid] = c
    return out


def _fold_mean(d: dict | None):
    return _mean(list((d or {}).values()))


# ---------------------------------------------------------------- 절 만들기
def _sec_summary(runs: Path, ds, s1, s2, fp, fr, rec, fs, final_state) -> list[str]:
    L = ["## 1. 요약", ""]
    L += ["> **이 보고서의 1·2단계 점수는 \"빠른 선별\" 점수다.** 후보마다 설정 1개, 시드 1개, epoch 상한을 낮춰 짧게 학습한 값이라 "
          "실제 실력보다 낮은 **하한**이다. 이유와 한계는 3절과 9절에 적었다(사용자 결정 2026-11-27).", ""]
    if ds:
        L.append(f"- 데이터: 반복 {ds.get('n_reps')}개, 소스 {len(ds.get('sources') or {})}개(2절).")
    else:
        L.append(f"- 데이터: {NOT_YET} 또는 요약 파일 없음.")
    done = [e for e in s1.values() if e.get("best")]
    if done:
        joint = sorted([e for e in done if e["family"] != "video"], key=lambda e: (-e["best"]["val_mean"], e["id"]))
        video = sorted([e for e in done if e["family"] == "video"], key=lambda e: (-e["best"]["val_mean"], e["id"]))
        pend = sum(e["pending"] for e in s1.values())
        L.append(f"- 1단계(빠른 선별, val): 결과가 나온 후보 {len(done)}개" + (f", 아직 안 끝난 실행 {pend}개" if pend else "") + ".")
        if joint:
            t = joint[0]
            L.append(f"  - 관절 후보 중 val 1위: {_label(t['id'], t['name'])} (운동 평균 anyError AUC {_f(t['best']['val_mean'])}, "
                     f"{'지금까지 결과 기준' if pend else '전부 끝남'}).")
        if video:
            t = video[0]
            L.append(f"  - 영상 후보 중 val 1위: {_label(t['id'], t['name'])} ({_f(t['best']['val_mean'])}, "
                     "영상 클립이 있는 행만이라 관절 후보와 직접 비교할 수 없음).")
    else:
        L.append(f"- 1단계: {NOT_YET}.")
    L.append(f"- 2단계(소스 빼기): {'결과 있음, 5절' if s2['cands'] else NOT_YET}.")
    if fp:
        L.append("- 제대로 학습 후보: " + ", ".join(_label(c, (s1.get(c) or {}).get("name")) for c in fp.get("picked", [])) +
                 " (9절).")
    else:
        L.append(f"- 제대로 학습 후보 고르기: {NOT_YET}.")
    if fr:
        L.append(f"- 제대로 학습(full val): 후보 {len(fr.get('ranking', []))}개 순위 있음" +
                 ("" if fr.get("complete") else ", 일부 미완료") + ".")
    else:
        L.append(f"- 제대로 학습: {NOT_YET}.")
    if rec:
        names = {c["id"]: c.get("name") for c in rec.get("candidates", [])}
        ids = _rec_ids(rec)
        L.append(f"- 추천(full val로 채점 전에 정함): {', '.join(_label(i, names.get(i)) for i in ids)} — {rec.get('note')}")
    if final_state == "done":
        L.append("- 최종 관문: 채점 끝(한 번). 점수는 확인용이며 추천을 바꾸지 않는다(9.3절).")
    elif final_state == "started":
        L.append("- 최종 관문: 채점이 시작됐지만 요약 파일이 없다(중단 가능성). 결과를 읽지 않았다.")
    else:
        L.append(f"- 최종 관문: {NOT_YET}.")
    return L + [""]


def _sec_data(ds) -> list[str]:
    L = ["## 2. 데이터 개수와 제외 이유", ""]
    if not ds:
        return L + [f"{NOT_YET}(dataset_summary가 없음).", ""]
    rows = []
    for s, v in sorted((ds.get("sources") or {}).items()):
        rows.append([s, v.get("reps"), v.get("scorable_reps"), v.get("people", "-")])
    L += ["소스별 반복(rep) 수. \"채점 가능\"은 정답 라벨로 anyError를 채점할 수 있는 반복이다.", ""]
    L += _table(["소스", "반복", "채점 가능", "사람 수"], rows)
    splits = ds.get("splits") or {}
    if splits:
        rows = []
        for k in ("train", "val", "test", "final", "test_own", "test_own2"):
            if k in splits:
                v = splits[k]
                ppl = v.get("people") or {}
                rows.append([k, v.get("scorable_reps"), v.get("samples"), sum(ppl.values()) if ppl else "-"])
        L += ["분할별 개수(사람 단위 분할, 시드 0). 본인 녹화는 개수만 싣는다.", ""]
        L += _table(["분할", "채점 가능 반복", "샘플(증강 포함)", "사람 수"], rows)
    fbe = ds.get("final_by_exercise") or {}
    if fbe:
        L += ["final 분할의 운동별 정상·오류 개수(최종 관문 표본 크기).", ""]
        L += _table(["운동", "정상", "오류"], [[ex, v.get("normal"), v.get("error")] for ex, v in sorted(fbe.items())])
    exc = ds.get("excluded") or {}
    if exc:
        L += ["제외된 반복과 이유:", ""]
        for s, v in sorted(exc.items()):
            L.append(f"- **{s}** {v.get('n')}개")
            for r, n in sorted((v.get("reasons") or {}).items()):
                L.append(f"  - {r}: {n}")
        L.append("")
    un = ds.get("unmet") or {}
    L.append("final 배정 조건(운동마다 정상·오류, 종류 칸 소스는 종류별 1명 이상)을 못 채운 소스: " +
             (", ".join(f"{s}({'; '.join(m)})" for s, m in un.items()) if un else "없음") + ".")
    return L + [""]


def _rank_rows(entries):
    rows = []
    for k, e in enumerate(entries, start=1):
        b = e["best"]
        be = "/".join("-" if x is None else str(x) for x in b["best_epochs"])
        er = "/".join("-" if x is None else str(x) for x in b["epochs_run"])
        lab = _label(e["id"], e["name"]) + ("" if e.get("validated", True) else " (검증 전)")
        rows.append([k, lab, f"c{b['config_index']}", _pm(b["val_mean"], b["val_std"], n=b["n_seeds"]), b["n_seeds"],
                     _f(b["kind_f1"]), f"{be} / {er}", _f(b["seconds"], 0)])
    return rows


def _sec_stage1(s1, cat, rank_state: dict | None = None, balance=None) -> list[str]:
    L = ["## 3. 1단계 순위표(val, 빠른 선별)", ""]
    L += ["**빠른 선별이란:** 1단계 시작 직전에 정한 규칙(설계 6.7, 사용자 결정 2026-11-27)이다. 모든 후보를 설정 1개, 시드 1개로, "
          "epoch 상한을 낮춰(처음부터 학습·probe 20/5, 사전학습 전체 미세조정·영상 8/3) 학습했다.", "",
          "- 이유: 원래 설정(후보당 설정 최대 8개 x 시드 3개)은 실측하니 1단계만 약 6일, 2단계까지 열흘이 넘었다. "
          "사용자가 \"전체를 2일 안에, 확정되면 그때 제대로 학습\"을 골랐다.",
          "- 공정성: 모든 후보에 같은 규칙을 적용했다. 설정 수가 후보마다 달라 설정 많은 후보가 val 최댓값에서 유리하던 편향도 사라진다.",
          "- 한계: 점수는 짧게 학습한 하한이다. 오래 걸리는 후보일수록 더 손해를 봐 순위가 일부 뒤집혔을 수 있다. "
          "이를 9.1절의 \"과소평가 후보\" 기준으로 보완한다.",
          "- 주 지표: val 운동별 anyError AUC의 운동 평균(운동마다 같은 가중치, 한 클래스뿐인 운동은 평균에서 빠짐). 1단계 test 점수는 "
          "결과 파일에만 있고 이 보고서와 선정에는 쓰지 않았다.",
          "- 종류 칸 F1은 \"양성이 있는데 F1이 None\"이면 0으로 집계한 값이다.",
          f"- 학습 설정: `balance_sources: {_yaml_bool(balance)}` — 소스마다 표본 가중치를 맞춰 큰 소스가 학습을 지배하지 않게 했다"
          "(모든 단계·후보 공통).",
          "- 표준편차는 시드가 2개 이상일 때만 낸다. 빠른 선별은 시드 1개라 \"± -\"로 표시한다.",
          "- 규칙(0번)은 학습 모델이 아니라 순위에 넣지 않는다(스쿼트 비교는 5·9절).", ""]
    done = [e for e in s1.values() if e.get("best")]
    if not done:
        return L + [f"{NOT_YET} — 끝난 1단계 실행이 없다.", ""]
    rs_ = rank_state or {}
    nv = sum(1 for e in done if not e.get("validated", True))
    if rs_.get("exists"):
        L += [f"순위 값의 출처: 실행기가 설정·실행 해시를 검증해 쓴 `stage1_rank.json`"
              f"({'1단계 전부 끝남' if rs_.get('complete') else '일부 미완료 상태에서 쓰임'})." +
              (f" 그 파일에 아직 없는 후보 {nv}개는 실행 파일로 직접 집계한 값이며 \"(검증 전)\"으로 표시했다." if nv else ""), ""]
    else:
        L += ["순위 값의 출처: `stage1_rank.json`이 아직 없다(1단계 진행 중). 아래는 실행 파일로 직접 집계한 **검증 전** 값이다"
              "(설정·해시 검증은 1단계가 끝날 때 순위 파일에서 한다).", ""]
    hdr = ["순위", "후보", "설정", "val 운동 평균 AUC ± 표준편차", "시드", "종류 칸 F1", "best/실행 epoch", "학습 시간(초)"]
    joint = sorted([e for e in done if e["family"] != "video"], key=lambda e: (-e["best"]["val_mean"], e["id"]))
    video = sorted([e for e in done if e["family"] == "video"], key=lambda e: (-e["best"]["val_mean"], e["id"]))
    if joint:
        L += ["**관절 후보**(전체 val 행):", ""] + _table(hdr, _rank_rows(joint))
    if video:
        L += ["**영상 후보 — ※ 영상 클립이 있는 val 부분집합의 점수라 위 관절 후보와 직접 비교할 수 없다.** "
              "(같은 행 비교는 7절)", ""] + _table(hdr, _rank_rows(video))
    pend = [(e["id"], e["name"], e["pending"]) for e in s1.values() if e["pending"]]
    started = set(s1)
    notyet = [(i, n) for i, (n, _f2) in sorted(cat.items()) if i not in started and i != 0 and i != 16]
    if pend or notyet or any(e["skipped"] for e in s1.values()):
        L.append("**아직 안 끝났거나 건너뛴 후보:**")
        for i, n, k in pend:
            L.append(f"- {_label(i, n)}: 실행 {k}개 {NOT_YET} 또는 진행 중")
        for i, n in notyet:
            L.append(f"- {_label(i, n)}: {NOT_YET}")
        for e in s1.values():
            for s in sorted(set(e["skipped"])):
                L.append(f"- {_label(e['id'], e['name'])}: 건너뜀 — {s}")
        L.append("")
    return L


def _sec_by_exercise(s1) -> list[str]:
    L = ["## 4. 운동별 표", ""]
    done = sorted([e for e in s1.values() if e.get("best")], key=lambda e: (e["family"] == "video", e["id"]))
    if not done:
        return L + [f"{NOT_YET}.", ""]
    exs = sorted({ex for e in done for ex in e["best"]["by_ex"]})
    L += ["1단계 val의 운동별 anyError AUC. 한 클래스뿐인 운동은 \"-\"(AUC를 못 냄). 영상 후보(※)는 클립 있는 부분집합이다. "
          "정상·오류 칸은 val의 정상 수/오류 수(영상이 아닌 첫 후보 기준).", ""]
    ref = done[0]["best"]["by_ex"]
    hdr = ["운동", "정상/오류"] + [_label(e["id"], e["name"]) + (" ※" if e["family"] == "video" else "") for e in done]
    rows = [[ex, f"{ref.get(ex, {}).get('n_neg', '-')}/{ref.get(ex, {}).get('n_pos', '-')}"] +
            [_f(e["best"]["by_ex"].get(ex, {}).get("auc")) for e in done] for ex in exs]
    L += _table(hdr, rows)
    L += ["운동별 오류 재현율 / 정상 헛경보율(val, 임계값은 val 소스 균형 Youden J):", ""]
    rows = [[ex] + [f"{_f(e['best']['by_ex'].get(ex, {}).get('recall'), 2)} / {_f(e['best']['by_ex'].get(ex, {}).get('far'), 2)}"
                    for e in done] for ex in exs]
    L += _table(["운동"] + hdr[2:], rows)
    return L


def _sec_stage2(s2, s1) -> list[str]:
    L = ["## 5. 2단계 소스 빼기 표", ""]
    c = s2["cands"]
    if not c:
        return L + [f"{NOT_YET} — 2단계 결과 파일이 없다(1단계가 끝나야 상위 후보를 고른다).", ""]
    pick = s2["pick"] or {}
    if pick:
        L.append(f"2단계 후보: 관절 {pick.get('joint')}, 영상 {pick.get('video')}, 합치기 {pick.get('ensemble')}(1단계 val로 고름).")
        L.append("")
    L += ["소스 하나를 학습에서 통째로 빼고 그 소스로 채점한 anyError AUC(운동 평균, 시드 평균). 채점에서 final 사람은 뺐다. "
          "마지막 열은 (운동, 소스) 쌍 평균이다. 이 점수도 빠른 선별(하한)이다.", ""]
    folds = sorted({f for x in c.values() for f in x["folds"]})
    rows = []
    for cid, x in sorted(c.items(), key=lambda kv: (-(kv[1]["loso"] or 0), kv[0])):
        rows.append([_label(cid, x["name"]), x["family"]] + [_f(_fold_mean(x["folds"].get(f))) for f in folds] + [_f(x["loso"])])
    L += _table(["후보", "묶음"] + [f"{f} 뺌" for f in folds] + ["소스 빼기 평균"], rows)
    L.append("영상 후보와 합치기(16)는 영상 소스 fold만 있어, 평균이 관절 후보와 같은 행의 값이 아니다(7절).")
    L.append("")
    if s2["rules"]:
        L += ["**규칙(스쿼트) 소스 빼기** — 학습이 없어 소스별 값만 있다:", ""]
        L += _table(["소스", "반복 수", "오류 재현율", "정상 헛경보율"],
                    [[f, v.get("n"), _f(v.get("recall")), _f(v.get("far"))] for f, v in sorted(s2["rules"].items())])
    return L


def _sec_views(s2) -> list[str]:
    L = ["## 6. Mendeley 시점별 표", ""]
    c = {k: v for k, v in s2["cands"].items() if v["views"]}
    if not c:
        return L + [f"{NOT_YET} — Mendeley를 뺀 2단계 결과가 없다.", ""]
    views = sorted({v for x in c.values() for v in x["views"]})
    L += ["Mendeley를 학습에서 뺐을 때 시점별 anyError AUC(운동·시드 평균). **대각이 앱의 45°에 가장 가깝다.**", ""]
    rows = []
    for cid, x in sorted(c.items()):
        rows.append([_label(cid, x["name"])] + [_f(_mean([_mean(v) for v in x["views"].get(vw, {}).values()])) for vw in views])
    return L + _table(["후보"] + views, rows)


def _sec_video(s2) -> list[str]:
    L = ["## 7. 영상 부분집합 비교", ""]
    c = s2["cands"]
    if not c or not any(x["video_rows"] for x in c.values()):
        return L + [f"{NOT_YET} — 영상 클립이 있는 같은 행의 2단계 결과가 없다.", ""]
    L += ["영상 모델은 영상 클립이 있는 행만 채점해서, 관절 모델과 같은 행으로 비교해야 한다. 아래는 영상 소스 fold에서 "
           "**클립이 있는 같은 행**만 채점한 값이다(관절 모델은 클립 있는 행의 부분 채점 값 loso_test_video).", ""]
    folds = sorted({f for x in c.values() for f in x["video_rows"]})
    rows = []
    for cid, x in sorted(c.items(), key=lambda kv: (-(_mean([_fold_mean(v) for v in kv[1]["video_rows"].values()]) or 0), kv[0])):
        if not x["video_rows"]:
            continue
        rows.append([_label(cid, x["name"]), x["family"]] + [_f(_fold_mean(x["video_rows"].get(f))) for f in folds] +
                    [_f(_mean([_fold_mean(v) for v in x["video_rows"].values()])), _f(x["loso"])])
    L += _table(["후보", "묶음"] + [f"{f} 뺌" for f in folds] + ["공통 행 fold 평균", "(참고) 자기 행 소스 빼기 평균"], rows)
    L.append("※ 마지막 열은 후보가 채점한 자기 행 평균이라 관절과 영상을 직접 비교하지 않는다. 비교는 \"공통 행\" 열로만 한다.")
    return L + [""]


def _sec_aux(runs: Path) -> list[str]:
    L = ["## 8. 보조 평가", ""]
    aroot = runs / "aux_eval"
    s = _opt(aroot / "aux_summary.json")
    if not s:
        return L + [f"{NOT_YET} — 보조 평가(흔들림·실패율·처리 시간·참고 평가) 결과가 없다.", ""]
    L += ["정답이 없는 데이터에서 잰 값이다. 순위에 넣지 않는다. 여기 처리 시간은 빠른 선별 설정 모델로 잰 참고값이고, "
          "동률 판정에는 제대로 학습(refit) 모델로 다시 잰 값을 쓴다(9.2절). 처리 시간은 PC의 ONNX(CPU 1스레드), "
          "S23 실측은 최종 후보만 따로 한다.", "",
          "- 흔들림(판정 변화율)은 시드 하나(모델 시드 0)로 학습한 모델 하나에서 잰 값이라, 후보 사이 차이에 시드 하나의 변동이 섞여 있다.", ""]
    rows = []
    for dirn, r in sorted((s.get("candidates") or {}).items()):
        fl = r.get("flip_rate") or {}
        lat = r.get("latency") or {}
        rows.append([dirn, _f(lat.get("ms_p50"), 1), _f(lat.get("ms_p90"), 1), _f(lat.get("size_mb"), 1), lat.get("backend") or "-",
                     _f(fl.get("flip"), 3) if fl else "측정 안 함", _f(fl.get("crop5")) if fl else "-",
                     _f(fl.get("bright20")) if fl else "-", _f(fl.get("skip1")) if fl else "-"])
    L += _table(["후보", "처리 p50(ms)", "p90(ms)", "크기(MB)", "백엔드", "좌우반전 판정 변화율", "5% 자르기", "밝기 ±20%", "프레임 1개 건너뛰기"], rows)
    e16 = s.get("ensemble_16")
    if e16:
        L.append(f"- 합치기(16): 처리 p50 {_f(e16.get('ms_p50'), 1)}ms, 크기 {_f(e16.get('size_mb'), 1)}MB(두 후보의 합).")
    fr = s.get("failure") or {}
    if fr:
        L.append(f"- 실패율: 영상 {fr.get('n_videos')}개 중 쓸 수 없는 비율 {_f(fr.get('overall_fail_rate'))} "
                 f"(추출 실패 {fr.get('n_extract_failed')}개, 사람 못 찾은 프레임 비율 {_f(fr.get('no_person_frame_rate'))}).")
    L.append("")
    ref = _opt(aroot / "reference.json") or _opt(runs / "reference.json")
    if ref and ref.get("candidates"):
        L += ["**참고 평가(순위 제외):** 외부 사진을 반복으로 만들어 관절 모델만 채점(학습에 쓰지 않은 데이터).", ""]
        rows = []
        for dirn, sc in sorted(ref["candidates"].items()):
            a = sc.get("all") or {}
            rows.append([dirn, a.get("n"), _f(a.get("auc")), _f(a.get("recall")), _f(a.get("normal_false_alarm_rate"))])
        L += _table(["후보", "개수", "AUC", "오류 재현율", "정상 헛경보율"], rows)
    return L


def _sec_final(runs: Path, s1, fp, fr, rec, fs, final_state) -> list[str]:
    L = ["## 9. 최종 관문", ""]
    L += ["### 9.1 제대로 학습 후보 고르기(설계 6.7 (2))", "",
          "빠른 선별은 하한이라, 확정된 후보만 제대로 학습한다. 대상은 **2단계 상위 3개 + 과소평가 후보 최대 2개**다.", "",
          "- 과소평가 후보의 기준은 1단계 val만 쓴다(test·final은 보지 않음). 1단계 결과가 나오기 전에 고정했다.",
          "  - (a) 상한에 걸림: 고른 설정의 best epoch가 `max_epochs - patience` 이상. 조기 종료 전에 상한에서 끊겼다는 뜻이다.",
          "  - (b) 격차가 작음: 1단계 val이 \"2단계 상위 3개 중 1단계 val이 가장 낮은 후보\"보다 0.05 이상 낮지 않다.",
          "  - (c) (a)와 (b)를 모두 만족하고 상위 3개에 없는 후보를 1단계 val 높은 순으로 최대 2개(관절·영상 구분 없음).",
          "- **(b)의 0.05는 근거가 약하다.** 이 실험에서 \"더 학습했을 때의 상승 폭\"을 잰 값이 없고, 너무 엄격하면 과소평가 후보를 "
          "놓치고 너무 느슨하면 시간이 늘어나는 사이에서 정한 값이다.",
          "- 16번(합치기)은 따로 학습하는 모델이 아니라 제외했다.", ""]
    if not fp:
        L += [f"실제로 뽑힌 후보와 이유: {NOT_YET} (2단계가 끝난 뒤 full_pick 단계에서 정해진다).", ""]
    else:
        L += [f"**실제로 뽑힌 후보와 이유**(2단계 상위 3개 정렬 규칙: `{fp.get('stage2_rule')}` — {fp.get('stage2_rule_note')})", ""]
        rows = []
        for e in fp.get("stage2_top", []):
            rows.append([_label(e["id"], e.get("name")), e.get("family"), "2단계 상위", _f(e.get("stage1_val")),
                         _f(e.get("stage2_loso_mean")), _f(e.get("common_rows_mean")), e.get("reason")])
        for e in fp.get("underestimated", []):
            rows.append([_label(e["id"], e.get("name")), e.get("family"), "과소평가", _f(e.get("stage1_val")), "-", "-", e.get("reason")])
        L += _table(["후보", "묶음", "종류", "1단계 val", "2단계 소스 빼기", "공통 행 평균", "이유"], rows)
        L.append(f"(b) 기준값: 1단계 val > {_f(fp.get('threshold_b'), 4)}")
        L.append("")
        rows = [[_label(c["id"], c.get("name")), _f(c.get("stage1_val")), c.get("best_epochs"), c.get("cap"),
                 _f(c.get("a_cap_hit")), _f(c.get("b_small_gap")), "뽑힘" if c.get("picked") else c.get("why_not", "-")]
                for c in fp.get("considered", [])]
        L += ["과소평가 판정을 받은 후보 전체(뽑히지 않은 이유 포함):", ""]
        L += _table(["후보", "1단계 val", "best epoch", "상한 기준", "(a) 상한 걸림", "(b) 격차 작음", "결과"], rows)
    L += ["### 9.2 제대로 학습 결과(full val)와 추천", "",
          "- 제대로 학습: 후보마다 설정 4개, 시드 3개, 같은 epoch 상한(처음부터·probe 60/10, 사전학습 전체 미세조정·영상 25/6)으로 val에서 "
          "설정·조기 종료·임계값을 고르고, 고른 설정과 epoch로 train+val+test 전체를 다시 학습한다(final 제외).",
          "- **최종 추천은 이 full val 점수로 고른다. final 점수는 고르는 데 쓰지 않고 확인용으로만 보고한다.** "
          "여러 후보를 final로 보고 가장 높은 것을 고르면 final 점수가 낙관적으로 부풀기 때문이다.",
          "- 동률: val 1위와 부트스트랩 95% 구간이 겹치면 동률로 보고, 그중 처리 시간이 가장 짧은 후보를 고른다.", ""]
    L += ["- **관절·영상 후보를 함께 비교할 때:** 영상 후보의 val은 클립이 있는 부분집합이라, 관절 후보 확률을 그 공통 val 행으로 잘라 "
          "\"공통 val\" 점수와 구간을 낸다. 묶음 안 순위·동률은 그 묶음 자신의 full val로 정하고, 묶음을 넘는 비교·동률 판정만 공통 val로 한다"
          "(묶음 대표끼리 비교). 대표 중 공통 val이 없으면 관절 대표·영상 대표를 각각 추천한다.",
          "- 동률 판정의 처리 시간은 제대로 학습(refit)한 고른 설정 모델로 잰 값이다(더미 입력, CPU 1스레드 ONNX, final 데이터 안 씀).", ""]
    if fr and fr.get("ranking"):
        cv = fr.get("common_val") or {}
        show_cv = bool(cv.get("available"))
        rows = []
        for e in fr["ranking"]:
            ci = e.get("val_ci") or [None, None]
            row = [e.get("rank"), _label(e["id"], e.get("name")), f"c{e.get('config_index')}",
                   _pm(e.get("val_mean"), e.get("val_std"), n=e.get("n_seeds")),
                   f"[{_f(ci[0])}, {_f(ci[1])}]", e.get("n_seeds"), _f(bool(e.get("complete")))]
            if show_cv:
                cci = e.get("common_val_ci") or [None, None]
                row += [_f(e.get("common_val_mean")), f"[{_f(cci[0])}, {_f(cci[1])}]"]
            rows.append(row)
        hdr = ["순위", "후보", "고른 설정", "full val ± 표준편차", "val 95% 구간", "시드", "고르기 완료"]
        L += _table(hdr + (["공통 val", "공통 val 95% 구간"] if show_cv else []), rows)
        L.append("영상 후보의 full val은 영상 클립이 있는 부분집합이라 관절 후보와 같은 행의 값이 아니다." +
                 (f" 공통 val 행 수(운동별): {cv.get('keys_n')}." if show_cv else ""))
        if cv.get("needed") and not cv.get("available"):
            L.append("관절·영상 후보의 공통 val 행이 없어 묶음을 넘는 비교를 하지 않았다(관절 1위·영상 1위를 각각 추천).")
        if cv.get("warning"):
            L.append(f"주의: {cv['warning']}")
        if fr.get("full_pick_warning"):
            L.append(f"주의: full_pick이 미완료 상태로 만들어졌다 — {'; '.join(fr['full_pick_warning'])}(최종 관문은 거부된다).")
        L.append("")
    else:
        L += [f"full val 순위: {NOT_YET}.", ""]
    if rec:
        if rec.get("recommended") is None and rec.get("recommended_by_family"):
            by = rec["recommended_by_family"]
            L.append("- 추천(묶음별, 공통 val 행 없음): " + ", ".join(f"{'관절' if f == 'joint' else '영상'} {_label(c)}"
                                                         for f, c in by.items()) + f". {rec.get('note')}")
        else:
            cvm = rec.get("mode") == "common_val"
            top_txt = (f"묶음 대표 중 공통 val 1위 {_label(rec.get('top_by_val'))}" if cvm
                       else f"1위 {_label(rec.get('top_by_val'))}")
            L.append(f"- 추천 {_label(rec['recommended'])} ({top_txt}, 동률 후보 {rec.get('tie_group')}, "
                     f"비교 방식 {rec.get('mode', 'single_family')}). {rec.get('note')}")
            if cvm and rec.get("by_family"):
                fam = {"joint": "관절", "video": "영상"}
                fmt = lambda d: ", ".join(f"{fam.get(f, f)} {_label(c)}" for f, c in d.items())
                L.append("  - 묶음 대표(자기 full val 기준): " + fmt(rec["by_family"]))
                if rec.get("top_by_family"):
                    L.append("  - 묶음별 자기 val 1위: " + fmt(rec["top_by_family"]))
                if rec.get("family_tie_groups"):
                    L.append("  - 묶음별 동률 후보: " + ", ".join(f"{fam.get(f, f)} {g}" for f, g in rec["family_tie_groups"].items()))
        L.append("- 추천은 채점 전에 파일로 고정했다(`decided_before_final_scoring`: " + _f(rec.get("decided_before_final_scoring")) + ").")
        miss = rec.get("latency_missing") or []
        if miss:
            L.append(f"- 처리 시간이 없는 동률 후보 {miss}: 동률 규칙을 적용하지 못했다.")
        L.append("")
    elif fr:
        L += [f"추천: {NOT_YET} (final 단계 시작 때 채점 전에 정해진다).", ""]
    L += ["### 9.3 최종 관문(final, 본인 녹화, 규칙 비교)", "",
          "- 최종 관문은 제대로 학습을 마친 뒤 **한 번만** 연다. 빠른 선별 모델로는 final을 열지 않는다(한 번 보면 \"처음 보는 데이터\"가 아니게 된다).",
          "- 채점 대상은 제대로 학습한 후보 전부(최대 5개)와 규칙이다. 한 번 채점하면 LOCK 파일이 생겨 사람이 지우기 전에는 다시 채점하지 않는다.",
          "- 채점 데이터: (1) final = 공개 정답 데이터에서 떼어 둔 사람들, 모든 운동 (2) 본인 녹화 두 개(스쿼트). "
          "본인 녹화는 집계 수치만 싣는다.",
          "- 규칙은 스쿼트에만 있다. \"규칙보다 낫다\" = 오류 재현율이 더 높고 정상 헛경보율이 규칙 이하.",
          "- 규칙과의 비교는 같은 행끼리 한다: 규칙 점수를 그 후보가 채점된 같은 반복으로 다시 집계한 값과 비교한다"
          "(영상 후보는 클립이 있는 행만이라 규칙 전체 값과 다르다).", ""]
    if final_state != "done" or not fs:
        msg = {"started": "채점이 시작됐지만 요약 파일이 없어 읽지 않았다(중단 가능성, 사람이 확인).",
               None: f"{NOT_YET}."}.get(final_state, f"{NOT_YET}.")
        return L + [f"최종 관문 결과: {msg}", ""]
    if fs.get("smoke"):
        L += ["> **smoke: final 아님.** test 분할로 채점한 시험 실행이라 점수를 해석하지 않는다.", ""]
    cands = fs.get("candidates") or {}
    rows = []
    rec_ids = set(_rec_ids(fs.get("recommendation") or {}))
    for dirn, c in sorted(cands.items()):
        fin, o1, o2 = c.get("final") or {}, c.get("test_own") or {}, c.get("test_own2") or {}

        def own(d):
            if d.get("status") != "ok":
                return d.get("status", "-")
            sq = (d.get("by_exercise") or {}).get("squat") or {}
            return f"AUC {_f(sq.get('any_auc'))} / 재현 {_f(sq.get('recall'), 2)} / 헛경보 {_f(sq.get('normal_false_alarm_rate'), 2)}"
        rows.append([("★ " if c.get("id") in rec_ids else "") + _label(c.get("id", 0), c.get("name")), c.get("family"),
                     _pm(fin.get("mean_any_auc"), fin.get("mean_any_auc_seed_std"), n=fin.get("n_seeds"))
                     if fin.get("status") == "ok" else fin.get("status", "-"),
                     _f(fin.get("kind_f1_mean")), own(o1), own(o2)])
    L += ["★는 full val로 채점 전에 정한 추천이다. final 값은 확인용이다.", ""]
    L += _table(["후보", "묶음", "final 운동 평균 AUC ± 시드 표준편차", "종류 칸 F1", "본인 녹화 1(스쿼트)", "본인 녹화 2(스쿼트)"], rows)
    L.append("영상 후보는 클립이 있는 final 행만 채점한다. 본인 녹화 2는 영상 클립이 있는 행으로 채점하고, "
             "본인 녹화 1은 원본 영상이 없어 \"영상 없음\"(no_video)으로 둔다.")
    L.append("")
    exs = sorted({ex for c in cands.values() for ex in ((c.get("final") or {}).get("by_exercise") or {})})
    if exs:
        names = sorted(cands)
        L += ["final 운동별 anyError AUC(시드 평균):", ""]
        L += _table(["운동"] + names, [[ex] + [_f((((cands[n].get("final") or {}).get("by_exercise") or {}).get(ex) or {}).get("any_auc"))
                                               for n in names] for ex in exs])
        views = sorted({vw for c in cands.values() for ex in ((c.get("final") or {}).get("mendeley_by_view") or {}).values() for vw in ex})
        if views:
            L += ["final의 Mendeley 시점별 AUC(대각 = 45°에 가장 가까움, 운동 평균):", ""]
            rows = []
            for n in names:
                mv = (cands[n].get("final") or {}).get("mendeley_by_view") or {}
                rows.append([n] + [_f(_mean([d.get(vw) for d in mv.values()])) for vw in views])
            L += _table(["후보"] + views, rows)
    rules = fs.get("rules") or {}
    comp = fs.get("rules_comparison") or {}
    if comp:
        L += ["**스쿼트 규칙과 비교**(\"낫다\" = 재현율 더 높고 정상 헛경보율 규칙 이하). 묶음마다 결론이 갈리면 그대로 적는다:", ""]
        names_s = {"final_rule_rows": "final(규칙이 채점하는 행)", "test_own": "본인 녹화 1", "test_own2": "본인 녹화 2"}
        rows = []
        for dirn, per in sorted(comp.items()):
            for sp, r in per.items():
                if r.get("better") is None:
                    rows.append([dirn, names_s.get(sp, sp), "-", "-", "-", "-", "-", r.get("note", "-")])
                else:
                    how = {"same_rows": f"같은 행 {r.get('n_rule_reps')}개", "all_rule_reps": "규칙 전체(행 대조 안 됨)"}.get(
                        r.get("rule_rows"), "-")
                    rows.append([dirn, names_s.get(sp, sp), _f(r.get("model_recall"), 2), _f(r.get("model_normal_false_alarm_rate"), 2),
                                 _f(r.get("rules_recall"), 2), _f(r.get("rules_normal_false_alarm_rate"), 2), how,
                                 "낫다" if r["better"] else "아님"])
        L += _table(["후보", "묶음", "모델 재현율", "모델 헛경보율", "규칙 재현율", "규칙 헛경보율", "규칙 집계 행", "판정"], rows)
        for sp in ("final_rule_rows", "test_own", "test_own2"):
            ae = ((rules.get(sp) or {}).get("squat") or {}).get("any_error") or {}
            if ae:
                L.append(f"- 규칙 {names_s[sp]}: 반복 {ae.get('n')}개, 오류 재현율 {_f(ae.get('recall'), 2)}, 정상 헛경보율 {_f(ae.get('clean_flagged_rate'), 2)}")
        L.append("")
    L += ["**처리 시간:** PC(ONNX, CPU 1스레드)는 8절. S23: " +
          str((fs.get("s23_latency") or {}).get("status") or "측정값 있음 — 아래") + ".", ""]
    s23 = fs.get("s23_latency") or {}
    if s23.get("status") not in (None, "미측정"):
        L.append(f"- S23 측정: {json.dumps({k: v for k, v in s23.items() if isinstance(v, (int, float, str))}, ensure_ascii=False)}")
        L.append("")
    return L


def _sec_limits(ds, fs, attn=None) -> list[str]:
    L = ["## 10. 한계", ""]
    attn_txt = ("." if not attn else
                f"(결정: AttentiveSkel {'포함' if attn.get('include') else '제외'}, 기준: 스쿼트·데드리프트 val anyError AUC를 두 후보에서 비교).")
    L += ["아래는 결과를 읽을 때 반드시 같이 봐야 하는 한계다.", "",
          "1. **빠른 선별 점수는 하한이다.** 1·2단계는 설정 1개·시드 1개·낮은 epoch 상한이다. 순위가 일부 뒤집혔을 수 있고, "
          "이를 과소평가 후보 기준(0.05, 근거 약함)으로만 보완했다.",
          "2. **플랭크·데드리프트의 final은 표본이 매우 작다.** final 사람이 1명분이라 플랭크·데드리프트 점수는 우연의 영향이 크다. "
          "(final 정상/오류 개수는 2절)",
          "3. **플랭크의 \"무너진 시점\"은 평가하지 못했다.** 반복 단위 정상/오류만 채점해 어느 시점에서 자세가 무너졌는지는 모른다.",
          "4. **본인 녹화(test_own, test_own2)는 1·2차에서 이미 결과를 봤다.** 그 결과가 규칙 임계값 결정(덜 앉음 83° 등)에 영향을 줬으므로 "
          "완전히 새 시험이 아니다. 새로 찍은 녹화를 진짜 최종 시험으로 쓰는 것이 이상적이다.",
          "5. **영상 후보는 본인 녹화 1(test_own)로 채점하지 못했다.** 본인 녹화 1은 원본 영상이 없어 영상 클립이 없고, "
          "본인 녹화 2(test_own2)만 영상이 있어 영상 후보는 본인 녹화 2의 클립 있는 행으로만 채점했다. 영상 후보의 val·final은 "
          "영상 클립이 있는 부분집합이라 관절 후보와 그대로 비교할 수 없어, 추천 비교는 공통 val 행으로, 규칙 비교는 같은 행으로 다시 "
          "집계해 했다.",
          "6. **AttentiveSkel 결정:** 이 소스는 라벨이 규칙으로 자동으로 붙어 있어, 학습에 넣은 버전과 뺀 버전을 1단계 전에 한 번 비교해 정했다"
          + attn_txt + " 이 결정이 학습 데이터 구성에 영향을 주므로 모든 후보 비교가 그 결정에 조건부다.",
          "7. **VideoMAE(15) 가중치는 상업 이용이 안 된다.** 비교용이며 배포 후보에서 제외한다(상업 출시 계획과 충돌).",
          "8. **CTR-GCN(7)은 원 구조가 아니라 \"CTR 모듈 변형\"이다.** 원 CTR-GCN의 점수로 읽으면 안 된다.",
          "9. **EfficientGCN(8)은 근사 구성이다.** 원 구조(B0)를 정확히 재현하지 않았다.",
          "10. **과소평가 기준 0.05는 근거가 약하다**(9.1절). 임계값에 따라 제대로 학습 후보 구성이 달라질 수 있다.",
          "11. **종류 칸 F1 집계:** 양성이 있는데 F1이 None이면 0으로 집계했다.",
          "12. **사건 기록:** 구현 중 스모크 시험이 규칙(0번)을 실제 final로 한 번 채점했다. 그 결과는 열람하지 않고 삭제했으며, "
          "이후 스모크는 final을 읽지 않도록 고쳤다(final --smoke는 test 분할만 쓴다). 규칙의 final 값은 이 사건과 무관하게 최종 관문에서 다시 채점된다.",
          "13. 사람 정보가 없는 소스(mohamad·physiovision)는 영상 단위로 나눠 같은 사람이 양쪽에 들어갈 수 있다(점수에 \"사람 분리 안 됨\").",
          "14. 임계값은 val에서 정한 값을 refit 모델에 그대로 쓴다. 데이터가 늘어난 모델에서 보정이 조금 어긋날 수 있다.", ""]
    un = (ds or {}).get("unmet") or {}
    L.append("`unmet`(final 배정 조건 미충족): " + (", ".join(f"{s}: {'; '.join(m)}" for s, m in un.items()) if un else "없음") + ".")
    return L + [""]


def _sec_next(s1, fp, fr, final_state) -> list[str]:
    L = ["## 11. 다음 단계 제안", ""]
    if not any(e.get("best") for e in s1.values()):
        L.append("- 1단계를 끝낸다.")
    elif fp is None:
        L.append("- 1단계가 다 끝났는지 확인하고 2단계(소스 빼기) → 보조 평가 → 제대로 학습 후보 고르기를 진행한다.")
    elif fr is None:
        L.append("- 제대로 학습을 돌린다(후보당 설정 4개 x 시드 3개). PoseC3D(12)가 뽑히면 며칠 걸려, 시드·설정 축소 여부를 먼저 정한다.")
    elif final_state != "done":
        L.append("- 보조 평가(처리 시간)를 끝내 동률 규칙을 쓸 수 있게 한 뒤 최종 관문을 한 번만 연다.")
    else:
        L.append("- 추천 모델을 앱 후보로 정하되, 배포용 학습 데이터는 상업 가능 라이선스만 쓴다(VideoMAE 가중치 제외).")
    L += ["- 스쿼트(가능하면 푸시업도)를 정상·오류 섞어 새로 녹화해 진짜 최종 시험으로 쓴다(본인 녹화 재사용 한계 해소).",
          "- S23에서 최종 후보 2~3개의 처리 시간을 잰다(PC 값은 폰 대용).",
          "- 플랭크·데드리프트는 final 표본이 작으므로 사람을 더 모아 다시 잰다. 플랭크 \"무너진 시점\" 평가도 별도로 설계한다.",
          "- 영상 후보를 본인 녹화 두 개 모두로 시험하려면 본인 녹화 1(test_own)을 영상과 함께 다시 찍는다.",
          "- 상업 출시를 전제로 후보별 가중치·데이터 라이선스를 정리한다.", ""]
    return L


def _rec_ids(rec: dict) -> list:
    """추천 후보 번호들. 묶음별 추천(공통 val 행 없음)이면 관절·영상 둘 다."""
    ids = rec.get("recommended_ids")
    if ids:
        return [int(i) for i in ids]
    return [] if rec.get("recommended") is None else [int(rec["recommended"])]


def _yaml_bool(v) -> str:
    return "-" if v is None else ("true" if v else "false")


def _balance_sources(s1) -> bool | None:
    """학습 기록(val.json의 balance_sources)에서, 없으면 설정 파일에서."""
    for e in s1.values():
        for runs in e["configs"].values():
            for r in runs:
                if "balance_sources" in r["val"]:
                    return bool(r["val"]["balance_sources"])
    try:
        import yaml

        from wom_ml import candidates as cd
        return bool(yaml.safe_load(cd.CONFIG.read_text(encoding="utf8")).get("balance_sources"))
    except Exception:  # noqa: BLE001
        return None


def _status_banner(runs: Path, s1, s2, fp, fr, final_state, rank_state, now: str | None = None) -> list[str]:
    """보고서 머리 표시: 최종 관문이 끝나기 전이면 "중간 보고서(생성 시각, 끝난 단계)"."""
    now = now or time.strftime("%Y-%m-%d %H:%M")
    done, todo = [], []
    if rank_state.get("complete"):
        done.append("1단계")
    else:
        todo.append("1단계(진행 중)" if any(e.get("best") for e in s1.values()) else "1단계")
    (done if s2["cands"] else todo).append("2단계")
    (done if (Path(runs) / "aux_eval" / "aux_summary.json").is_file() else todo).append("보조 평가")
    (done if fp else todo).append("제대로 학습 후보 고르기")
    if fr and fr.get("complete"):
        done.append("제대로 학습")
    else:
        todo.append("제대로 학습(일부 미완료)" if fr else "제대로 학습")
    if final_state == "done":
        done.append("최종 관문")
        return [f"> **최종 보고서** — 생성 시각 {now}. 모든 단계 끝: {', '.join(done)}.", ""]
    todo.append("최종 관문(채점 중단 가능성)" if final_state == "started" else "최종 관문")
    return [f"> **중간 보고서** — 생성 시각 {now}. 끝난 단계: {', '.join(done) if done else '없음'}. "
            f"남은·진행 중 단계: {', '.join(todo)}. 결론은 최종 관문이 끝난 뒤에 확정된다.", ""]


# ---------------------------------------------------------------- 진입점
def build_report(runs_dir: Path) -> str:
    """runs_dir(예: ml/runs/ms)의 결과 파일로 마크다운 보고서를 만든다. 단계가 안 끝난 절은 \"아직 실행 전\"으로 표시한다."""
    runs = Path(runs_dir)
    cat = _catalog()
    ds = _opt(runs / "dataset_summary.json")
    s1 = collect_stage1(runs / "stage1", cat)
    s2 = collect_stage2(runs, cat)
    fp = _opt(runs / "full_pick.json")
    fr = _opt(runs / "full" / "full_rank.json")
    froot = runs / "final"
    lock = _opt(froot / "LOCK") if (froot / "LOCK").is_file() else None
    final_state = (lock or {}).get("status") if lock else None
    rec = _opt(froot / "recommendation.json") if froot.is_dir() else None
    fs = _opt(froot / "final_summary.json") if final_state == "done" else None   # LOCK이 done일 때만 final 점수를 읽는다
    rank_state = stage1_rank_state(runs / "stage1")
    L = ["# 모델 선정 비교 결과", ""] + _status_banner(runs, s1, s2, fp, fr, final_state, rank_state) + [
         "운동 자세 오류 판정 모델 16개 후보를 같은 데이터·같은 규칙으로 비교한 결과다(설계: `docs/specs/2026-11-26-model-selection-design.md`). "
         "단계가 끝난 만큼만 채웠고, 안 돈 절에는 그 표시를 달았다. 수치는 집계만 싣는다.", ""]
    for part in (_sec_summary(runs, ds, s1, s2, fp, fr, rec, fs, final_state), _sec_data(ds), _sec_stage1(s1, cat, rank_state, _balance_sources(s1)),
                 _sec_by_exercise(s1), _sec_stage2(s2, s1), _sec_views(s2), _sec_video(s2), _sec_aux(runs),
                 _sec_final(runs, s1, fp, fr, rec, fs, final_state), _sec_limits(ds, fs, _opt(runs / "attn_decision.json")), _sec_next(s1, fp, fr, final_state)):
        L += part
    return "\n".join(L).rstrip() + "\n"
