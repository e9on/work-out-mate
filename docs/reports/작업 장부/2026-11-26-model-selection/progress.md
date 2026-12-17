# SDD ledger — plan: docs/superpowers/plans/2026-11-26-model-selection.md

- 설계: docs/specs/2026-11-26-model-selection-design.md (승인 2026-11-26)
- 브랜치 feat/model-selection, 시작 HEAD c6dd5ef
- 사용자 허락(2026-11-26): 파이썬 패키지 설치, 외부 코드 복사 허락. 사전학습 가중치 다운로드·S23 연결은 그때 따로 물음.

## Pre-flight 표

| 대상 | 생산 → 소비 | 결과 |
|---|---|---|
| T1↔T8 | EXERCISES에 bench(학습 전용) | T1 표에 있음, 일치 |
| T2↔T4/T5/T11 | pose JSON(+box) at interim/pose/<source>/ | 기존 mendeley 스쿼트는 interim/mendeley_pose 그대로 → T4가 두 경로 받음(pose_dirs 목록), 일치 |
| T3↔T4~T8 | signal_of/hysteresis_reps/hold_segment/windows | 일치 |
| T9↔T10 | split_ms(save_to) → build_data_ms | loso_test는 SPLITS_MS 밖의 추가 키(T10만 만듦) — 일치 |
| T10↔T12/T19 | scorable meta, loso_test, refit | 일치 |
| T12↔T13 | score()가 확률 배열 받음 | T13 결과 형식 같게 명시, 일치 |
| T19 규칙(0번) | rules_v2 입력은 own/own2/mendeley/rehab 세트 | 아래 Ruling 1 |
| T11↔T18 | 클립 (16,224,224,3) uint8 → 모델별 축소 | 일치 |
| T20 | MM-Fit/hasyim 추출을 T20 안에서 | T2 스크립트 재사용, 일치 |
| 각 Task 자기 일관성 | 테스트↔코드, 만드는 파일↔건드리는 파일 | T1~T22 이상 없음(T3 windows 예시 값 확인: 0,30,60,90 시작 ✓) |

## Rulings
- Ruling 1: 규칙(0번)은 rules_v2가 입력을 만들 수 있는 소스(mendeley·rehab 스쿼트, own, own2)에서만 채점, 그 밖(ec3d·zenodo·fms)은 "없음" — 설계 6.6 "규칙 비교는 스쿼트"를 지키는 범위 안 최소 구현 — 틀리면 규칙 비교 표본이 줄어들 뿐, 모델 순위엔 영향 없음.
- Ruling 2: lightgbm·onnx·영상 라이브러리·외부 코드는 사용자 허락 범위로 바로 설치/복사. 가중치는 받기 전 사용자에게 물음(사용자 지시).

## 진행
- Task 1: 구현 중 (BASE c6dd5ef, 구현자 a5100d82332b4ffc5, sonnet)
- Ruling 3 (T1 우려1): sources.HEAD_LABELS는 v2 세 운동 유지, 전체는 exercises.HEAD_LABELS / sources.ALL_HEAD_LABELS — 계획 전역 제약 "v2 재현 경로 깨지 않음"이 우선 — 비용: 이후 Task(특히 T10 build_arrays)가 ALL_HEAD_LABELS를 명시적으로 넘겨야 함. T10 디스패치에 전달할 것.
- Task 1: complete (commits c6dd5ef..a2a29b7, review clean). Minor 남김: sources docstring/이름 혼동(HEAD_LABELS 3개 vs ALL_HEAD_LABELS) — 최종 리뷰에서 처리.
- Task 2: 구현 중 (BASE a2a29b7)
- Ruling 4 (T2): 전체 추출 실행(Step 5)은 컨트롤러가 백그라운드로, 구현자는 영상 2개 시험만 — 수 시간 작업을 서브에이전트가 붙잡지 않게 — 비용: 추출 실패는 컨트롤러가 확인해야 함. 구현자 a4a2bc425c13e8120
- Ruling 5 (T2 우려1): Mendeley 스쿼트도 새 추출(interim/pose/mendeley_mv7, box 포함)을 함께 돌림. 반복 자르기(T4)는 v2 일관성을 위해 기존 mendeley_pose JSON을 쓰고, 클립 상자(T11)는 새 추출의 box를 씀 — 비용: 스쿼트 추출 시간 추가. 
- 전체 추출 백그라운드 시작(mydeadlift→mohamad→mendeley 7종), 로그 scratchpad/extract_all.log
- Task 2: complete (commits a2a29b7..85d5d78, review clean). Minor: JSON 원자적 쓰기 없음 → 추출 끝나면 모든 JSON 파싱 검사할 것; --legacy-dir stem 충돌(사용 안 함).
- Task 3: 구현 중 (BASE 85d5d78)
- Ruling 6 (T3 우려, T8에 전달): EC3D 플랭크 조각은 1.5~3초로 이미 잘린 클립이라, T8에서 hold_segment로 다듬지 말고 시퀀스 전체에 windows(2s,1s)를 적용, 2초 미만이면 시퀀스 통째 1개 샘플 — 허리 꺾임이 더 많이 잘려 길이로 라벨이 새는 것을 막음 — 비용: 자세 잡기 프레임 일부가 섞임(EC3D는 이미 큐레이션됨). hold_segment는 나중 실영상(본인 플랭크)용으로 남김.
- Task 3: complete (commits 85d5d78..86fe50d, review clean). Minor: hold_segment 비인접 유효 프레임 시 np.interp ValueError(현재 EC3D엔 안 씀), min_range 단위 docstring.
- Task 4: 구현 중 (BASE 86fe50d)
- Ruling 7 (T4): 6종 추출 전이라 로더·테스트는 가짜 JSON, 실데이터 요약(Step 5)은 추출 후 컨트롤러가 재실행 — 비용: 실데이터 반복 수 이상은 늦게 발견. 구현자 a1f9e2ae878ccdbad
- T4 후속: 추출 끝나면 mendeley_report.py 재실행, min_range(잠정) 분포 확인
- Task 4: minor (deferred): 새 6종에 MAX_REP_SEC(4초) 초과 제외 없음; _squat_all 앞 폴더 실제 제외 사유를 뒤 폴더가 덮을 수 있음; summarize 통계 형태 운동별 상이.
- Task 4: fix round 1 시작 (Important: 새 이름 스쿼트 JSON 조용히 제외), FIX_BASE 4be2b43
- Task 4: fix round 1/5 (1 addressed, 0 open; commits 4be2b43..2d8c9f7)
- Task 4: minor (deferred): _squat_from_new_pose가 load_mendeley_report 글루 복제(드리프트 위험), 새 경로 제외 사유 테스트 없음, 반복 순서.
- Task 4: complete (commits 86fe50d..2d8c9f7, review clean after 1 fix round)
- Task 5: 구현 중 (BASE 2d8c9f7)
- Ruling 8 (T5 우려1): MyDeadlift는 1회짜리 클립이라 자르지 않고 영상 전체를 반복 1회로 — 바닥 구간(오류가 드러나는 곳)을 잃지 않기 위해 — 비용: 서기 전후 여분 프레임 포함. 구현자에게 수정 요청(리뷰 전).
- Task 5: complete (commits 2d8c9f7..bce885e, review clean). mohamad 파일명 정/오 폴더 충돌 없음 확인. Minor: n_hyst_reps 중복 계산.
- Task 6: 구현 중 (BASE bce885e)
- Ruling 9 (T6): PhysioVision subject = vid:<NNNN>(원본+증강 묶음) 승인 — 증강본이 원본과 다른 분할로 가면 누수 — 비용 없음. 반복 2회 이상만 자르고 0~1회는 영상 전체 1회 승인 — 72프레임 클립에서 437/539가 사라지는 것 방지 — 비용: 짧은 클립 앞뒤 여분 포함.
- Task 6: complete (commits bce885e..98ca609, review clean). Minor: 월드좌표 x 좌우 방향 미확인, 중간 NaN 구멍 미확인, 골반 원점이라 crop 중심 분포 다름.
- Task 7: 구현 중 (BASE 98ca609)
- T7 메모: 전체 pytest가 torch 테스트에서 멈춤(추출과 CPU 경쟁 추정) — 추출 끝난 뒤 컨트롤러가 전체 스위트 확인할 것. FMS 로딩 3분 → T10에서 캐시 필요. fms_rotary 정상 극소(m14·m15 0).
- Task 7: complete (commits 98ca609..126253f, review clean). Minor: bodies[0]만 사용, 이름 불일치 파일 조용히 건너뜀, 키 누락 시 전체 중단, spine=SPINE_CHEST.
- Task 8: 구현 중 (BASE 126253f). Ruling 6(EC3D 플랭크 전체 시퀀스 windows) 전달.
- Task 8: complete (commits 126253f..743688f, review clean). Minor: AttentiveSkel NaN 좌표 conf 1 가능성, 64프레임 미검사, win 튜플 JSON.
- Task 9: 구현 중 (BASE 743688f, opus — 분할은 평가 오염 핵심)
- 추출 병렬화: tricep/squat/shoulder/push_up/bicep_curl 5개 추가 프로세스(로그 scratchpad/extract_<ex>.log). 원래 프로세스는 abs→back 진행. 끝나면 JSON 전부 파싱 검사.
- Task 9: complete (commits 743688f..5be76e4, review clean). Minor: 채점 불가 사람이 val/test 자리 차지 가능, save_to=None이면 unmet 소실(경고 없음), mydeadlift 인원 미검사, check 완전성 미검사, 거부 테스트 일부만.
- Task 10: 구현 중 (BASE 5be76e4). Ruling 3 전달(build_arrays에 heads 인자). Step 5(실데이터 분할 확정·커밋)는 Mendeley 추출 완료 후 컨트롤러가.
- Ruling 10 (T10 우려): include_final=False 기본 승인(오염 방지). split_ms.json은 ml/data(무시 경로) 대신 확정 시 사본을 ml/configs/split_ms.json으로 커밋.
- Task 10: minor (deferred): 캐시 키에 numpy/pandas 버전·data_ms.py 미포함, 캐시 읽을 때 check_meta 생략.
- Task 10: fix round 1 시작 (Important: 고정 분할 대조 없음·data_seed가 final 바꿈), FIX_BASE 551e782. Ruling 11: 분할 시드 0 고정, data_seed는 증강만, ml/configs/split_ms.json 고정·대조, --freeze.
- Task 10: fix round 1/5 (2 addressed, 0 open; commits 551e782..2029e28)
- Task 10: minor (deferred): split_fixed 중복 기재 조용히 덮음, 손상 파일 테스트 없음, docstring 옛 문구, split_ms 기본 save_to가 interim.
- Task 10: complete (commits 5be76e4..2029e28) — 단, Step 5(추출 후 `python -m wom_ml.data_ms --summary --freeze`, configs/split_ms.json 커밋) 남음 [PENDING-FREEZE]
- Task 11: 구현 중 (BASE 2029e28)
- Ruling 12: 관절 추출을 GPU(onnxruntime-gpu 1.22, CUDA12, scratchpad/venv_gpu + extract_gpu.py 감싸기)로 전부 다시. CPU 대비 ~40배, 결과 차이 중앙 3.3px. 섞임 방지로 CPU 추출분은 interim/pose_cpu_old로 옮김. v2 스쿼트 반복용 기존 mendeley_pose(CPU)는 그대로. 비용: T5 실데이터 요약 수치가 조금 바뀔 수 있음 → freeze 전 요약 재실행.
- T11 메모: own(angle-test) mp4 없음 → 영상 모델은 test_own 채점 불가, own2만(보고서에 한계로). 정사각 레터박스 결정 승인(비율 보존). 클립 전체 생성은 GPU 추출 끝난 뒤.
- Task 11: minor (deferred): npy 저장 후 _index 갱신 전 끊기면 box_method 기록 누락, 호출 간 id 충돌 미검사, has_video rehab zip 반복 읽기, _zip_ 임시폴더·_summary 비원자적, own2 ±1프레임.
- Task 11: fix round 1 시작 (Important: 스쿼트 구간 기준 JSON 순서; +Minor plan_job 예외), FIX_BASE b135e03
- Task 11: fix round 1/5 (2 addressed, 0 open; commits b135e03..e7048a6)
- Task 11: complete (commits 2029e28..e7048a6). 클립 전체 생성(`cd ml && python scripts\build_clips.py`)은 GPU 추출 후 [PENDING-CLIPS]
- Task 12: 구현 중 (BASE e7048a6)
- Ruling 13 (T12 우려3): 운동별 번갈아 넣되 작은 운동 오버샘플링 안 함(손실 기여 = 데이터 양 비례) 유지 — 설계는 선택 지표만 운동 균등을 요구, 학습 가중은 미정 — 비용: 작은 운동이 덜 학습될 수 있음, 1단계 결과 보고 재검토.
- Task 12: minor (deferred): kind F1 None(예측 양성 0) → 집계 때 양성 있으면 0으로 다룰 것[T19/T22에 전달], 부트스트랩 유효 표본 수 미반환, _val_eval n 정의 차이.
- Task 12: fix round 1 시작 (Important: 분할 파일 없을 때 fail-open, allow_test_people+val; +Minor 3), FIX_BASE edfe435
- Ruling 14 (T12 수정 우려): 모든 행에 meta split이 있으면 파일 없이 허용 승인 — build_data_ms가 실제 쓴 분할이라 사람 단위 근거로 충분 — 비용: 고정 전 분할로 실험이 돌 수 있음(freeze 전 본 실행 금지로 운영 통제).
- Task 12: fix round 1/5 (5 addressed, 0 open; commits edfe435..17d576b)
- Task 12: complete (commits e7048a6..17d576b). [T19에 전달] LOSO 행 표시 없음 → T19에서 sources_out 소스가 train/val에 없도록 대조 검사 넣을 것.
- Task 13: 구현 중 (BASE 17d576b)
- Task 13: minor (deferred): n_jobs 4 하드코딩, import 위치, pickle load, 그리드 가운데 인덱스.
- Task 13: fix round 1 시작 (Important: 극값 순간 값; +Minor flip 테스트), FIX_BASE 8036a36. Ruling 15: 극값 순간=운동 주 신호 깊은 쪽 극값 프레임, 신호 None 운동은 가운데 프레임, tmin/tmax 유지.
- Task 13: fix round 1/5 (2 addressed, 0 open; commits 8036a36..bc4e867). minor: _extreme_frames 행별 루프 속도, 다중 반복 시 가장 깊은 하나.
- Task 13: complete (commits 17d576b..bc4e867)
- Task 14: 구현 중 (BASE bc4e867)
- Task 14: complete (commits bc4e867..2ac9aac, review clean). minor: 기본 dropout 경로 테스트 없음, TCN 길이 검사 없음.
- Task 15: 구현 중 (BASE 2ac9aac)
- 메모: pytest는 OMP_NUM_THREADS=4로 돌리면 CPU 경쟁에서도 빠름(전체 스위트 확인 때 사용). third_party는 gitignore — st-gcn 참고 파일은 커밋 안 됨(gcn.py에 BSD 고지).
- Task 15: minor (deferred): _check 채널 수 미대조, 낮은 conf 마스킹 없음, 8GB 배치64 실측 없음(T19 스모크에서 확인).
- Task 15: fix round 1 시작 (Important: CTR-GCN이 CC BY-NC 원 코드와 식별자·구성 겹침 → 논문 수식 기반 독자 재작성; +정규화, 테스트 보강), FIX_BASE cdc2f4d
- Task 15: fix round 1/5 (3 addressed, docstring 1 open) → fix round 2/5 (docstring 정정, 04ca922..d577f0c). Ruling: round 2 diff는 지시한 문장 그대로의 주석 3줄뿐이라 컨트롤러가 diff로 직접 확인(재검토 생략) — 비용 없음.
- Task 15: minor (deferred): 같은 홉 이웃 테스트 없음, num_nodes 하드코딩, q 텐서 메모리.
- Task 15: complete (commits 2ac9aac..d577f0c)
- Task 16: 구현 중 (BASE d577f0c). 가중치는 사용자 허락 대기 — 없으면 skipped_no_weights.
- T16 메모: 19개 운동 × joint_mlp 머리 ≈ 3.4억 파라미터(9·10·11번) → T19 스모크에서 VRAM·옵티마이저 확인, 필요 시 머리 축소 Ruling. 가중치 목록: MotionAGFormer-S H36M(Google Drive, Apache-2.0, ~19~60MB) — 영상 가중치와 묶어 사용자 허락.
- Task 16: complete (commits d577f0c..348aeaf, review clean). minor: 부분 무효 관절 보간 혼합, unexpected 키 비차단, crop_scale vs 업스트림 좌표 분포 차이, S 변형 순전파 미테스트.
- Task 17: 구현 중 (BASE 348aeaf)
- T17 메모: PoseC3D fp32 배치16 5.9GB, AMP 권장 → T19 설정에 AMP/배치 반영.
- Task 17: fix round 1 시작 (Important: 프레임 추출 테스트 없음), FIX_BASE b3552f4. minor: 기본 설정 NaN·T≠64 미테스트, [-1,1] 밖 잘림.
- Task 17: fix round 1/5 (1 addressed; b3552f4..01043e9). Ruling: 수정 diff가 테스트 16줄+주석 1줄로 지적을 그대로 해결함을 컨트롤러가 diff로 확인(재검토 생략) — 비용 낮음.
- Task 17: complete (commits 348aeaf..01043e9)
- Task 18: 구현 중 (BASE 01043e9). 가중치는 받지 않고 목록만.
- Ruling 16 (T18): 13번 TSM-MobileNetV2 채택 승인 — MoViNet은 PyTorch 구현 패키지가 없어 코드 복사·검증 부담, 설계는 둘 중 되는 쪽 — 비용: MoViNet 미비교. VideoMAE 가중치 CC-BY-NC → 실험 비교용만, 배포 후보 제외(보고서).
- Task 18: minor (deferred): 16→8 추출 간격 불균등, 시프트 B>=2 테스트 없음, 정규화 값 테스트 없음, unexpected 키 비거부, requirements --no-deps 주석, 오류 메시지가 저장소 밖 문서 가리킴.
- Task 18: fix round 1 시작 (Important: probe 생성 직후 BN training), FIX_BASE be4d280
- 사용자 허락(2026-11-27): 가중치 4개 모두 받기(MotionAGFormer-S, TSM-MBv2, X3D-S, VideoMAE-S; VideoMAE는 비상업 → 배포 후보 제외).
- GPU 추출 완료 알림 받음 → 검증 후 freeze·clips.
- 가중치 4개 받음(ml/weights): TSM 11MB, X3D_S 31MB, VideoMAE-S(pytorch_model.bin, safetensors 없음) 88MB, motionagformer_s_h36m.bin 60MB. 로드 검증은 T18 수정 후.
- Task 18: fix round 1/5 (3 addressed; be4d280..6a253ed). 실제 가중치 로드 확인 TSM/X3D/VideoMAE/AGFormer missing 0.
- Task 18: complete (commits 01043e9..6a253ed)
- Task 19: 구현 중 (BASE 6a253ed, opus)
- [PENDING-FREEZE] 완료: configs/split_ms.json 커밋 004a57c, unmet {}, 총 반복 19544. final 운동별 정상/오류 모두 존재(deadlift 8/8, plank 12/18, fms_shoulderMobility 4/24, fms_rotary 6/154).
- [PENDING-CLIPS] 완료: mendeley 11822, mydeadlift 189, mohamad 102, rehab 2114, own2 20 클립 생성, failed 0. own 44개는 원본 mp4 없음(missing).
- 사용자 결정(2026-11-27): 전체를 약 2일 안에 "빠른 선별"로, 확정 후 제대로 재학습. Ruling 17: 모든 후보 설정 1개·시드 1개, epoch 상한 공통 규칙(처음부터·probe 20/5, full·영상 full 8/3), 2단계 관절3+영상1(+16), profile screening|full — 설계 6.2(시드 3·설정 최대 8)·6.3(관절4·영상2)에서 의도적 축소, 보고서에 "빠른 선별" 표시 — 비용: 순위 신뢰도 낮아짐(재학습으로 보완).
- Task 19: minor (deferred): balance_sources true 사전등록 기록(AttentiveSkel 총가중 포함), val_std 표본 수, run_stage2 CPU 테스트 없음.
- Task 19: fix round 1 시작 (Important 1·2·5 + 빠른 선별 모드, 3·4는 빠른 선별 규칙으로 해소), FIX_BASE e16df76
- Ruling 18: balance_sources true 유지(v2 선례, 모든 후보 동일 적용). PoseC3D가 2단계 관절 상위 3에 들면 1단계 결과 본 뒤 컨트롤러가 결정(fold 축소 또는 4위 대체) — 비용: 결정 지연 없음(1단계 끝난 뒤 판단).
- Task 19: fix round 1/5 (5 addressed, 2 new open: A 클립 부족을 skipped로 셈, B 해시에 분할 파일 없음; e16df76..7a2fcc8)
- Task 19: fix round 2 시작, FIX_BASE 7a2fcc8. minor: rank seeds=None 경로, _print_plan 해시 미검증, full 프로필엔 epoch 공통 규칙 없음(재학습 때 주의).
- Task 19: fix round 2/5 (3 addressed; 7a2fcc8..3ae8a3f). minor: C 테스트 없음, clip_root가 관절 해시에도 포함(CLI에서 같은 clip_root 쓸 것).
- Task 19: complete (commits 004a57c..3ae8a3f). 본 실행 단계 시작.
- 1단계 본 실행 시작(백그라운드, 로그 scratchpad/stage1.log): dry-run → attn_decision → stage1 전체 → dry-run. 2단계는 결과 보고 PoseC3D 여부 판단 후. Task 20: 구현 중 (BASE 3ae8a3f).
- 사용자 결정(2026-11-27): 최종 관문은 제대로 학습 뒤로 미룸 + 과소평가 후보 추가. 설계 6.7 사전 등록(1단계 결과 보기 전) 커밋. 과소평가 기준: best_epoch ≥ max_epochs−patience AND val ≥ (2단계 상위3 중 최저 1단계 val − 0.05), 최대 2개. full 프로필: 설정 4개·시드 3·상한 60/10, 25/6. final은 full 후보 전부(≤5)+규칙 한 번, 추천은 full val로 고름(final은 확인용). → Task 21(최종 관문) 브리프에 이 규칙 우선 적용. yaml full 프로필 수정 필요.
- Task 20: minor (deferred): 영상 probe 흔들림 None(AuxClips key 없음), extract_pose 구간 변경 시 옛 JSON 재사용, MM-Fit 라벨명, 흔들림에 시드 변동 섞임(보고서 명시).
- Task 20: fix round 1 시작 (Important: set_num_threads 미복원 + Minor 3), FIX_BASE da6925c. 전역 onnxruntime 1.32/onnx 1.23 설치함.
- Task 20: fix round 1/5 (4 addressed; da6925c..e7ae036). minor: 테스트가 스레드 수 미복원, ref 경로 일치 확인 필요.
- Task 20: complete (commits 95b0511..e7ae036). aux 본 실행은 2단계 뒤.
- Task 21: 구현 중 (BASE e7ae036). 설계 6.7이 계획 Task 21보다 우선(제대로 학습 단계 + final은 그 뒤 한 번, 추천은 full val).
- Ruling 19 (T21 우려1): 2단계 상위 3개 = 공통 클립 행 fold 평균으로 관절·영상 함께 정렬, 없으면 관절2+영상1. 16번 제외. 설계 6.7 보충 커밋(2단계 결과 전). PoseC3D full이 뽑히면 6.5일 → 그때 사용자에게 알림.
- Task 21: minor (deferred): 영상 후보 규칙 비교 행 다름(caveat 필요), full_pick allow_incomplete 미확인.
- Task 21: fix round 1 시작 (Critical: --candidates가 picked 덮어씀; Important: final allow-incomplete, smoke가 실 final 채점; Minor 경계·해시·runs·TypeError), FIX_BASE f7ca22d.
- 사건 기록: 구현자 스모크가 실데이터 final로 규칙(0번)을 채점함(runs/ms_smoke3/final). 컨트롤러는 열어 보지 않고 삭제. 모델 선정엔 영향 없음(규칙은 후보 아님, 1 epoch 스모크 모델). 결과 보고서에 "규칙 final 점수가 관문 전에 한 번 계산됐으나 열람 없이 삭제"로 적을 것.
- Task 21: fix round 1/5 (7 addressed; f7ca22d..cd25268). minor: --smoke --runs 정식 경로 미차단.
- Task 21: complete (commits e7ae036..cd25268)
- Task 22: 구현 중 (BASE cd25268)
- Task 22: complete (commits cd25268..57beaf8, review clean). minor: skipped reason/note 경로 필터 없음, 한계 문구 하드코딩("final 1명분" 부정확, 83° 언급, 5번 모순), --smoke 시 docs 기본 출력 덮어씀, md2pdf 소소, 3절 상태 문구.
- 모든 Task 완료 → 최종 리뷰 단계.
- 최종 리뷰: 머지 준비 "수정 후". Important 4(영상 own2 미채점, 추천 관절·영상 행 다름, full 처리시간 미측정, BSD-2 전문 미커밋) + 머지 전 고칠 Minor(split_fixed 중복 거부, val_std/±0.000, 영상 후보 규칙 비교 행, full_pick allow_incomplete 거부, 한계 5번 모순, --smoke docs 덮어쓰기, VIDEO_FOLDS 제거, 보고서는 stage1_rank 우선, balance_sources 표기, 루트 runs/ms_smoke2·reports gitignore).
- Ruling 20: 추천 비교 규칙·처리 시간·own2·규칙 같은 행을 설계 6.7에 보충(full 결과 전) 커밋.
- 최종 수정 재검토: 14/14 addressed, 1·2단계 해시 불변 확인. 새 Important 1: choose_recommendation이 관절·영상 섞이면 관절끼리 순위까지 공통 val로 매김(설계 6.7 보충은 "묶음을 넘는 비교만"). 
- Ruling 21 (최종 리뷰 잔여, 2차 수정 웨이브 없음): 실제이고 final 추천에 영향 → final 실행 전에 반드시 고칠 항목으로 남김: "묶음마다 자기 full val로 1위·동률 묶음 → 묶음 간 비교·동률만 공통 val". 지금은 full_train 결과가 없어 영향 없음 — 비용: final 전 작은 수정 1건과 재검토 필요(사용자에게 보고).
- minor(남김): per_family note 문구, _status_banner 끝남 판정 느슨, run_final caveat 문구.
- 사용자 결정(2026-11-27): 10번(MotionBERT full)·12번(PoseC3D)이 2단계/제대로 학습 후보에 오르면 뒤로 미루고 나머지 먼저(빼지 않음). 9번 probe는 가벼워 해당 없음으로 해석. final은 전원 완료 후.
Fix22(판단 22): complete (commits 51d8484..4712465, review clean; 남은 Minor 2건 — per_family 중복·_tie_pick 1위 누락 표시 — 기존 동작이라 둠)
