"""오류 칸별 지표와 앱 방식 지표.

y_true·y_pred는 (N, 칸 수) 0/1 배열. y_true가 음수(-1)인 칸은 "그 샘플엔 해당 없음"이라 지표에서 뺀다.
나눗셈의 분모가 0이면 그 값은 None(판단 불가)이다. 0.0("있었는데 하나도 못 잡음")과 구분하기 위해서다.
f1은 precision·recall 중 하나라도 None이면 None, 둘 다 값이 있고 합이 0이면 0.0.
"""
from __future__ import annotations

import numpy as np


def _div(a: float, b: float) -> float | None:
    return float(a / b) if b else None


def _check(y_true, y_pred, names):
    yt, yp = np.asarray(y_true), np.asarray(y_pred)
    if yt.shape != yp.shape or yt.ndim != 2 or yt.shape[1] != len(names):
        raise ValueError(f"모양이 맞지 않음: y_true {yt.shape}, y_pred {yp.shape}, 칸 {len(names)}개")
    return yt, yp


def per_error(y_true: np.ndarray, y_pred: np.ndarray, names: list[str]) -> dict[str, dict]:
    """칸별 {precision, recall, f1, tp, fp, fn}."""
    yt, yp = _check(y_true, y_pred, names)
    out = {}
    for j, name in enumerate(names):
        ok = yt[:, j] >= 0
        t, p = yt[ok, j] == 1, yp[ok, j] == 1
        tp, fp, fn = int((t & p).sum()), int((~t & p).sum()), int((t & ~p).sum())
        prec, rec = _div(tp, tp + fp), _div(tp, tp + fn)
        out[name] = {"precision": prec, "recall": rec, "f1": (None if prec is None or rec is None else _div(2 * prec * rec, prec + rec) or 0.0),
                     "tp": tp, "fp": fp, "fn": fn}
    return out


def app_style(y_true: np.ndarray, y_pred: np.ndarray, names: list[str]) -> dict:
    """사용자가 느끼는 방식의 두 수치. 반복마다 **알려진 칸(-1이 아닌 칸)만** 본다.

    - 일부러 만든 오류(알려진 칸에 1이 하나라도 있는 반복) 중, 그 반복의 정답 오류 칸을 하나라도 지적한 수/전체.
    - 오류 없는 반복(알려진 칸이 하나 이상이고 전부 0) 중, 알려진 칸을 하나라도 지적한 수/전체.
    모르는 칸(-1)의 지적은 잡은 것도 오지적도 아니다. 알려진 칸이 하나도 없는 반복(다른 운동)은 뺀다.
    1차(Task 3 이전)는 -1이 하나라도 있는 행을 통째로 뺐다. 1차 데이터는 행 일부만 -1인 경우가 없어 값이 같다.
    2차의 Mendeley·REHAB 행(종류 칸 -1, anyError만 앎)은 이 규칙으로 anyError 한 칸으로 계산된다.
    2차(HEAD_LABELS 끝에 anyError가 있음)에서 names에 모든 칸을 주면 anyError도 '알려진 칸'이다. 그래서
    '오류 없는 반복을 잘못 지적(모든 칸)'에는 anyError만 켠 경우도 오지적으로 들어가고, 오류 반복은 anyError만
    지적해도 '잡음'이 된다. 종류 칸만의 값이 필요하면 그 칸만 잘라 넘긴다(train._scores의 app_style_rule_columns).
    """
    yt, yp = _check(y_true, y_pred, names)
    known = yt >= 0
    has_known = known.any(axis=1)
    has_err = has_known & (yt == 1).any(axis=1)
    clean = has_known & ~(yt == 1).any(axis=1)
    caught = int(((yt == 1) & (yp == 1)).any(axis=1)[has_err].sum())
    flagged = int((known & (yp == 1)).any(axis=1)[clean].sum())
    ne, nc = int(has_err.sum()), int(clean.sum())
    return {"errors_total": ne, "errors_caught": caught, "errors_caught_rate": _div(caught, ne),
            "clean_total": nc, "clean_flagged": flagged, "clean_flagged_rate": _div(flagged, nc)}


def auc(y_true, score) -> float | None:
    """한 칸의 ROC AUC(-1 제외). 점수가 없거나 양성·음성 중 하나가 없으면 None. 동점은 반씩 센다(sklearn과 같음)."""
    if score is None:
        return None
    y, s = np.asarray(y_true).reshape(-1), np.asarray(score, dtype=np.float64).reshape(-1)
    ok = y >= 0
    pos, neg = s[ok & (y == 1)], s[ok & (y == 0)]
    if len(pos) == 0 or len(neg) == 0:
        return None
    gt = (pos[:, None] > neg[None, :]).sum()
    eq = (pos[:, None] == neg[None, :]).sum()
    return float((gt + 0.5 * eq) / (len(pos) * len(neg)))


def any_error(y_true, prob, y_pred) -> dict:
    """anyError 한 칸의 지표(2차 설계 7.1절): AUC·F1과 앱 방식(잡은 오류·오지적). -1 행은 뺀다.

    y_true·y_pred는 (n,) 0/1(-1은 모름), prob는 (n,) 점수 또는 None(규칙처럼 점수가 없으면 AUC None).
    잡은 오류 = 오류 반복 중 anyError를 지적한 수(tp), 오지적 = 오류 없는 반복 중 지적한 수(fp).
    """
    y, p = np.asarray(y_true).reshape(-1), np.asarray(y_pred).reshape(-1)
    if y.shape != p.shape:
        raise ValueError(f"모양이 맞지 않음: y_true {y.shape}, y_pred {p.shape}")
    ok = y >= 0
    t, q = y[ok] == 1, p[ok] == 1
    tp, fp, fn = int((t & q).sum()), int((~t & q).sum()), int((t & ~q).sum())
    prec, rec = _div(tp, tp + fp), _div(tp, tp + fn)
    f1 = None if prec is None or rec is None else (_div(2 * prec * rec, prec + rec) or 0.0)
    npos, nneg = int(t.sum()), int((~t).sum())
    return {"n": int(ok.sum()), "n_pos": npos, "n_neg": nneg,
            "auc": auc(y, None if prob is None else np.asarray(prob).reshape(-1)),
            "precision": prec, "recall": rec, "f1": f1, "tp": tp, "fp": fp, "fn": fn,
            "errors_total": npos, "errors_caught": tp, "errors_caught_rate": _div(tp, npos),
            "clean_total": nneg, "clean_flagged": fp, "clean_flagged_rate": _div(fp, nneg)}


def any_error_by(y_true, prob, y_pred, groups) -> dict[str, dict]:
    """any_error를 groups(행마다 이름, 예: 소스)별로. 이름순."""
    y, p = np.asarray(y_true).reshape(-1), np.asarray(y_pred).reshape(-1)
    s = None if prob is None else np.asarray(prob).reshape(-1)
    g = np.asarray([str(x) for x in groups])
    out = {}
    for name in sorted(set(g.tolist())):
        m = g == name
        out[name] = any_error(y[m], None if s is None else s[m], p[m])
    return out
