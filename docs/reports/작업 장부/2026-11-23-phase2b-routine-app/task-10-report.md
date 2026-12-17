# 작업 10 보고: Android 앱 포장

상태: DONE_WITH_CONCERNS / 커밋 4c0e402 `feat(app): Android 앱 포장`

## RED (APK 없음)
```
$ bash scripts/check-apk-perms.sh apps/app/android/app/build/outputs/apk/debug/app-debug.apk
APK가 없어요: apps/app/android/app/build/outputs/apk/debug/app-debug.apk
exit=1
```

## GREEN
`npm run android:build -w apps/app` 후 `gradlew.bat assembleDebug` (JAVA_HOME, ANDROID_HOME은 그 명령에서만 지정). BUILD SUCCESSFUL. APK 19.2MB.
```
package: com.workoutmate.app
uses-permission: name='android.permission.CAMERA'
permission: com.workoutmate.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION
uses-permission: name='com.workoutmate.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
        A: ...android:allowBackup(0x01010280)=false
권한 검사 통과 (exit=0)
```
INTERNET 없음, CAMERA 있음, allowBackup=false.

## APK 자산 (unzip -l)
- assets/public/index.html
- assets/public/mediapipe/pose_landmarker_lite.task (5.78MB)
- assets/public/mediapipe/wasm/vision_wasm_internal.{js,wasm}, vision_wasm_module_internal.{js,wasm}

## 바뀐 파일
- apps/app/capacitor.config.ts (appId com.workoutmate.app, 이름 Work Out Mate)
- apps/app/android/ (cap add 소스. 매니페스트는 시험용 앱 것을 복사해 INTERNET 제거, allowBackup=false, CAMERA, TTS queries)
- apps/app/package.json (`android:build`, @capacitor/android, @capacitor/cli 선언), package-lock.json (apps/app 워크스페이스 선언 2줄만, 새 패키지 없음)
- apps/app/scripts/copy-wasm.mjs (모델 없으면 throw 대신 경고)
- scripts/check-apk-perms.sh (신규, 시험용·앱 공용)
- .github/workflows/ci.yml (시험용 권한 검사를 스크립트 호출로 바꾸고, 앱 빌드·APK·권한 검사 단계 3개 추가, 3회 재시도)
- apps/app/README.md (신규)

git 제외 확인: android/build, app/build, .gradle, assets/public, config.xml 은 템플릿 .gitignore가 처리. local.properties는 생성되지 않음.

## 검증
앱 테스트 163개 통과, typecheck 통과, build 통과.

## 우려 사항
- CI에는 모델 .task가 없어서 CI APK에는 모델이 빠진다. 권한 검사에는 영향 없음. 실기기 확인(작업 12)은 로컬 빌드 APK로 해야 한다.
- 시험용 권한 검사 단계의 인라인 스크립트를 공용 셸 스크립트 호출로 바꿨다(동작 동일, Linux CI에서는 아직 실행 안 해 봄).
- cap add가 만든 gradlew는 Windows에서 100644라서 git index에서 755로 바꿨다(시험용 앱과 동일).
- 기기 설치(adb)는 하지 않았다.
