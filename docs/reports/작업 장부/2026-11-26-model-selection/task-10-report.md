# Task 10 보고: 데이터 묶기와 요약

## 구현
- `ml/wom_ml/data_ms.py` (새로)
  - `default_specs()`: 소스 11개(ec3d[plank_windows=True], zenodo, own, own2, mendeley, mydeadlift, mohamad, physiovision, fms, rehab[load_rehab_all], attentiveskel). 출처 불명(kodaliyash, jeremydeane)·ramesh는 넣지 않음.
  - `load_all_ms(specs=None, cache_dir=None, use_cache=True) -> (reps, excluded)`: 제외 항목에 `source` 태그. 소스별 `ml/data/interim/cache_ms/<소스>.pkl`. 캐시 키 = 입력 파일·폴더의 (상대경로, 크기, 수정시각) 해시 + 로더 코드(sources/*.py, segment/skeleton/exercises) 해시 + 태그 + CACHE_VERSION. 깨진 캐시는 다시 만든다. 로더 예외는 그대로 올린다.
  - `build_data_ms(data_seed=0, sources_out=frozenset(), refit=False, include_final=False, reps=None, split_save_to=None)`.
    - 기본 키 train(증강)·val·test. **`include_final=True`일 때만 final·test_own·test_own2**(Task 21 전 오염 방지용 추가 인자).
    - `sources_out`: 그 소스의 train·val·test 사람 -> `loso_test`(증강 없음), 그 소스 final은 어디에도 없음. 없는 소스/own·own2면 ValueError.
    - `refit=True`: train = train+val+test. **val·test 키는 결과에서 빠짐**(docstring 기재). final·own 미합류. sources_out과 함께 쓰면 먼저 빠진 뒤 합침.
    - meta: 기존 키 + Rep.meta(view 등) + `scorable`. Rep.meta가 예약 키(source, exercise, subject, yaw, flip, aug_id, scorable)를 쓰면 ValueError.
    - 분할 JSON은 `split_save_to`를 줄 때만 쓴다(기본 쓰지 않음).
  - `is_scorable_rep`: 알려진 소스 아님/train_only -> False, physiovision은 synthetic이 정확히 False일 때만 True, 나머지 split_ms 규칙.
  - `n_samples(reps, train)`: 배열 없이 샘플 수 계산(build_arrays와 일치 테스트).
  - 요약 CLI `python -m wom_ml.data_ms --summary [--out] [--split-out] [--seed] [--no-cache]`. 기본 `--out`은 `runs/ms/dataset_summary.json`, 기본 `--split-out`은 `ml/data/interim/split_ms.json`. 내용: 소스별 반복·채점가능·사람 수, 제외 사유 집계, unmet, 분할별 반복(소스/운동)·라벨 분포(19운동 전 칸 pos/neg/unknown)·사람 수·샘플 수, 운동별 final 정상/오류(채점 가능만). 개인 녹화(own·own2)는 사람 이름 없이 개수만, 좌표는 없음.
- `ml/wom_ml/dataset.py`: `build_arrays(..., heads=None)` 추가(None이면 v2 `HEAD_LABELS` 그대로). 오류 메시지 문구만 일반화.
- `ml/wom_ml/paths.py`: 경로 상수 추가(POSE_DIR, MENDELEY_POSE_MV7, MYDEADLIFT_*, MOHAMAD_*, PHYSIOVISION_CSV, FMS_RAW, ATTENTIVESKEL_ROOT, CACHE_MS, RUNS_MS).

## 테스트 / TDD
- RED: `tests/test_ms_data.py`만 만들고 실행 -> import 오류(data_ms 없음)로 수집 실패.
- GREEN: 구현 후 20개 통과(처음 1건은 테스트 헬퍼 오류였고 수정).
- 테스트: loso(final 없음, 원래 train/val/test 사람 전부 이동), refit, refit+loso, scorable 플래그, 알 수 없는 소스, meta 키, 19운동 머리, build_arrays 기본 v2 머리 유지, n_samples 일치, split JSON 미작성, 캐시(적중·입력 크기/새 파일/mtime·코드 변경 무효화·캐시 끔·깨진 캐시), 예약 키, 소스 목록, 요약 CLI.
- `cd ml && python -m pytest tests/test_ms_*.py tests/test_dataset*.py tests/test_sources*.py -q` -> 157 passed, 1 skipped. 전체 스위트는 돌리지 않음.

## 실데이터 시험(임시 경로, 지움)
- `--split-out`/`--out`을 임시 폴더로 줘서 끝까지 완주(첫 실행 약 11분: FMS 약 3분 + Mendeley 등, CPU 경쟁 중). 이후 캐시로 `build_data_ms(sources_out={"fms"})` 8초(train 11498샘플 300MB float64).
- 시험 시점(Mendeley 추출 진행 중) 요약: 총 11919 반복, mendeley 4197(25명), fms 3618(45명), rehab 2114, ec3d 372, physiovision 550(채점 가능 50), attentiveskel 487(채점 0), unmet 없음. **이 수치는 확정값이 아니다**(Mendeley 미완).
- `split_ms.json` 기본 경로에는 쓰지 않았고 임시 출력은 삭제. `ml/data/interim/cache_ms/*.pkl`(캐시)은 남아 있음(git 밖).

## 자기 검토 / 우려
1. `include_final` 기본 False: 컨트롤러 계획이 기본 키에 final·own을 기대한다면 인자만 켜면 된다. 요약 CLI는 분할 반복을 직접 세므로 영향 없음.
2. 캐시는 mendeley 추출이 계속되면 그때마다 무효(포즈 폴더 변경). 추출 완료 후 한 번 다시 읽는다. 캐시 키가 코드 해시라 sources/*.py 아무 파일이나 바뀌면 전 소스가 무효(보수적).
3. 입력 해시가 폴더 전체 stat 순회라 FMS·Mendeley는 수 초 걸림(읽기보다 훨씬 쌈).
4. 전체 학습 배열은 float64(v2와 같음). 샘플 약 1.4만 train 300MB라 8GB GPU 학습엔 문제없지만 refit·ec3d 방향 증가 시 커질 수 있음.
5. 분할을 고정 JSON과 대조하는 검사는 아직 없다(build_data_ms는 매번 같은 시드로 결정적 재분할). 확정 후 재현성 확인용 대조는 Task 11 이후에 넣을 수 있다.
6. split_ms가 mohamad/physiovision의 `no_person` subject를 한 사람으로 보므로 mohamad 100명 단위가 실제 사람이 아닐 수 있음(앞 작업의 알려진 한계).

## 컨트롤러가 Mendeley 추출 완료 후 돌릴 명령
```
cd C:/Coding/work-out-mate/ml
python -m wom_ml.data_ms --summary
```
(기본으로 `ml/data/interim/split_ms.json`과 `ml/runs/ms/dataset_summary.json`을 쓴다. Mendeley·변경 소스만 다시 읽는다.) 그 뒤 `split_ms.json`의 `unmet`과 요약의 `final_by_exercise`를 확인하고 사용자 보고용으로 메모, 분할 JSON을 커밋(`feat(ml): 전체 데이터 묶기·분할 고정(split_ms.json)`). `ml/data`는 git 무시 경로라 JSON을 커밋하려면 `git add -f` 또는 저장소 안 경로로 복사가 필요하다는 점을 확인할 것.

## 수정 (리뷰 Important 1건 + Minor)
바꾼 것
- 분할 시드와 증강 시드 분리: `SPLIT_SEED = 0` 상수. `data_seed`는 `build_arrays` 증강 시드로만 쓰이고 분할에 영향 없음(docstring 명시).
- 고정 분할 파일 `paths.SPLIT_MS_JSON = ml/configs/split_ms.json`(git 추적). `build_data_ms(split_file=None)`: 파일이 있으면 `assign`을 그대로 적용(`split_fixed`, 조건 탐색 안 함)하고, 데이터의 (source, subject) 집합과 다르면 ValueError(새 사람·사라진 사람 목록). 파일이 없으면 시드 0으로 계산하고 `warnings.warn`. `split_save_to` 인자는 없앰(build_data_ms는 분할 JSON을 쓰지 않음).
- CLI: `--summary`는 분할 파일을 쓰지 않음. `--freeze`일 때만 `configs/split_ms.json`을 쓰고, 이미 있고 내용이 다르면 `--force` 없이는 ValueError로 중단(같으면 그대로 둠, `freeze_split`). `ml/data/interim/split_ms.json` 기본 쓰기 제거, 시험용 `--split-out`은 선택으로 유지. `--seed` 옵션 제거. 요약 JSON에는 사람 배정(`split_json`)을 넣지 않음(`--freeze`가 메모리상 값으로 씀).
- 테스트 추가: 고정 파일 사용, 새 사람 ValueError, 사라진 사람 ValueError, data_seed가 분할에 영향 없음(증강만 달라짐), 고정 파일 없을 때 경고, freeze 덮어쓰기 거부·--force, CLI가 --freeze 없이는 쓰지 않음. 테스트는 autouse 픽스처로 실제 고정 파일 경로를 임시 경로로 돌려놓아 나중에 실제 파일이 생겨도 영향받지 않음.
명령(컨트롤러, 추출 완료 후): `cd C:/Coding/work-out-mate/ml && python -m wom_ml.data_ms --summary --freeze` 후 `configs/split_ms.json` 확인·커밋(git 추적 경로라 `-f` 불필요). 내용이 달라져 다시 쓸 때만 `--force`. 실데이터 `--freeze`는 하지 않았음.
테스트 결과: tests/test_ms_data.py tests/test_ms_split.py tests/test_dataset*.py -> 87 passed, 8 warnings(고정 파일 없음 경고, 의도됨)
