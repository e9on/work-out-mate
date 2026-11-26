"""AttentiveSkel3D 무게 운동 데이터(Kaggle bangaji) → 클립 1개 = Rep 1개. 학습 전용.

입력(root) = `bangaji__attentiveskel3d-weighttraining-dataset-per-frame` 폴더
- Pemetaan_Detail_Label_Per_Frame_V2.csv(utf-8-sig): Nama_Dataset(클립 id), Jenis_Latihan(Benchpress/Squat/Deadlift),
  Kategori_Sumber(Primer=저자 녹화, Sekunder=Kaggle 공개 영상), Persentase_Salah_Pct(64프레임 중 오류 프레임 %).
- Dataset_AttentiveSkel3D/Dataset_AttentiveSkel3D/tensors/{Nama_Dataset}.npy: (64,33,3) float32.
  CSV의 Path_Tensor는 저자 PC 경로라 쓰지 않는다.
다른 묶음 `bangaji__attentiveskel-3d-weight-training-error-dataset`의 tensors 487개는 이 묶음과 값이 같다(Task 8에서 확인).
그쪽 CSV는 클립 단위 0/1 라벨과 사유만 있고 퍼센트가 없어 쓰지 않는다.

텐서 구조(데이터 설명 + 실제 열어 확인)
- MediaPipe BlazePose 33점 순서(0 코, 11/12 왼/오른 어깨, 15/16 손목, 23/24 엉덩이, 25/26 무릎, 27/28 발목).
- 프레임마다 두 엉덩이(23·24) 중점을 원점으로 옮기고 몸통 길이(엉덩이 중점~어깨 중점)로 나눴다(중점은 항상 0, 몸통 길이 1).
- 64프레임으로 선형 보간한 시계열이라 원래 fps와 클립 길이는 모른다. 클립 하나가 반복 한 번.
- x 오른쪽, y 아래(코 y<0, 발목 y>0), z는 MediaPipe 상대 깊이.
2D 변환: x, y만 쓰고 z는 버린다. MediaPipe z는 단안 추정 상대 깊이라 흔들리고, 몸통 정규화로 카메라 방향·yaw를
알 수 없어 EC3D처럼 yaw 투영을 하기도 어렵다(다른 MediaPipe 소스도 x,y). 관절은 `skeleton.from_mediapipe33`로 H36M 17점,
conf는 모두 1(원본 visibility는 이미 버려졌다).

라벨: Persentase_Salah_Pct < 10 → anyError 0, ≥ 50 → 1, 그 사이 → -1(손실·평가에서 가림). 종류 칸은 모두 -1.
(설계 4.2 "비교 후 결정"을 위한 잠정 기준.) 사람 정보가 없어 subject는 `attn:<클립 id>`, meta no_person=True.
meta: clip, video, source_kind(Primer/Sekunder), pct_wrong, train_only=True, no_person=True.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
import pandas as pd

from wom_ml import skeleton as sk
from wom_ml.sources import ALL_HEAD_LABELS, Rep
from wom_ml.exercises import ANY

CSV_NAME = "Pemetaan_Detail_Label_Per_Frame_V2.csv"
TENSOR_DIR = Path("Dataset_AttentiveSkel3D") / "Dataset_AttentiveSkel3D" / "tensors"
EXERCISES = {"Squat": "squat", "Deadlift": "deadlift", "Benchpress": "bench"}
PCT_OK_BELOW = 10.0     # 오류 프레임 비율이 이보다 작으면 정상
PCT_BAD_FROM = 50.0     # 이상이면 오류


def pct_to_label(pct: float) -> int:
    """오류 프레임 % → anyError 값(0 / 1 / -1 애매)."""
    if pct < PCT_OK_BELOW:
        return 0
    if pct >= PCT_BAD_FROM:
        return 1
    return -1


def load_attentiveskel(root: Path) -> tuple[list[Rep], list[dict]]:
    """(Rep 목록, 제외 목록[{clip, reason}]). 텐서 파일이 없거나 모양이 (64,33,3)이 아니거나 운동 이름을 모르면 제외."""
    root = Path(root)
    df = pd.read_csv(root / CSV_NAME, encoding="utf-8-sig")
    reps: list[Rep] = []
    excluded: list[dict] = []
    for r in df.itertuples(index=False):
        clip = str(r.Nama_Dataset)
        ex = EXERCISES.get(str(r.Jenis_Latihan))
        path = root / TENSOR_DIR / f"{clip}.npy"
        if ex is None:
            excluded.append({"clip": clip, "reason": f"알 수 없는 운동 {r.Jenis_Latihan}"})
            continue
        if not path.exists():
            excluded.append({"clip": clip, "reason": "텐서 파일 없음"})
            continue
        t = np.load(path, allow_pickle=False)
        if t.ndim != 3 or t.shape[1:] != (33, 3):
            excluded.append({"clip": clip, "reason": f"텐서 모양 {t.shape}"})
            continue
        t = np.asarray(t, dtype=np.float64)
        seq = sk.from_mediapipe33(t[..., :2], np.ones(t.shape[:2]))
        pct = float(r.Persentase_Salah_Pct)
        labels = {k: -1 for k in ALL_HEAD_LABELS[ex]}
        labels[ANY] = pct_to_label(pct)
        reps.append(Rep(source="attentiveskel", exercise=ex, subject=f"attn:{clip}", seq=seq, labels=labels,
                        meta={"clip": clip, "video": str(r.Nama_Video_Mentah), "source_kind": str(r.Kategori_Sumber),
                              "pct_wrong": pct, "train_only": True, "no_person": True}))
    return reps, excluded
