### Task 10: Android 앱 포장

**Files:** `apps/app/capacitor.config.ts`, `apps/app/android/`, `apps/app/package.json` 스크립트, `.github/workflows/ci.yml`(앱 APK 작업), `apps/app/README.md`

- 시험용 앱의 설정을 옮긴다.
  - appId: `com.workoutmate.app`
  - 이름: `Work Out Mate`
  - CAMERA 권한, TTS queries
  - **INTERNET 없음, allowBackup=false**
  - 플러그인: TTS, KeepAwake
  - 시험용 앱과 함께 설치되도록 appId를 다르게 둔다.
- 앱은 `Capacitor.isNativePlatform()`이면 nativeSpeech를 쓰고, 아니면 webSpeech를 쓴다.

- [ ] **Step 1: 실패 확인** — CI의 권한 검사 스크립트(aapt2 dump로 INTERNET 없음, CAMERA 있음, allowBackup=false)를 앱 APK에 먼저 걸고, 아직 APK가 없어서 실패하는 것을 확인한다.
- [ ] **Step 2: 구현과 빌드** — `npm run android:build -w apps/app`, `gradlew assembleDebug`(JAVA_HOME은 Android Studio jbr을 그 명령에서만 지정)
- [ ] **Step 3: GREEN** — 권한 검사를 통과한다. APK 안에 mediapipe 자산이 들어 있다.
- [ ] **Step 4: 커밋** — `feat(app): Android 앱 포장`

