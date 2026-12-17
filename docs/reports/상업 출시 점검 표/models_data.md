# 라이선스 점검: 모델과 데이터 (2026-12-17, main 0d849ce 기준)

범위: 앱에 실리거나 앱이 쓰는 모델, 학습·튜닝·평가에 쓴 데이터, LLM 코치 교사 답의 출처.
코드 라이브러리(llama.cpp, onnxruntime-web, MediaPipe Tasks 등)는 `code_libs.md`에서 다룬다.
"확인 못 함"은 원문을 직접 읽지 못한 것이다. 추측으로 채우지 않았다.

## 0. 앱이 실제로 쓰는 모델 (찾은 결과)

| 파일 | 어디에 있나 | 원본 |
|---|---|---|
| `pose_landmarker_lite.task` | `apps/app/public/mediapipe/` → APK `assets/public/mediapipe/` | Google MediaPipe Pose Landmarker Lite (BlazePose GHUM 3D) |
| `rtmpose-m.onnx` (약 53MiB) | `apps/app/public/form/` → APK `assets/public/form/` | OpenMMLab `rtmpose-m_simcc-body7_pt-body7-halpe26_700e-256x192` (설계서 `docs/specs/2026-11-24-form-analysis-design.md:284`). md5 `c0d2683469c4fd7be014cfee284bc6f6`이 `D:/work-out-mate-data/spike-bench/rtmpose-m.onnx`와 같고, 직접 파인튜닝한 `pose_ft/export/rtmpose-m-student.onnx`(md5 `0a552b34…`)와는 다르다. 즉 **원본 가중치 그대로**다 |
| `lora_v4-Q4_K_M.gguf` | APK에 없음. `/sdcard/Android/data/com.workoutmate.app/files/models/`에 adb로 복사(`apps/app/src/coach/coachModel.ts`) | `kakaocorp/kanana-1.5-2.1b-instruct-2505` + LoRA v4, llama.cpp로 실행 |
| (개발용) `kanana-1.5-2.1b-instruct-*.gguf`, `lora_v3e-*.gguf` | `apps/app/src/screens/LlmProbe.tsx` 개발 화면만 | 위와 같은 바탕 |
| 운동 사진 139장(`.webp`) | `apps/app/public/guide/` | 생성형 AI로 만든 그림(`D:/work-out-mate-data/guide-images/운동 사진 만들기 프롬프트.md`). 모델은 아니지만 생성 모델 출력물이라 함께 적는다 |

앱에 넣지 않는 실험용 가중치(`D:/work-out-mate-data/ml-weights`): TSM, X3D-S, VideoMAE-S, MotionBERT-Lite, MotionAGFormer-S, pose_ft의 RTMPose-x·RTMW·YOLOX 교사 모델, 직접 학습한 rtmpose-m-student. 문서상 "앱에 넣지 않는다"(`docs/finetune-experiment-results.md:7`, `:290-295`, `:708`; `docs/model-selection-decisions.md:45`).

## 1. 모델

| 항목 | 어디에 쓰임 | 라이선스 | 상업 사용 | 해야 할 일 | 위험도 | 근거 위치/URL |
|---|---|---|---|---|---|---|
| LLM 코치 바탕 Kanana 1.5 2.1B Instruct (2505) | LLM 코치(LoRA v4 합친 GGUF) | Apache-2.0. 저장소 LICENSE는 표준 Apache 2.0 원문이며 추가 제한(사용 제한·이름 조건·상업 한도) 없음. 모델 카드 메타데이터도 `license: apache-2.0` | 가능 | 앱 고지 화면에 Apache-2.0 전문과 "Kanana 1.5를 바탕으로 수정함"(4(b) 변경 표시) 넣기. NOTICE 파일은 저장소 목록에 없음(4(d) 해당 없음). 6조: Kakao·Kanana 이름·로고를 앱 상표처럼 쓰지 않기. 로컬 사본(`D:/work-out-mate-data/llm/hf/kanana-1.5-2.1b-instruct-2505`, `C:/llmtrain/base`)에는 LICENSE·README가 없으므로 원본에서 LICENSE를 따로 챙길 것 | 낮음 | https://huggingface.co/kakaocorp/kanana-1.5-2.1b-instruct-2505/raw/main/LICENSE , https://huggingface.co/api/models/kakaocorp/kanana-1.5-2.1b-instruct-2505 |
| LoRA v4 (자체 학습) | 위 모델에 합쳐 배포 | 바탕은 Apache-2.0(파생 가능). **학습 데이터(교사 답)가 Anthropic 약관에 걸림 → 3절** | 3절 결과에 달림 | 3절 해결 전에는 상업 배포 보류 | **높음** | `C:/llmtrain/runs/lora_v4/`, `C:/llmtrain/data/sft_train.jsonl`(1,140줄), `sft_val.jsonl`(59줄) |
| MediaPipe Pose Landmarker Lite | 실시간 관절 추정(반복 세기·판정) | Apache-2.0. 모델 카드: "Stated as Apache License, Version 2.0 in the bundled upstream Google model-card PDF" | 가능 | 고지 화면에 Apache-2.0 표시. 모델 카드의 사용 범위 밖 용도(감시·신원 인식, 생명이 걸린 결정) 피하기 | 낮음 | https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite , 모델 카드 PDF: 같은 저장소 `Model Card BlazePose GHUM 3D.pdf`(PDF 본문은 직접 열지 않음) |
| RTMPose-m body7 halpe26 (원본 가중치) | 녹화 분석(정밀 관절) | 코드 저장소 mmpose는 Apache-2.0("Copyright 2018-2020 Open-MMLab"). **가중치 자체의 라이선스 표기는 확인 못 함**(mmpose LICENSE·RTMPose README 모두 가중치를 따로 말하지 않음) | 확인 못 함 | ① OpenMMLab에 가중치 상업 이용을 문의하거나 mmpose의 모델 배포 조건을 다시 찾기 ② 학습 데이터 7종(AI Challenger, COCO, CrowdPose, MPII, sub-JHMDB, Halpe, PoseTrack18)의 이용 조건 확인(아래 2-1) ③ 고지 화면에 Apache-2.0과 출처 표시 | 중간 | https://github.com/open-mmlab/mmpose/blob/main/LICENSE , https://github.com/open-mmlab/mmpose/blob/main/projects/rtmpose/README.md |
| 운동 사진 생성에 쓴 서비스·모델 | `apps/app/public/guide/` 139장(시작·끝·근육 지도) | **확인 못 함.** 어느 서비스·모델로 만들었는지 기록이 없음. 프롬프트 문서의 "기록" 표(날짜·서비스·약관 확인 내용)가 비어 있음 | 확인 못 함 | 만든 서비스·모델 이름을 적고, 그 약관에서 생성물 상업 이용 허용 여부를 확인해 기록 표에 채우기. PC 모델(예: Stable Diffusion 계열)이었다면 그 가중치 라이선스도 확인 | **높음** | `D:/work-out-mate-data/guide-images/운동 사진 만들기 프롬프트.md` 6절 "기록" 표 |
| 실험용 가중치(VideoMAE-S, MotionBERT, MotionAGFormer, TSM, X3D, RTMPose-x·RTMW·YOLOX 교사, rtmpose-m-student) | 비교 실험만, 앱에 없음 | 문서 기록: VideoMAE 가중치 CC-BY-NC, MotionBERT 가중치 표기 없음(학술 데이터 학습). 나머지는 이번에 확인 못 함 | 앱에 안 실리면 해당 없음 | 앱·출시 빌드에 들어가지 않는지 출시 전 APK 목록으로 확인. 특히 student 모델은 비상업 데이터(EC3D, REHAB24-6 등)로 학습됐으므로 넣지 말 것 | 낮음(안 넣는 한) | `docs/model-selection-decisions.md:45`, `docs/finetune-experiment-results.md:290-295, 708` |

## 2. 데이터셋

### 2-1. 앱에 실린 모델의 학습에 들어간 데이터 (간접: 남이 학습시킨 것)

| 항목 | 어디에 쓰임 | 라이선스 | 상업 사용 | 해야 할 일 | 위험도 | 근거 위치/URL |
|---|---|---|---|---|---|---|
| RTMPose body7 학습 데이터 7종: AI Challenger, MS COCO, CrowdPose, MPII, sub-JHMDB, Halpe, PoseTrack18 | 앱의 `rtmpose-m.onnx` 사전학습(OpenMMLab이 학습) | Halpe 저장소: 라이선스 문구 없음(인용 요청만). CrowdPose 저장소: 라이선스 문구 없음. MPII 페이지: 라이선스 문구 없음(인용만). PoseTrack 페이지: 접속 실패. AI Challenger·COCO·sub-JHMDB: 확인 못 함 | 확인 못 함 | 학습 데이터 조건이 가중치 배포에 이어지는지는 법적 판단이 필요. OpenMMLab 문의 또는 상업 이용이 분명한 관절 모델로 바꿀지 결정 | 중간 | https://github.com/Fang-Haoshu/Halpe-FullBody , https://github.com/Jeff-sjtu/CrowdPose , https://www.mpi-inf.mpg.de/departments/computer-vision-and-machine-learning/software-and-datasets/mpii-human-pose-dataset |
| Kanana·MediaPipe의 사전학습 데이터 | 바탕 모델 | 배포처가 Apache-2.0으로 공개. 학습 데이터 조건은 확인 못 함 | 배포 라이선스상 가능 | 없음(배포 라이선스를 따름) | 낮음 | 위 1절 URL |

### 2-2. 직접 쓴 데이터 — 앱에 실린 모델에 들어갔나

| 항목 | 어디에 쓰임 | 라이선스(문서 기록) | 상업 사용 | 앱 모델 학습에 들어갔나 | 해야 할 일 | 위험도 | 근거 위치/URL |
|---|---|---|---|---|---|---|---|
| LLM 코치 학습 입력(합성) | LoRA v4 학습 입력 | 자체 생성(`synth.ts`, `vocab.json`) | 가능 | 예 | 없음 | 낮음 | `ml/llm_coach/`, `C:/llmtrain/data/all_inputs.jsonl` |
| LLM 코치 교사 답(Claude) | LoRA v4 학습 정답 | Anthropic 약관(3절) | **3절** | 예 | 3절 | **높음** | `docs/superpowers/plans/2026-12-10-llm-coach-2-train.md:213`("교사 서브에이전트(Sonnet)"), `C:/llmtrain/data/answers/` |
| 말투 예시(style_picks) | 교사 지시서에 넣은 Kanana 답 2개 | Kanana 출력(Apache-2.0 모델) | 가능 | 간접(지시서 예시) | 없음 | 낮음 | `D:/work-out-mate-data/llm/eval_base/judge/style_picks.json` |
| Mendeley kgbb3yn47p (MV7) | 스쿼트 규칙 문턱 점검(`squatRules.ts:12` 주석), 실험 학습 | CC BY 4.0 | 가능(출처 표시) | 학습 모델에는 아님. 규칙 값 근거로 참고 | 고지 화면 또는 문서에 출처 표시 | 낮음 | `docs/reports/받은 운동 데이터 목록.md:17`, https://data.mendeley.com/datasets/kgbb3yn47p/2 |
| Zenodo 스쿼트 3종 | 실험 학습·평가 | CC BY 4.0 | 가능(출처 표시) | 아니오(실험) | 쓰면 출처 표시 | 낮음 | `docs/finetune-experiment-results.md:294` |
| MyDeadlift, Velloso WLE | 받음(실험 후보) | CC BY 4.0 | 가능 | 아니오 | 쓰면 출처 표시 | 낮음 | `docs/reports/받은 운동 데이터 목록.md:18-19` |
| MM-Fit | 받음 | Zenodo엔 CC BY 4.0, 프로젝트 페이지엔 표기 없음 | 저자 확인 권장 | 아니오 | 배포용에 쓰기 전 저자 확인 | 낮음 | 같은 문서 `:20` |
| FMS Azure Kinect | 받음 | CC0 1.0(스켈레톤) | 가능 | 아니오 | 없음 | 낮음 | 같은 문서 `:26` |
| EC3D | 실험 학습(rtmpose-m-student·MotionBERT 실험) | 원본 저장소에 라이선스 없음 → 허락 없음으로 봄 | 불가로 취급 | 아니오(실험 모델만) | 출시 모델에 넣지 않기 | 낮음(안 넣는 한) | `docs/finetune-experiment-results.md:293, 708` |
| REHAB24-6 | 실험 학습 | CC BY-NC 4.0 | 불가 | 아니오 | 같음 | 낮음(안 넣는 한) | 같은 문서 `:708`, `받은 운동 데이터 목록.md:27` |
| REHAB26 시점 데이터 | 받음(`raw/rehab26_viewangles`) | 상업 이용은 저자 문의 예정(문서) | 확인 못 함 | 아니오 | 쓰려면 저자 확인 | 낮음 | `docs/reports/` 조사 문서(저자 문의 목록) |
| COCO 2017 | pose_ft 실험(rtmpose-m-student) | 확인 못 함(공식 이용 약관 페이지 내용을 읽지 못함) | 확인 못 함 | 아니오 | 출시 모델에 쓰려면 확인 | 낮음 | https://cocodataset.org/#termsofuse (본문 못 읽음) |
| Penn Action | pose_ft 실험 | 확인 못 함 | 확인 못 함 | 아니오 | 같음 | 낮음 | `D:/work-out-mate-data/ml-data/raw/penn_action` |
| QEVD(FIT-COACH 라벨 JSON) | 받아 둠, 사용 흔적 없음(LLM 코드·학습 데이터에서 "qevd" 검색 0건) | 문서 기록: "Qualcomm Data Research License", 비영리. 상업 조항 원문은 확인 못 함 | 불가로 보임(원문 미확인) | 아니오 | LLM 코치 파인튜닝에 쓰려는 계획(메모)은 상업 출시와 충돌 가능 → 원문 확인 전 쓰지 않기 | 중간(계획상) | `D:/work-out-mate-data/ml-data/raw/qevd/`, `docs/superpowers/specs/2026-12-11-bodyweight-exercises-design.md:114` |
| Kaggle 25개 | 받음(실험 후보) | 올린 사람 표기: CC0·MIT·Apache(가능), CC BY-SA(같은 조건 공유), CC BY-NC-SA·unknown·other(불가) | 항목마다 다름 | 아니오 | 쓰려면 원본 출처(YouTube 등) 다시 확인. 22클래스 영상은 원본이 CC BY-NC-SA라 파생본 표기를 믿기 어렵다는 기록 있음 | 낮음(안 쓰는 한) | `docs/reports/받은 운동 데이터 목록.md:31-59` |
| FLEX | 신청, 승인 대기 | 서명 후 비상업 학술용 | 불가 | 아니오 | 승인돼도 출시 모델에 넣지 않기 | 낮음(안 쓰는 한) | `docs/reports/` 데이터셋 검토 문서, https://arxiv.org/html/2506.03198v4 |
| Fitness-AQA, Fit3D, MBP, FLAG3D 등 | 조사만, 받지 않음 | 문서 기록: 비상업/학술 전용/상업 신경망 학습 금지 | 불가 | 아니오 | 없음 | 낮음 | 같은 조사 문서들 |
| 자체 촬영(`private-recordings`, `raw/zenodo/wom-*.json` 등) | 실기기 확인·평가·실험 학습 | 본인 소유 | 가능 | 아니오(앱 모델 학습에는 안 들어감) | 다른 사람이 찍혔다면 동의 확인 | 낮음 | `D:/work-out-mate-data/private-recordings/` |

## 3. LLM 코치 교사 답 — Anthropic 약관

교사 답은 Claude Code의 교사 서브에이전트(Sonnet)가 썼다(`docs/superpowers/plans/2026-12-10-llm-coach-2-train.md:213`). 이 답 1,199줄(학습 1,140 + 검증 59)이 LoRA v4의 정답이다.

| 항목 | 어디에 쓰임 | 약관 조항(원문) | 상업 사용 | 해야 할 일 | 위험도 | 근거 위치/URL |
|---|---|---|---|---|---|---|
| 이용 정책(AUP) — 모든 이용자에게 적용 | 교사 답으로 Kanana LoRA 학습 | "플랫폼을 남용하지 마세요" 항목: "Anthropic의 사전 승인 없이 출력을 활용해 AI 모델을 학습하는 행위(예: '모델 스크레이핑' 또는 '모델 증류')" 금지. 시행일 2026-12-08 | **사전 승인 없이는 금지** | ① Anthropic에 사전 승인을 받거나 ② 교사 답을 다른 출처(직접 쓴 답, 학습 허용 라이선스의 모델 출력 등)로 바꿔 다시 학습. 법률 검토 권장 | **높음** | https://www.anthropic.com/legal/aup |
| 소비자 약관(Claude Pro/Max 구독으로 Claude Code를 쓴 경우) | 같음 | 3조 2호: "인공 지능 또는 기계 학습 알고리즘 또는 모델을 개발 또는 훈련하는 것을 포함하여 당사 서비스와 경쟁하는 상품 또는 서비스 개발" 금지. 4조: 약관 준수를 조건으로 산출물 권리를 이용자에게 양도. 시행일 2025-10-08 | 경쟁 여부 판단에 달림, 확인 못 함 | 어떤 계정(구독/API/회사)으로 교사 답을 만들었는지 확인 | **높음** | https://www.anthropic.com/legal/consumer-terms |
| 상업 약관(API 키·콘솔로 쓴 경우) | 같음 | D.4: "access the Services to build a competing product or service, including to train competing AI models" 금지. B: 고객이 산출물을 소유(약관 준수 조건). 시행 2025-06-17 | 경쟁 여부 판단에 달림, 확인 못 함 | 위와 같음 | **높음** | https://www.anthropic.com/legal/commercial-terms |
| 어떤 약관이 적용되나 | — | 소비자 약관은 "상업 서비스 약관은 귀하의 Anthropic API 키, Anthropic 콘솔"에 적용된다고 함. Claude Code는 문서에 따로 언급 없음 | 확인 못 함 | 교사 답을 만든 계정 종류 확인 | — | 위 두 URL |

참고: 판정자(Opus)로 답을 채점만 한 것은 학습 정답이 아니므로 위 조항의 직접 대상은 아니다. 다만 판정 결과로 학습 데이터를 걸렀으므로 함께 검토할 것.

## 4. 출시 전 할 일 (위험도 순)

1. **높음** LLM 코치: Anthropic 이용 정책상 사전 승인 없는 출력 학습 금지. 승인을 받거나 교사 답을 바꿔 다시 학습해야 상업 배포 가능.
2. **높음** 운동 사진 139장: 생성 서비스·모델과 그 약관이 기록되지 않음. 확인해 기록 표를 채울 것.
3. **중간** RTMPose-m 원본 가중치: 코드는 Apache-2.0이나 가중치·학습 데이터 7종의 상업 조건을 확인 못 함.
4. **중간** QEVD: 받아 둔 상태. LLM 코치 파인튜닝 계획은 비상업 조건과 충돌할 수 있으니 원문 확인 전 쓰지 않기.
5. **낮음** Kanana·MediaPipe: Apache-2.0. 고지 화면에 라이선스 전문·변경 표시·출처를 넣기.
6. **낮음** 실험 모델(rtmpose-m-student 등)과 비상업 데이터(EC3D, REHAB24-6, FLEX 등)가 출시 빌드에 들어가지 않는지 APK 목록으로 확인.
