# Task 2 보고: 영상 -> 관절 추출 일반화

Status: DONE (전체 추출 실행은 범위 밖, 컨트롤러가 실행)
커밋: 85d5d78 `feat(ml): 영상 관절 추출 일반화(사람 상자 저장)`

## 구현
- `ml/scripts/extract_pose.py` 새로. `extract_mendeley_pose.py`의 검출·추적 로직(YOLOX-m 가장 큰 상자 -> RTMPose-m, 직전 키포인트 상자 15% 여유, 30프레임마다/믿을 점 8개 미만이면 재검출)을 그대로 옮김. 기존 스크립트와 기존 `interim/mendeley_pose` JSON은 건드리지 않음.
- 추가: 프레임마다 `box`(그 프레임 포즈 추정에 쓴 상자 `[x0,y0,x1,y1]`, 사람 못 찾으면 null).
- 출력 이름: `--video-root` 기준 상대경로를 `__`로 이어 `.json`(예 `squat__good__front__a.json`). 루트 밖 영상은 파일명만.
- 인자: `--video-root`, `--glob`(기본 `**/*`에서 .mp4/.mov 대소문자 무시로 거름. `.bad_hash` 자동 제외), `--stride`(기본 1), `--out-dir`, `--legacy-dir`(그 폴더에 `<stem>.json`이 있으면 건너뜀. 기존 Mendeley 스쿼트 재사용용).
- 기존 JSON 있으면 건너뜀(모델도 안 불러옴). `_summary.json`에 영상별 시간·실패 기록.
- `ml/pytest.ini`에 `slow` 마커 등록.

## 테스트 / TDD
- RED: 구현 전 `test_ms_extract.py`가 `FileNotFoundError: ...extract_pose.py`로 수집 단계 실패.
- GREEN: `tests/test_ms_extract.py` 6 passed, 1 skipped(`slow`, rtmlib 없는 시스템 python이라 건너뜀).
- 전체 `python -m pytest -q`: 270 passed, 1 skipped.
- 테스트: 이름 폴더별 고유, 루트 밖 이름, 기존 JSON 건너뜀, legacy 건너뜀, 확장자 거르기(.bad_hash/.csv 제외), main이 모두 건너뛸 때 모델 안 불러옴.
- 실제 실행 확인(스크래치 임시 폴더, 확인 후 삭제): bicep_curl 1개(stride 15, 33프레임, 1.7초)와 mydeadlift 1개(8프레임). 키 `file,fps,stride,w,h,n_src_frames,n_detector_calls,frames`, 프레임 키 `t,k,s,box`, k 26점, box 4값 확인. 사람 못 찾음 0.

## 바뀐 파일
- 새: `ml/scripts/extract_pose.py`, `ml/tests/test_ms_extract.py`
- 수정: `ml/pytest.ini`(마커)

## 자기 검토 / 우려
- 파일 안 `kaggle/mohamadashrafsalama__pushup`의 영상 확장자·폴더 구조는 직접 확인하지 않음(`Correct sequence/`, `Wrong sequence/`, `labels/` 확인). 영상이 mp4/mov가 아니면 `--glob`/확장자 조정 필요.
- 출력 이름의 소스 폴더 접두는 `--out-dir`로 구분(소스별 별도 out-dir). 같은 소스 내 이름 충돌은 상대경로 덕에 없음.
- stride 기본 1이라 시간이 길다(CPU). 필요하면 `--stride`로 조정.
- 기존 Mendeley 스쿼트는 `--legacy-dir ml/data/interim/mendeley_pose`로 건너뜀. 단, 기존 JSON에는 box가 없다. squat이 클립 자르기에 box가 필요하면 그 6개 외 squat 재추출이 따로 필요(결정 필요).
- 한글 콘솔 출력은 PowerShell/bash 인코딩에 따라 깨져 보일 수 있으나 파일 내용은 utf8.

## 전체 실행 명령 (컨트롤러용, 저장소 루트 `C:\Coding\work-out-mate`)
python(rtmlib+onnxruntime+cv2 설치된 가상환경, 현재 확인된 것):
`PY=C:/Users/e9on9/AppData/Local/Temp/claude/5e4f40d61af6281d/fc020977-6e94-4ba1-bcaf-ff562ab9c55d/scratchpad/venv/Scripts/python.exe`
(스크래치라 정리될 수 있음. rtmlib 0.0.16, onnxruntime 1.32, opencv 5.1, numpy 2.4.6)

```
# Mendeley 나머지 6종(squat 제외), 종류별로
for ex in abs back bicep_curl push_up shoulder tricep; do
  $PY -I ml/scripts/extract_pose.py --video-root ml/data/raw/mendeley_mv7 --glob "$ex/**/*" \
      --out-dir ml/data/interim/pose/mendeley_mv7
done
# 또는 한 번에(squat은 --legacy-dir로 건너뜀, 단 box 없음 주의):
$PY -I ml/scripts/extract_pose.py --video-root ml/data/raw/mendeley_mv7 \
    --legacy-dir ml/data/interim/mendeley_pose --out-dir ml/data/interim/pose/mendeley_mv7

$PY -I ml/scripts/extract_pose.py --video-root ml/data/raw/mydeadlift --out-dir ml/data/interim/pose/mydeadlift
$PY -I ml/scripts/extract_pose.py --video-root ml/data/raw/kaggle/mohamadashrafsalama__pushup \
    --out-dir ml/data/interim/pose/kaggle__mohamadashrafsalama__pushup
```
- 이어서 돌리기: 같은 명령 재실행(이미 있는 JSON 건너뜀). 실패 수는 각 `<out-dir>/_summary.json`의 `status == "failed"` 개수.
