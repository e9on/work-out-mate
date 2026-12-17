# Task 14 보고 — 후보 3~5 시간 흐름 신경망

## 구현 (`ml/wom_ml/models/seq.py`)
- `TCN(heads, channels=128, levels=4, kernel=5, dropout=0.2)`: 프레임 51차원 선형 -> 팽창(1,2,4,8) 잔차 블록(Conv1d x2, GroupNorm, GELU, dropout; 양방향 same 패딩, 길이 64 유지) -> 시간 평균 -> LayerNorm -> 운동별 Linear 머리.
- `TinyTransformer(heads, dim=128, depth=4, heads_attn=4, dropout=0.1)`: 프레임 토큰 선형 + CLS, 학습형 위치(65), pre-norm 인코더, CLS 출력 -> 머리. 길이가 64가 아니면 ValueError.
- 둘 다 SmallGRU와 같은 인터페이스(`heads` ModuleDict, 없는 운동은 KeyError). GRU는 기존 SmallGRU 그대로.

## 테스트 (`ml/tests/test_ms_seq.py`, 5개)
- test_forward_shapes(둘 다, 칸 수 5/3, KeyError), test_transformer_rejects_wrong_length, test_overfit_tiny_batch(둘 다, 16샘플 200스텝 이내 손실<0.05, 시드 0, dropout 0).
- TDD RED: seq 모듈 없음으로 수집 오류 -> GREEN: 5 passed (4초).
- 전체: `pytest tests/test_ms_seq.py tests/test_models*.py` 36 passed (55초).

## 파라미터 수 (heads={squat:5,pushup:3}, 기본값)
- TCN 666,376 (머리 제외 665,344)
- TinyTransformer 809,480 (머리 제외 808,448)
- 참고 SmallGRU 505,608 (머리 제외 501,504)

## 자기 검토 / 우려
- 정규화는 GroupNorm(1)(배치 크기에 무관). 브리프에 정규화 지정이 없어 내 선택이다.
- 오버핏 테스트는 dropout 0으로 돌림. 기본 dropout에서의 학습은 fit_multi 쪽 몫이며 이 Task에서 돌리지 않았다.
- fit_multi 스모크는 하지 않았다(직접 작은 루프만 사용). ml/data에는 쓰지 않았다.
