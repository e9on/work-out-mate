# 작업 10 리뷰 (993d5f1..4c0e402)

## 판정
- 스펙: ✅ (매니페스트는 시험용 앱과 바이트 단위로 동일, INTERNET 없음, allowBackup=false, CAMERA, TTS queries. 커밋 메시지·Co-Authored-By 규칙 준수. 서버·네트워크 추가 없음.)
- 품질: 양호. Critical/Important 없음.

## Critical
없음

## Important
없음

## Minor
1. scripts/check-apk-perms.sh:15-16 — `set -euo pipefail` 때문에 aapt2가 없으면 `ls` 실패로 대입문에서 스크립트가 바로 죽어, 바로 아래 "aapt2를 찾을 수 없어요" 안내가 출력되지 않는다. `|| true`를 붙이면 된다. CI에서는 SDK가 있어 영향 없음.
2. scripts/check-apk-perms.sh:14 — `set -u` 상태에서 ANDROID_HOME/ANDROID_SDK_ROOT가 둘 다 없는 Linux에서는 `$LOCALAPPDATA` 참조로 unbound 오류가 난다(`${LOCALAPPDATA:-}`). CI는 ANDROID_HOME이 설정되어 영향 없음.
3. scripts/check-apk-perms.sh:28-29 — `grep 'allowBackup'`로 그 줄만 걸러낸 뒤 `=false`를 보므로 다른 속성의 `=false`에 잘못 걸리지 않는다(OK). 다만 allowBackup 줄이 아예 없어도 "false가 아니에요"로만 실패해 메시지가 약간 부정확하다(기본값이 true라 실패 처리는 맞음).
4. apps/app/scripts/copy-wasm.mjs:24-26 — 모델이 없으면 경고만 하고 exit 0이라, 로컬에서 `android:build`를 해도 모델 없는 APK가 조용히 만들어질 수 있다(경고는 긴 로그에 묻힘). 로컬에서만 실패시키려면 `process.env.CI`일 때만 경고, 아니면 throw 하거나 `ALLOW_MISSING_MODEL=1` 같은 명시적 옵트인이 안전하다. 실기기 확인(작업 12) 전에 APK의 assets/public/mediapipe/*.task 존재를 확인하라는 문구를 README에 넣는 것도 방법.
5. apps/app/android/app/src/androidTest, src/test (com.getcapacitor.myapp 패키지의 템플릿 예제 테스트) — 앱 id와 무관한 템플릿 잔재. 시험용 앱과 같은 상태라면 무해.

## 확인 사항(통과)
- CI YAML: 들여쓰기·단계 순서 정상(웹 빌드 → 재시도 루프 gradle → 권한 검사). 시험용 단계 유지, 공용 스크립트 호출로 교체. `exit 0` 재시도 루프는 시험용과 동일 패턴.
- .gitignore: 추적 파일 목록에 build/, .gradle, local.properties, assets/public, capacitor.plugins.json, config.xml 없음(git ls-files로 확인). android/.gitignore가 모두 처리하고, 루트의 apps/app/public/mediapipe/도 제외됨. gradlew·스크립트 모두 100755.
- package.json: android:build 순서(copy-wasm → build → cap sync) 지시와 일치. @capacitor/android, @capacitor/cli 선언. 락 파일은 2줄.
- README 한국어, 내용 정확.
- @wom/core는 main이 src/index.ts라 CI에서 별도 빌드 없이 vite가 해석하는 것으로 보임(시험용 앱도 같은 방식).

## ⚠️ 확인할 수 없는 항목
- Linux CI에서의 실제 실행(스크립트의 ls/grep/aapt2 경로, 3회 재시도 루프): 돌려 보지 않았다. 코드상으로는 문제 없어 보임.
- 실기기 설치·카메라 권한 동작, 로컬 APK에 모델이 실제로 들어갔는지: 구현자 보고(unzip -l)를 신뢰했을 뿐 재검증하지 않았다(빌드 재실행 금지).
- CI의 모델 없는 APK가 앱 시작 시 모델 부재를 어떻게 처리하는지는 CI 권한 검사 범위 밖.
