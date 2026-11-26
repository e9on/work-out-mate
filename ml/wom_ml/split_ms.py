"""모델 선정 비교의 분할(설계 6.1절). final(최종 관문)을 먼저 떼고 나머지를 train/val/test로 나눈다.

분할 단위는 "사람" = (source, subject) 쌍이다. 같은 쌍은 운동이 달라도 한 분할에만 간다
(Mendeley는 같은 사람이 여러 운동을 찍었으므로 특히 중요). 사람 정보가 없는 소스(mohamad, physiovision,
attentiveskel)는 subject가 `vid:`/`attn:` 단위라 그 단위가 곧 사람 대신이다.

규칙:
1. own → test_own, own2 → test_own2.
2. train_only 반복(attentiveskel)이 있는 사람은 무조건 train(어떤 평가에도 넣지 않음).
3. EC3D는 고정: 피험자 4 → final, 3 → val, 1·2 → train.
4. 그 밖의 소스는 소스마다 따로:
   - 채점 가능한 반복이 있는 사람 중 약 15%(최소 1명)를 final로 뽑는다. mydeadlift는 final 1명.
   - final 조건(채점 가능한 반복만 센다): 운동마다 그 소스에 정상·오류가 둘 다 있으면 final에도 둘 다,
     종류 칸마다 그 소스에 양성이 있으면 final에도 양성 1개 이상.
   - 시도 시드 seed, seed+1, … 최대 200번. 조건을 다 만족하는 첫 배정을 쓰고, 없으면 가장 많이 만족한
     (같으면 먼저 나온) 배정을 쓰며 빠진 조건을 `unmet`에 적는다.
   - 남은 사람(채점 불가 사람 포함)을 train 70 / val 15 / test 15로 나눈다. val·test는 최소 1명.
     남은 사람이 3명 미만이면 test를 두지 않는다(2명: val 1·train 1, 1명: train). mydeadlift는 val 1·test 1.
5. 채점 가능 = train_only가 아니고, meta에 synthetic이 있으면 그 값이 False인 반복.
   physiovision 묶음(원본+증강)은 subject가 같아 한 분할로 가므로, 원본이 final이면 증강도 final에 들어간다
   (실제 채점에서 증강을 거르는 일은 다음 단계 몫).
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from wom_ml import paths
from wom_ml.exercises import ANY
from wom_ml.sources import ALL_HEAD_LABELS, Rep

SPLITS_MS: tuple[str, ...] = ("train", "val", "test", "final", "test_own", "test_own2")
OWN_TEST = {"own": "test_own", "own2": "test_own2"}
EC3D_FIXED = {"4": "final", "3": "val", "1": "train", "2": "train"}
FINAL_FRAC = 0.15
VAL_FRAC = 0.15
TEST_FRAC = 0.15
MAX_ATTEMPTS = 200
# 소스별 고정 인원(final, val, test). 나머지는 train. 설계 6.1: mydeadlift 7명 = 1/1/1/4.
FIXED_COUNTS = {"mydeadlift": (1, 1, 1)}

Person = tuple[str, str]


def _person(r: Rep) -> Person:
    return (r.source, r.subject)


def _round(x: float) -> int:
    """반올림(0.5는 올림). 파이썬 round의 은행가 반올림을 피한다."""
    return int(np.floor(x + 0.5))


def is_train_only(r: Rep) -> bool:
    return bool(r.meta.get("train_only"))


def is_scorable(r: Rep) -> bool:
    """채점에 쓸 수 있는 반복인가: train_only가 아니고, synthetic 표시가 있으면 False(실제)여야 한다."""
    if is_train_only(r):
        return False
    return "synthetic" not in r.meta or r.meta["synthetic"] is False


def _conditions(reps: list[Rep]) -> list[tuple[str, str, str, int]]:
    """그 소스의 채점 가능 반복에서 final이 갖춰야 할 조건 목록. (이름, 운동, 칸, 값)."""
    conds = []
    for ex in sorted({r.exercise for r in reps}):
        rs = [r for r in reps if r.exercise == ex]
        anys = {r.labels.get(ANY) for r in rs}
        if 0 in anys and 1 in anys:
            conds += [(f"{ex}/normal", ex, ANY, 0), (f"{ex}/error", ex, ANY, 1)]
        for kind in ALL_HEAD_LABELS[ex]:
            if kind != ANY and any(r.labels.get(kind) == 1 for r in rs):
                conds.append((f"{ex}/{kind}", ex, kind, 1))
    return conds


def _missing(conds, final_reps: list[Rep]) -> list[str]:
    have = {(r.exercise, k, v) for r in final_reps for k, v in r.labels.items()}
    return [name for name, ex, k, v in conds if (ex, k, v) not in have]


def _rest_counts(n: int, src: str) -> tuple[int, int]:
    """남은 n명의 (val, test) 인원."""
    if src in FIXED_COUNTS:
        _, v, t = FIXED_COUNTS[src]
        if n >= v + t + 1:
            return v, t
    if n >= 3:
        return max(1, _round(n * VAL_FRAC)), max(1, _round(n * TEST_FRAC))
    return (1, 0) if n == 2 else (0, 0)


def _split_source(src: str, reps: list[Rep], seed: int) -> tuple[dict[str, list[str]], list[str], int, int]:
    """한 소스의 사람 배정. 돌려줌: ({분할: [subject]}, 빠진 조건, 쓴 시드, 시도 횟수)."""
    people = sorted({r.subject for r in reps})
    scorable = [r for r in reps if is_scorable(r)]
    cand = sorted({r.subject for r in scorable})  # final 후보: 채점 가능한 반복이 있는 사람
    others = [p for p in people if p not in set(cand)]
    conds = _conditions(scorable)
    by_subj: dict[str, list[Rep]] = {}
    for r in scorable:
        by_subj.setdefault(r.subject, []).append(r)

    if not cand:  # 채점할 사람이 없으면 final을 두지 않는다
        n_final = 0
    elif src in FIXED_COUNTS:
        n_final = min(FIXED_COUNTS[src][0], len(cand))
    else:
        n_final = min(len(cand), max(1, _round(len(cand) * FINAL_FRAC)))

    best = None  # (빠진 조건 수, 시드, final, rest 순서, 빠진 조건)
    attempts = 0
    for s in range(seed, seed + MAX_ATTEMPTS):
        attempts += 1
        rng = np.random.default_rng(s)
        perm = [cand[i] for i in rng.permutation(len(cand))]
        final = perm[:n_final]
        rest_pool = perm[n_final:] + others
        rest = [rest_pool[i] for i in rng.permutation(len(rest_pool))]
        miss = _missing(conds, [r for p in final for r in by_subj[p]]) if n_final else [
            "final 없음(채점 가능한 사람 없음)"]
        if best is None or len(miss) < len(best[0]):
            best = (miss, s, final, rest)
        if not miss or not n_final:  # 다 만족했거나, final을 둘 수 없어 시드를 바꿔도 소용없음
            break
    miss, used, final, rest = best
    n_val, n_test = _rest_counts(len(rest), src)
    parts = {"final": sorted(final), "val": sorted(rest[:n_val]), "test": sorted(rest[n_val:n_val + n_test]),
             "train": sorted(rest[n_val + n_test:])}
    return parts, miss, used, attempts


def check_split_ms(sp: dict[str, list[Rep]]) -> None:
    """평가 오염 검사. 어긋나면 ValueError.

    - 키가 SPLITS_MS와 같다.
    - test_own에는 own만, test_own2에는 own2만 있고, own·own2는 다른 분할에 없다.
    - train_only 반복은 train에만 있다.
    - EC3D는 피험자 4 → final, 3 → val, 1·2 → train에만 있다.
    - 같은 사람((소스, 피험자))이 두 분할에 걸치지 않는다. 같은 반복 객체가 두 분할에 있지 않다.
    """
    if set(sp) != set(SPLITS_MS):
        raise ValueError(f"분할 키가 다름: {sorted(sp)}")
    for src, key in OWN_TEST.items():
        if any(r.source != src for r in sp[key]):
            raise ValueError(f"{key}에 {src}가 아닌 것이 있음")
    for k in SPLITS_MS:
        for r in sp[k]:
            if r.source in OWN_TEST and k != OWN_TEST[r.source]:
                raise ValueError(f"본인 녹화 {r.source}가 {k}에 들어감")
            if is_train_only(r) and k != "train":
                raise ValueError(f"train_only 반복이 {k}에 들어감: {r.source}/{r.subject}")
            if r.source == "ec3d" and EC3D_FIXED.get(r.subject) != k:
                raise ValueError(f"EC3D 피험자 {r.subject}이 {k}에 있음(고정 배정 {EC3D_FIXED.get(r.subject)})")
    where: dict[Person, str] = {}
    seen: dict[int, str] = {}
    for k in SPLITS_MS:
        for r in sp[k]:
            p = _person(r)
            if where.setdefault(p, k) != k:
                raise ValueError(f"같은 사람 {p}이 {where[p]}와 {k}에 걸침")
            if seen.setdefault(id(r), k) != k:
                raise ValueError(f"같은 반복이 {seen[id(r)]}와 {k}에 함께 있음")


def split_ms(reps: list[Rep], seed: int = 0,
             save_to: Path | None = paths.DATA_INTERIM / "split_ms.json") -> dict[str, list[Rep]]:
    """모델 선정 분할. 키는 SPLITS_MS. 규칙은 모듈 docstring. save_to가 None이면 JSON을 쓰지 않는다.

    JSON: seed, seeds_used·attempts(소스별), assign(소스 → 분할 → subject 목록), counts(소스 → 분할 →
    사람·반복 수), unmet(소스 → 빠진 final 조건, 모두 만족한 소스는 없음).
    """
    by_src: dict[str, list[Rep]] = {}
    for r in reps:
        by_src.setdefault(r.source, []).append(r)

    where: dict[Person, str] = {}
    assign: dict[str, dict[str, list[str]]] = {}
    unmet: dict[str, list[str]] = {}
    seeds_used: dict[str, int] = {}
    attempts: dict[str, int] = {}
    # train_only가 하나라도 있는 사람은 통째로 train(같은 사람이 평가에 섞이지 않게).
    forced_train = {_person(r) for r in reps if is_train_only(r)}

    for src in sorted(by_src):
        rs = by_src[src]
        if src in OWN_TEST:
            for r in rs:
                where[_person(r)] = OWN_TEST[src]
            assign[src] = {OWN_TEST[src]: sorted({r.subject for r in rs})}
            continue
        free = [r for r in rs if _person(r) not in forced_train]
        forced = sorted({r.subject for r in rs if _person(r) in forced_train})
        for s in forced:
            where[(src, s)] = "train"
        if src == "ec3d":
            parts: dict[str, list[str]] = {}
            for s in sorted({r.subject for r in free}):
                if s not in EC3D_FIXED:
                    raise ValueError(f"알 수 없는 EC3D 피험자: {s}")
                parts.setdefault(EC3D_FIXED[s], []).append(s)
            miss = _missing(_conditions([r for r in free if is_scorable(r)]),
                            [r for r in free if is_scorable(r) and EC3D_FIXED[r.subject] == "final"])
        elif free:
            parts, miss, seeds_used[src], attempts[src] = _split_source(src, free, seed)
        else:
            parts, miss = {}, []
        if forced:
            parts["train"] = sorted(set(parts.get("train", [])) | set(forced))
        for k, names in parts.items():
            for n in names:
                where[(src, n)] = k
        assign[src] = {k: v for k, v in parts.items() if v}
        if miss:
            unmet[src] = miss

    out: dict[str, list[Rep]] = {k: [] for k in SPLITS_MS}
    for r in reps:
        out[where[_person(r)]].append(r)
    check_split_ms(out)

    if save_to is not None:
        counts: dict[str, dict[str, dict[str, int]]] = {}
        for k in SPLITS_MS:
            for src in sorted({r.source for r in out[k]}):
                rs = [r for r in out[k] if r.source == src]
                counts.setdefault(src, {})[k] = {"people": len({r.subject for r in rs}), "reps": len(rs)}
        js = {"seed": seed, "seeds_used": seeds_used, "attempts": attempts, "assign": assign,
              "counts": {s: counts[s] for s in sorted(counts)}, "unmet": unmet}
        save_to = Path(save_to)
        save_to.parent.mkdir(parents=True, exist_ok=True)
        save_to.write_text(json.dumps(js, ensure_ascii=False, indent=2), encoding="utf8")
    return out
