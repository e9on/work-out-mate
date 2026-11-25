"""실험 전반에서 쓰는 경로 상수(저장소 루트 기준 절대 경로)."""
from pathlib import Path

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
DATA_RAW = ML_ROOT / "data" / "raw"
DATA_PROC = ML_ROOT / "data" / "processed"
RUNS = ML_ROOT / "runs"
THIRD_PARTY = ML_ROOT / "third_party"
WEIGHTS = ML_ROOT / "weights"
PRIVATE_OWN = REPO_ROOT / "packages" / "core" / "test" / "fixtures" / "private" / "angle-test"
PRIVATE_DEPTH3D = REPO_ROOT / "packages" / "core" / "test" / "fixtures" / "private" / "depth3d"
MENDELEY_RAW = DATA_RAW / "mendeley_mv7"
MENDELEY_POSE = ML_ROOT / "data" / "interim" / "mendeley_pose"  # = DATA_INTERIM / "mendeley_pose"
REHAB_RAW = DATA_RAW / "rehab24_6"
DATA_INTERIM = ML_ROOT / "data" / "interim"
SPLIT_V2_JSON = DATA_INTERIM / "split_v2.json"
