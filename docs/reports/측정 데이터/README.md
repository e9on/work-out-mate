# 측정 데이터

2026-12-17에 PC 여러 곳에 흩어져 있던 학습·평가 기록을 복사해 모았습니다. 원본은 그대로 있습니다.
모델 파일(가중치·GGUF·체크포인트)과 개인 녹화는 넣지 않았습니다.

| 폴더 | 원래 위치 | 내용 |
|---|---|---|
| 코치 학습/ | `C:/llmtrain/runs/` | LoRA v1~v4 학습 로그, 판별 `train_log.json`, 양자화 손실, 평가 로그·스크립트 |
| 코치 평가/ | `D:/work-out-mate-data/llm/` | 판별 평가 결과(`eval_*`, `v*_eval_*`, `v*_blind`), 학습 장부(`*_ledger.md`) |
| 자세 모델 실험/ | `D:/work-out-mate-data/ml-runs/` | 자세 오류 모델 비교 실험의 수치(`metrics.json`, `summary.json`), 체크포인트 제외 |

본인 녹화 파일 이름과 반복별 판정이 그대로 든 `rules/output.json` 2개는 공개 저장소라서 뺐습니다.
