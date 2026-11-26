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
# 모델 선정(ms) 데이터 묶기가 쓰는 경로
POSE_DIR = DATA_INTERIM / "pose"
MENDELEY_POSE_MV7 = POSE_DIR / "mendeley_mv7"  # 새 추출(7종). 기존 MENDELEY_POSE보다 먼저 찾는다
MYDEADLIFT_RAW = DATA_RAW / "mydeadlift"
MYDEADLIFT_POSE = POSE_DIR / "mydeadlift"
MOHAMAD_RAW = DATA_RAW / "kaggle" / "mohamadashrafsalama__pushup"
MOHAMAD_POSE = POSE_DIR / "kaggle__mohamadashrafsalama__pushup"
PHYSIOVISION_CSV = (DATA_RAW / "kaggle" / "wideindeed__physiovision-bicep-curl-analysis-dataset"
                    / "physiovision_bicep_curls.csv")
FMS_RAW = DATA_RAW / "fms_kinect"
ATTENTIVESKEL_ROOT = DATA_RAW / "kaggle" / "bangaji__attentiveskel3d-weighttraining-dataset-per-frame"
CACHE_MS = DATA_INTERIM / "cache_ms"
RUNS_MS = RUNS / "ms"
SPLIT_MS_JSON = ML_ROOT / "configs" / "split_ms.json"  # 고정 분할(git 추적). `data_ms --summary --freeze`로만 쓴다
