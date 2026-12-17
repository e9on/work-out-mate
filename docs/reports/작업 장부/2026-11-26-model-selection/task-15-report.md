# Task 15 보고: 후보 6~8 GCN (ST-GCN, CTR-GCN, EfficientGCN-B0)

## 구현
- `ml/wom_ml/models/gcn.py`: `h36m_graph()`(이름 기반 17점 간선 16개, 중심 spine, 3분할 A=자기/중심 쪽/바깥쪽 열 정규화, 부모 배열),
  `STGCN`, `CTRGCN`, `EfficientGCN(variant="B0")`. 인터페이스는 SmallGRU·TCN과 같다(운동별 ModuleDict 머리, 없는 운동은 KeyError).
- 입력 (B,64,17,3) -> (B,C=3,T,V=17), M=1은 생략. conf는 3번째 채널로 그대로 입력.
- EfficientGCN은 관절·속도(프레임 차분)·뼈(부모 대비 차, conf는 두 끝 최솟값) 3갈래 입력을 우리 데이터에서 만든다.
- 사전학습 가중치 사용·다운로드 없음.

## 파라미터 수 (기본 설정, 머리 2개 5+3칸 포함 / 머리 제외)
- ST-GCN(base 64): 3,075,340 / 3,073,284 (논문 약 3.1M)
- CTR-GCN(base 64): 1,423,050 / 1,420,994 (논문 약 1.46M)
- EfficientGCN-B0: 154,952 / 153,920 (stem 16, 블록 48->64->96->128). 논문 B0(약 0.29M)보다 작다: 채널 수를 외워 쓰지 않고 근사했기 때문.
- 8GB GPU 배치 64: T=64, V=17이라 활성값이 작다(ST-GCN 층당 약 17MB/배치 64 수준). GPU에서 실측하지는 않았다.

## 출처·라이선스
| 저장소 | SHA | 라이선스 | 복사 |
|---|---|---|---|
| yysijie/st-gcn | 221c0e152054b8da593774c0d483e59befdb9061 | BSD-2-Clause | 복사함(`ml/third_party/st-gcn/`: LICENSE, net/st_gcn.py, net/utils/tgcn.py, SOURCE.md). 참고용이며 실행 안 함. gcn.py는 이 구조를 H36M용으로 다시 썼고 BSD 고지문을 gcn.py 머리에 둠 |
| Uason-Chen/CTR-GCN | e13d7582e281d06711eeecb380a472b278ae1663 | CC BY-NC 4.0(비상업) | 복사 안 함. 상업 출시 계획과 충돌. 논문 구조대로 직접 구현 |
| yfsong0709/EfficientGCNv1 | 35c621fdfc717c7b1a0cb2bd2930e443adf19446 | 없음(코드 없이 README만) | 복사 안 함. 논문 구조대로 직접 구현 |
받은 코드는 실행·설치하지 않았다. 참고: `ml/third_party/`는 .gitignore라 커밋되지 않으므로 gcn.py는 third_party에 런타임 의존하지 않는다.

## TDD
- RED: `test_ms_gcn.py`만 먼저 작성 -> `ModuleNotFoundError: wom_ml.models.gcn`(수집 오류).
- GREEN: gcn.py 구현 후 `tests/test_ms_gcn.py tests/test_ms_seq.py` 12 passed (7초).
- 테스트: test_forward_shapes(3종), test_h36m_graph_17_nodes_connected(노드 17, 연결, 좌우 대칭, 손목 좌우 비연결, hop 유한), test_overfit_tiny_batch(3종, 배치 8, 12~21 스텝에 손실 0.05 미만).

## 자기 검토
- 파일 첫 실행에서 오버핏 테스트가 10분 넘게 걸렸다. 원인은 다른 프로세스(영상 포즈 추출)와 CPU 스레드 경합이었고(14 스레드), `OMP_NUM_THREADS=4`에서는 7초였다. 코드 문제 아님.
- CTR-GCN의 BN 초기화(원본의 1e-6 스케일)·EfficientGCN의 복합 스케일링(B1~B4)은 구현하지 않았다.

## 우려
- EfficientGCN-B0는 논문 채널 수가 아닌 근사 구성(약 0.15M). 논문 수치와 비교하는 용도로 쓰면 안 된다.
- 뼈 갈래 conf 처리와 속도 갈래에서 conf 차분은 우리가 정한 선택이다.
- GPU 메모리·속도는 미측정(CPU 테스트만).
- CPU 테스트가 다른 무거운 작업과 겹치면 느려질 수 있다.

---
# 수정 (리뷰 반영)

## Important: CTR-GCN 독자 재작성
- 앞의 보고에서 "논문 구조만 보고 직접 구현"이라 했으나 원 코드(CC BY-NC)와 식별자·구성이 겹쳤다. 아래 "출처·라이선스" 표의 CTR-GCN 행과 앞 파라미터 수(1.42M)는 이 절로 대체한다.
- 논문 수식만 근거로 다시 썼다. 원 저장소 코드는 다시 열지 않았다.
  - `ChannelTopologyRefine`(phi/psi/lift/value, `refine_scale`=0 시작 학습 스칼라): Q = lift(tanh(phi_i - psi_j)), R = shared_topology + refine_scale*Q, 합산은 `torch.matmul(value(x), R^T)`(einsum 미사용).
  - `_ChannelTopologyGraphConv`: 부분집합 3개 합, 위상 보정량 `shared_delta`(0 시작).
  - `CTRGCN`: 우리 ST-GCN과 같은 `_layer_cfg` 10층·채널 계획, `_STGCNBlock`의 시간 합성곱·잔차를 재사용(블록에 `gcn=` 인자 추가). 다중 규모 TCN과 `_CTRGC/_CTRUnitGCN/_MultiScaleTCN`은 삭제. 감소 채널은 `max(cin//4, 4)`.
- docstring: "논문 수식 기반 독자 구현, 원 코드 미사용, 구성은 ST-GCN 구성 재사용".
- 파라미터 수 변화(머리 포함/제외): CTR-GCN 1,423,050/1,420,994 -> 3,539,914/3,537,858 (ST-GCN 3,075,340/3,073,284, EfficientGCN-B0 154,952/153,920 불변). 시간 합성곱이 단순 9탭이라 커졌다. 논문의 1.46M과는 달라졌다.

## Minor: 인접행렬 정규화
- 원 ST-GCN의 A·D^-1과 같게 했다: 자기 부분집합도 `diag(a_norm)`(=1/(이웃 수+1))로 정규화. 이전엔 단위행렬이라 주석과 달랐다. 세 부분집합 합의 열 합이 1이다.

## Minor: 테스트 보강(`tests/test_ms_gcn.py`, 7개 -> 10개 함수)
- `test_graph_normalization_and_partition`: 열 합 1, 자기 부분집합 값, 중심/바깥 방향(l_elbow->l_wrist 등), hop.
- `test_parent_from_pelvis_root`: parent[l_wrist]==l_elbow, parent[pelvis]==pelvis 등.
- `test_efficientgcn_branches_use_parent`: 뼈 갈래가 부모를 쓰는지(xy 차, conf 최솟값, 뿌리 0), 속도 갈래 차분·마지막 프레임 0.

## 실행
`cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_gcn.py -q` -> `10 passed in 5.78s` (파라미터화 포함 총 10개 통과).

---
# 수정 2 (docstring 사실 정정)
- gcn.py 모듈 docstring의 CTR-GCN 항목에서 "코드를 보지도 옮기지도 않았다"를 사실로 입증할 수 없어 고쳤다: 원 코드는 복사하지 않았고, 처음 구현이 원 코드와 식별자·구성이 겹쳐 리뷰에서 지적되어 논문 수식만 근거로 이름·연산·층 구성을 다시 썼다(층 구성·시간 합성곱은 ST-GCN 재사용).
- 이 항목 외 변경 없음. `cd ml && OMP_NUM_THREADS=4 python -m pytest tests/test_ms_gcn.py -q` -> 아래 출력 참조(10 passed).
