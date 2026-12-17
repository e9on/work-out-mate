### Task 22: 보고서

**Files:**
- 새로: `ml/wom_ml/report_ms.py`
- 결과물: `docs/model-selection-results.md`, `reports/모델 선정 비교 결과.pdf`
- 테스트: `ml/tests/test_ms_report.py`

**Interfaces:**
- `build_report(runs_dir: Path) -> str`(md). 담을 내용:
  1. 요약
  2. 데이터 개수와 제외 이유
  3. 1단계 순위표(val)
  4. 운동별 표
  5. 2단계 소스 빼기 표
  6. Mendeley 시점별 표
  7. 영상 부분집합 비교
  8. 보조 평가
  9. 최종 관문(final, 본인 녹화, 규칙 비교)
  10. 한계: 플랭크·데드리프트 1명분, 무너진 시점 미평가, 본인 녹화 재사용, AttentiveSkel 영향, `unmet`
  11. 다음 단계 제안
- 수치는 집계만 넣는다. 본인 녹화의 좌표·프레임·파일 경로는 넣지 않는다.
- PDF는 md → HTML(맑은 고딕) → Chrome 헤드리스로 만든다(기존 방식).

- [ ] **Step 1:** 테스트 작성 — `test_report_has_all_sections`, `test_no_private_paths`(own 파일명과 좌표 숫자열이 없는지)
- [ ] **Step 2~4:** 실패 → 구현 → 통과
- [ ] **Step 5:** 보고서 생성 → PDF → 사용자에게 보내고 요약을 전한다.
- [ ] **Step 6:** 커밋(`docs/model-selection-results.md`만. `reports/`는 커밋하지 않는다)

---

## 실행 순서와 허락이 필요한 지점

| 순서 | 작업 | 사용자 허락 |
|---|---|---|
| 1 | Task 1~11 데이터 | Task 2 추출은 기존 rtmlib 모델 파일만 쓰므로 추가 다운로드 없음 |
| 2 | Task 12~14 | Task 13 `lightgbm` 설치 |
| 3 | Task 15~18 | 외부 코드(GCN 3종, MotionAGFormer, pyskl), 가중치(MotionAGFormer, 영상 3종), 패키지(`pytorchvideo`/`transformers`) |
| 4 | Task 19 1·2단계 | 실행 시간 보고 |
| 5 | Task 20 | `onnx` 설치 |
| 6 | Task 21 | S23 연결 |
| 7 | Task 22 | — |

허락을 받지 못한 후보는 `skipped_*`로 기록하고, 나머지 후보로 계속 진행한다. 보고서에 빠진 후보와 이유를 적는다.
