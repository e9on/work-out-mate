"""Task 22: 모델 선정 보고서(report_ms) 시험. 가짜 runs 폴더만 쓴다(CPU, 실데이터 없음)."""
import json
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from wom_ml import report_ms as rm  # noqa: E402

EXS = ("squat", "pushup", "plank")
SECTIONS = ["## 1. 요약", "## 2. 데이터 개수와 제외 이유", "## 3. 1단계 순위표", "## 4. 운동별 표", "## 5. 2단계 소스 빼기 표",
            "## 6. Mendeley 시점별 표", "## 7. 영상 부분집합 비교", "## 8. 보조 평가", "## 9. 최종 관문", "## 10. 한계",
            "## 11. 다음 단계 제안"]
OWN_NAME = "squat_own_2026-11-02_front.mp4"
OWN_COORD = "0.4817263519"        # 본인 녹화 좌표처럼 보이는 긴 숫자열


def w(p: Path, obj) -> None:
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")


def ex_score(auc, recall=0.7, far=0.2):
    return {"n": 40, "n_pos": 20, "n_neg": 20, "any_auc": auc, "recall": recall, "normal_false_alarm_rate": far,
            "by_view": {"mendeley/diagonal": {"auc": auc - 0.02}, "mendeley/front": {"auc": auc + 0.01}}}


def val_json(cid, name, auc, conf=None, seed=0):
    return {"candidate": cid, "name": name, "conf": conf or {"lr": 0.001}, "seed": seed, "status": "ok", "run_hash": "h",
            "profile": "screening", "mean_any_auc": auc, "kind_f1_mean": 0.5,
            "score": {"exercises": {ex: ex_score(auc + 0.01 * i) for i, ex in enumerate(EXS)}}}


def make_stage1(runs: Path, items):
    for cid, name, auc in items:
        d = runs / "stage1" / f"{cid:02d}_{name}" / "c0" / "seed0"
        w(d / "val.json", val_json(cid, name, auc))
        w(d / "done.json", {"status": "ok", "run_hash": "h", "best_epoch": 4, "epochs_run": 9, "seconds": 30.0})
        # 1단계 test.json은 있어도 보고서가 읽으면 안 된다(그 숫자가 보고서에 나오면 실패)
        w(d / "test.json", {"mean_any_auc": 0.987654321, "exercises": {}})


def make_dataset(runs: Path):
    w(runs / "dataset_summary.json", {
        "seed": 0, "n_reps": 1000,
        "sources": {"mendeley": {"reps": 700, "scorable_reps": 690, "people": 26}, "own": {"reps": 44, "scorable_reps": 44}},
        "excluded": {"mendeley": {"n": 5, "reasons": {"반복 0회": 5}}}, "unmet": {"mydeadlift": ["각 종류 최소 1명"]},
        "splits": {"train": {"scorable_reps": 700, "samples": 900, "people": {"mendeley": 16}},
                   "final": {"scorable_reps": 100, "samples": 120, "people": {"mendeley": 4}},
                   "test_own": {"scorable_reps": 44, "samples": 44, "people": {}}},
        "final_by_exercise": {"squat": {"normal": 20, "error": 18, "unknown": 0}, "plank": {"normal": 12, "error": 18, "unknown": 0}}})


def make_stage2(runs: Path):
    w(runs / "stage2" / "stage2_pick.json", {"joint": [3, 4], "video": [13], "ensemble": {"joint": 3, "video": 13}, "folds": ["mendeley", "rehab"]})
    for cid, name, auc in ((3, "gru", 0.7), (4, "tcn", 0.65), (13, "tsm_mbv2", 0.6)):
        for fold in ("mendeley", "rehab"):
            d = runs / "stage2" / f"{cid:02d}_{name}" / f"fold_{fold}" / "seed0"
            sc = {"mean_any_auc": auc, "exercises": {"squat": ex_score(auc), "pushup": ex_score(auc + 0.02)}}
            w(d / "loso_test.json", sc)
            if cid != 13:
                w(d / "loso_test_video.json", {**sc, "mean_any_auc": auc - 0.05})
    for fold in ("mendeley", "rehab"):
        w(runs / "stage2" / "00_rules" / f"fold_{fold}" / "loso_test.json",
          {"status": "ok", "squat": {"any_error": {"n": 50, "recall": 0.6, "clean_flagged_rate": 0.5}}})


def make_aux(runs: Path):
    w(runs / "aux_eval" / "aux_summary.json", {
        "candidates": {"03_gru": {"flip_rate": {"flip": 0.05, "crop5": 0.03, "skip1": 0.02},
                                  "latency": {"ms_p50": 4.2, "ms_p90": 5.0, "size_mb": 1.5, "backend": "onnxruntime"}}},
        "failure": {"n_videos": 100, "overall_fail_rate": 0.1, "n_extract_failed": 2, "no_person_frame_rate": 0.01}})
    w(runs / "aux_eval" / "reference.json", {"candidates": {"03_gru": {"all": {"n": 30, "auc": 0.7, "recall": 0.6, "normal_false_alarm_rate": 0.3}}}})


def make_full(runs: Path):
    w(runs / "full_pick.json", {
        "stage2_rule": "common_rows", "stage2_rule_note": "공통 행 fold 평균으로 정렬",
        "stage2_top": [{"id": 3, "name": "gru", "family": "joint", "stage1_val": 0.7, "stage2_loso_mean": 0.69, "common_rows_mean": 0.66,
                        "reason": "2단계 공통 행 1위"}],
        "threshold_b": 0.65,
        "underestimated": [{"id": 10, "name": "motionbert_full", "family": "joint", "stage1_val": 0.68,
                            "reason": "(a) best_epoch [7] >= 상한 기준 5, (b) 1단계 val > 0.65"}],
        "considered": [{"id": 10, "name": "motionbert_full", "stage1_val": 0.68, "best_epochs": [7], "cap": 5, "a_cap_hit": True,
                        "b_small_gap": True, "picked": True},
                       {"id": 7, "name": "ctrgcn", "stage1_val": 0.5, "best_epochs": [2], "cap": 15, "a_cap_hit": False,
                        "b_small_gap": False, "picked": False, "why_not": "(a) 상한에 걸리지 않음(조기 종료로 멈춤)"}],
        "picked": [3, 10]})
    w(runs / "full" / "full_rank.json", {
        "complete": True, "picked": [3, 10],
        "ranking": [{"rank": 1, "id": 3, "name": "gru", "config_index": 1, "val_mean": 0.74, "val_std": 0.01, "n_seeds": 3,
                     "val_ci": [0.70, 0.78], "complete": True},
                    {"rank": 2, "id": 10, "name": "motionbert_full", "config_index": 0, "val_mean": 0.73, "val_std": 0.02,
                     "n_seeds": 3, "val_ci": [0.69, 0.77], "complete": True}]})


def agg(auc):
    return {"status": "ok", "n_seeds": 3, "mean_any_auc": auc, "mean_any_auc_seed_std": 0.01, "kind_f1_mean": 0.4,
            "by_exercise": {"squat": {"any_auc": auc, "recall": 0.7, "normal_false_alarm_rate": 0.2, "n": 38},
                            "plank": {"any_auc": auc - 0.1, "recall": 0.6, "normal_false_alarm_rate": 0.3, "n": 30}},
            "mendeley_by_view": {"squat": {"mendeley/diagonal": auc - 0.02, "mendeley/front": auc}},
            # 보고서가 꺼내면 안 되는 필드(본인 녹화 좌표·파일 이름)
            "coords": [[OWN_COORD, "0.1234567891", "0.9876543219"]], "file": OWN_NAME}


def make_final(runs: Path, state="done"):
    f = runs / "final"
    w(f / "recommendation.json", {"recommended": 3, "top_by_val": 3, "tie_group": [3, 10], "latency_missing": [],
                                  "note": "val 1위와 구간이 겹치는 동률 후보 중 처리 시간이 가장 짧은 후보",
                                  "decided_before_final_scoring": True,
                                  "candidates": [{"id": 3, "name": "gru"}, {"id": 10, "name": "motionbert_full"}]})
    w(f / "LOCK", {"status": state})
    if state == "done":
        w(f / "final_summary.json", {
            "smoke": False, "recommendation": {"recommended": 3},
            "candidates": {"03_gru": {"id": 3, "name": "gru", "family": "joint", "final": agg(0.8), "final_rule_rows": agg(0.8),
                                      "test_own": agg(0.75), "test_own2": agg(0.7)},
                           "13_tsm_mbv2": {"id": 13, "name": "tsm_mbv2", "family": "video", "final": agg(0.6),
                                           "test_own": {"status": "no_video", "note": "영상 없음"},
                                           "test_own2": {"status": "no_video", "note": "영상 없음"}}},
            "rules": {"final_rule_rows": {"squat": {"any_error": {"n": 60, "recall": 0.6, "clean_flagged_rate": 0.5}}},
                      "test_own": {"status": "ok", "squat": {"any_error": {"n": 44, "recall": 0.5, "clean_flagged_rate": 0.1}}}},
            "rules_comparison": {"03_gru": {"final_rule_rows": {"better": True, "model_recall": 0.7, "model_normal_false_alarm_rate": 0.2,
                                                                "rules_recall": 0.6, "rules_normal_false_alarm_rate": 0.5},
                                            "test_own": {"better": False, "model_recall": 0.4, "model_normal_false_alarm_rate": 0.2,
                                                         "rules_recall": 0.5, "rules_normal_false_alarm_rate": 0.1}}},
            "s23_latency": {"status": "미측정"}})


@pytest.fixture
def full_runs(tmp_path):
    runs = tmp_path / "ms"
    make_dataset(runs)
    make_stage1(runs, [(3, "gru", 0.7), (4, "tcn", 0.65), (13, "tsm_mbv2", 0.6)])
    w(runs / "attn_decision.json", {"include": True, "exercises": ["squat", "deadlift"]})
    make_stage2(runs)
    make_aux(runs)
    make_full(runs)
    make_final(runs)
    return runs


def test_report_has_all_sections(full_runs):
    md = rm.build_report(full_runs)
    for s in SECTIONS:
        assert s in md, s
    # 모든 단계 결과가 있으면 "아직 실행 전" 표시가 남지 않는다(3절의 안 돈 후보 목록은 제외)
    sec3 = md.split("## 3. 1단계 순위표")[1].split("\n## 4.")[0]   # 3절은 안 돈 후보 목록이 있다
    body = md.split("## 10. 한계")[0].replace(sec3, "")
    assert rm.NOT_YET not in body
    # 내용이 실제로 들어갔는지
    assert "03 gru" in md and "0.700" in md                      # 1단계 순위표
    assert "mendeley 뺌" in md and "rehab 뺌" in md               # 소스 빼기 표
    assert "diagonal" in md                                       # Mendeley 시점별
    assert "onnxruntime" in md and "4.2" in md                    # 보조 평가
    assert "★" in md and "낫다" in md                              # 최종 관문 추천·규칙 비교
    assert "0.987654" not in md                                   # 1단계 test.json은 읽지 않는다


def test_no_private_paths(full_runs):
    md = rm.build_report(full_runs)
    assert OWN_NAME not in md
    assert OWN_COORD not in md and "0.1234567891" not in md and "0.9876543219" not in md
    assert not re.search(r"[A-Za-z]:[\\/]", md)                  # 절대 경로 없음
    assert not re.search(r"\.(mp4|mov|avi)\b", md)               # 영상 파일 이름 없음
    assert not re.search(r"\d\.\d{8,}", md)                      # 좌표처럼 긴 소수 없음
    assert "D:\\" not in md and "work-out-mate-data" not in md


def test_unrun_sections_marked_not_yet(tmp_path):
    runs = tmp_path / "ms"
    make_dataset(runs)
    make_stage1(runs, [(3, "gru", 0.7)])
    md = rm.build_report(runs)
    for s in SECTIONS:
        assert s in md
    for head in ("## 5. 2단계 소스 빼기 표", "## 6. Mendeley 시점별 표", "## 7. 영상 부분집합 비교", "## 8. 보조 평가"):
        sec = md.split(head)[1].split("\n## ")[0]
        assert rm.NOT_YET in sec, head
    sec9 = md.split("## 9. 최종 관문")[1].split("\n## 10.")[0]
    assert sec9.count(rm.NOT_YET) >= 3                            # 후보 고르기·full val·최종 관문
    sec3 = md.split("## 3. 1단계 순위표")[1].split("\n## 4.")[0]
    assert "03 gru" in sec3 and rm.NOT_YET in sec3                # 아직 안 돈 후보도 표시


def test_empty_runs_still_builds(tmp_path):
    md = rm.build_report(tmp_path / "nothing")
    for s in SECTIONS:
        assert s in md
    assert rm.NOT_YET in md


def test_screening_label_and_video_subset_mark(full_runs):
    md = rm.build_report(full_runs)
    assert "빠른 선별" in md and "하한" in md
    assert "사용자 결정 2026-11-27" in md
    sec3 = md.split("## 3. 1단계 순위표")[1].split("\n## 4.")[0]
    assert "직접 비교할 수 없다" in sec3 and "※" in sec3
    sec4 = md.split("## 4. 운동별 표")[1].split("\n## 5.")[0]
    assert "tsm_mbv2 ※" in sec4
    sec7 = md.split("## 7. 영상 부분집합 비교")[1].split("\n## 8.")[0]
    assert "공통 행" in sec7 and "직접 비교하지 않는다" in sec7


def test_pick_criteria_and_reasons_shown(full_runs):
    md = rm.build_report(full_runs)
    sec = md.split("### 9.1")[1].split("### 9.2")[0]
    assert "(a)" in sec and "(b)" in sec and "(c)" in sec and "0.05" in sec
    assert "근거가 약하다" in sec
    assert "motionbert_full" in sec and "best_epoch [7]" in sec     # 실제로 뽑힌 이유(full_pick.json)
    assert "상한에 걸리지 않음" in sec                               # 뽑히지 않은 후보의 이유
    assert "16번" in sec


def test_final_once_and_recommendation_by_val(full_runs):
    md = rm.build_report(full_runs)
    sec = md.split("### 9.2")[1]
    assert "full val 점수로 고른다" in sec and "확인용" in sec
    assert "한 번만" in sec
    assert "채점 전에" in sec


def test_limits_list_complete(full_runs):
    md = rm.build_report(full_runs)
    lim = md.split("## 10. 한계")[1].split("\n## 11.")[0]
    for key in ("플랭크·데드리프트", "무너진 시점", "1·2차에서 이미 결과를 봤다", "AttentiveSkel", "VideoMAE", "CTR 모듈 변형",
                "근사 구성", "0.05는 근거가 약하다", "0으로 집계", "unmet", "final로 한 번 채점", "열람하지 않고 삭제"):
        assert key in lim, key
    assert "영상 클립이 없고" in lim                                 # 본인 녹화 1 영상 없음, 2만 있음
    assert "AttentiveSkel 포함" in lim                               # attn_decision.json의 결정이 들어감


def test_final_not_read_until_lock_done(full_runs):
    """LOCK이 started면 final_summary가 있어도 읽지 않는다(채점 중·중단 상태에서 점수를 보이지 않음). 추천은 val 기반이라 보인다."""
    w(full_runs / "final" / "LOCK", {"status": "started"})
    md = rm.build_report(full_runs)
    sec = md.split("### 9.3")[1].split("\n## 10.")[0]
    assert "중단 가능성" in sec
    assert "★" not in sec and "모델 재현율" not in sec


def test_final_absent_not_touched(tmp_path, monkeypatch):
    """final 폴더가 없으면 final 경로를 열지 않는다(읽기 호출 기록 검사)."""
    runs = tmp_path / "ms"
    make_dataset(runs)
    make_stage1(runs, [(3, "gru", 0.7)])
    seen = []
    real = rm._opt

    def spy(p):
        seen.append(str(p))
        return real(p)
    monkeypatch.setattr(rm, "_opt", spy)
    rm.build_report(runs)
    assert not [s for s in seen if "final_summary" in s or "recommendation" in s]
    assert not [s for s in seen if s.endswith("test.json")]


def test_rank_ties_and_ordering(tmp_path):
    runs = tmp_path / "ms"
    make_stage1(runs, [(3, "gru", 0.6), (4, "tcn", 0.8), (5, "transformer", 0.7)])
    md = rm.build_report(runs)
    sec = md.split("## 3. 1단계 순위표")[1].split("\n## 4.")[0]
    assert sec.index("04 tcn") < sec.index("05 transformer") < sec.index("03 gru")


def test_md2pdf_converts_table_and_korean():
    import md2pdf
    h = md2pdf.md_to_html("# 제목\n\n| a | b |\n|---|---|\n| 한글 | 2 |\n\n> 인용\n")
    assert "<table>" in h and "한글" in h and "Malgun Gothic" in h and "<blockquote>" in h


def test_report_stage_writes_md(full_runs, tmp_path):
    import run_selection as rs
    out = tmp_path / "docs" / "r.md"
    code = rs.main(["--stage", "report", "--runs", str(full_runs), "--out-md", str(out), "--no-pdf"])
    assert code == 0
    text = out.read_text(encoding="utf-8")
    assert text.startswith("# 모델 선정 비교 결과") and "## 11. 다음 단계 제안" in text


# ---------------------------------------------------------------- 최종 리뷰 수정(6·11·12·14·1·2)
def test_single_seed_std_shown_as_dash(full_runs):
    """시드 1개면 표준편차를 낼 수 없어 "± -"(0.000으로 보이지 않게)(최종 리뷰 6)."""
    md = rm.build_report(full_runs)
    sec3 = md.split("## 3. 1단계 순위표")[1].split("\n## 4.")[0]
    assert "0.700 ± -" in sec3 and "± 0.000" not in sec3
    assert rm._pm(0.7, 0.01, n=3) == "0.700 ± 0.010" and rm._pm(0.7, 0.0, n=1) == "0.700 ± -"


def test_stage1_rank_json_preferred(tmp_path):
    """stage1_rank.json(해시 검증된 순위)이 있으면 그 값을 쓰고, 거기 없는 후보는 "(검증 전)"(최종 리뷰 11)."""
    runs = tmp_path / "ms"
    make_stage1(runs, [(3, "gru", 0.7), (4, "tcn", 0.65)])
    w(runs / "stage1" / "stage1_rank.json", {"complete": False, "ranking": [
        {"id": 3, "name": "gru", "config_index": 0, "val_mean": 0.555, "val_std": 0.0, "n_seeds": 1,
         "best_epochs": [4], "val_kind_f1_mean": 0.5}]})
    md = rm.build_report(runs)
    sec3 = md.split("## 3. 1단계 순위표")[1].split("\n## 4.")[0]
    assert "0.555" in sec3 and "0.700" not in sec3                     # 순위 파일 값 우선
    assert "04 tcn (검증 전)" in sec3 and "03 gru (검증 전)" not in sec3
    assert "stage1_rank.json" in sec3
    s1 = rm.collect_stage1(runs / "stage1", {})
    assert s1[3]["validated"] is True and s1[4]["validated"] is False


def test_stage1_without_rank_file_marked_unvalidated(tmp_path):
    runs = tmp_path / "ms"
    make_stage1(runs, [(3, "gru", 0.7)])
    sec3 = rm.build_report(runs).split("## 3. 1단계 순위표")[1].split("\n## 4.")[0]
    assert "검증 전" in sec3 and "아직 없다" in sec3


def test_balance_sources_and_seed_variation_lines(full_runs):
    """balance_sources 값과 "흔들림에 시드 하나의 변동이 섞임"(최종 리뷰 12)."""
    md = rm.build_report(full_runs)
    assert "`balance_sources: true`" in md
    sec8 = md.split("## 8. 보조 평가")[1].split("\n## 9.")[0]
    assert "시드 하나의 변동이 섞여" in sec8


def test_interim_banner(tmp_path, full_runs):
    """최종 관문 전에는 머리에 "중간 보고서(생성 시각, 끝난 단계)"가 자동으로 들어간다(최종 리뷰 14)."""
    runs = tmp_path / "ms2"
    make_stage1(runs, [(3, "gru", 0.7)])
    md = rm.build_report(runs)
    head = md.split("## 1. 요약")[0]
    assert md.startswith("# 모델 선정 비교 결과")
    assert "중간 보고서" in head and "생성 시각" in head and "끝난 단계: 없음" in head and "1단계(진행 중)" in head
    done = rm.build_report(full_runs).split("## 1. 요약")[0]
    assert "최종 보고서" in done and "중간 보고서" not in done


def test_video_own2_text_consistent(full_runs):
    """한계 5번·9.3절: 영상 후보는 본인 녹화 2를 클립 행으로 채점하고 본인 녹화 1만 영상 없음(모순 없음, 최종 리뷰 1)."""
    md = rm.build_report(full_runs)
    lim = md.split("## 10. 한계")[1].split("\n## 11.")[0]
    assert "본인 녹화 2(test_own2)만 영상이 있어 영상 후보는 본인 녹화 2의 클립 있는 행으로만 채점" in lim
    assert "두 본인 녹화 모두 영상 후보에 쓰지 않고" not in md
    sec93 = md.split("### 9.3")[1].split("\n## 10.")[0]
    assert "본인 녹화 2는 영상 클립이 있는 행으로 채점" in sec93 and "같은 행끼리" in sec93


def test_common_val_and_per_family_recommendation_shown(full_runs):
    """full 순위에 공통 val 칸, 묶음별 추천(공통 행 없음)이면 관절·영상 둘 다 ★(최종 리뷰 2)."""
    fr = json.loads((full_runs / "full" / "full_rank.json").read_text(encoding="utf-8"))
    fr["common_val"] = {"needed": True, "available": True, "keys_n": {"squat": 10}}
    for e, (m, ci) in zip(fr["ranking"], ((0.61, [0.5, 0.7]), (0.66, [0.55, 0.75]))):
        e.update(common_val_mean=m, common_val_ci=ci)
    w(full_runs / "full" / "full_rank.json", fr)
    w(full_runs / "final" / "recommendation.json", {
        "mode": "per_family", "recommended": None, "recommended_ids": [3, 13], "recommended_by_family": {"joint": 3, "video": 13},
        "tie_group": [3, 13], "latency_missing": [], "note": "관절·영상 공통 val 행이 없어 묶음마다 따로 고름",
        "decided_before_final_scoring": True, "candidates": [{"id": 3, "name": "gru"}, {"id": 13, "name": "tsm_mbv2"}]})
    fs = json.loads((full_runs / "final" / "final_summary.json").read_text(encoding="utf-8"))
    fs["recommendation"] = {"recommended": None, "recommended_ids": [3, 13]}
    w(full_runs / "final" / "final_summary.json", fs)
    md = rm.build_report(full_runs)
    sec92 = md.split("### 9.2")[1].split("### 9.3")[0]
    assert "공통 val 95% 구간" in sec92 and "0.660" in sec92
    assert "관절 03" in sec92 and "영상 13" in sec92
    sec93 = md.split("### 9.3")[1].split("\n## 10.")[0]
    assert "★ 03 gru" in sec93 and "★ 13 tsm_mbv2" in sec93
    assert "03 gru, 13" in md.split("## 1. 요약")[1].split("\n## 2.")[0]


def test_common_val_mode_recommendation_shows_family_keys(full_runs):
    """common_val 모드: 묶음 대표·묶음별 1위·묶음별 동률과 '묶음 대표 중 공통 val 1위' 문구(판단 22)."""
    fr = json.loads((full_runs / "full" / "full_rank.json").read_text(encoding="utf-8"))
    fr["common_val"] = {"needed": True, "available": True, "keys_n": {"squat": 10}}
    w(full_runs / "full" / "full_rank.json", fr)
    w(full_runs / "final" / "recommendation.json", {
        "mode": "common_val", "recommended": 13, "recommended_ids": [13], "top_by_val": 13, "tie_group": [13, 3],
        "by_family": {"joint": 3, "video": 13}, "top_by_family": {"joint": 3, "video": 13},
        "family_tie_groups": {"joint": [3, 10], "video": [13]}, "latency_missing": [],
        "note": "묶음 안은 자기 full val, 대표끼리는 공통 val", "decided_before_final_scoring": True,
        "candidates": [{"id": 3, "name": "gru"}, {"id": 13, "name": "tsm_mbv2"}]})
    md = rm.build_report(full_runs)
    sec92 = md.split("### 9.2")[1].split("### 9.3")[0]
    assert "묶음 대표 중 공통 val 1위" in sec92
    assert "묶음 대표(자기 full val 기준): 관절 03, 영상 13" in sec92
    assert "묶음별 자기 val 1위: 관절 03, 영상 13" in sec92
    assert "묶음별 동률 후보: 관절 [3, 10], 영상 [13]" in sec92
    assert "묶음 안 순위·동률은 그 묶음 자신의 full val" in sec92
