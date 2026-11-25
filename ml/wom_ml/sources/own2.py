"""본인 녹화 2차(depth3d 앱, MediaPipe lite 33점) → Rep. 평가 전용(test_own2).

파일(`paths.PRIVATE_DEPTH3D`, git 밖): wom-squat-lite-20261125-{161243,161325,161410}.json (+mp4, 480×640).
- 161243: 정상 11회 → 라벨 전부 0
- 161325: 하프 11회 → shallow=1
- 161410: 경계(깊이 애매) → 통째로 뺀다
반복은 own._lite_load(3D world 무릎 각도 + find_reps_by_knee)로 나누고 기대 반복 수는 11이다(다르면 ValueError).
각 녹화의 마지막(11번째)은 폰을 멈추러 가는 동작이라 뺀다. 그래서 파일당 10개.
"""
from __future__ import annotations

from pathlib import Path

from wom_ml import skeleton as sk
from wom_ml.sources import Rep, make_labels
from wom_ml.sources.own import _lite_load

EXPECTED = 11
# 파일 → 켜는 라벨 칸. 여기 없는 파일(경계 161410)은 읽지 않는다.
FILES: dict[str, tuple[str, ...]] = {
    "wom-squat-lite-20261125-161243.json": (),
    "wom-squat-lite-20261125-161325.json": ("shallow",),
}
EXCLUDED_FILES = {"wom-squat-lite-20261125-161410.json"}


def load_own2(private_dir: Path) -> list[Rep]:
    private_dir = Path(private_dir)
    out: list[Rep] = []
    for name, on in FILES.items():
        _, px, vis, _, segs = _lite_load(private_dir / name, EXPECTED)
        seq_all = sk.from_mediapipe33(px, vis)
        for n, (s, e) in enumerate(segs[:-1], start=1):  # 마지막 반복 제외
            out.append(Rep(source="own2", exercise="squat", subject="own2", seq=seq_all[s:e + 1],
                           labels=make_labels("squat", *on),
                           meta={"file": name, "index": n, "group": "half" if on else "normal"}))
    return out
