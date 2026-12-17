# PC 정리 결과 (2026-12-17)

흩어져 있던 보고서와 측정 데이터를 한곳에 모은 뒤, 다시 만들 수 있거나 다 쓴 파일을 지웠습니다. 다음 코치 학습에 필요한 파일은 하나도 지우지 않았습니다.

## 1. 한곳에 모은 것

보고서와 측정 데이터를 모두 `docs/reports/` 안에 복사했습니다. 원본은 원래 자리에 그대로 있습니다.

| 폴더 | 내용 |
|---|---|
| `docs/reports/` | 조사 보고서, 코치 v4 결과 보고, 상업 출시 점검 보고서 |
| `docs/reports/상업 출시 점검 표/` | 모델·데이터, 코드·라이브러리, 콘텐츠·이름 점검 표 |
| `docs/reports/작업 장부/` | 작업마다 남긴 장부와 검토 기록 |
| `docs/reports/측정 데이터/코치 학습/` | LoRA v1~v4 학습 로그, 양자화 손실, 평가 로그 |
| `docs/reports/측정 데이터/코치 평가/` | 판별 평가 결과 52폴더, 학습 장부 |
| `docs/reports/측정 데이터/자세 모델 실험/` | 자세 오류 모델 비교 실험 수치 |

- 모두 1,881개 파일, 48MB입니다.
- 모델 파일과 개인 녹화는 넣지 않았습니다.
- 녹화 파일 이름과 반복별 판정이 그대로 든 파일 2개는 저장소가 공개라서 뺐습니다.

## 2. 지운 것 (약 84GB)

| 무엇 | 크기 |
|---|---|
| 예전 코치 모델 v1, v2, v3, v3b, v3c, v3d 전체 | 약 59GB |
| v3e의 F16, Q8_0, Q5_K_M, Q4_0 (Q4_K_M만 남김) | 약 8.5GB |
| 비교용 다른 모델 11개 (EXAONE 2, Llama 2, Qwen 5, Gemma 1, HyperCLOVAX 1) | 약 12GB |
| HyperCLOVAX 원본과 F16 | 약 2GB |
| `C:/llmtrain` 임시 폴더 (`tmp_trial`, `tmpB`, `tmp_check`, `tmp_b_check`, `work16`, `tmp_b01_view.txt`) | 약 0.9GB |
| 끝난 작업 폴더 3개 (`countdown-sino`, `fix-16kb-align`, `form-guide-data`) | 약 1.9GB |

- 예전 코치 모델은 학습 결과(LoRA)가 남아 있어서 필요하면 다시 만들 수 있습니다.
- 작업 폴더 3개는 남은 변경이 없었고, 모두 main에 들어가 있었습니다.

## 3. 일부러 남긴 것

**다음 코치 학습에 필요한 것**
- `C:/llmtrain/base`: Kanana 원본
- `C:/llmtrain/data`: 학습·평가 데이터 (v4 포함)
- `C:/llmtrain/venv`: 학습 환경
- `C:/llmtrain/runs`: LoRA v1~v4 결과와 로그
- `D:/work-out-mate-data/llm/hf/kanana...`, `gguf_f16/kanana...F16`: 변환에 쓰는 원본
- `D:/work-out-mate-data/llm/llamacpp-win`, `src`, `bin`: 변환·양자화·평가 도구
- 평가 세트와 결과 폴더 전부

**모델**
- `gguf_coach/lora_v4` 전체: 앱이 쓰는 Q4_K_M 포함
- `gguf_coach/lora_v3e/lora_v3e-Q4_K_M.gguf`: 비교용
- `gguf/kanana-1.5-2.1b-instruct` Q4_K_M, Q4_0: 학습 전 원본 비교용

**사용자가 남기기로 한 것**
- `ml-runs` 자세 모델 실험 체크포인트 (13GB)
- 로컬 git 브랜치 전부

**그 밖**
- `ml-data` (데이터셋), `ml-weights` (병합 안 된 자세 학습 결과 포함)
- 논문 원문, 사진 원본, 개인 녹화, 속도 측정 자료
- 사진 세션 작업 폴더, `work-out-mate-redesign` 폴더

## 4. 결과

- `D:/work-out-mate-data/llm`이 107GB에서 26GB로 줄었습니다.
- 남은 공간은 C: 약 305GB, D: 약 1,359GB입니다.
- 남긴 파일이 실제로 있는지 하나씩 확인했습니다.
