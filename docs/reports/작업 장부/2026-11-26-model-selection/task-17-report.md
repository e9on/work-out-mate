# Task 17 보고: 후보 12 PoseC3D

## 구현
- `ml/wom_ml/models/posec3d.py`: `heatmaps_torch`(공유 계산), `joint_heatmaps`(numpy 순수 함수, (N,64,17,3)->(N,17,32,56,56)), `PoseC3D`.
- 열 지도: 64프레임에서 32프레임 균등(linspace 반올림), 좌표 [-1,1]->화소 (x+1)/2*(size-1), 가우시안 sigma 0.6(화소), conf 곱. conf 0이면 지도 전부 0.
- 변환 위치: 모델 forward 안(GPU). 근거: (17,32,56,56) float32는 샘플당 6.8MB라 미리 만들면 데이터가 수십 GB, 관절 배열은 12KB.
- 모델: SlowOnly-R50 골격용 구성(stem 1x7x7 stride1 -> 병목 3단계 4-6-3, 단계1 시간 비확장·2~3 3x1x1 확장, 공간 stride 2, 확장 4, base 32) -> 전역 평균 -> dropout 0.5 -> 운동별 ModuleDict 머리(없으면 KeyError).

## 라이선스 결정
- pyskl 라이선스 Apache-2.0 확인. 그러나 SlowOnly 백본(resnet3d_slowonly.py -> resnet3d.py)이 mmcv ConvModule·레지스트리·체크포인트 로더에 의존한다. 지시대로 복사하지 않고 같은 구조를 순수 PyTorch로 직접 구현했다. third_party에 추가한 파일 없음. 출처·구조 참고 고지는 posec3d.py docstring에 둠. 사전학습 가중치 미사용.

## 테스트 / TDD
- RED: 구현 전 collection error(모듈 없음).
- GREEN: 3종 통과(`test_heatmap_peak_at_joint`, `test_zero_conf_zero_map`, `test_forward_shapes`). 첫 실행에서 zero_conf 테스트의 기대값(>0.5)이 내 테스트 오류(좌표 0=화소 27.5 사이라 최대 약 0.5)여서 >0.4로 고침.

## 파라미터·메모리 어림 (RTX 4060 Ti 8GB, 학습 한 스텝 AdamW, 최대 할당)
- 파라미터 1.998M (머리 제외 거의 전부).
- fp32 배치 16: 5.9GB(들어감, 여유 2GB), 배치 32: 11.8GB(초과).
- AMP(autocast) 배치 16: 3.0GB, 배치 32: 5.9GB.
- 권고: 기본 배치 16(fp32도 가능), AMP 켜면 32까지. 속도는 미측정.

## 우려
- 열 지도 입력은 crop_scale 좌표가 [-1,1]을 벗어나면 화면 밖이라 잘림(자르기 정규화에 의존).
- 학습 루프 연동(AMP 사용 여부, 배치 설정)은 이후 태스크 몫. 배치 16 fp32는 8GB의 74%라 다른 프로세스가 GPU를 쓰면 위험하므로 AMP 권장.
- BatchNorm 사용: 운동별 작은 배치에서 통계가 흔들릴 수 있음.

## 수정 (리뷰 Important 1건 + Minor)
- 바꾼 것: `test_frame_sampling_rule` 추가. 프레임 t마다 관절 0을 열 t에 두고(size=64), 출력 프레임 k의 피크 열이 `round(linspace(0,63,32))[k]`와 같은지, 첫=0·끝=63 포함, 간격 집합이 {2,3}인지 확인한다. posec3d.py의 idx 계산 위에 "첫·끝 포함, 간격 2·3 혼합, 테스트가 고정" 주석을 추가했다.
- 명령: `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_posec3d.py -q`
- 출력: `4 passed`
