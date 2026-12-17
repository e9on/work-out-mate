# 코드·라이브러리 라이선스 조사 (상업 출시 관점)

조사일 2026-12-17, main 브랜치. 파일은 고치지 않았고 설치·내려받기도 하지 않았다. 법률 자문이 아니라 파일 근거로 읽은 결과다.

## 한눈에

- GPL·AGPL·LGPL·SSPL·CC-BY-NC 계열 npm 패키지는 없다(실제 앱에 들어가는 것도, 설치된 전체도).
- 가장 큰 문제는 라이선스가 아니라 의무 이행이다. 앱에 오픈소스 고지 화면이 없고, 배포물에 NOTICE·라이선스 모음 파일도 없다. MIT·BSD·Apache·OFL은 모두 "저작권·라이선스 문구를 배포물에 함께 넣어라"를 요구한다.
- 확인 못 한 것: Hexagon DSP용 libggml-htp-*.so의 Qualcomm SDK 재배포 조건, 모델 파일(rtmpose-m.onnx, pose_landmarker_lite.task, LLM gguf)의 가중치·학습 데이터 조건(모델은 다른 조사 범위로 보고 여기서는 표시만 함).

## 1. npm 의존성

앱 번들에 들어가는 dependencies(apps/app, 추이 의존 포함) 34개: MIT 16, BSD-3-Clause 10, ISC 3, Apache-2.0 2, 0BSD 1, 별도 LICENSE.txt 1(flatbuffers, 내용은 Apache-2.0), 자체 패키지 @wom/core 1(private, 라이선스 표기 없음).
설치된 node_modules 전체(개발 도구 포함) 254개: MIT 187, Apache-2.0 13, ISC 16, BSD-3 12, BlueOak-1.0.0 12, BSD-2 5, MPL-2.0 2, Unlicense 2, 0BSD 1, 별도 파일 1, 라이선스 표기 없음 3(@wom/app, @wom/core, @wom/spike = 우리 자체 패키지).
옵션 플랫폼 패키지 70여 개는 이 PC에 설치돼 있지 않아 못 읽음(확인 못 함. 개발 도구 쪽이라 앱에는 영향 없음).

| 항목 | 라이선스 | 상업 사용 | 해야 할 일 | 근거 위치 | 위험 |
|---|---|---|---|---|---|
| react, react-dom 18, idb, @capacitor/*, @capacitor-community/*(keep-awake, text-to-speech), onnxruntime-web 1.20.1(+common) | MIT / ISC | 가능 | 저작권·라이선스 문구를 고지 화면 또는 NOTICE에 포함 | apps/app/package.json, 각 node_modules/*/package.json | 낮음 |
| @mediapipe/tasks-vision 1.2 | Apache-2.0 | 가능 | 라이선스 사본 포함. NOTICE 파일이 있으면 그것도 포함 | node_modules/@mediapipe/tasks-vision | 낮음 |
| flatbuffers 1.12.0 (onnxruntime 의존) | package.json은 "SEE LICENSE IN LICENSE.txt", 실제 내용 Apache-2.0 | 가능 | 라이선스 사본 포함 | node_modules/flatbuffers/LICENSE.txt | 낮음 |
| 개발 도구(vite, vitest, typescript, electron, esbuild 등) | MIT·Apache·MPL-2.0(lightningcss, 개발용)·BlueOak·Unlicense | 가능 (번들에 안 들어감) | 없음. lightningcss(MPL-2.0)는 빌드 도구라 배포물에 들어가지 않음 | node_modules/lightningcss | 낮음 |
| 자체 패키지 @wom/app·core·spike | 라이선스 표기 없음, 저장소 루트에 LICENSE 파일 없음 | 우리 코드라 문제 없음 | 상업 출시면 저작권 표기(Copyright)·"모든 권리 보유" 방침을 정해 두기 | package.json들, 저장소 루트 | 낮음 |

## 2. Android 네이티브

| 항목 | 라이선스 | 상업 사용 | 해야 할 일 | 근거 위치 | 위험 |
|---|---|---|---|---|---|
| llama.cpp b12950 빌드 산출물: libllama.so, libggml.so, libggml-base.so, libggml-cpu.so, libggml-rpc.so, libggml-opencl.so | MIT (Copyright The ggml authors) | 가능 | MIT 문구를 고지에 넣기. 앱에는 jniLibs로만 들어가고 소스 사본은 저장소에 없음 | D:/work-out-mate-data/llm/android_sd/llama-b12950/LICENSE, apps/app/android/app/build.gradle(llamaLibs), jniLibs/arm64-v8a(git 제외) | 중간(고지 미이행) |
| libggml-hexagon.so, libggml-htp-v73.so (Hexagon NPU용) | llama.cpp 안의 코드라 MIT로 보이나, DSP 쪽 빌드에 Qualcomm Hexagon SDK가 쓰였을 수 있음. 이 폴더는 미리 빌드된 파일이라 SDK 포함 여부·재배포 조건을 확인 못 함 | 확인 못 함 | llama.cpp 릴리스 빌드 출처(공식 릴리스인지 직접 빌드인지)와 Qualcomm Hexagon SDK 라이선스의 "산출물 재배포" 조항을 확인. 저장소에 QNN 라이브러리(libQnn*, libQnnHtp*)는 없음 | build.gradle의 llamaLibs, D:/.../lib | 중간(확인 필요) |
| llm_jni.cpp, CMakeLists.txt, LlmPlugin.java, MainActivity.java | 우리 코드 (llama.h API 호출만) | 가능 | 없음 | apps/app/android/app/src/main/cpp, .../java/com/workoutmate/app | 낮음 |
| gradle 의존성: androidx(appcompat, core, coordinatorlayout, splashscreen, activity, fragment, webkit), org.apache.cordova:framework 14.0.1, kotlinx-coroutines | Apache-2.0 | 가능 | Apache 라이선스·NOTICE 고지 | apps/app/android/app/build.gradle, variables.gradle, node_modules/@capacitor/android/capacitor/build.gradle | 낮음 |
| io.ionic.libs:ionfilesystem-android 1.1.1 (@capacitor/filesystem 의존) | 확인 못 함(Ionic 공개 라이브러리, 보통 MIT. 이 PC에는 gradle 캐시 확인 안 함) | 확인 못 함 | 출시 빌드 때 gradle 의존성 보고서로 라이선스 확인 | node_modules/@capacitor/filesystem/android/build.gradle | 낮음 |
| 직접 넣은 .aar·.jar | 없음(gradle-wrapper.jar만 있고 앱에 안 들어감) | - | 없음 | android/gradle/wrapper | 낮음 |
| Google Play 서비스·Firebase | 쓰지 않음(google-services.json 없음) | - | 없음 | build.gradle | - |
| 서드파티 코드 사본 | 앱 소스에는 없음. ml/third_party에 MotionBERT(Apache-2.0), MotionAGFormer(Apache-2.0), st-gcn(BSD 계열)이 있으나 git 추적 밖이고 앱에 안 들어가는 연구용 | 앱과 무관 | 앱 모델에 이 코드·가중치를 쓰게 되면 그때 다시 확인 | ml/third_party/*/LICENSE | 낮음 |
| 모델 파일 (표시만) rtmpose-m.onnx, pose_landmarker_lite.task, ORT·MediaPipe wasm, LLM gguf | 가중치·학습 데이터 조건은 이 조사 범위 밖(다른 조사에서 다룰 것). wasm은 각각 MIT·Apache-2.0 | 확인 못 함 | 모델 담당 조사 결과와 합칠 것 | apps/app/public/form, apps/app/public/mediapipe | 확인 못 함 |

## 3. 글꼴·아이콘

| 항목 | 라이선스 | 상업 사용 | 해야 할 일 | 근거 위치 | 위험 |
|---|---|---|---|---|---|
| Pretendard (Regular·SemiBold·ExtraBold 서브셋 woff2) | SIL OFL 1.1, 예약 글꼴 이름 "Pretendard" | 가능(앱에 넣어 배포 가능, 글꼴 단독 판매만 금지) | 서브셋은 수정본이라 OFL 상 예약 이름을 그대로 쓰면 안 됨. 파일명 "Pretendard-*.subset.woff2"를 이름 바꾸거나(내부 글꼴 이름 포함) 원 제작자 허락을 받기. 저작권 문구와 OFL 전문을 고지에 넣기 | apps/app/src/assets/fonts/LICENSE-Pretendard.txt | 낮음~중간 |
| Barlow Condensed ExtraBold (latin 800) | SIL OFL 1.1, Barlow Project Authors (예약 이름 표기 없음) | 가능 | 저작권 문구와 OFL 전문을 고지에 넣기 | apps/app/src/assets/fonts/LICENSE-BarlowCondensed.txt | 낮음 |
| 아이콘 세트 | 외부 아이콘 라이브러리(lucide, material, fontawesome 등) 사용 흔적 없음. 로고·앱 아이콘은 직접 그린 SVG(Logo.tsx, brand-assets.mjs) | 가능 | 없음 | apps/app/src/screens/Logo.tsx, apps/app/scripts/brand-assets.mjs | 낮음 |
| 운동 사진(apps/app/public/guide/*.webp, 생성 사진) | 생성 도구·약관은 확인 못 함(범위 밖, 코드 조사가 아님) | 확인 못 함 | 생성에 쓴 도구의 상업 이용 약관 확인 | apps/app/public/guide | 확인 못 함 |

글꼴 라이선스 파일은 저장소(src/assets/fonts)에는 있으나 빌드 산출물(dist, android assets)에는 복사되지 않는다. 즉 사용자가 받는 앱에는 OFL 문구가 들어 있지 않다.

## 4. 표시 의무 이행 현황

| 항목 | 현재 상태 | 해야 할 일 | 근거 위치 | 위험 |
|---|---|---|---|---|
| 앱 안 오픈소스 고지 화면 | 없음. src 전체에서 license·오픈소스·고지 문구 검색 결과 글꼴 LICENSE 파일 2개뿐(화면 코드에는 없음) | 설정 등에 "오픈소스 라이선스" 화면 추가. React·ORT·MediaPipe·Capacitor·androidx·llama.cpp·Pretendard·Barlow 문구 포함 | apps/app/src | 높음(MIT·BSD·Apache·OFL 모두 고지 요구, 출시 전 필수) |
| NOTICE·THIRD_PARTY 파일 | 저장소·배포물 모두 없음 | 위 목록으로 THIRD_PARTY_NOTICES 파일 생성(빌드 때 자동 생성 권장), 안드로이드 assets와 PC 배포 폴더에 포함 | 저장소 루트 | 높음 |
| PC(Electron) 배포 | 패키지 출력에 Electron LICENSE, LICENSES.chromium.html이 들어 있음(Chromium·ffmpeg LGPL 고지 포함) | 그대로 배포 폴더에 유지, 앱 고지 화면에서 링크. ffmpeg.dll은 LGPL이라 교체 가능한 별도 DLL 상태 유지(현재 그러함) | apps/app/out/WorkOutMate-win32-x64/LICENSES.chromium.html | 낮음 |
| Android 배포(APK/AAB) | androidx·cordova 등 Apache NOTICE 미포함, 고지 화면 없음 | 고지 화면에서 해결. Play 출시 전 gradle 라이선스 보고서(예: 라이선스 수집 플러그인)로 자동 집계 권장 | apps/app/android | 높음 |
| 자체 라이선스·저작권 표기 | 저장소 루트에 LICENSE 없음, package.json 라이선스 필드 없음 | 상업 출시면 EULA·저작권 표기 정하기 | 저장소 루트 | 낮음 |

## 위험도 요약

- 높음: 오픈소스 고지 화면 없음, NOTICE/THIRD_PARTY 파일 없음(OFL·MIT·BSD·Apache 공통 의무 미이행).
- 중간: Hexagon(libggml-hexagon, libggml-htp) 재배포 조건 확인 못 함, llama.cpp MIT 문구 미포함, Pretendard 서브셋의 예약 이름 문제.
- 낮음: 나머지 npm·gradle 의존성은 모두 허용형 라이선스(MIT·ISC·BSD·Apache·0BSD).
