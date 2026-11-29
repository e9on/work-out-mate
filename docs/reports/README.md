# 사용자 보고서 모음

각 보고서는 md와 PDF 두 형식으로 둔다. PDF가 읽기용이다.

| 보고서 | 내용 |
|---|---|
| 운동 자세 오류 데이터셋 탐색 | 자세 오류 라벨이 있는 공개 데이터셋 조사(라이선스·받는 방법) |
| 덤벨 바벨 기구 운동 데이터셋 | 덤벨·바벨·기구 운동 데이터셋 조사 |
| 받은 운동 데이터 목록 | 실제로 받은 데이터 목록, 크기, 라이선스 |
| 새 운동 데이터 정리 | 받은 데이터의 운동, 라벨, 형식, 각도를 운동별로 정리한 것 |
| 오류 종류 라벨 데이터셋 추가 조사 | 오류 종류별 라벨이 있는 시험용 공개 데이터셋 추가 조사(REHAB26-ViewAngles 등), QEVD·Fitness-AQA 최신 확인 |
| 모델 선정 평가 후보 | 비교할 후보 모델 16개와 고른 이유 |
| 모델 선정 비교 설계 | 설계 문서의 PDF본. 원본은 `docs/specs/2026-11-26-model-selection-design.md` |
| 모델 선정 비교 구현 계획 | 계획 문서의 PDF본. 원본은 `docs/superpowers/plans/2026-11-26-model-selection.md` |
| 모델 선정 결정 기록 | 사용자 결정, 사용자 대신 내린 판단, 사건. 원본은 `docs/model-selection-decisions.md` |
| 모델 선정 비교 결과 | 결과 보고서의 PDF본(중간본). 원본은 `docs/model-selection-results.md` |

`research_notes/`에는 데이터셋 조사 보고서 두 편을 쓸 때 근거로 삼은 조사 노트(출처 링크 포함)가 있다.

결과 보고서는 단계가 끝날 때마다 `python scripts/run_selection.py --stage report`(ml 폴더에서)로 다시 만든다. 이때 PDF는 저장소 루트의 `reports/`에 생기므로, 이 폴더로 복사해 커밋한다.
